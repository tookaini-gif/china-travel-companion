import {ref,reactive,computed,watch,onMounted,nextTick} from './vendor/vue.esm-browser.prod.js'

const folder='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
const mic='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>'
const languageVoices={en:'en-US',zh:'zh-CN',es:'es-ES',hi:'hi-IN',ar:'ar-SA',pt:'pt-BR',fr:'fr-FR',ru:'ru-RU',ja:'ja-JP',ko:'ko-KR'}
export default {name:'TravelChat',props:['lang','user','initialText','initialScenario','initialFile'],emits:['auth','advanced','home'],setup(props,{emit}){
 const input=ref(''),messages=ref([]),state=ref({}),task=ref(null),busy=ref(false),error=ref(''),showDetails=ref(false),recording=ref(false),imageBusy=ref(false),pendingLogin=ref(false),autoCreate=ref(true),staffDiscussed=ref(false),lastStaff=ref(''),serverReady=ref(true),menuOffers=ref([]),orderingPending=ref(false),reportedNoShared=ref(false),orderHandoff=ref(null)
 const candidate=reactive({name:'',cost:null,minutes:null,payments:[],known_allergens:[],step_free:null,note:''}),candidateField=ref(''),origin=ref(null),destination=ref(null),pendingMap=ref(''),searchKeyword=ref(''),selectedPlace=ref(null),pendingNearbyKeyword=ref(''),scrollbox=ref(null),fileInput=ref(null),speaking=ref(false)
 let recognition=null,lastUser=props.user?.id||'guest',ignoreAuth=false
 const t=(en,zh)=>props.lang==='zh'?zh:en
 const getKey=()=>`tripstep-chat-v2-${props.user?.id||'guest'}`
 function save(){try{localStorage.setItem(getKey(),JSON.stringify({messages:messages.value.slice(-100),state:state.value,task:task.value,candidate:{...candidate},candidateField:candidateField.value,origin:origin.value,destination:destination.value,pendingMap:pendingMap.value,staffDiscussed:staffDiscussed.value,lastStaff:lastStaff.value,menuOffers:menuOffers.value,orderingPending:orderingPending.value,reportedNoShared:reportedNoShared.value,orderHandoff:orderHandoff.value,selectedPlace:selectedPlace.value,pendingNearbyKeyword:pendingNearbyKeyword.value}))}catch{}}
 function restore(){try{const v=JSON.parse(localStorage.getItem(getKey())||'null');if(v){messages.value=v.messages||[];state.value=v.state||{};task.value=v.task||null;Object.assign(candidate,v.candidate||{});candidateField.value=v.candidateField||'';origin.value=v.origin||null;destination.value=v.destination||null;pendingMap.value=v.pendingMap||'';staffDiscussed.value=!!v.staffDiscussed;lastStaff.value=v.lastStaff||'';menuOffers.value=Array.isArray(v.menuOffers)?v.menuOffers:[];orderingPending.value=!!v.orderingPending;reportedNoShared.value=!!v.reportedNoShared;orderHandoff.value=v.orderHandoff||null;selectedPlace.value=v.selectedPlace||null;pendingNearbyKeyword.value=v.pendingNearbyKeyword||'';if(!selectedPlace.value&&candidate.name){const name=candidate.name.split(' · ')[0],address=candidate.name.split(' · ')[1]||'';const matches=messages.value.flatMap(m=>m.places||[]).filter(p=>p.name===name&&(!address||p.address===address)&&p.location);if(matches.length===1)selectedPlace.value=matches[0]};if(!orderHandoff.value&&!orderingPending.value&&candidate.name&&state.value.scenario==='food'){const recent=messages.value.slice(-10);if(recent.some(m=>m.role==='assistant'&&/^我想点/.test(m.card?.zh||'')))orderHandoff.value={status:'card_ready'}}return true}}catch{}return false}
 function scroll(){nextTick(()=>{if(scrollbox.value)scrollbox.value.scrollTo({top:scrollbox.value.scrollHeight,behavior:'smooth'})})}
 function add(role,text,extra={}){messages.value.push({id:crypto.randomUUID(),role,text,...extra});save();scroll()}
 function reply(en,zh,extra={}){add('assistant',t(en,zh),extra)}
 async function api(path,options={}){const response=await fetch(path,{credentials:'same-origin',...options,headers:{'Content-Type':'application/json',...options.headers}});const data=await response.json();if(!response.ok){if(response.status===405&&path.startsWith('/api/chat/'))throw Error(t('This TripStep server is out of date. Restart TripStep, then refresh this page.','当前 TripStep 后台版本过旧，请重启 TripStep 后刷新页面。'));throw Error(typeof data.detail==='string'?data.detail:JSON.stringify(data.detail))}return data}
 function summary(){const s=state.value,lines=[];if(s.scenario)lines.push(t('Task: ','场景：')+({food:t('Food','点餐'),ticket:t('Tickets','购票'),transport:t('Transport','交通')}[s.scenario]||s.scenario));if(s.city)lines.push(t('City: ','城市：')+s.city);if(s.near)lines.push(t('Near: ','附近：')+s.near);if(s.origin)lines.push(t('From: ','起点：')+s.origin);if(s.destination)lines.push(t('To: ','终点：')+s.destination);if(s.budget!=null)lines.push(t('Total budget: CNY ','总预算：')+s.budget+(props.lang==='zh'?' 元':''));if(s.time_limit!=null)lines.push(t('Time: ','时间：')+s.time_limit+t(' min',' 分钟'));if(s.guests!=null)lines.push(t('Guests: ','人数：')+s.guests);if(s.allergy_known)lines.push(t('Allergies: ','过敏原：')+(s.allergies.length?s.allergies.map(a=>({peanut:t('peanut','花生'),shellfish:t('shellfish','虾贝类'),milk:t('milk','乳制品'),egg:t('egg','鸡蛋'),soy:t('soy','大豆'),gluten:t('gluten','麸质'),sesame:t('sesame','芝麻'),tree_nut:t('tree nuts','坚果')}[a]||a)).join('、'):t('none reported','用户表示没有')));if(s.pork_free_guests)lines.push(t('Guests avoiding pork: ','不吃猪肉人数：')+s.pork_free_guests);if(s.diet_known)lines.push(t('Diet: ','饮食要求：')+(s.dietary.length?s.dietary.map(d=>({vegetarian:t('vegetarian','素食'),vegan:t('vegan','纯素'),no_pork:t('no pork','不吃猪肉'),halal_confirmation:t('halal verification','清真需核实')}[d]||d)).join('、'):t('none reported','用户表示没有')));if(s.payments?.length)lines.push(t('Payment: ','支付方式：')+s.payments.join(' / '));if(s.cash!=null)lines.push(t('Cash: CNY ','现金：')+s.cash+(props.lang==='zh'?' 元':''));if(s.step_free)lines.push(t('Step-free access needed','需要无障碍通行'));if(s.passport!=null)lines.push(t('Passport: ','护照：')+(s.passport?t('on hand','已持有'):t('not on hand','未持有')));return lines}
 async function process(text,existing=null){
  const data=existing||await api('/api/chat/turn',{method:'POST',body:JSON.stringify({text,state:state.value,language:props.lang})});
  if(data.switched){selectedPlace.value=null;pendingNearbyKeyword.value='';const pending=['AWAITING_USER_ACTION','AWAITING_RECONCILIATION'].includes(task.value?.state);task.value=null;Object.assign(candidate,{name:'',cost:null,minutes:null,payments:[],known_allergens:[],step_free:null,note:''});candidateField.value='';origin.value=null;destination.value=null;pendingMap.value='';pendingLogin.value=false;staffDiscussed.value=false;lastStaff.value='';menuOffers.value=[];orderingPending.value=false;reportedNoShared.value=false;orderHandoff.value=null;reply(pending?'I have switched to your new request. The previous payment or action may still need checking; switching does not cancel it.':'I have switched to your new request. The previous task is paused.','已切换到新需求。'+(pending?'之前的操作或扣款可能仍需核实，切换不会取消它。':'之前的任务已暂停。'))}
  state.value=data.state;add('assistant',props.lang==='zh'?data.message_zh:data.message_en,{summary:summary(),sourceUrl:data.source_url,sourceChecked:data.source_checked})
  if(data.mode==='food_search')await mapSearch(state.value.near?'food_origin':'candidate',state.value.near|| (state.value.dietary?.includes('vegetarian')?'素食餐厅':'餐厅'))
  if(data.ready){if(state.value.scenario==='transport'){await mapSearch('origin',state.value.origin)}else if(!task.value&&autoCreate.value){if(props.user)await createTask();else{pendingLogin.value=true;reply('Sign in to save this task and continue. Your conversation will remain here.','登录后可以保存任务并继续，当前对话会保留。',{action:'login'})}}}
 }
 async function createTask(){
  const s=state.value;if(!props.user){pendingLogin.value=true;emit('auth');return}
  const profile={language:props.lang,city:s.city||'',budget:s.budget,time_limit:s.time_limit,guests:s.guests,allergies:s.allergies,dietary:s.dietary,payments:s.payments,cash:s.cash??0,passport:s.passport??false,step_free:!!s.step_free}
  const saved=await api('/api/live/tasks',{method:'POST',body:JSON.stringify({text:s.request,profile,scenario:s.scenario,use_llm:false,conversation_confirmed:true})});task.value=saved;save()
  if(saved.state==='NEEDS_INFO'){reply('I need to clarify the request before making a plan.','需求还有不明确的地方，请先澄清。');return}
  if(candidate.name){reply('Task saved. I have noted “'+candidate.name+'”.','任务已保存，已记下“'+candidate.name+'”。');candidateField.value='cost';await candidateQuestion()}
  else{reply('Task saved. Tell me the real restaurant, dish, venue or ticket option you want to check. You can also search AMap.','任务已保存。请告诉我你想核对的真实商家、菜品、场馆或票务方案，也可以搜索高德地图。',{action:'search_candidate'});candidateField.value='name'}
  save()
 }
 async function mapSearch(kind,keyword){
  if(!keyword){reply('What place should I search for?','想搜索哪个地点？');return}
  const city=state.value.city;if(!city){reply('Which city should I search in?','请先告诉我搜索城市。');return}
  pendingMap.value=kind;searchKeyword.value=keyword;reply('Searching AMap for “'+keyword+'”…','正在高德地图搜索“'+keyword+'”……')
  try{const data=await api('/api/chat/places?'+new URLSearchParams({keyword,city}));let places=(data.places||[]).filter(p=>p.location);if(kind==='food_origin'){const exact=places.filter(p=>p.name===keyword||p.name===city+keyword);if(exact.length)places=exact}places=places.slice(0,5);if(!places.length){reply('No matching locations were returned. Please try a more specific name.','没有查到匹配地点，请换一个更具体的名称。');return}reply('Please choose the correct location.','请选择正确的地点。',{places,placeKind:kind})}catch(e){reply('Map search is unavailable: '+e.message,'地图搜索暂时不可用：'+e.message)}
 }
 async function choosePlace(kind,place){
  add('user',place.name+(typeof place.address==='string'&&place.address?' · '+place.address:''))
  if(kind==='food_origin'){await nearbyFood(place)}
  else if(kind==='nearby_origin'){await nearbyByKeyword(place,pendingNearbyKeyword.value||'奶茶')}
  else if(kind==='origin'){origin.value=place;await mapSearch('destination',state.value.destination)}
  else if(kind==='destination'){destination.value=place;reply('Choose a travel mode to look up routes.','请选择出行方式，我来查询路线。',{action:'route_modes'})}
  else{selectedPlace.value=place;candidate.name=place.name+(typeof place.address==='string'&&place.address?' · '+place.address:'');staffDiscussed.value=false;lastStaff.value='';menuOffers.value=[];orderingPending.value=false;reportedNoShared.value=false;orderHandoff.value=null;candidateField.value='';if(state.value.extra_allergy){reply('I could not identify the allergen. Please name it before using a food communication card, and ask staff for help.','我没有识别出具体过敏原，请先说明过敏食物并向工作人员求助，再使用餐饮沟通卡。');return}reply('Selected: '+candidate.name+'. The map has not verified price, menu, opening hours or dietary safety. Show this card to staff; I cannot contact them directly.','已选：'+candidate.name+'。地图没有核实价格、菜单、营业时间或饮食要求。请向店员出示这张卡；我不能直接联系店员。',{card:foodCard()})}
  save()
 }
 function foodCard(){
  const s=state.value,az=(s.allergies||[]).map(a=>({peanut:'花生',shellfish:'虾贝类',milk:'乳制品',egg:'鸡蛋',soy:'大豆',gluten:'小麦和麸质',sesame:'芝麻',tree_nut:'坚果',fish:'鱼',seafood:'海鲜'}[a]||a)).join('、'),ae=(s.allergies||[]).join(', ')
  let zh='您好，请问您这里的菜单和价格是多少？',en='Hello, could you show me the menu and prices? '
  if(s.guests){zh+='我们共'+s.guests+'人。';en+='There are '+s.guests+' of us. '}
  if(s.budget!=null){zh+='总预算'+s.budget+'元。';en+='Our total budget is CNY '+s.budget+'. '}
  if(s.time_limit!=null){zh+='我们有'+s.time_limit+'分钟，请问来得及吗？';en+='We have '+s.time_limit+' minutes; is that enough time? '}
  if(s.dietary?.includes('no_pork')){zh+=(s.pork_free_guests?'其中'+s.pork_free_guests+'人':'有客人')+'不吃猪肉，请推荐不含猪肉的菜，并确认汤底和酱料不含猪肉。';en+=(s.pork_free_guests?s.pork_free_guests+' of us':'Some of us')+' do not eat pork. Please recommend dishes without pork, including in sauces and broth. '}
  if(s.dietary?.includes('vegetarian')||s.dietary?.includes('vegan')){zh+='请推荐符合素食要求的菜，并确认配料和酱料。';en+='Please recommend vegetarian dishes and check the ingredients and sauces. '}
  if(ae){zh+='我对'+az+'过敏，请核实所有食材及共用设备的交叉接触；不确定时请不要制作。';en+='I have allergies ('+ae+'). Please check all ingredients and cross-contact from shared equipment; if unsure, please do not prepare it.'}
  return {zh,en}
 }
 async function nearbyFood(place){
  const keyword=state.value.dietary?.includes('vegetarian')?'素食餐厅':'餐厅'
  reply('Searching within 3 km of '+place.name+'. Distances are straight-line estimates.','正在搜索'+place.name+' 3 公里内的餐厅，距离为直线估计。')
  try{const data=await api('/api/chat/nearby?'+new URLSearchParams({keyword,location:place.location}));const places=(data.places||[]).filter(p=>p.location).slice(0,5);if(!places.length){reply('No matching places were returned within 3 km. Try another area; I will not silently widen your location requirement.','3 公里内没有查到匹配地点。可以换一个地点，我不会擅自扩大范围。');return}reply('Choose a place. Menu, price, hours and allergy safety are not verified.','请选择地点。菜单、价格、营业时间和过敏安全尚未核实。',{places,placeKind:'candidate'})}catch(e){reply('Nearby search is unavailable: '+e.message,'附近搜索暂时不可用：'+e.message)}
 }
 async function nearbyByKeyword(place,keyword){
  reply('Searching AMap within 3 km of '+place.name+' for '+keyword+'. Distances are straight-line estimates.','正在高德地图搜索 '+place.name+' 3 公里内的'+keyword+'，距离为直线估计。')
  try{const data=await api('/api/chat/nearby?'+new URLSearchParams({keyword,location:place.location}));const places=(data.places||[]).filter(p=>p.location).slice(0,5);if(!places.length){reply('No matching places were returned within 3 km. Try another location or search term.','3 公里内没有查到匹配地点，可以换个地点或搜索词。');return}reply('Choose a place. Prices, opening hours, ingredients and allergy safety are not verified.','请选择地点。价格、营业时间、配料和过敏安全尚未核实。',{places,placeKind:'candidate'})}catch(e){reply('Nearby search is unavailable: '+e.message,'附近搜索暂时不可用：'+e.message)}
 }
 async function handleNearbyRequest(text){
  const categories=[[/\b(?:bubble tea|boba|milk tea)\b|奶茶|珍珠奶茶/i,'奶茶'],[/\bcoffee(?: shop)?\b|咖啡(?:店)?/i,'咖啡'],[/\bpharmac(?:y|ies)\b|药店/i,'药店']]
  const match=categories.find(([re])=>re.test(text));if(!match)return false
  if(!/(?:\b(?:find|search|look|near|nearby|next|another|other|order|want|where|shop|place|cafe)\b|找|附近|旁边|周边|下一|另外|其他|想喝|想买|哪里)/i.test(text))return false
  const relative=/(?:this|that|previous|last|the vegetarian|刚才|之前|这家|那家|附近|旁边|周边)/i.test(text)
  const explicitOther=/(?:near|附近|在).{0,25}(?:bund|外滩|people.s square|人民广场)/i.test(text)&&!relative
  const from=!explicitOther?selectedPlace.value:null,priorName=candidate.name.split(' · ')[0]
  const pending=['AWAITING_USER_ACTION','AWAITING_RECONCILIATION'].includes(task.value?.state)
  if(pending)reply('The earlier action or payment may still need checking; starting a search does not cancel it.','此前的操作或扣款可能仍需核实；开始搜索不会取消它。')
  else task.value=null
  orderingPending.value=false;orderHandoff.value=null;menuOffers.value=[];staffDiscussed.value=false;lastStaff.value='';reportedNoShared.value=false;candidateField.value='';pendingNearbyKeyword.value=match[1]
  state.value={...state.value,budget:null,time_limit:null,request:text}
  if(from){await nearbyByKeyword(from,match[1]);return true}
  const originName=explicitOther?(/bund|外滩/i.test(text)?'外滩':'人民广场'):priorName
  if(originName&&state.value.city){reply('Please select the matching starting location on the map.','请选择地图中对应的起点。');await mapSearch('nearby_origin',originName);return true}
  reply('Which location should I search near?','你想搜索哪个地点附近？');return true
 }
 async function modelAnswer(text,staff,fallback){
  const history=messages.value.filter(m=>(m.role==='user'||m.role==='assistant')&&typeof m.text==='string').slice(-8).map(m=>({role:m.role,text:m.text.slice(0,1200)}))
  let result
  try{result=await api('/api/chat/assist',{method:'POST',body:JSON.stringify({text,state:state.value,place:candidate.name,last_staff:staff||'',history})})}catch{result={available:false,reason:'model_unavailable'}}
  if(result.available){
   let en=result.answer_en,zh=result.answer_zh
   if(fallback){en+='\n\n'+fallback.message_en;zh+='\n\n'+fallback.message_zh}
   else if(state.value.dietary?.includes('no_pork')){en+='\n\nFor anyone avoiding pork, check dishes, sauces and broth with staff.';zh+='\n\n请为不吃猪肉的客人向店员核实菜品、酱料和汤底。'}
   if(!fallback&&(state.value.allergies?.length||state.value.extra_allergy)){en+=' Check all ingredients and shared equipment with staff; if uncertain, choose another option.';zh+=' 请向店员核实所有食材和共用设备；不能确认时请选择其他方案。'}
   reply(en,zh,{card:fallback?.card,summary:summary(),aiSource:'model'});return true
  }
  if(fallback){reply(fallback.message_en,fallback.message_zh,{card:fallback.card,summary:summary(),aiSource:result.reason==='rate_limited'?'rate_limited':'fallback'});return true}
  reply('The language model is unavailable right now. I can still use the local rules; please paste the staff reply again or try later.','大模型当前不可用。我仍可使用本地规则；请重新粘贴店员回复，或稍后再试。',{aiSource:result.reason==='rate_limited'?'rate_limited':'fallback'});return true
 }
 async function recoverMenuOffers(){
  if(menuOffers.value.length)return
  const recent=[...messages.value].reverse().filter(m=>m.role==='user'&&/[\u4e00-\u9fff]/.test(m.text)&&/\d/.test(m.text)&&/(?:元|块|份)/.test(m.text)).slice(0,5)
  for(const m of recent){try{const result=await api('/api/chat/merchant-reply',{method:'POST',body:JSON.stringify({text:m.text,state:state.value,place:candidate.name})});if(result.items?.length){menuOffers.value=result.items;return}}catch{}}
 }
 async function handleOrder(text){
  if(!candidate.name||state.value.scenario!=='food')return false
  const clean=text.trim(),wantsOrder=/(?:\bi\s*(?:want|would like|wanna|wish)\s*(?:to\s*)?order\b|\b(?:place|make)\s+(?:an?\s+)?order\b|我想点(?:菜|餐|单)?|我要点(?:菜|餐|单)?|帮我点(?:菜|餐|单)?)/i.test(clean)
  const selection=(orderingPending.value||wantsOrder)&&/(?:\bboth\b|\bone each\b|\ball of them\b|两(?:个|道|样)都|都要|各一份)/i.test(clean)
  if(!wantsOrder&&!selection)return false
  await recoverMenuOffers()
  if(selection&&menuOffers.value.length===2){
   const items=menuOffers.value.slice(0,2),oneEach=/\bone each\b|各一份/i.test(clean)
   const zhNames=items.map(x=>x.name).join('和'),enNames=items.map(x=>x.name_en||x.name).join(' and ')
   const zh='我想点'+zhNames+(oneEach?'，各一份':'')+'。谢谢。',en='I would like '+enNames+(oneEach?', one portion of each':'')+'. Thank you.'
   let info='You can show staff this request; TripStep has not placed an order.'
   let infoZh='可以向店员出示这段话；TripStep 尚未下单。'
   if(oneEach){const total=items.reduce((sum,x)=>sum+Number(x.price),0);info+=' The reported subtotal for one of each is CNY '+total+' before extra charges.';infoZh+=' 按转述价格各一份小计 '+total+' 元，其他费用未知。';if(state.value.budget!=null&&total>state.value.budget){info+=' This exceeds your budget.';infoZh+=' 该小计超过你的预算。'}}
   orderingPending.value=false;orderHandoff.value={status:'card_ready',items:items.map(x=>x.name),oneEach};reply(info,infoZh,{card:{zh,en}});save();return true
  }
  orderingPending.value=true
  const list=menuOffers.value.map(x=>(x.name_en||x.name)+' (CNY '+x.price+')').join(' and '),listZh=menuOffers.value.map(x=>x.name+'（'+x.price+'元）').join('、')
  reply(list?'The reported options were '+list+'. Which dish or dishes would you like, and how many? I have not placed an order.':'What would you like to order, and how many? I have not placed an order.',listZh?'店员转述的菜品有'+listZh+'。你想点哪几道、各几份？我还没有下单。':'你想点什么、点几份？我还没有下单。');save();return true
 }
 function handleOrderFollowup(text){
  if(!orderHandoff.value||state.value.scenario!=='food')return false
  const clean=text.trim(),amount=clean.match(/^(?:(?:总价|一共|总共|合计|total(?: is)?)[：: ]*)?(?:¥|￥|CNY|RMB)?\s*(\d+(?:\.\d+)?)\s*(?:元|块|cny|rmb|yuan)[。.!！ ]*$/i)
  if(amount){const total=Number(amount[1]);orderHandoff.value.reportedTotal=total;let en='Noted: the reported total is CNY '+total+'.',zh='已记下：你转述的总价是 '+total+' 元。';if(state.value.budget!=null){const over=total>Number(state.value.budget);en+=over?' This exceeds your CNY '+state.value.budget+' budget.':' This is within your CNY '+state.value.budget+' budget.';zh+=over?' 超过你的 '+state.value.budget+' 元预算。':' 在你的 '+state.value.budget+' 元预算内。'}reply(en,zh);return true}
  if(/^(?:已点餐|已点单|我点好了|点好了|已经点了|i(?: have|'ve)? ordered|order placed)[.!。！ ]*$/i.test(clean)){orderHandoff.value.status='user_reported_ordered';reply('Noted: you reported that the order was placed.','已记下：你表示已经点餐。');return true}
  return false
 }
 async function interpretStaff(text){
  if(state.value.scenario!=='food'||(!candidate.name&&!state.value.food_search_offered))return false
  if(/(?:help|please|can you|could you).{0,35}(?:ask|tell|talk|speak|communicat).{0,35}(?:waiter|waitress|staff|restaurant|server)|(?:ask|tell).{0,20}(?:waiter|waitress|staff)|(?:帮我|请帮|麻烦).{0,15}(?:问|沟通|联系).{0,15}(?:店员|服务员|商家)/i.test(text)){reply('I cannot contact the restaurant myself, but you can show the staff this message.','我不能直接联系餐厅，你可以向店员出示这段话。',{card:foodCard()});return true}
  if(!candidate.name){if(/(?:预算|budget).{0,12}(?:改|调整|change|update|\d)|(?:改|调整|change|update).{0,12}(?:预算|budget|时间|time)|^(?:no pork|pork cannot eat|不吃猪肉|不能吃猪肉)[.!。！ ]*$/i.test(text.trim()))return false;return await modelAnswer(text,'',null)}
  if(staffDiscussed.value&&/^(yes|yes please|confirm|好|好的|要|点|确认)[.!。！ ]*$/i.test(text.trim())){reply('I cannot place the order. Please first confirm the ingredients, vegetarian requirements and any allergy cross-contact with staff; then order directly if you decide to proceed.','我无法代为下单。请先向工作人员确认食材、素食要求及过敏交叉接触；确认后如果你决定点餐，请直接告诉店员。');return true}
  const recall=/\b(?:what|repeat|translate|explain)\b.*\b(?:restaurant|staff|waiter|they|said|say)\b|^(?:just\s+)?(?:translate(?:\s+(?:that|this|it))?|translation)[.!? ]*$|what does (?:it|that|this) mean|(?:店员|服务员|商家).{0,8}(?:说了什么|说什么|刚才说)|翻译.*(?:回复|店员)|^(?:翻译|帮我翻译)[。！？! ]*$/i.test(text.trim())
  if(recall&&!lastStaff.value){const earlier=[...messages.value].reverse().find(m=>m.role==='user'&&m.text!==text&&/[\u4e00-\u9fff]/.test(m.text)&&/\d/.test(m.text)&&/(?:元|块|份|价格)/.test(m.text));if(earlier)lastStaff.value=earlier.text}
  if(recall&&!lastStaff.value){reply('I do not have a restaurant reply to recall yet. Please paste what they said.','我还没有可回顾的店员回复，请粘贴店员说的话。');return true}
  const userRestriction=/^(?:pork\s+(?:cannot|can.t|can not)\s+eat|(?:i|we)\s+(?:cannot|can.t|don.t|do not)\s+eat\s+pork|no pork|不吃猪肉|不能吃猪肉)[.!。！ ]*$/i.test(text.trim())
  if(userRestriction||/(?:预算|budget).{0,12}(?:改|调整|change|update|\d)|(?:改|调整|change|update).{0,12}(?:预算|budget|时间|time)/i.test(text))return false
  const recentCard=[...messages.value].reverse().find(m=>m.role==='assistant'&&m.card)?.card;const reportedText=recentCard&&/(?:共用|shared)/i.test(recentCard.zh||'')?text.replace(/不会共有/g,'不会共用'):text;const result=await api('/api/chat/merchant-reply',{method:'POST',body:JSON.stringify({text:recall?lastStaff.value:reportedText,state:state.value,place:candidate.name})})
  if(!result.recognized)return await modelAnswer(text,lastStaff.value,null)
  if(!recall)lastStaff.value=text
  staffDiscussed.value=true
  if(result.price!=null)candidate.cost=result.price
  if(result.items?.length)menuOffers.value=result.items
  if(result.cross_contact==='reported_not_shared')reportedNoShared.value=true
  if(result.items?.length||result.cross_contact==='reported_not_shared')reply(result.message_en,result.message_zh,{card:result.card,summary:summary()})
  else await modelAnswer(text,lastStaff.value,result)
  save();return true
 }
 async function route(mode){
  if(!origin.value||!destination.value)return;busy.value=true
  try{const data=await api('/api/chat/routes',{method:'POST',body:JSON.stringify({origin:origin.value.location,destination:destination.value.location,city:state.value.city,mode})});if(!data.routes?.length){reply('No routes were returned. Try another mode or confirm the locations.','没有查到路线，请尝试其他方式或检查起终点。');return}const checked=data.routes.map(r=>({...r,violations:[...(state.value.time_limit!=null&&r.duration_min!=null&&r.duration_min>state.value.time_limit?[t('Exceeds your time limit','超过你的时间限制')]:[]),...(state.value.budget!=null&&r.cost_cny!=null&&r.cost_cny>state.value.budget?[t('Exceeds your budget','超过你的预算')]:[])],unknown:[...(state.value.time_limit!=null&&r.duration_min==null?[t('Time unknown','耗时未知')]:[]),...(state.value.budget!=null&&r.cost_cny==null?[t('Fare unknown','票价未知')]:[]),...(state.value.step_free?[t('Step-free access not verified','无障碍尚未核实')]:[])]}));reply('AMap returned these route estimates. Please check operating hours, access and actual fare before departure.','高德地图返回了以下路线估计。出发前请核实运营时间、无障碍设施与实际票价。',{routes:checked,routeMode:mode})}catch(e){reply('Route lookup failed: '+e.message,'路线查询失败：'+e.message)}finally{busy.value=false;save()}
 }
 function candidateQuestion(){const s=state.value;if(!candidate.name){candidateField.value='name';reply('What is the restaurant, dish, venue or service name?','商家、菜品、场馆或服务的名称是什么？');return}if(candidate.cost===null){candidateField.value='cost';reply('What is the confirmed price per person in CNY?','每人的实际价格是多少元？');return}if(candidate.minutes===null){candidateField.value='minutes';reply('How many minutes will it take, according to the provider?','商家或服务方说需要多少分钟？');return}if(!candidate.payments.length){candidateField.value='payments';reply('Which of your payment methods does this provider actually accept?','这家商户实际接受你哪几种支付方式？');return}candidateField.value='';return submitCandidate()}
 function readNumber(text){const match=text.match(/\d+(?:\.\d+)?/);return match?Number(match[0]):null}
 function recordCandidateFacts(text){
  const low=text.toLowerCase();const amount=low.match(/(?:价格|价钱|售价|费用|price|cost)\s*(?:是|为|:|：|\s)*[¥￥]?\s*(\d+(?:\.\d+)?)|[¥￥]\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:元|块|cny\b|yuan\b)/i)
  const minutes=low.match(/(\d+)\s*(?:分钟|分(?:钟)?内|minutes?\b|mins?\b)/i)
  if(amount){const n=Number(amount[1]||amount[2]||amount[3]);if(n>0&&n<=100000)candidate.cost=n}
  if(minutes){const n=Number(minutes[1]);if(n>0&&n<=1440)candidate.minutes=n}
  const map={alipay:['支付宝','alipay'],wechat:['微信','wechat'],card:['银行卡','信用卡','card'],cash:['现金','cash']}
  const methods=Object.entries(map).filter(([id,words])=>words.some(w=>low.includes(w))&&!words.some(w=>new RegExp('(?:不支持|没有|不收|no |not accept(?:ed)? )\\s*'+w,'i').test(low))).map(([id])=>id)
  if(methods.length)candidate.payments=Array.from(new Set([...candidate.payments,...methods]))
 }
 async function candidateReply(text){
  const low=text.toLowerCase().trim(),num=readNumber(low)
  if(candidateField.value==='name'){
   const named=text.match(/^(?:商家(?:是|叫)?|店名(?:是|叫)?|菜名(?:是|叫)?|我选|我要|选择)?\s*(.+?)(?=\s*[，,;；]\s*(?:价格|价钱|售价|费用|\d|支付宝|微信|现金)|\s+(?:price|cost)\b|\s*\d+(?:\.\d+)?\s*(?:元|块))/i)
   candidate.name=(named?.[1]||text).trim().replace(/[，,;；:：]+$/,'').slice(0,150)
   recordCandidateFacts(text)
  }
  else if(candidateField.value==='cost'){if(!num||num>100000){reply('Please provide a positive CNY price.','请提供大于零的人民币价格。');return}candidate.cost=num}
  else if(candidateField.value==='minutes'){if(!num||!Number.isInteger(num)||num>1440){reply('Please provide a whole number of minutes.','请输入有效的分钟数。');return}candidate.minutes=num}
  else if(candidateField.value==='payments'){
   const map={alipay:['支付宝','alipay'],wechat:['微信','wechat'],card:['银行卡','信用卡','card'],cash:['现金','cash']};candidate.payments=Object.entries(map).filter(([id,words])=>words.some(w=>low.includes(w))&&!['没有'+words[0],'不支持'+words[0],'no '+id].some(w=>low.includes(w))).map(([id])=>id)
   if(!candidate.payments.length){reply('Which payment methods does the provider accept?','商家接受哪些支付方式？');return}
  }
  if(candidateField.value==='cost'||candidateField.value==='minutes')recordCandidateFacts(text)
  save();await candidateQuestion()
 }
 async function taskEvent(action,extra={}){if(!task.value)return;try{const data=await api('/api/live/tasks/'+task.value.id+'/events',{method:'POST',body:JSON.stringify({action,version:task.value.version,...extra})});task.value=data;save();return data}catch(e){reply('Could not update the task: '+e.message,'任务更新失败：'+e.message);return null}}
 async function submitCandidate(){
  const result=await taskEvent('candidate',{candidate:{...candidate}});if(!result)return
  if(!result.assessment.eligible){reply('This option does not meet your constraints: '+result.assessment.reasons.join('; '),'这个方案不符合你的条件：'+result.assessment.reasons.join('；')+'。请给我另一个方案。');Object.assign(candidate,{name:'',cost:null,minutes:null,payments:[],known_allergens:[],step_free:null,note:''});candidateField.value='name';save();return}
  reply('The entered price, time and payment pass the filter. These details are user-supplied, not independently verified.','填写的价格、时间和支付方式通过了筛选。信息由你提供，尚未得到平台独立验证。',{card:result.card})
  if(state.value.scenario==='food')reply('Please show the card to staff and check ingredients, cross-contact, price and payment. Tell me what staff actually confirmed.','请向工作人员核实配料、交叉接触、价格与支付方式，并告诉我对方的实际回复。');else reply('Please check the price, timing, payment and any ID requirements with the provider. Tell me what they actually confirmed.','请向服务方核实价格、时间、支付方式和证件要求，并告诉我对方的实际回复。')
 }
 async function onTaskText(text){
  const current=task.value?.state,low=text.toLowerCase()
  if(/(?:更改|修改|改成|改为|调整|更正|change|update|correct).{0,18}(?:预算|时间|人数|过敏|饮食|支付|budget|time|allerg|diet|payment)|(?:预算|时间|人数|过敏|饮食|支付|budget|time|allerg|diet|payment).{0,12}(?:改成|改为|调整|更改|change|update|correct)/i.test(text)){
   if(['AWAITING_USER_ACTION','AWAITING_RECONCILIATION'].includes(current)){reply('Please resolve the pending action and payment status before changing the plan.','请先处理当前操作并核对扣款状态，再修改方案。');return}
   task.value=null;Object.assign(candidate,{name:'',cost:null,minutes:null,payments:[],known_allergens:[],step_free:null,note:''});candidateField.value='';reply('I will keep the other conditions and apply your correction to a new plan.','我会保留其他条件，用你的更正重新规划。');await process(text);return
  }
  if(current==='NEEDS_CANDIDATE'||current==='BLOCKED')return candidateReply(text)
  if(current==='NEEDS_VERIFICATION'){
   if(/不确定|不清楚|不保证|未确认|没有确认|没确认|无法确认|不能确认|可能|也许|unsure|uncertain|unknown|not sure|cannot confirm|can.t confirm|maybe|not confirmed/i.test(text)||!/(商家|店员|工作人员|店家|staff|merchant|restaurant).{0,12}(确认|说|答复|回复|confirmed|said|verified)|(?:staff|merchant).*(confirmed|said|verified)/i.test(text)){reply('Please record what the staff actually confirmed. If they are unsure, do not treat the option as safe.','请记录工作人员实际确认的内容。如果对方不确定，请不要把方案当作安全。');return}
   const gaps=[];if(!/(?:价格|总价|价钱|收费|票价|\d+\s*(?:元|块|cny|yuan)|price|cost|fare)/i.test(text))gaps.push(t('price','价格'));if(!/(?:时间|耗时|多久|\d+\s*(?:分钟|分|小时|minutes?|mins?)|duration|time)/i.test(text))gaps.push(t('time','时间'));if(!/(?:支付|付款|支付宝|微信|现金|银行卡|payment|alipay|wechat|cash|card)/i.test(text))gaps.push(t('payment','支付方式'))
   if(task.value.profile.allergies.length&&task.value.intent.scenario==='food'){if(!/(?:配料|食材|原料|成分|花生|大豆|鸡蛋|乳|虾|贝|芝麻|坚果|小麦|麸质|ingredient|allergen|peanut|shellfish|milk|egg|soy|gluten|sesame|nut)/i.test(text))gaps.push(t('ingredients','配料'));if(!/(?:交叉|共用|锅具|厨具|设备|cross.contact|shared|equipment)/i.test(text))gaps.push(t('cross-contact','交叉接触'))}
   if(task.value.intent.scenario==='ticket'&&!/(?:护照|证件|预约|passport|identification|reservation)/i.test(text))gaps.push(t('ID and reservation','证件与预约'))
   if(task.value.profile.step_free&&!/(?:无障碍|电梯|轮椅|step.free|accessible|wheelchair|lift)/i.test(text))gaps.push(t('step-free access','无障碍通行'))
   if(gaps.length){reply('Please ask staff about these items too: '+gaps.join(', ')+'. Record their complete reply before continuing.','还需要向工作人员确认：'+gaps.join('、')+'。请记录完整回复后再继续。');return}
   if(await taskEvent('verified',{evidence:text}))reply('I saved your account of the reply. If you want to proceed with the provider, reply “confirm”.','已记录你转述的回复。如果你决定在实际商家或官方渠道继续，请回复“确认”。')
  }else if(current==='READY'){
   if(!/^(确认|继续|好的确认|confirm|yes\b)/i.test(text.trim())){reply('Please reply “confirm” when you decide to proceed, or ask staff to clarify further.','决定继续时请回复“确认”，也可以先向工作人员进一步核实。');return}
   if(await taskEvent('confirm',{evidence:text}))reply('Please complete the action yourself with the provider. Afterwards, tell me what happened. TripStep has not placed an order or charged you.','请在实际商家或官方渠道自行操作，然后告诉我结果。TripStep 没有代为下单或扣款。')
  }else if(current==='AWAITING_USER_ACTION'){
   if(/支付失败|付款失败|付不了|扣款失败|payment (?:failed|declined)|card (?:failed|declined)/i.test(low)){
    const methods=task.value.assessment.available_payments,mentioned=methods.filter(p=>({alipay:/支付宝|alipay/i, card:/银行卡|信用卡|card/i,wechat:/微信|wechat/i,cash:/现金|cash/i}[p]).test(text));if(mentioned.length!==1){reply('Which payment method failed? Please name it.','是哪种支付方式失败了？请告诉我具体方式。');return}
    if(await taskEvent('payment_failed',{payment:mentioned[0],evidence:text}))reply('Please check your payment record and ask the provider. Do not retry while the debit status is unknown. Tell me only after you have confirmed “no debit” or “refunded”.','请核对支付账单并询问商家。扣款状态不明时先不要再次付款；确认后告诉我“已确认未扣款”或“已确认退款”。')
   }else if(/已完成|已经完成|我完成了|已经买到|已经买了|已经付款|completed|finished|success/i.test(low)){
    if(await taskEvent('result',{outcome:'success',evidence:text}))reply('I recorded your reported result. It is not a provider-verified receipt.','已记录你的完成反馈；这不是服务商验证的回执。')
   }else reply('Tell me the actual result, or say which payment method failed.','请告诉我实际结果，或者说明哪种支付方式失败。')
  }else if(current==='AWAITING_RECONCILIATION'){
   const noDebit=/(?:已确认|确认|checked|confirmed).{0,10}(?:未扣款|没有扣款|没有扣钱|no debit|not charged)/i.test(low),refunded=/(?:已确认|确认|checked|confirmed).{0,10}(?:退款|已退|refunded)/i.test(low)
   if(!noDebit&&!refunded){reply('The debit is still unresolved. Check your account and the provider before trying another payment.','目前仍未确认扣款状态。请先查账并联系商家，再尝试其他支付方式。');return}
   const result=await taskEvent('reconcile',{charge_status:noDebit?'not_charged':'refunded',evidence:text});if(result?.state==='NEEDS_VERIFICATION'){reply('I checked the remaining payment methods against your original constraints. Please re-confirm the revised option with staff.','我已按原有条件检查剩余支付方式，请与商家重新核实调整后的方案。',{card:result.card})}else if(result){candidate.name='';candidateField.value='name';reply('No current payment option meets the constraints. Please provide another actual option or change your conditions explicitly.','当前没有满足条件的支付方式，请提供其他实际方案，或明确修改你的条件。')}
  }else if(current==='USER_REPORTED_COMPLETE')reply('This task is closed. Start a new conversation for another request.','这个任务已结束。可以开启新对话处理其他需求。')
 }
 async function send(value){const text=(value??input.value).trim();if(!text||busy.value)return;if(!serverReady.value){reply('This TripStep backend needs restarting. Double-click the TripStep launcher to open the current version; your conversation is saved.','当前 TripStep 后台需要重启。请双击 TripStep 启动文件打开新版；对话已保存。');return;}input.value='';add('user',text);busy.value=true;error.value='';try{if(await handleNearbyRequest(text))return;if(handleOrderFollowup(text))return;if(await handleOrder(text))return;const analysis=await api('/api/chat/turn',{method:'POST',body:JSON.stringify({text,state:state.value,language:props.lang})});if(analysis.switched)await process(text,analysis);else if(await interpretStaff(text)){}else if(task.value)await onTaskText(text);else await process(text,analysis)}catch(e){reply('Something went wrong: '+e.message,'处理时遇到问题：'+e.message)}finally{busy.value=false;save();scroll()}}
 function reset(){selectedPlace.value=null;pendingNearbyKeyword.value='';messages.value=[];state.value={};task.value=null;Object.assign(candidate,{name:'',cost:null,minutes:null,payments:[],known_allergens:[],step_free:null,note:''});candidateField.value='';origin.value=null;destination.value=null;pendingMap.value='';pendingLogin.value=false;staffDiscussed.value=false;lastStaff.value='';menuOffers.value=[];orderingPending.value=false;reportedNoShared.value=false;orderHandoff.value=null;reply('Hi! Tell me what you need in China. Include any budget, time or dietary requirements you already know.','你好！告诉我你在中国想做什么。预算、时间或饮食要求也可以一起说。');save()}
 async function upload(e){const file=e.target.files?.[0];if(!file)return;if(file.size>6000000||!['image/jpeg','image/png','image/webp'].includes(file.type)){reply('Choose a JPEG, PNG or WebP under 6 MB.','请选择 6 MB 以内的 JPEG、PNG 或 WebP 菜单图片。');return}imageBusy.value=true;add('user',t('Uploaded menu image: ','上传了菜单图片：')+file.name);try{let image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});const data=await api('/api/menu/read',{method:'POST',body:JSON.stringify({image})});if(!data.items?.length)reply('I could not read any menu items. You can type an item name instead.','没有识别到菜单菜品，可以直接输入菜名。');else reply('Please verify the names and prices with staff, then select an item.','请向商家核对菜名和价格，然后选择菜品。',{menu:data.items})}catch(e){reply('Menu recognition failed: '+e.message,'菜单识别失败：'+e.message)}finally{imageBusy.value=false;e.target.value='';save()}}
 async function chooseMenu(item){add('user',item.zh);candidate.name=item.zh;candidateField.value='cost';if(!task.value){reply('I noted this dish. First, tell me the rest of your request and constraints.','记下这道菜了。请先告诉我你的需求和相关限制。');return}reply('Please tell me the confirmed price per person in CNY.','请告诉我向商家确认后的每人价格（人民币）。');save()}
 function voice(){const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Recognition){reply('Voice input is not available in this browser.','当前浏览器不支持语音输入，请直接打字。');return}if(recording.value){recognition?.stop();return}recognition=new Recognition();recognition.lang=languageVoices[props.lang]||'en-US';recognition.onstart=()=>recording.value=true;recognition.onend=()=>recording.value=false;recognition.onerror=()=>{recording.value=false;reply('Voice recognition failed. Please type instead.','语音识别失败，可以直接打字。')};recognition.onresult=e=>{input.value=e.results[0][0].transcript;reply('Please check the transcript, then send it.','请检查语音转写，确认后发送。')};recognition.start()}
 function speak(text,lang){if(!('speechSynthesis'in window))return;window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang=lang;window.speechSynthesis.speak(utterance)}
 async function copy(card){try{await navigator.clipboard.writeText(card.zh+'\n\n'+card.en);reply('Card copied.','沟通卡已复制。')}catch{reply('Please select the text and copy it.','请手动选择并复制文字。')}}
 watch(()=>props.user?.id,async(newId)=>{if(newId===lastUser)return;if(!newId){lastUser='guest';messages.value=[];state.value={};task.value=null;reset();return}lastUser=newId;if(pendingLogin.value){pendingLogin.value=false;busy.value=true;try{await createTask()}catch(e){reply('Could not save the task: '+e.message,'保存任务失败：'+e.message)}finally{busy.value=false;save()}}else if(!messages.value.length)restore()})
 onMounted(async()=>{const restored=restore();if(!restored)reset();try{const health=await api('/api/health');if(!health.build_id||health.source_changed){serverReady.value=false;reply('This page is connected to an old TripStep backend. Double-click the TripStep launcher to open the current version; your conversation remains saved.','当前页面连接的是旧版 TripStep 后台。请双击 TripStep 启动文件打开新版；对话会保留。')}}catch{serverReady.value=false;reply('Cannot reach the TripStep server. Please start TripStep again.','无法连接 TripStep 后台，请重新启动 TripStep。')}if(serverReady.value&&props.initialText?.trim()){reset();await send(props.initialText)}if(serverReady.value&&props.initialFile)await upload({target:{files:[props.initialFile],value:''}});scroll()})
 return {folder,mic,input,messages,state,task,busy,error,showDetails,recording,imageBusy,candidate,candidateField,scrollbox,fileInput,t,summary,send,reset,upload,chooseMenu,voice,speak,copy,mapSearch,choosePlace,route,emit}
},template:`<div class="chat-screen"><div class="chat-top"><div><span class="chat-avatar">✦</span><div><strong>TripStep</strong><small>{{t('Your travel companion','你的旅行搭子')}}</small></div></div><div class="chat-top-actions"><button @click="showDetails=!showDetails">{{t('Review / edit','查看／修改')}}</button><button @click="reset">＋ {{t('New chat','新对话')}}</button><button @click="emit('home')">{{t('Home','首页')}}</button></div></div>
 <div v-if="showDetails" class="chat-details"><strong>{{t('What I understand','我理解的条件')}}</strong><p v-if="!summary().length">{{t('No details yet.','还没有记录条件。')}}</p><ul><li v-for="line in summary()">{{line}}</li></ul><p>{{t('Tell me in the chat if anything needs correcting.','条件有误时，直接在对话中告诉我。')}}</p><button @click="emit('advanced',state)">{{t('Advanced workspace','查看完整工作台')}}</button></div>
 <div class="chat-messages" ref="scrollbox" aria-live="polite"><div v-for="m in messages" :key="m.id" class="chat-turn" :class="m.role"><div v-if="m.role==='assistant'" class="assistant-label"><span class="assistant-avatar">✦</span><strong>{{t('Your companion','随行助手')}}</strong></div><div class="chat-bubble"><p>{{m.text}}</p><p v-if="m.sourceUrl"><a :href="m.sourceUrl" target="_blank" rel="noopener noreferrer">{{t('Official source','官方来源')}}</a> · {{t('checked','核查日期')}} {{m.sourceChecked}}</p><small v-if="m.aiSource" class="chat-model-source">{{m.aiSource==='model'?t('AI-assisted · Check important details','大模型辅助 · 重要信息请核实'):m.aiSource==='rate_limited'?t('Model busy · Local rules used','模型繁忙 · 已使用本地规则'):t('Model unavailable · Local rules used','大模型不可用 · 已使用本地规则')}}</small><div v-if="m.summary?.length" class="chat-summary"><span>{{t('UNDERSTOOD SO FAR','已理解的条件')}}</span><ul><li v-for="line in m.summary">{{line}}</li></ul></div><div v-if="m.places?.length" class="chat-choices"><button v-for="(p,i) in m.places" :key="i" @click="choosePlace(m.placeKind,p)"><strong>{{p.name}}</strong><small>{{p.address}} · {{p.city}}<template v-if="p.distance_m!=null"> · {{p.distance_m}} m {{t('straight line','直线距离')}}</template></small></button></div><div v-if="m.routes?.length" class="chat-routes"><article v-for="(r,i) in m.routes" :key="i"><strong>{{r.duration_min??'—'}} {{t('min','分钟')}} · {{r.cost_cny===null?t('fare unknown','票价未知'):'¥'+r.cost_cny}}</strong><p v-for="v in r.violations" class="route-warning">⚠ {{v}}</p><p v-for="v in r.unknown" class="route-warning">{{v}}</p><p v-for="step in r.steps">{{step}}</p></article><small>{{t('Source: AMap · estimates may change','来源：高德地图 · 时间与票价可能变化')}}</small></div><div v-if="m.card" class="chat-card"><strong>{{t('Show this to staff','请给工作人员看')}}</strong><p class="chat-card-zh">{{m.card.zh}}</p><p>{{m.card.en}}</p><div><button @click="speak(m.card.zh,'zh-CN')">{{t('Read Chinese','朗读中文')}}</button><button @click="speak(m.card.en,'en-US')">{{t('Read English','朗读英文')}}</button><button @click="copy(m.card)">{{t('Copy','复制')}}</button></div></div><div v-if="m.menu?.length" class="chat-choices"><button v-for="(item,i) in m.menu" :key="i" @click="chooseMenu(item)"><strong>{{item.zh}}</strong><small>{{item.price||t('Price unclear','价格不清楚')}}</small></button></div><div class="chat-action-row"><button v-if="m.action==='login'&&!user" @click="emit('auth')">{{t('Sign in / register','登录／注册')}}</button><button v-if="m.action==='search_candidate'&&state.scenario==='food'&&state.city&&!task?.candidate" @click="mapSearch('candidate',state.dietary?.includes('vegetarian')?'素食餐厅':'餐厅')">{{t('Find restaurants','搜索餐厅')}}</button><template v-if="m.action==='route_modes'"><button @click="route('transit')">{{t('Transit','公交／地铁')}}</button><button @click="route('walk')">{{t('Walking','步行')}}</button></template></div></div></div><div v-if="busy||imageBusy" class="chat-turn assistant"><div class="assistant-label"><span class="assistant-avatar">✦</span><strong>{{t('Your companion','随行助手')}}</strong></div><div class="chat-bubble thinking">{{t('Thinking…','正在处理…')}}</div></div></div>
 <div class="chat-composer" dir="ltr"><label class="chat-icon" :title="t('Upload menu image','上传菜单图片')" :aria-label="t('Upload menu image','上传菜单图片')"><span v-html="folder"></span><input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" @change="upload" hidden :disabled="imageBusy"></label><textarea v-model="input" rows="1" :placeholder="t('Tell me what you need…','说说你的需要…')" @keydown.enter.exact.prevent="send()"></textarea><button class="chat-icon" @click="voice" :aria-label="recording?t('Stop recording','停止录音'):t('Voice input','语音输入')" :title="recording?t('Stop recording','停止录音'):t('Voice input','语音输入')" :class="{recording}"><span v-html="mic"></span></button><button class="chat-send" @click="send()" :disabled="busy||!input.trim()" :aria-label="t('Send','发送')">↑</button></div><small v-if="recording" class="chat-recording">{{t('Listening… Tap the microphone to finish.','正在聆听，点击麦克风结束。')}}</small></div>`}
