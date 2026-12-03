<template>
 <div :lang="uiLang" :dir="uiLang==='ar'?'rtl':'ltr'" class="app-shell" :class="{ 'in-conversation': conversationActive,'has-options':optionsOpen }" :style="shellStyle">

  <header dir="ltr" class="floating-header" :class="{'header-hidden':headerHidden}" :style="headerStyle" :aria-hidden="headerHidden" :inert="headerHidden">
   <a class="companion-brand" href="/" aria-label="TripStep"><span class="brand-emblem"><Navigation :size="19" fill="currentColor"/></span><span>Trip<span class="brand-blue">Step</span><small aria-label="CHINA COMPANION"><span v-for="(letter,i) in 'CHINA COMPANION'" :key="i" aria-hidden="true">{{letter===' '?'\u00a0':letter}}</span></small></span></a>

   <div class="header-controls"><button class="language-control" @click="toggleUiLang" :aria-label="languageButtonLabel"><span :class="{lit:activeLanguageSide===0}">{{languageGlyph(languagePair[0])}}</span><i>/</i><span :class="{lit:activeLanguageSide===1}">{{languageGlyph(languagePair[1])}}</span></button><button class="settings-control" @click="settingsOpen=true" :aria-label="c('Settings','设置')"><Settings :size="20"/></button><button class="new-chat-control" @click="newJourney" :disabled="loading||selectionPending"><Plus :size="17"/><span class="new-chat-label">{{c('New chat','开启新对话')}}</span></button></div>
  </header>

  <main ref="chatScroller" class="chat-scroll" :style="{ '--tray-space': trayOccupiesSpace ? trayHeight+'px':'0px' }" @scroll.passive="onChatScroll" @wheel.passive="onUserScroll" @touchmove.passive="onUserScroll" @pointerdown.passive="onUserScroll" @keydown="onScrollKey">
   <div class="stage-width">
    <AnimatePresence mode="wait">
     <Motion v-if="!conversationActive" key="welcome" class="welcome-stage" :initial="{opacity:0,y:reducedMotion?0:25}" :animate="{opacity:1,y:0}" :exit="{opacity:0,y:reducedMotion?0:-32,scale:.96,filter:reducedMotion?'none':'blur(9px)'}" :transition="{duration:reducedMotion?0:.45}">
      <div class="welcome-copy">
       <span class="welcome-eyebrow"><span class="slogan-star"><UtensilsCrossed :size="15"/></span>{{c('A LITTLE LOCAL KNOW-HOW','带一点当地人的灵感')}}</span>
       <BlurReveal :duration=".65" :delay=".1" class="welcome-title"><h1 :class="{'zh-title':uiLang==='zh'}">{{c('Good food.','好好吃饭，')}}<br/><span>{{c('Great little trips.','慢慢旅行。')}}</span></h1></BlurReveal>
       <p class="welcome-description">{{c('Find your next favourite bite, a little local spot, and the words to get you there.','寻一口当地滋味，逛一段街头巷尾。点餐、问路、看菜单，让搭子陪你一起。')}}</p>
       <span class="welcome-signoff"><span/>{{c('Your everyday China companion','你的中国旅行搭子')}}</span>
      </div>
      <ExampleDeck :cards="preferences.cards" :ui-lang="uiLang" :autoplay="preferences.autoplay" :paused="settingsOpen||composerFocused||optionsOpen" @launch="launchExample"/>
     </Motion>

     <Motion v-else key="conversation" class="conversation-stage" :on-animation-complete="scrollLatest" :initial="{opacity:0,y:reducedMotion?0:30}" :animate="{opacity:1,y:0}" :transition="{duration:reducedMotion?0:.35}">
      <ChoiceRecord v-for="record in choicesFor(null)" :key="record.id" :record="record" :branch="branchInfo(record.id)" :class="{'choice-catching':foldingFrom?.id===record.id}" :ui-lang="uiLang" :disabled="loading||selectionPending" @select="(item,i)=>pickRecorded(record,item,i)" @reselect="reselectRecord(record)" @branch="direction=>switchBranch(record,direction)"/>
      <div v-for="(turn,i) in pastTurns" :key="turn.id" class="past-turn" :class="{'folding-turn':isFoldingTurn(turn.id)}" :data-turn-id="turn.id" :style="foldTurnStyle(turn.id)"><div v-if="!turn.userIsChoice" class="user-line"><div class="user-bubble" dir="auto">{{turn.user}}</div></div><div v-if="!choicesFor(turn.id).some(record=>record.context)" class="past-answer"><Sparkles :size="15"/><p>{{turn.answer}}</p></div><ChoiceRecord v-for="record in choicesFor(turn.id)" :key="record.id" :record="record" :branch="branchInfo(record.id)" :class="{'choice-catching':foldingFrom?.id===record.id}" :ui-lang="uiLang" :disabled="loading||selectionPending" @select="(item,j)=>pickRecorded(record,item,j)" @reselect="reselectRecord(record)" @branch="direction=>switchBranch(record,direction)"/></div>
      <div class="current-turn" :class="{'folding-turn':isFoldingTurn(requestCounter)}" :data-turn-id="requestCounter" :style="foldTurnStyle(requestCounter)">
      <Motion v-if="lastRequest&&!currentRequestIsChoice" :key="'request-'+requestCounter" class="user-line" :initial="{opacity:0,x:reducedMotion?0:18,scale:.95}" :animate="{opacity:1,x:0,scale:1}" :transition="reducedMotion?{duration:0}:spring"><div class="user-bubble" dir="auto">{{lastRequest}}</div></Motion>
      <div v-if="lastRequest||result||loading" class="assistant-label"><span class="assistant-avatar" :class="{ 'is-thinking':loading }"><Sparkles :size="18"/></span><strong>{{c('Your companion','随行助手')}}</strong></div>
      <AnimatePresence mode="wait">
       <Motion v-if="loading" key="thinking" class="thinking-entry" :on-animation-complete="scrollLatest" :initial="{opacity:0,y:20}" :animate="{opacity:1,y:0}" :exit="{opacity:0,y:-10,filter:'blur(4px)'}" :transition="{duration:reducedMotion?0:.3}"><ThinkingIndicator :ui-lang="uiLang" :text="streamText"/></Motion>
       <Motion v-else-if="result&&!(result.status==='clarify'&&choicesFor(requestCounter).length)" :key="result.status+(result.question||result.card_content?.zh||'')" class="response-surface" :on-animation-complete="onResponseReady" :initial="{opacity:0,y:reducedMotion?0:45,scale:.96,filter:reducedMotion?'none':'blur(10px)'}" :animate="{opacity:1,y:0,scale:1,filter:'blur(0px)'}" :exit="{opacity:0,y:-12}" :transition="reducedMotion?{duration:0}:spring">
        <p v-if="result.status==='success'" class="classic-notice">{{c('Map results and staff statements are unverified. TripStep does not place orders, book tickets or make payments.','地图结果和店员转述尚未独立核实。TripStep 不会代下单、购票或付款。')}}</p><TravelResult ref="resultView" :result="result" :t="t" :ui-lang="uiLang" :is-route-card="isRouteCard" :is-nearby-search="isNearbySearch" :selected-place="selectedPlace" :nearby-info="nearbyInfo" :nearby-loading="nearbyLoading" :nearby-error="nearbyError" :route-info="routeInfo" :route-loading="routeLoading" :route-error="routeError" :nav-origin="navOrigin" :nav-query="navQuery" :amap-search-url="amapSearchUrl" :amap-nav-url="amapNavUrl" :baidu-nav-url="baiduNavUrl" :didi-url="didiUrl" :source-language="preferences.source" :target-language="preferences.target" :llm-names="llmNames" :format-distance="formatDistance" :place-label="placeLabel" :place-en="placeEn" :stops-label="stopsLabel" @show-options="optionsOpen=true" @quick-reply="answerOption({label:$event})" @speak="speakText" @select-place="selectPlace" @menu-order="result.menu.order=$event" @menu-cancel="cancelMenu"/>
       </Motion>
      </AnimatePresence>
      <button v-if="pendingSteps.length && result?.status==='success'" class="linked-next" @click="continueLinkedStep" :disabled="loading">{{c('Next step','下一步')}} ({{pendingSteps.length}})</button>
      <ChoiceRecord v-for="record in choicesFor(requestCounter)" :key="record.id" :record="record" :branch="branchInfo(record.id)" :class="{'choice-catching':foldingFrom?.id===record.id}" :ui-lang="uiLang" :disabled="loading||selectionPending" @select="(item,i)=>pickRecorded(record,item,i)" @reselect="reselectRecord(record)" @branch="direction=>switchBranch(record,direction)"/>
      </div>
     </Motion>
    </AnimatePresence>
   </div>
  </main>

  <OptionsTray :open="optionsOpen" :question="optionQuestion" :items="optionItems" :disabled="loading||selectionPending" :ui-lang="uiLang" :clarifying="result?.status==='clarify'" :has-result="!!result" @close="optionsOpen=false" @select="answerOption" @height-change="trayHeight=$event" @closed="onTrayClosed"/>

  <div dir="ltr" ref="dockRef" class="composer-dock">
   <div class="composer-surface" :class="{focused:composerFocused,recording:isRecording}">

    <button class="dock-tool options-control" :class="[activeStarter?.color,{active:optionsOpen}]" :aria-expanded="optionsOpen" aria-controls="companion-options" @click="toggleOptions" :disabled="loading||selectionPending" :aria-label="c('Show options','展开选项')"><component v-if="activeStarter" :is="activeStarter.icon" :size="20"/><SlidersHorizontal v-else :size="19"/></button>
    <label class="sr-only" for="travel-input">{{c('Your travel request','你的旅行需求')}}</label>
    <textarea id="travel-input" dir="auto" ref="inputRef" v-model="inputText" :placeholder="activeStarter?.hint || (conversationActive?c('Tell me more…','继续告诉我…'):c('Ask anything…','说说你的需要…'))" rows="1" @input="resizeInput" @focus="composerFocused=true" @blur="composerFocused=false" @keydown.ctrl.enter.prevent="handleParse" :disabled="loading||selectionPending"/>
    <div class="composer-actions"><button class="dock-tool" @click="triggerCamera" :disabled="loading||selectionPending" :aria-label="t.photo"><FolderOpen :size="19"/></button><button class="dock-tool" :class="{recording:isRecording}" @click="startVoice" :disabled="loading||selectionPending" :aria-label="t.voice"><Mic :size="19"/></button><button class="send-control" :class="{ready:!!inputText.trim()}" @click="handleParse" :disabled="loading||selectionPending||!inputText.trim()" :aria-label="t.send"><LoaderCircle v-if="loading" :size="20" class="spin"/><ArrowUp v-else :size="23"/></button></div>
    <input type="file" ref="fileInput" accept="image/*" capture="camera" @change="handleImageUpload" hidden/>
   </div>
   <span class="recording-status" v-if="isRecording">{{c('Listening · tap the microphone to finish','正在聆听 · 点击麦克风完成')}}</span>
  </div>
  <CompanionSettings v-model:open="settingsOpen" :ui-lang="uiLang"/>
  <PhotoPicker v-model:open="photoPickerOpen" :ui-lang="uiLang" @choose="choosePhotoMode"/>
 </div>
