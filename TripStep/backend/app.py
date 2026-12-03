import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from .config import ROOT, settings
from .models import TaskInput, EventInput
from .store import Store, Conflict, NotFound
from .engine import TransitionError, CATALOG, RULES
from .intent import llm_proposal
from .version import source_build_id

STARTUP_BUILD_ID=source_build_id()

app=FastAPI(title='TripStep Action Agent',version='1.0.0')
store=Store(os.getenv('TRIPSTEP_DB') or ROOT/'.runtime/tripstep.db')
from .accounts import router as accounts_router
from .live import router as live_router
from .chat import router as chat_router
app.include_router(accounts_router)
app.include_router(live_router)
app.include_router(chat_router)
from classic.backend.main import app as classic_app
app.mount('/classic-agent', classic_app)

@app.middleware('http')
async def local_guard(request:Request,call_next):
    if request.method in ('POST','DELETE','PUT','PATCH'):
        origin=request.headers.get('origin')
        if origin and urlsplit(origin).netloc != request.headers.get('host'):
            return JSONResponse({'detail':'Cross-origin writes are disabled'},status_code=403)
        if int(request.headers.get('content-length','0') or 0)>9_000_000:
            return JSONResponse({'detail':'Request too large'},status_code=413)
    response=await call_next(request)
    response.headers['X-Content-Type-Options']='nosniff'
    response.headers['Referrer-Policy']='no-referrer'
    response.headers['Cache-Control']='no-store' if request.url.path.startswith('/api') else 'no-cache'
    return response

@app.exception_handler(NotFound)
async def not_found(request,exc):return JSONResponse({'detail':str(exc)},status_code=404)
@app.exception_handler(Conflict)
async def conflict(request,exc):return JSONResponse({'detail':str(exc)},status_code=409)
@app.exception_handler(TransitionError)
async def transition(request,exc):return JSONResponse({'detail':str(exc)},status_code=422)

@app.get('/api/health')
def health():
    conf=settings()
    return {'service':'TripStep','version':'1.1.0','mode':'assisted_real','build_id':STARTUP_BUILD_ID,'source_changed':STARTUP_BUILD_ID!=source_build_id(),'llm_configured':bool(conf['LLM_API_KEY']),
        'llm_model':conf['LLM_MODEL'],'timezone':'Asia/Shanghai','real_booking':False,'real_payment':False,
        'live_map':bool(conf['AMAP_KEY']),'catalog':'fixed_demo_fixtures'}

@app.get('/api/knowledge')
def knowledge():
    from .engine import rules_for
    rules={r['id']:r for s in ('food','ticket','transport') for r in rules_for(s)}
    return {'rules':list(rules.values()),'catalog_notice':CATALOG['notice']}

@app.post('/api/tasks')
def create_task(data:TaskInput):
    proposal=None;warning=None
    if data.use_llm:
        conf=settings()
        if conf['LLM_API_KEY']:
            try:proposal=llm_proposal(data.text,conf)
            except Exception:warning='Model unavailable or invalid output; local rules used / 模型不可用或输出无效，已降级本地规则'
        else:warning='No model key configured; local rules used / 未配置模型密钥，使用本地规则'
    return store.create(data,proposal,warning)

@app.get('/api/tasks/{id}')
def get_task(id:str):return store.get(id)

@app.post('/api/tasks/{id}/events')
def task_event(id:str,event:EventInput):return store.event(id,event)

@app.get('/api/profiles/{id}')
def get_profile(id:str):return store.profile(id)

@app.delete('/api/profiles/{id}')
def forget_profile(id:str):
    store.delete_profile(id)
    return {'deleted':True}

class ImageInput(BaseModel):
    image: str=Field(max_length=8_100_000)

@app.post('/api/menu/read')
def read_menu(data:ImageInput):
    from .legacy.menu import decode_image, ocr_menu_items, MENU_OCR_MODELS_DEFAULT
    if not data.image.startswith(('data:image/png;base64,','data:image/jpeg;base64,','data:image/webp;base64,')) or decode_image(data.image) is None:
        raise HTTPException(422,'Invalid image. Use JPEG/PNG/WebP under 6 MB and 24 megapixels / 图片无效或过大')
    conf=settings()
    if not conf['LLM_API_KEY']:raise HTTPException(503,'Menu vision requires a model key. Enter menu items manually / 视觉识别需要模型密钥，可手动录入')
    from openai import OpenAI
    client=OpenAI(api_key=conf['LLM_API_KEY'],base_url=conf['LLM_BASE_URL'],timeout=25,max_retries=0)
    models=tuple(m.strip() for m in conf['MENU_OCR_MODELS'].split(',') if m.strip()) or MENU_OCR_MODELS_DEFAULT
    rows=[];partial=False
    try:
        for item in ocr_menu_items(client,models[:2],data.image):
            if 'zh' in item:
                rows.append(item)
                if len(rows)>=60:partial=True;break
    except Exception:
        if not rows:raise HTTPException(502,'Vision unavailable. Retry or enter manually / 视觉服务不可用，请重试或手动输入')
        partial=True
    return {'items':rows,'partial':partial,'source':'model_transcription_unverified',
        'warning':'Confirm each name and CNY price before planning. Ingredients, allergy safety, time and payment acceptance are unknown / 请核对菜名与人民币价格，配料及过敏安全、耗时、支付能力未知'}

@app.get('/api/evaluation')
def evaluation():
    path=ROOT/'evaluation/results.json'
    return json.loads(path.read_text(encoding='utf-8')) if path.is_file() else {'status':'not_run'}

@app.get('/')
def home():return FileResponse(ROOT/'web/index.html')

app.mount('/classic',StaticFiles(directory=ROOT/'classic/frontend/dist',html=True),name='classic')
app.mount('/',StaticFiles(directory=ROOT/'web'),name='web')
