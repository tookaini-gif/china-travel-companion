"""Regression: order handoff, staff reply and next nearby search with a stubbed map.
Run against a local TripStep server; TRIPSTEP_PLAYWRIGHT_PATH may point to Playwright.
"""
import os,sys,json
from urllib.parse import urlparse,parse_qs
sys.path.insert(0,os.getenv('TRIPSTEP_PLAYWRIGHT_PATH',''))
from playwright.sync_api import sync_playwright,expect
base=os.getenv('TRIPSTEP_QA_URL','http://127.0.0.1:8766')
restaurant={'name':'慧缘素食','address':'方浜中路265号','location':'121.490000,31.230000','city':'上海市'}
state={'scenario':'food','city':'上海','budget':80,'allergies':['peanut'],'allergy_known':True,'dietary':['vegetarian'],'diet_known':True,'food_search_offered':True}
seed={'messages':[{'id':'places','role':'assistant','text':'Choose','places':[restaurant]},{'id':'card','role':'assistant','text':'Staff card','card':{'zh':'用油、锅具或操作台会与花生共用吗？','en':'Is equipment shared?'}}], 'state':state,'candidate':{'name':'慧缘素食 · 方浜中路265号'},'menuOffers':[{'name':'清炒白菜','name_en':'stir-fried cabbage','price':18},{'name':'煎蘑菇','name_en':'pan-fried mushrooms','price':30}],'staffDiscussed':True}
with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',headless=True)
    page=browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    queries=[]
    def nearby(route):
        queries.append(parse_qs(urlparse(route.request.url).query))
        route.fulfill(json={'places':[{'name':'Test bubble tea','address':'Test street','city':'上海市','location':'121.491000,31.231000','distance_m':120}]})
    page.route('**/api/chat/nearby?*',nearby)
    page.goto(base,wait_until='networkidle');page.evaluate('(v)=>localStorage.setItem("tripstep-chat-v2-guest", JSON.stringify(v))',seed)
    frame=page.frame_locator('iframe');frame.get_by_role('button',name='Open action workspace').first.click();send=frame.locator('.chat-composer textarea')
    def say(text,expected):
        send.fill(text);send.press('Enter');expect(frame.get_by_text(expected,exact=False).last).to_be_visible(timeout=10000)
    say('不会共有，放心。点餐吧','there would be no shared equipment')
    say('i want to order','Which dish or dishes')
    say('order both of them','TripStep has not placed an order')
    say('next i want to order bubble tea from other shop','Test bubble tea')
    assert queries[-1]['keyword']==['奶茶'] and queries[-1]['location']==[restaurant['location']],queries
    saved=json.loads(page.evaluate('localStorage.getItem("tripstep-chat-v2-guest")'))
    assert saved['state']['budget'] is None and saved['state']['allergies']==['peanut'] and saved['state']['dietary']==['vegetarian']
    assert not errors,errors
    print('PASS: reported typo, ordering handoff, switch to nearby bubble tea, map coordinates, allergy retention and fresh budget')
    browser.close()