</template>

<script setup>
import {translate,interfaceStrings,cardText} from './lib/i18n'

import { ref, shallowRef, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { FolderOpen, Compass, Navigation, MapPin, UtensilsCrossed, BedDouble, Coffee, TrainFront, ArrowUpRight, ArrowUp, Languages, Sparkles, Camera, Mic, LoaderCircle, ShieldCheck, SquarePen, SlidersHorizontal, Volume2, Expand, MessageCircle, CarFront, Ticket, Settings, Plus } from '@lucide/vue'
import { Motion, AnimatePresence, useReducedMotion } from 'motion-v'
import { preferences, languages, defaultCards } from './lib/preferences'
import ChoiceRecord from './components/ChoiceRecord.vue'
import ThinkingIndicator from './components/ThinkingIndicator.vue'
import ExampleDeck from './components/ExampleDeck.vue'
import CompanionSettings from './components/CompanionSettings.vue'
import BlurReveal from './components/ui/BlurReveal.vue'
import OptionsTray from './components/OptionsTray.vue'
import TravelResult from './components/TravelResult.vue'
import PhotoPicker from './components/PhotoPicker.vue'
import { consumeSSE } from './lib/sse'

const inputText = ref('')
const loading = ref(false)
const result = ref(null)
const inputRef = ref(null) // 用于聚焦输入框

const isRecording = ref(false)
const fileInput = ref(null)
const chatHistory = ref([]) // 多轮对话历史
const streamText = ref('') // 流式生成中的实时预览文本
const lastClarifyQuestion = ref('') // 最近一次追问的问题（用于把快捷回答绑定到问题上）
const lastIntentType = ref('') // 最近一次识别的场景（让后端路由在追问环节中保持场景粘性）
// 界面语言：默认英文（目标用户是外国游客），一键切换中文；语音识别语言随界面语言联动
const uiLang = computed({get:()=>preferences.value.uiLang,set:value=>{preferences.value.uiLang=value}})
const settingsOpen=ref(false)

const T = {
  en: {
    placeholder: 'e.g., I want something fruity, not too sweet...',
    send: 'Send', parsing: 'Thinking...', photo: 'Photo', voice: 'Voice', recording: 'Recording...',
    generating: 'Generating', understanding: 'Understanding your request...',
    clarifyTitle: 'One more thing', cardTitle: 'Action Card',
    journeyTitle: 'Your Route', metroSectionLabel: 'Open in a map app', carSectionLabel: 'By car', carOption: 'Call a car (Didi)',
    routeLoading: 'Finding the best route...', min: 'min', walk: 'Walk', boardAt: 'Board at', alightAt: 'Get off at',
    stops: (n) => `${n} ${n === 1 ? 'stop' : 'stops'}`,
    // 地图 App 名：英文为主，附中文（手机上 App 图标显示的是中文名，方便游客找到）
    amapName: 'Amap', amapSub: '高德地图', baiduName: 'Baidu Maps', baiduSub: '百度地图', tripComOption: 'Go to Trip.com',
    routeUnavailable: 'Step-by-step route unavailable right now — use the map buttons below instead.',
    crossCity: (from, to) => `This trip goes from ${from} to ${to}, which are different cities. Take a train or flight first, then ask again for the metro route in ${to}.`,
    crossCityOption: 'Book a train on Trip.com',
    nearestTitle: 'Nearest to you', nearbyLoading: 'Finding the nearest places...', showAtStore: 'Show this at the store',
    noneNearby: 'Nothing found within 5 km. Try searching in the map app instead.', searchInAmap: 'Search in Amap',
    noGeoSupport: 'Location is not supported in this browser.',
    geoDenied: 'Location access denied — use the map buttons below for the route.',
    geoTimeout: 'Getting your location took too long — use the map buttons below for the route.',
    geoUnavailable: 'Your location is unavailable right now — use the map buttons below for the route.',
    routeFetchFailed: 'Could not fetch the route — use the map buttons below instead.',
    playZh: 'Play Chinese', playEn: 'Play English', nextStep: 'Next Step', errorTitle: 'Needs confirmation',
    voiceUnsupported: 'Speech recognition is not supported in this browser. Please use Chrome or Edge.',
    voiceNoPermission: 'Microphone access denied. Please allow microphone permission in the browser settings.',
    voiceNoMic: 'No microphone found. Please check your device.',
    voiceNoSpeech: 'No speech detected. Please try again, speaking closer to the microphone.',
    voiceNetwork: "Speech service unreachable (network error). Chrome's speech recognition requires Google servers — if you're in mainland China, try Edge (Microsoft servers) or Safari (Apple servers), or type instead.",
    voiceError: 'Speech recognition error',
    otherPrompt: 'Please describe your need in the input box below, e.g., "I want a chocolate cake, no cream".',
    imageError: 'Failed to process the image, please try another one.',
    requestFailed: 'Request failed: ',
  },
  zh: {
    placeholder: '例如：我想要水果味的，不要太甜...',
    send: '发送', parsing: '解析中...', photo: '拍照', voice: '语音', recording: '录音中...',
    generating: '正在生成', understanding: '正在理解你的需求…',
    clarifyTitle: '我需要再确认一下', cardTitle: '执行卡',
    journeyTitle: '路线导航', metroSectionLabel: '在地图 App 中打开', carSectionLabel: '打车', carOption: '一键叫车（滴滴）',
    routeLoading: '正在规划最佳路线…', min: '分钟', walk: '步行', boardAt: '上车站', alightAt: '下车站',
    stops: (n) => `${n} 站`,
    amapName: '高德地图', amapSub: 'Amap', baiduName: '百度地图', baiduSub: 'Baidu Maps', tripComOption: '前往 Trip.com',
    routeUnavailable: '暂时无法获取详细路线，可点击下方地图按钮查看。',
    crossCity: (from, to) => `这是从${from}到${to}的跨城行程，请先乘火车或飞机前往${to}，到达后再问我市内怎么走。`,
    crossCityOption: '去 Trip.com 订火车票',
    nearestTitle: '离你最近的', nearbyLoading: '正在搜索附近的地点…', showAtStore: '到店后出示给店员',
    noneNearby: '附近 5 公里内没有找到，可以在地图 App 里搜索。', searchInAmap: '在高德地图中搜索',
    noGeoSupport: '当前浏览器不支持定位。',
    geoDenied: '定位权限被拒绝，可点击下方地图按钮查看路线。',
    geoTimeout: '定位超时，可点击下方地图按钮查看路线。',
    geoUnavailable: '暂时无法获取定位，可点击下方地图按钮查看路线。',
    routeFetchFailed: '路线获取失败，可点击下方地图按钮查看。',
    playZh: '中文语音播放', playEn: '英文语音播放', nextStep: '下一步行动建议', errorTitle: '需要确认',
    voiceUnsupported: '当前浏览器不支持语音识别！请使用 Chrome 或 Edge 浏览器。',
    voiceNoPermission: '麦克风权限被拒绝。请在浏览器设置中允许麦克风权限。',
    voiceNoMic: '未找到麦克风设备，请检查设备。',
    voiceNoSpeech: '没有检测到语音，请靠近麦克风重试。',
    voiceNetwork: '语音服务无法连接（network 错误）。Chrome 的语音识别需要访问 Google 服务器——在国内建议用 Edge（微软服务器）或 Safari（苹果服务器），或直接打字。',
    voiceError: '语音识别出错',
    otherPrompt: '请在下方的输入框中，具体描述您的需求，例如：我想吃巧克力蛋糕，不要奶油。',
    imageError: '图片处理失败，请换一张试试。',
    requestFailed: '接口请求失败：',
  },
}
const t = computed(() => interfaceStrings(uiLang.value,T))
const voiceLang = computed(() => languages.find(l=>l.code===preferences.value.source)?.voice||'en-US')

// 路线卡片：问路导航（navigate）和找最近的店（search_map）共用
const isRouteCard = computed(() => result.value?.status === 'success' && ['navigate', 'search_map'].includes(result.value?.next_action?.type))
const isNearbySearch = computed(() => isRouteCard.value && result.value.next_action.type === 'search_map')

// 附近搜索失败时的兜底：在高德里直接搜这类地点
const amapSearchUrl = computed(() => `https://uri.amap.com/search?keyword=${encodeURIComponent(result.value?.next_action?.query || '')}&callnative=1`)

// 目的地名：找店时是选中的那家店，问路时是用户说的目的地
const navQuery = computed(() => {
  if (!isRouteCard.value) return ''
  return (isNearbySearch.value ? selectedPlace.value?.name : null) || result.value.next_action.query || ''
})
// 用户在对话里说的出发地（如“我在复旦大学”）；没说则为空，路线从手机定位出发
const navOrigin = computed(() => isRouteCard.value ? (result.value.next_action.origin || '') : '')

// 地图/打车跳转的目的地和起点（高德坐标 GCJ-02）：
// - 找最近的店：用户选中的那一家（不规划路线，只给距离；三个按钮都直接指向它）
// - 问路导航：后端解析好的精确坐标（routeInfo）。只给裸地名的话地图 App 会自己模糊匹配，
//   可能落到"最近的地铁站"而不是真正的目的地（如"南京路"曾经被匹配偏）
// 用户说了出发地时也把起点带上，否则地图 App 会默认从手机定位出发
const navTarget = computed(() => {
  if (isNearbySearch.value) {
    const p = selectedPlace.value
    return p ? { name: p.name, lon: p.lon, lat: p.lat } : null
  }
  const r = routeInfo.value
  return r?.ok ? { name: r.destination_name, lon: r.destination_lon, lat: r.destination_lat } : null
})
const navFrom = computed(() => {
  const src = isNearbySearch.value ? nearbyInfo.value : routeInfo.value
  return src?.ok && src.origin_name ? { name: src.origin_name, lon: src.origin_lon, lat: src.origin_lat } : null
})
const navCity = computed(() => (isNearbySearch.value ? nearbyInfo.value?.city : routeInfo.value?.city) || '全国')
// 步行可达就按步行导航打开，否则按公交/地铁
const navWalking = computed(() => isNearbySearch.value
  ? (selectedPlace.value?.distance_m ?? Infinity) <= 1200
  : !!routeInfo.value?.ok && routeInfo.value.steps.every(s => s.type === 'walk'))

const amapNavUrl = computed(() => {
  const mode = navWalking.value ? 'walk' : 'bus'
  const target = navTarget.value
  if (!target) {
    return `https://uri.amap.com/navigation?to=,,${encodeURIComponent(navQuery.value)}&mode=bus&policy=1&src=hackathon&coordinate=gaode&callnative=1`
  }
  const from = navFrom.value ? `from=${navFrom.value.lon},${navFrom.value.lat},${encodeURIComponent(navFrom.value.name)}&` : ''
  return `https://uri.amap.com/navigation?${from}to=${target.lon},${target.lat},${encodeURIComponent(target.name)}&mode=${mode}&policy=1&src=hackathon&coordinate=gaode&callnative=1`
})
const baiduNavUrl = computed(() => {
  const target = navTarget.value
  if (!target) {
    return `https://api.map.baidu.com/direction?destination=name:${encodeURIComponent(navQuery.value)}&mode=transit&region=全国&output=html&src=webapp.hackathon`
  }
  const origin = navFrom.value ? `origin=latlng:${navFrom.value.lat},${navFrom.value.lon}|name:${encodeURIComponent(navFrom.value.name)}&` : ''
  return `https://api.map.baidu.com/direction?${origin}destination=latlng:${target.lat},${target.lon}|name:${encodeURIComponent(target.name)}&mode=${navWalking.value ? 'walking' : 'transit'}&region=${encodeURIComponent(navCity.value)}&output=html&coord_type=gcj02ll&src=webapp.hackathon`
})
// 滴滴网页版叫车：WebApp 会读取 URL 里的 tolat/tolng/toname 直接填好目的地（fromlat/fromlng 填起点）；
// maptype=soso 表示火星坐标 GCJ-02，和高德坐标一致。没有目的地坐标时只打开叫车首页
const didiUrl = computed(() => {
  const params = new URLSearchParams({ h: '1' })
  const target = navTarget.value
  if (target) {
    params.set('maptype', 'soso')
    params.set('tolat', target.lat)
    params.set('tolng', target.lon)
    params.set('toname', target.name)
    if (navFrom.value) {
      params.set('fromlat', navFrom.value.lat)
      params.set('fromlng', navFrom.value.lon)
      params.set('fromname', navFrom.value.name)
    }
  }
  return `https://common.diditaxi.com.cn/general/webEntry?${params}`
})

// 真实换乘路线（哪一站上车/换乘/下车），走浏览器定位 + 后端 /api/directions（后端调高德，不经过大模型）
const routeLoading = ref(false)
const routeInfo = ref(null) // { ok, destination_name, duration_min, distance_km, cost_cny, steps } 或 { ok:false, reason }
const routeError = ref('')

// 英文界面：站名/地名保留中文（和站牌、问路时对得上），括号里附英文；中文界面或没有译名时只显示中文
const placeLabel = (zh, fallbackEn) => {
  const en = llmNames.value[zh] || fallbackEn
  return (uiLang.value === 'en' && en && en !== zh) ? `${zh} (${en})` : zh
}
// 高德的 via_num 是途经的中间站数，乘坐站数 = via_num + 1（坐一站时 via_num 为 0）
const stopsLabel = (step) => t.value.stops((step.via_num || 0) + 1)

// 路线接口先给确定性的拼音兜底译名（不等模型，路线立刻出来）；英文界面下再异步向模型要官方英文名
// （如 外滩 → The Bund），拿到后原地替换。切到英文界面时也会触发。
const llmNames = ref({})
const requestedNames = new Set() // 每个名字只向模型要一次，切换附近候选时不重复请求
const requestOfficialNames = async () => {
  if (uiLang.value !== 'en') return
  const route = routeInfo.value?.ok ? routeInfo.value : null
  const names = [
    route?.origin_name, route?.destination_name,
    ...(route?.steps || []).flatMap(s => [s.line, s.from, s.to]),
    nearbyInfo.value?.origin_name,
    ...(nearbyInfo.value?.places || []).map(p => p.name),
  ].filter(n => n && !requestedNames.has(n))
  if (!names.length) return
  names.forEach(n => requestedNames.add(n))
  try {
    const resp = await fetch('/classic-agent/api/translate_names', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names: [...new Set(names)] })
    })
    const json = await resp.json()
    llmNames.value = { ...llmNames.value, ...(json.data?.translations || {}) }
  } catch (e) {
    // 兜底译名已经在显示，静默失败即可
  }
}

