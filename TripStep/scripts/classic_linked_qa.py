import os,sys,json
sys.path.insert(0,os.path.join(os.environ['TEMP'],'tripstep-browser-test'))
from playwright.sync_api import sync_playwright,expect
requests=[];maps=[]
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 page=b.new_page(permissions=['geolocation'],geolocation={'longitude':121.49,'latitude':31.23});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def intent(route):
  data=route.request.post_data_json;requests.append(data)
  step=len(requests)
  result={'status':'success','intent_type':'search' if step==1 else ('food' if step==2 else 'ticket'),'card_content':{'zh':'已准备相关信息','en':'Information ready'},'next_action':{'type':'search_map','query':'素食餐厅','origin':'外滩','city':'上海'} if step==1 else {'type':'show_to_staff','instruction':{'zh':'请给店员看','en':'Show staff'}}}
  route.fulfill(status=200,content_type='text/event-stream',body='data: '+json.dumps({'final':result},ensure_ascii=False)+'\n\ndata: [DONE]\n\n')
 def nearby(route):
  maps.append(route.request.post_data_json)
  route.fulfill(json={'code':200,'data':{'ok':True,'city':'上海','places':[{'name':'测试素食店','name_en':'Test vegetarian','lon':121.49,'lat':31.23,'distance_m':100}]}})
 page.route('**/classic-agent/api/parse_intent/stream',intent);page.route('**/classic-agent/api/nearby',nearby)
 page.route('**/classic-agent/api/translate_names',lambda route:route.fulfill(json={'code':200,'data':{'translations':{}}}))
 page.goto('http://127.0.0.1:8790/classic/?embedded=1',wait_until='networkidle');field=page.locator('#travel-input');field.fill('Find a restaurant near the Bund then order vegetarian food then buy a Shanghai Tower ticket');field.press('Control+Enter')
 expect(page.locator('.nearby-list button').first).to_be_visible(timeout=12000);page.locator('.nearby-list button').first.click()
 btn=page.get_by_role('button',name='Next step (2)');expect(btn).to_be_visible();btn.click()
 expect(page.get_by_role('button',name='Next step (1)')).to_be_visible(timeout=12000)
 assert requests[1]['text']=='order vegetarian food',requests
 assert requests[1]['context']['linked_place']['name']=='测试素食店',requests
 assert 'restaurant near the Bund' in requests[1]['context']['linked_request']
 page.get_by_role('button',name='Next step (1)').click();page.wait_for_timeout(500)
 assert requests[2]['text']=='buy a Shanghai Tower ticket',requests
 assert not errors,errors
 print('PASS: original UI, queued map → food → ticket, selected location and original request in context')
 b.close()