// 附近候选的英文名（店名自带英文品牌如“LAWSON罗森”时后端不给拼音兜底）
const placeEn = (place) => llmNames.value[place.name] || place.name_en || ''
const formatDistance = (m) => m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`

const stepIcon = (step) => step.type === 'walk' ? '🚶' : step.type === 'subway' ? '🚇' : '🚌'
const stepIconClass = (step) => step.type === 'walk' ? 'bg-gray-400' : step.type === 'subway' ? 'bg-indigo-500' : 'bg-orange-500'

// 浏览器定位：成功返回 coords，失败返回 null 并给出可读的原因
const locate = () => new Promise((resolve) => {
  if (!navigator.geolocation) {
    resolve({ coords: null, error: t.value.noGeoSupport })
    return
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => resolve({ coords: pos.coords, error: '' }),
    (err) => {
      console.error('定位失败:', err.code, err.message)
      const error = err.code === err.PERMISSION_DENIED ? t.value.geoDenied
        : err.code === err.TIMEOUT ? t.value.geoTimeout
        : t.value.geoUnavailable
      resolve({ coords: null, error })
    },
    { timeout: 15000, maximumAge: 5 * 60 * 1000 }
  )
})

const postJson = async (path, body) => {
  const resp = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  return (await resp.json()).data
}

// 起点参数：用户说了出发地就用出发地，定位只用来判断所在城市（定位失败也能规划）；没说出发地则必须有定位
const originParams = async (origin, city) => {
  const { coords, error } = await locate()
  if (!coords && !origin) return { error }
  return {
    params: {
      origin: origin || null,
      city: city || null,
      origin_lat: coords?.latitude ?? null,
      origin_lng: coords?.longitude ?? null,
    }
  }
}

// 每次发起新请求都递增：慢的旧请求（如刚切走的那家店的路线）回来时直接丢弃，不覆盖新结果
let routeSeq = 0

// target：{ destination, origin, city, lon?, lat? }——给了坐标（附近搜索选中的店）就按坐标规划，不再按名字搜
const fetchRoute = async (target) => {
  const seq = ++routeSeq
  routeInfo.value = null
  routeError.value = ''
  if (!target.destination) return
  routeLoading.value = true
  try {
    const { params, error } = await originParams(target.origin, target.city)
    if (seq !== routeSeq) return
    if (!params) {
      routeError.value = error
      return
    }
    const data = await postJson('/classic-agent/api/directions', {
      destination: target.destination,
      destination_lon: target.lon ?? null,
      destination_lat: target.lat ?? null,
      ...params,
    })
    if (seq === routeSeq) routeInfo.value = data
  } catch (e) {
    if (seq === routeSeq) routeError.value = t.value.routeFetchFailed
  } finally {
    if (seq === routeSeq) routeLoading.value = false
  }
}

// 找最近的店：按距离搜出最近的几家，只显示名称和距离，默认选中最近的一家
const nearbyLoading = ref(false)
const nearbyInfo = ref(null) // { ok, origin_name, places: [{ name, name_en, distance_m, lon, lat }] } 或 { ok:false, reason }
const nearbyError = ref('')
const selectedPlaceIndex = ref(0)
const linkedPlace = ref(null)
const pendingSteps = ref([])
const linkedRequest = ref('')
let advancingLinkedStep = false
let linkedStepActive = false
const selectedPlace = computed(() => nearbyInfo.value?.ok ? nearbyInfo.value.places[selectedPlaceIndex.value] : null)

// 路线或附近候选出来后（或切到英文界面时），向模型要官方英文名
watch([routeInfo, nearbyInfo, uiLang], requestOfficialNames)

// 附近搜索单独计数，和路线请求互不干扰
let nearbySeq = 0

const fetchNearby = async (query, origin, city, linked = null) => {
  const seq = ++nearbySeq
  nearbyInfo.value = null
  nearbyError.value = ''
  selectedPlaceIndex.value = 0
  nearbyLoading.value = true
  try {
    const { params, error } = linked && Number.isFinite(linked.lon) && Number.isFinite(linked.lat) ? {params:{origin:linked.name,city:city||null,origin_lng:linked.lon,origin_lat:linked.lat,origin_is_selected:true}} : await originParams(origin, city)
    if (seq !== nearbySeq) return
    if (!params) {
      nearbyError.value = error
      return
    }
    const data = await postJson('/classic-agent/api/nearby', { query, ...params })
    if (seq !== nearbySeq) return
    nearbyInfo.value = data
    selectedPlaceIndex.value = 0
  } catch (e) {
    if (seq === nearbySeq) nearbyError.value = t.value.routeFetchFailed
  } finally {
    if (seq === nearbySeq) nearbyLoading.value = false
  }
}

// 只切换选中的店：地图/打车按钮随之指向它（不规划路线）
const selectPlace = (i) => {
  if (nearbyInfo.value?.places?.[i]) { selectedPlaceIndex.value = i; linkedPlace.value = {...nearbyInfo.value.places[i], city: nearbyInfo.value.city || ''} }
}

const resetRouteState = () => {
  routeSeq++
  nearbySeq++
  routeInfo.value = null
  routeError.value = ''
  routeLoading.value = false
  nearbyInfo.value = null
  nearbyError.value = ''
  nearbyLoading.value = false
}

// 从尚未完整的 JSON 字符串里尽力提取 question 字段，用于流式实时预览
// 问路场景不预览：模型不知道实时线路，它写的“坐几号线换乘”是编的，真实路线只来自高德
const extractPartialQuestion = (raw) => {
  if (/"intent_type"\s*:\s*"direction"/.test(raw)) return ''
  const m = raw.match(/"question"\s*:\s*"((?:[^"\\]|\\.)*)/)
  if (!m) return ''
  return m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\')
}

// ---------------- 拍照逻辑 ----------------
const triggerCamera = () => {
  photoPickerOpen.value = true
}
const photoPickerOpen = ref(false)
const photoMode = ref('intent')
function choosePhotoMode(mode) { photoMode.value = mode; fileInput.value.click() }
let menuController = null
function cancelMenu() {
  if (!menuController) return
  menuController.abort()
  menuController = null
  if (result.value?.menu && result.value.menu.stage !== 'done') {
    result.value.menu.stage = 'done'
    result.value.menu.error = 'cancelled'
    chatHistory.value.push({role:'assistant',content:'生成执行卡：菜单读取已停止'})
  }
}
async function sendMenuPhoto(image) {
  cancelMenu()
  inputText.value = c('Menu photo', '一张菜单照片')
  loading.value = true
  resetRouteState()
  const controller = new AbortController()
  menuController = controller
  result.value = {status:'success',intent_type:'menu',card_content:{zh:'菜单翻译',en:'Menu translation'},next_action:{type:'menu'},menu:{id:requestCounter.value,items:[],order:[],stage:'reading',error:null}}
  const state = result.value.menu
  chatHistory.value.push({role:'user',content:'（上传了菜单照片）'})
  lastClarifyQuestion.value = ''
  inputText.value = ''
  loading.value = false
  try {
    const response = await fetch('/classic-agent/api/menu', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image_base64:image}),signal:controller.signal})
    await consumeSSE(response, event => {
      if (controller.signal.aborted) return
      if (event.item) state.items.push({...event.item,options:event.item.options || []})
      if (event.translations) for (const item of state.items) Object.assign(item,event.translations[item.zh] || {})
      if (event.stage) state.stage = event.stage
      if (event.error) state.error = event.error
      if (event.done) state.stage = 'done'
      if (state.items.length < 4) scrollLatest()
    })
    if (controller.signal.aborted) return
    if (state.stage !== 'done') state.error = 'read_failed'
    state.stage = 'done'
    if (!state.items.length && !state.error) state.error = 'read_failed'
    result.value.card_content = {zh:`菜单翻译：${state.items.length} 道菜`,en:`Menu translation: ${state.items.length} dishes`}
    chatHistory.value.push({role:'assistant',content:`生成执行卡：菜单翻译完成，${state.items.length} 道菜`})
  } catch (error) {
    if (controller.signal.aborted) return
    state.error = 'read_failed'
    state.stage = 'done'
    chatHistory.value.push({role:'assistant',content:'生成执行卡：菜单读取失败'})
  } finally {
    if (menuController === controller) menuController = null
    if (fileInput.value) fileInput.value.value = ''
  }
}

// 上传前将图片压缩为最长边 1024px 的 JPEG。
const fileToResizedBase64 = (file, maxSize = 1024) => new Promise((resolve, reject) => {
  const img = new Image()
  img.onload = () => {
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.width * scale))
    canvas.height = Math.max(1, Math.round(img.height * scale))
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    URL.revokeObjectURL(img.src)
    resolve(canvas.toDataURL('image/jpeg', 0.8))
  }
  img.onerror = reject
  img.src = URL.createObjectURL(file)
})

const handleImageUpload = async (event) => {
  const file = event.target.files[0]
  if (!file) return
  try {
    const base64Image = await fileToResizedBase64(file, photoMode.value === 'menu' ? 2048 : 1024)
    if (photoMode.value === 'menu') await sendMenuPhoto(base64Image)
    else await sendToBackend(base64Image)
  } catch (e) {
    alert(t.value.imageError)
  }
}

// ---------------- 语音逻辑 ----------------
let recognitionInstance = null
let finalTranscript = ''       // continuous 模式下跨多个 final 片段累积的完整文本
let stoppedManually = false    // 区分“用户点击停止”还是浏览器自己判静音结束

// 领域词表：用来给多个候选结果重新打分，缓解 Web Speech API 对餐饮/店铺词的误听
const DOMAIN_VOCAB = [
  'sweet', 'sugar', 'ice', 'fruit', 'tea', 'milk', 'cheeseburger', 'burger', 'topping',
  'ticket', 'passport', 'student', 'candy', 'store', 'map', 'drink', 'food', 'less', 'no',
  '糖', '冰', '果', '茶', '奶', '汉堡', '票', '护照', '学生', '糖果', '店', '地图',
]

// 从多个候选(alternatives)里选出与领域词表重合最多的一个，而不是盲目相信 API 返回的第一名
const pickBestAlternative = (resultItem) => {
  let best = resultItem[0].transcript
  let bestScore = -1
  for (let i = 0; i < resultItem.length; i++) {
    const text = resultItem[i].transcript
    const lower = text.toLowerCase()
    const score = DOMAIN_VOCAB.reduce((acc, w) => acc + (lower.includes(w) ? 1 : 0), 0)
    if (score > bestScore) {
      bestScore = score
      best = text
    }
  }
  return best
}

const startVoice = () => {
  if (isRecording.value) {
    stoppedManually = true
    if (recognitionInstance) recognitionInstance.stop()
    return
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!SpeechRecognition) {
    alert(t.value.voiceUnsupported)
    return
  }

  finalTranscript = ''
  stoppedManually = false

  recognitionInstance = new SpeechRecognition()
  recognitionInstance.lang = voiceLang.value
  recognitionInstance.interimResults = true  // 实时回显，让用户看到“它在听”
  recognitionInstance.maxAlternatives = 3    // 多要几个候选，配合 pickBestAlternative 挑更准的
  recognitionInstance.continuous = true      // 关键修复：不再一有停顿就自动结束，靠用户手动点停止

  recognitionInstance.onstart = () => { isRecording.value = true }

  recognitionInstance.onresult = (event) => {
    let interim = ''
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const text = pickBestAlternative(event.results[i])
      if (event.results[i].isFinal) finalTranscript += text + ' '
      else interim += text
    }
    inputText.value = (finalTranscript + interim).trim()  // 边说边显示
  }

  recognitionInstance.onerror = (event) => {
    console.error("语音识别报错:", event.error)
    // no-speech 只是一段静音，continuous 模式下浏览器自己会继续监听，不当成真正的错误处理
    if (event.error === 'no-speech') return
    isRecording.value = false
    // 把错误原因明确告诉用户，而不是静默失败
    const msgs = {
      'not-allowed': t.value.voiceNoPermission,
      'service-not-allowed': t.value.voiceNoPermission,
      'audio-capture': t.value.voiceNoMic,
      'network': t.value.voiceNetwork,
    }
    alert(msgs[event.error] || `${t.value.voiceError}: ${event.error}`)
  }

  recognitionInstance.onend = () => {
    isRecording.value = false
    // 只有用户主动点停止、且确实识别到内容时，才自动发送；避免浏览器静默中断时误发空内容
    if (stoppedManually && inputText.value.trim()) {
      handleParse()
    }
  }

  try {
    recognitionInstance.start()
  } catch (e) {
    isRecording.value = false
  }
}

// ---------------- 统一发送逻辑 ----------------
const sendToBackend = async (imageBase64 = null, context = null) => {
  if (!inputText.value && !imageBase64) return
  if (loading.value || selectionPending.value) return
  cancelMenu()
  const originalRequest = inputText.value || ''
  const wasLinkedStep = advancingLinkedStep
  if (advancingLinkedStep) linkedStepActive = true
  const useLinkedPlace = linkedPlace.value && (linkedStepActive || /(?:this|that|previous|last|the same|this place|there|here|刚才|之前|上家|这家|那家|这里|那里|附近|旁边)/i.test(originalRequest))
  const link = useLinkedPlace ? linkedPlace.value : null
  context = { ...(context || {}), ...(link ? { linked_place: { name: link.name, city: link.city || '' } } : {}), ...((linkedStepActive || pendingSteps.value.length) && linkedRequest.value ? { linked_request: linkedRequest.value } : {}) }
  advancingLinkedStep = false

  loading.value = true
  result.value = null
  resetRouteState()

  // 把当前用户输入记入历史
  const currentUserMsg = inputText.value || "（上传了图片）"
  chatHistory.value.push({ "role": "user", "content": currentUserMsg })

  try {
    let data = null

    if (imageBase64) {
      // 图片场景：视觉模型，走普通（非流式）接口
      const response = await fetch('/classic-agent/api/parse_intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: inputText.value,
          image_base64: imageBase64,
          source_language: preferences.value.source, target_language: preferences.value.target, ui_language: uiLang.value,
          history: chatHistory.value
        })
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const resData = await response.json()
      if (resData.code !== 200) throw new Error('AI service unavailable; please retry')
      data = resData.data
    } else {
      // 文字场景：走流式接口，SSE 逐块接收
      const response = await fetch('/classic-agent/api/parse_intent/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: inputText.value,
          history: chatHistory.value,
          context,
          source_language: preferences.value.source, target_language: preferences.value.target, ui_language: uiLang.value
        })
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)

      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''
      let fullText = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const events = buffer.split('\n\n')
        buffer = events.pop() // 最后一段可能不完整，留到下一轮
        for (const evt of events) {
          if (!evt.startsWith('data: ')) continue
          const payload = evt.slice(6)
          if (payload === '[DONE]') continue
          const parsed = JSON.parse(payload)
          if (parsed.error) throw new Error(parsed.error)
          if (parsed.delta) {
            fullText += parsed.delta
            // 流式预览：实时展示正在生成的推荐理由/问题
            streamText.value = extractPartialQuestion(fullText)
          }
          // 后端在流结束后推送 final：已解析 + 兜底 + 护栏 + 补齐 next_action 的完整结果
          if (parsed.final) data = parsed.final
        }
      }
      if (!data) throw new Error("No final result received")
    }

    result.value = data

    // 成功出卡后自动播放中文语音：游客可直接把手机举给店员听（浏览器若限制自动播放，语音按钮仍可手动点）
    // 只有当场出示给店员的卡才自动朗读；问路不出卡，找店的卡是到店后才用
    if (data?.status === 'success' && data.card_content?.zh && data.next_action?.type === 'show_to_staff') {
      speakText(data.localized_card?.target || data.card_content.zh, languages.find(l=>l.code===data.localized_card?.target_language)?.voice || 'zh-CN')
    }

    // 问路导航：拉取真实换乘路线（哪一站上车/换乘/下车），走浏览器定位 + 后端调高德
    // 找店：搜出最近的几家，地图/打车按钮直接指向选中的那家
    const na = data?.status === 'success' ? data.next_action : null
    if (na?.type === 'navigate' && na.query) {
      fetchRoute({ destination: na.query, origin: na.origin || link?.name, city: na.city || link?.city })
    } else if (na?.type === 'search_map' && na.query) {
      fetchNearby(na.query, na.origin || link?.name, na.city || link?.city, (!na.origin || na.origin===link?.name) ? link : null)
    }

    // 把大模型的回复也记入历史
    if (data) {
      if (data.intent_type) lastIntentType.value = data.intent_type
      if (data.status === 'clarify') {
        lastClarifyQuestion.value = data.question || ''
        chatHistory.value.push({ "role": "assistant", "content": `追问：${data.question}，选项：${data.quick_replies?.join(', ') || ''}` })
      } else if (data.status === 'success') {
        linkedStepActive = false
        lastClarifyQuestion.value = ''
        chatHistory.value.push({ "role": "assistant", "content": `生成执行卡：${data.card_content?.zh}` })
      }
    }
  } catch (error) {
    if (wasLinkedStep) pendingSteps.value.unshift(originalRequest)
    console.error("请求失败:", error)
    alert(t.value.requestFailed + error.message)
    chatHistory.value.pop() // 出错回退
  } finally {
    loading.value = false
    streamText.value = ''
    if (fileInput.value) fileInput.value.value = ''
    inputText.value = '' // 清空输入框，准备下一轮
  }
}

const continueLinkedStep = () => {
  if (!pendingSteps.value.length || loading.value) return
  inputText.value = pendingSteps.value.shift()
  advancingLinkedStep = true
  lastClarifyQuestion.value = ''
  handleParse()
}
const handleParse = () => {
  if (!advancingLinkedStep && !lastClarifyQuestion.value) {
    const original = inputText.value.trim()
    const parts = original.split(/\s+(?:and then|then|after that)\s+|(?:然后|接着|之后再|再去)/i).map(x=>x.trim()).filter(Boolean)
    const domain = /(?:餐|吃|菜|饭|奶茶|咖啡|地图|路线|门票|票|景点|restaurant|food|eat|order|tea|coffee|map|route|ticket|visit)/i
    if (parts.length > 1 && parts.every(x=>domain.test(x))) {
      linkedRequest.value = original
      pendingSteps.value = parts.slice(1)
      inputText.value = parts[0]
    } else { pendingSteps.value = []; linkedRequest.value = '' }
  }
  choiceSubmission=false
  // 若正处于追问环节，用户手输的回答也绑定到该问题上（并带上场景粘性）
  const context = lastClarifyQuestion.value
    ? { answering: lastClarifyQuestion.value, intent_type: lastIntentType.value }
    : null
  sendToBackend(null, context)
}

// 处理点击快捷选项
const handleQuickReply = (reply, originalContext = null) => {
  // 如果用户点击了 "other"、"其他"，引导自由输入（纯前端处理，不调用大模型）
  if (reply.toLowerCase().includes('other') || reply.includes('其他') || reply===c('Other','其他')) {
    inputText.value = ''
    if (inputRef.value) inputRef.value.focus()
    alert(t.value.otherPrompt)
    return
  }

  // 快捷回答是对上一个追问的回答：带上 context，让后端把它绑定到问题上，
  // 避免 "饮料" 这类简短回答被大模型当成一个全新的需求；同时带上场景粘性供路由继承
  const context = originalContext || (lastClarifyQuestion.value
    ? { answering: lastClarifyQuestion.value, intent_type: lastIntentType.value }
    : null)
  inputText.value = reply
  choiceSubmission=true
  sendToBackend(null, context)
}

// ---------------- TTS 语音播放 ----------------
const speakText = (text, lang = 'zh-CN') => {
  if (!text) return
  try {
    window.speechSynthesis.cancel() // 先停掉上一段，避免连续出卡时语音重叠
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = lang
    window.speechSynthesis.speak(utterance)
  } catch (e) {
    // 浏览器自动播放限制：静默失败，用户仍可手动点击语音按钮
  }
}

// 切换界面语言（EN ⇄ 中）；语音识别语言随界面语言自动联动
const languageGlyph=code=>({zh:'文',en:'A',es:'E',hi:'अ',ar:'ع',pt:'P',fr:'F',ru:'Я',ja:'あ',ko:'한'}[code]||code)
const languagePair=computed(()=>{
 const current=uiLang.value,other=preferences.value.source!==current?preferences.value.source:preferences.value.target!==current?preferences.value.target:current==='zh'?'en':'zh'
 return ['en','zh'].includes(current)&&['en','zh'].includes(other)?['zh','en']:[current,other]
})
const activeLanguageSide=computed(()=>languagePair.value.indexOf(uiLang.value))
const languageButtonLabel=computed(()=>c('Switch language: ','切换语言：')+languagePair.value.map(code=>languages.find(l=>l.code===code)?.name||code).join(' / '))
const toggleUiLang = () => {uiLang.value=languagePair.value[1-activeLanguageSide.value]}

// 卡片选择、分支记录和界面状态。
const composerFocused=ref(false)
const headerProgress=ref(0)
const headerHidden=computed(()=>headerProgress.value>.985)
const lastRequest=ref(''),currentRequestIsChoice=ref(false)
let choiceSubmission=false
const requestCounter=ref(0)
const pastTurns=ref([])
const optionsOpen=ref(false)
const trayOccupiesSpace=ref(false)
let pendingTrayChoice=null
watch(optionsOpen,value=>{if(value)trayOccupiesSpace.value=true},{flush:'sync'})
function onTrayClosed(){
 const commit=pendingTrayChoice;pendingTrayChoice=null
 // 切换卡片时保留滚动位置。
 if(commit)commit()
 else {trayOccupiesSpace.value=false;scrollLatest()}
}
const trayHeight=ref(310)
const chatScroller=ref(null)
const dockRef=ref(null)
const resultView=ref(null)
const dockHeight=ref(150)
const keyboardInset=ref(0)
const viewportHeight=ref(window.innerHeight)
const reducedMotion=useReducedMotion()
const spring={type:'spring',stiffness:250,damping:25,mass:.85}
const c=(en,zh)=>translate(uiLang.value,en,zh)
const choiceRecords=shallowRef([]),selectionPending=ref(false)
const branches=shallowRef({}),foldingFrom=ref(null),foldHeights=ref({})
let choiceCounter=0,choiceTimer,branchTimer,restoringBranch=false,responseOptionsArmed=true
const choicesFor=turnId=>choiceRecords.value.filter(record=>record.turnId===turnId)
const branchInfo=id=>({total:branches.value[id]?.versions.length||1,current:(branches.value[id]?.active||0)+1})
const foldTurnStyle=id=>isFoldingTurn(id)?{'--fold-height':(foldHeights.value[id]||0)+'px'}:{}
const isFoldingTurn=id=>foldingFrom.value!==null&&(foldingFrom.value.turnId===null||id>foldingFrom.value.turnId)
const conversationActive=computed(()=>!!(result.value||loading.value||lastRequest.value||pastTurns.value.length||choiceRecords.value.length))
let lastScrollTop=0,userScrollUntil=0,automaticScrollUntil=0,headerTarget=0,headerFrame=0,headerStamp=0,headerSettleTimer
const headerStyle=computed(()=>({transform:`translate(-50%,calc(${(-headerProgress.value*100).toFixed(3)}% - ${(headerProgress.value*30).toFixed(3)}px))`,opacity:1-headerProgress.value,filter:reducedMotion.value?'none':`blur(${(headerProgress.value*6).toFixed(3)}px)`}))
function animateHeader(stamp){
 const dt=Math.min(40,stamp-(headerStamp||stamp-16));headerStamp=stamp
 const tau=performance.now()<userScrollUntil?180:270
 headerProgress.value+= (headerTarget-headerProgress.value)*(1-Math.exp(-dt/tau))
 if(Math.abs(headerTarget-headerProgress.value)<.001){headerProgress.value=headerTarget;headerFrame=0;headerStamp=0;return}
 headerFrame=requestAnimationFrame(animateHeader)
}
function targetHeader(value){
 headerTarget=Math.min(1,Math.max(0,value))
 if(reducedMotion.value){headerProgress.value=headerTarget;return}
 if(!headerFrame)headerFrame=requestAnimationFrame(animateHeader)
}
function onUserScroll(){
 lastScrollTarget=null
 if(performance.now()>userScrollUntil)headerTarget=headerProgress.value
 userScrollUntil=performance.now()+220;automaticScrollUntil=0;clearTimeout(headerSettleTimer)
}
function onScrollKey(e){if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))onUserScroll()}
function onChatScroll(e){
 const top=Math.max(0,e.currentTarget.scrollTop),delta=top-lastScrollTop;lastScrollTop=top
 if(!conversationActive.value||top<16||settingsOpen.value){targetHeader(0);return}
 if(performance.now()>userScrollUntil||performance.now()<automaticScrollUntil||Math.abs(delta)<.5)return
 targetHeader(headerTarget+delta/110)
 clearTimeout(headerSettleTimer)
 headerSettleTimer=setTimeout(()=>targetHeader(headerTarget>.5?1:0),240)
}
watch(conversationActive,()=>{targetHeader(0);lastScrollTop=chatScroller.value?.scrollTop||0;userScrollUntil=0})
watch(settingsOpen,value=>{if(value)targetHeader(0)})
const shellStyle=computed(()=>({'--dock-height':dockHeight.value+'px','--keyboard-inset':keyboardInset.value+'px','--viewport-height':viewportHeight.value+'px'}))
const starterItems=computed(()=>[
 {id:'taste',icon:Coffee,color:'peach',label:c('Eat & drink','吃点喝点'),hint:c('Order a drink…','想喝点什么？'),prompt:c('Order a drink…','想喝点什么？')},
 {id:'nearby',icon:MapPin,color:'mint',label:c('Find nearby','发现附近'),hint:c('Find a store…','附近的便利店？'),prompt:c('Find a store…','附近的便利店？')},
 {id:'route',icon:TrainFront,color:'sky',label:c('Getting around','轻松出行'),hint:c('Find a route…','想去哪里？'),prompt:c('Find a route…','想去哪里？')},
 {id:'stay',icon:BedDouble,color:'lilac',label:c('Stays & flights','住宿与航班'),hint:c('Book a hotel…','想住在哪里？'),prompt:c('Book a hotel…','想住在哪里？')}
])
const selectedStarter=ref('')
const activeStarter=computed(()=>starterItems.value.find(item=>item.id===selectedStarter.value))
const continueItem=computed(()=>({id:'continue',icon:MessageCircle,color:'lilac',label:c('Keep talking','继续提问'),action:'continue'}))
const optionItems=computed(()=>{
 const r=result.value
 if(r?.status==='clarify')return(r.quick_replies||[]).map((label,i)=>({label,color:['peach','mint','sky','lilac'][i%4]}))
 if(r?.status==='success'){
  if(r.menu)return[
   {id:'photo',icon:Camera,color:'sky',label:c('Translate another menu','翻译另一张菜单'),action:'menu-photo'},
   ...(r.menu.stage!=='done'?[{id:'stop',icon:SquarePen,color:'peach',label:c('Stop reading','停止读取'),action:'menu-stop'}]:[]),
   continueItem.value,{id:'new',icon:SquarePen,color:'mint',label:c('New conversation','开启新对话'),action:'new'}]
  if(r.next_action?.type==='book_online')return[
   ...(r.next_action.booking?.url?[{id:'book',icon:Ticket,color:'sky',label:c('Official website','官方网站'),href:r.next_action.booking.url}]:[]),
   continueItem.value,{id:'new',icon:SquarePen,color:'mint',label:c('New conversation','开启新对话'),action:'new'}]
  if(r.next_action?.type==='info')return[
   continueItem.value,{id:'new',icon:SquarePen,color:'mint',label:c('New conversation','开启新对话'),action:'new'}]
  if(isRouteCard.value){
   if(routeInfo.value?.reason==='cross_city')return[
    {id:'train',icon:TrainFront,color:'sky',label:c('Book a train','预订火车票'),href:'https://www.trip.com/trains/china/'},
    {id:'flight',icon:Ticket,color:'peach',label:c('Book a flight','预订机票'),href:'https://www.trip.com/flights/'},
    continueItem.value,{id:'new',icon:SquarePen,color:'mint',label:c('New conversation','开启新对话'),action:'new'}]
   return[
    {id:'amap',icon:MapPin,color:'mint',label:t.value.amapName,href:amapNavUrl.value},
    {id:'baidu',icon:Navigation,color:'sky',label:t.value.baiduName,href:baiduNavUrl.value},
    {id:'didi',icon:CarFront,color:'peach',label:c('Call a car','滴滴叫车'),href:didiUrl.value},continueItem.value]
  }
  if(r.next_action?.type==='trip_com')return[
   {id:'trip',icon:Ticket,color:'sky',label:c('Open Trip.com','前往 Trip.com'),href:'https://www.trip.com'},
   {id:'show',icon:Expand,color:'mint',label:c('Show the card','全屏展示'),action:'show'},
   continueItem.value,{id:'new',icon:SquarePen,color:'peach',label:c('New conversation','开启新对话'),action:'new'}]
  return[
   {id:'show',icon:Expand,color:'sky',label:c('Show the card','全屏出示'),action:'show'},
   {id:'zh',icon:Volume2,color:'mint',label:result.value?.localized_card?.target?c('Play translation','播放译文'):c('Play Chinese','播放中文'),action:'speak-zh'},
   {id:'en',icon:Volume2,color:'peach',label:result.value?.localized_card?.source?c('Play original','播放原文'):c('Play English','播放英文'),action:'speak-en'},continueItem.value]
 }
 return starterItems.value
})
const optionQuestion=computed(()=>result.value?.status==='clarify'?result.value.question:result.value?.status==='success'?c('Make your next move.','接下来，这样做。'):c('Where shall we begin?','这一次，从哪里开始？'))
function toggleOptions(){if(!loading.value&&!selectionPending.value)optionsOpen.value=!optionsOpen.value}
let previewTimer
function answerOption(item){
 if(loading.value||selectionPending.value)return
 const items=optionItems.value.map(option=>({...option}))
 let selected=items.findIndex(option=>(item.id&&option.id===item.id)||option.label===item.label)
 if(selected<0){items.push({...item});selected=items.length-1}
 const record={id:'choice-'+(++choiceCounter),turnId:lastRequest.value||result.value?requestCounter.value:null,question:optionQuestion.value,items,selected,context:result.value?.status==='clarify'?{answering:result.value.question,intent_type:lastIntentType.value||result.value.intent_type}:null}
 const commit=()=>{
  choiceRecords.value=[...choiceRecords.value,record]
  branches.value={...branches.value,[record.id]:{base:captureConversation(),versions:[null],active:0}}
  scheduleChoice(item,record)
 }
 selectionPending.value=true
 if(optionsOpen.value){pendingTrayChoice=commit;optionsOpen.value=false}
 else commit()
}
const copyState=value=>value==null?value:JSON.parse(JSON.stringify(value))
function captureConversation(){
 return {result:copyState(result.value),pastTurns:copyState(pastTurns.value),lastRequest:lastRequest.value,userIsChoice:currentRequestIsChoice.value,requestCounter:requestCounter.value,history:copyState(chatHistory.value),clarify:lastClarifyQuestion.value,intent:lastIntentType.value,starter:selectedStarter.value,records:choiceRecords.value.map(r=>({...r,items:r.items.map(item=>({...item}))})),route:copyState(routeInfo.value),nearby:copyState(nearbyInfo.value),routeError:routeError.value,nearbyError:nearbyError.value,place:selectedPlaceIndex.value,names:copyState(llmNames.value),branchActive:Object.fromEntries(Object.entries(branches.value).map(([id,b])=>[id,b.active]))}
}
function restoreConversation(state,focusId){
 cancelMenu()
 restoringBranch=true;responseOptionsArmed=false;optionsOpen.value=false;window.speechSynthesis?.cancel();resetRouteState()
 pastTurns.value=copyState(state.pastTurns);lastRequest.value=state.lastRequest;currentRequestIsChoice.value=!!state.userIsChoice;requestCounter.value=state.requestCounter;chatHistory.value=copyState(state.history);lastClarifyQuestion.value=state.clarify;lastIntentType.value=state.intent;selectedStarter.value=state.starter;choiceRecords.value=state.records.map(r=>({...r,items:r.items.map(item=>({...item}))}));result.value=copyState(state.result);routeInfo.value=copyState(state.route);nearbyInfo.value=copyState(state.nearby);routeError.value=state.routeError;nearbyError.value=state.nearbyError;selectedPlaceIndex.value=state.place;llmNames.value=copyState(state.names);inputText.value='';streamText.value=''
 branches.value=Object.fromEntries(Object.entries(branches.value).map(([id,b])=>[id,{...b,active:state.branchActive[id]??b.active}]))
 if(result.value?.menu&&result.value.menu.stage!=='done'){result.value.menu.stage='done';result.value.menu.error='cancelled'}
 nextTick(()=>{restoringBranch=false;optionsOpen.value=false;resizeInput();if(focusId)chatScroller.value?.querySelector(`[data-choice-id="${focusId}"]`)?.scrollIntoView({block:'center',behavior:reducedMotion.value?'auto':'smooth'})})
}
function rememberBranch(id){
 const b=branches.value[id];if(!b)return
 const versions=[...b.versions];versions[b.active]=captureConversation();branches.value={...branches.value,[id]:{...b,versions}}
}
function foldAfter(record,done){
 foldHeights.value=Object.fromEntries([...(chatScroller.value?.querySelectorAll('[data-turn-id]')||[])].map(el=>[el.dataset.turnId,el.getBoundingClientRect().height]));selectionPending.value=true;optionsOpen.value=false;foldingFrom.value={id:record.id,turnId:record.turnId};targetHeader(0)
 nextTick(()=>chatScroller.value?.querySelector(`[data-choice-id="${record.id}"]`)?.scrollIntoView({block:'center',behavior:reducedMotion.value?'auto':'smooth'}))
 clearTimeout(branchTimer);branchTimer=setTimeout(()=>{done();foldingFrom.value=null;selectionPending.value=false},reducedMotion.value?0:650)
}
function reselectRecord(record){
 if(loading.value||selectionPending.value)return
 rememberBranch(record.id)
 foldAfter(record,()=>{const b=branches.value[record.id];restoreConversation(b.base,record.id);choiceRecords.value=choiceRecords.value.map(r=>r.id===record.id?{...r,selected:null}:r)})
}
function switchBranch(record,direction){
 if(loading.value||selectionPending.value)return
 const b=branches.value[record.id],index=b?.active+direction
 if(!b||index<0||index>=b.versions.length||!b.versions[index])return
 rememberBranch(record.id)
 foldAfter(record,()=>{const current=branches.value[record.id];restoreConversation(current.versions[index],record.id);branches.value={...branches.value,[record.id]:{...branches.value[record.id],active:index}}})
}
function pickRecorded(record,item,index){
 if(loading.value||selectionPending.value)return
 const b=branches.value[record.id]
 if(b){branches.value={...branches.value,[record.id]:{...b,versions:[...b.versions,null],active:b.versions.length}}}
 const updated={...record,selected:index}
 choiceRecords.value=choiceRecords.value.map(r=>r.id===record.id?updated:r)
 scheduleChoice(item,updated)
}
function scheduleChoice(item,record){
 selectionPending.value=true;scrollLatest()
 clearTimeout(choiceTimer)
 choiceTimer=setTimeout(()=>{choiceRecords.value=choiceRecords.value.map(r=>r.id===record.id?{...r,animated:true}:r);selectionPending.value=false;runOption(item,record.context);if(!loading.value)nextTick(()=>{trayOccupiesSpace.value=optionsOpen.value;scrollLatest()})},reducedMotion.value?0:620)
}
function runOption(item,originalContext=null){
 if(loading.value)return
 optionsOpen.value=false
 if(item.href)return
 if(item.action){
  if(item.action==='menu-photo'){choosePhotoMode('menu');return}
  if(item.action==='menu-stop'){cancelMenu();return}
  if(item.action==='show')resultView.value?.showCard()
  else if(item.action==='speak-zh')speakText(result.value?.localized_card?.target||result.value?.card_content?.zh,languages.find(l=>l.code===result.value?.localized_card?.target_language)?.voice||'zh-CN')
  else if(item.action==='speak-en')speakText(result.value?.localized_card?.source||result.value?.card_content?.en,languages.find(l=>l.code===result.value?.localized_card?.source_language)?.voice||'en-US')
  else if(item.action==='new')newJourney()
  else nextTick(()=>inputRef.value?.focus())
  return
 }
 if(item.prompt){selectedStarter.value=item.id;nextTick(()=>inputRef.value?.focus());return}
 if(item.label.toLowerCase().includes('other')||item.label.includes('其他')||item.label===c('Other','其他')){inputText.value='';nextTick(()=>inputRef.value?.focus());return}
 if(designPreview){
  inputText.value=item.label;choiceSubmission=true;loading.value=true;result.value=null
  const canonical=['Morning','Afternoon','Evening'].find(k=>item.label===c(k)||item.label===k)||'Morning'
  const slotZh={Morning:'上午',Afternoon:'下午',Evening:'晚上'}[canonical]
  const slotEn=canonical.toLowerCase()
  previewTimer=setTimeout(()=>{result.value={status:'success',localized_ui:{language:uiLang.value,instruction:c('Please show this to the staff','请将这张卡片出示给店员')},card_content:{zh:`你好，我想预订${slotZh}的参观时段，谢谢。`,en:`Hello, I would like to book the ${slotEn} visiting slot, please.`},next_action:{type:'show_to_staff',instruction:{zh:'确认信息后，将卡片出示给工作人员。',en:'Check the details, then show this card to the staff.'}}};loading.value=false;inputText.value=''},1600)
 }else handleQuickReply(item.label,originalContext)
}
function launchExample(card){
 if(loading.value)return
 newJourney();inputText.value=cardText(card,'prompt',uiLang.value,defaultCards)
 nextTick(()=>{resizeInput();handleParse()})
}
function newJourney(){
 if(loading.value)return
 linkedPlace.value=null;pendingSteps.value=[];linkedRequest.value='';advancingLinkedStep=false;linkedStepActive=false
 cancelMenu();photoPickerOpen.value=false
 pendingTrayChoice=null;trayOccupiesSpace.value=false;lastScrollTarget=null;clearTimeout(previewTimer);clearTimeout(choiceTimer);clearTimeout(branchTimer);selectionPending.value=false;choiceRecords.value=[];branches.value={};foldingFrom.value=null;targetHeader(0)
 if(recognitionInstance){recognitionInstance.onresult=null;recognitionInstance.onerror=null;recognitionInstance.onend=null;try{recognitionInstance.abort()}catch{}recognitionInstance=null;isRecording.value=false}
 selectedStarter.value='';result.value=null;inputText.value='';chatHistory.value=[];lastClarifyQuestion.value='';lastIntentType.value='';lastRequest.value='';currentRequestIsChoice.value=false;choiceSubmission=false;pastTurns.value=[];optionsOpen.value=false;resetRouteState()
 window.speechSynthesis?.cancel()
 nextTick(()=>{resizeInput();chatScroller.value?.scrollTo({top:0,behavior:'smooth'})})
}
function resizeInput(){const el=inputRef.value;if(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,100)+'px'}}
const summarize=(r)=>r?.question||r?.card_content?.[uiLang.value]||r?.next_action?.query||c('Your next step is ready.','你的下一步已准备好。')
let latestScrollFrame=0,lastScrollTarget=null
const scrollLatest=()=>{
 if(selectionPending.value||latestScrollFrame)return
 nextTick(()=>{
 if(latestScrollFrame||selectionPending.value)return
 latestScrollFrame=requestAnimationFrame(()=>{
 latestScrollFrame=0
 const scroll=chatScroller.value
 if(!scroll||selectionPending.value)return
 automaticScrollUntil=performance.now()+800
 const response=scroll.querySelector('.response-surface')
 const top=optionsOpen.value&&result.value?.status==='success'&&response
  ?scroll.scrollTop+response.getBoundingClientRect().top-scroll.getBoundingClientRect().top-8
  :scroll.scrollHeight
 const target=Math.max(0,Math.min(top,scroll.scrollHeight-scroll.clientHeight))
 if(lastScrollTarget!==null&&Math.abs(target-lastScrollTarget)<2)return
 lastScrollTarget=target
 scroll.scrollTo({top:target,behavior:reducedMotion.value?'auto':'smooth'})
 })
 })
}
function onResponseReady(){
 if(loading.value||selectionPending.value||restoringBranch||!responseOptionsArmed)return
 if(result.value?.menu||['book_online','info'].includes(result.value?.next_action?.type)){responseOptionsArmed=false;scrollLatest();return}
 if(result.value?.status!=='success')trayOccupiesSpace.value=optionsOpen.value
 if(!loading.value&&result.value?.status==='success'){optionsOpen.value=true;responseOptionsArmed=false}
 scrollLatest()
}
watch(loading,value=>{
 if(value){
  responseOptionsArmed=true
  const previousTurn=requestCounter.value
  requestCounter.value++
  if(lastRequest.value&&result.value)pastTurns.value.push({id:previousTurn,user:lastRequest.value,answer:summarize(result.value),userIsChoice:currentRequestIsChoice.value})
  currentRequestIsChoice.value=choiceSubmission;choiceSubmission=false
  lastRequest.value=inputText.value||c('A photo from my journey','旅途中的一张照片')
  optionsOpen.value=false
 }
 scrollLatest()
},{flush:'sync'})
watch(result,value=>{
 if(restoringBranch)return
 if(value?.status==='clarify')optionsOpen.value=true
 scrollLatest()
})
watch([trayOccupiesSpace,trayHeight],()=>{if(conversationActive.value)scrollLatest()})
watch(inputText,()=>nextTick(resizeInput))
let dockObserver
function updateViewport(){
 const vv=window.visualViewport
 viewportHeight.value=vv?.height||window.innerHeight
 keyboardInset.value=Math.max(0,window.innerHeight-(vv?.height||window.innerHeight)-(vv?.offsetTop||0))
}
onMounted(()=>{
 dockObserver=new ResizeObserver(()=>{dockHeight.value=(dockRef.value?.getBoundingClientRect().height||130)+22})
 if(dockRef.value)dockObserver.observe(dockRef.value)
 window.visualViewport?.addEventListener('resize',updateViewport)
 window.visualViewport?.addEventListener('scroll',updateViewport)
 window.addEventListener('resize',updateViewport)
 updateViewport()
})
onUnmounted(()=>{cancelMenu();cancelAnimationFrame(latestScrollFrame);pendingTrayChoice=null;cancelAnimationFrame(headerFrame);clearTimeout(headerSettleTimer);clearTimeout(choiceTimer);clearTimeout(branchTimer);dockObserver?.disconnect();clearTimeout(previewTimer);window.visualViewport?.removeEventListener('resize',updateViewport);window.visualViewport?.removeEventListener('scroll',updateViewport);window.removeEventListener('resize',updateViewport)})

// 设计预览通过 URL 指定状态，便于检查布局。
const previewParams = new URLSearchParams(window.location.search)
const designPreview = previewParams.get('ui-preview')
if(previewParams.has('ui-lang')&&languages.some(l=>l.code===previewParams.get('ui-lang')))uiLang.value=previewParams.get('ui-lang')
if (designPreview === 'card') {
  result.value = { status:'success', intent_type:'drink', question:'', card_content:{ zh:'你好，我想要一杯茉莉奶茶，少糖、少冰，谢谢。', en:'Hello, one jasmine milk tea, low sugar and less ice, please.' }, next_action:{ type:'show_to_staff', instruction:{ zh:'请将这张卡片出示给店员，或播放中文语音。', en:'Show this card to the staff, or play the Chinese audio.' } } }
  lastRequest.value = 'A jasmine milk tea, not too sweet.'
} else if (designPreview === 'clarify') {
  lastRequest.value = 'I would like to visit the museum.'
  result.value = { status:'clarify', intent_type:'ticket', question:c('Which time slot would you like?','你希望预订哪个时间段？'), quick_replies:['Morning','Afternoon','Evening','Other'].map(label=>c(label,{Morning:'上午',Afternoon:'下午',Evening:'晚上',Other:'其他'}[label])) }
} else if (designPreview === 'loading') {
  inputText.value = 'I would like something fruity, not too sweet.'
  loading.value = true
  inputText.value = ''
} else if (designPreview === 'route' || designPreview === 'nearby') {
  // 预览使用静态样例。
  const names = { '南京东路': 'East Nanjing Road', '人民广场': "People’s Square", '地铁2号线': 'Metro Line 2', '全家便利店': 'FamilyMart', '罗森便利店': 'Lawson', '便利蜂': 'Bianlifeng' }
  llmNames.value = names
  Object.keys(names).forEach(name => requestedNames.add(name))
  if (designPreview === 'route') {
    result.value = { status:'success', next_action:{ type:'navigate', query:'南京东路', origin:'人民广场' } }
    routeInfo.value = { ok:true, city:'上海', origin_name:'人民广场', origin_lon:121.475, origin_lat:31.232, destination_name:'南京东路', destination_lon:121.484, destination_lat:31.239, duration_min:18, distance_km:2.1, cost_cny:3, steps:[{type:'walk',distance_m:320,duration_min:5},{type:'metro',line:'地铁2号线',from:'人民广场',to:'南京东路',via_num:0,duration_min:4},{type:'walk',distance_m:560,duration_min:9}] }
    lastRequest.value = 'How do I get to East Nanjing Road?'
  } else {
    result.value = { status:'success', next_action:{ type:'search_map', query:'便利店' } }
    nearbyInfo.value = { ok:true, city:'上海', places:[{name:'全家便利店',distance_m:180,lon:121.47,lat:31.23},{name:'罗森便利店',distance_m:350,lon:121.471,lat:31.231},{name:'便利蜂',distance_m:620,lon:121.472,lat:31.232}] }
    lastRequest.value = 'Where is the nearest convenience store?'
  }
}

</script>

<style scoped>.classic-notice{font-size:12px;color:#60758b;line-height:1.5;margin:0 0 10px}</style>

<style scoped>.linked-next{display:block;margin:14px auto;padding:11px 20px;border:0;border-radius:16px;background:#337fe1;color:white;font-weight:600}</style>
