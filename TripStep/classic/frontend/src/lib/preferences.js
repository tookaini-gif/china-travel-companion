import {ref,watch} from 'vue'
export const languages=[
 {code:'en',name:'English',voice:'en-US'}, {code:'zh',name:'中文',voice:'zh-CN'},
 {code:'es',name:'Español',voice:'es-ES'}, {code:'hi',name:'हिन्दी',voice:'hi-IN'},
 {code:'ar',name:'العربية',voice:'ar-SA'}, {code:'pt',name:'Português',voice:'pt-BR'},
 {code:'fr',name:'Français',voice:'fr-FR'}, {code:'ru',name:'Русский',voice:'ru-RU'},
 {code:'ja',name:'日本語',voice:'ja-JP'}, {code:'ko',name:'한국어',voice:'ko-KR'}
]
export const defaultCards=[
 {id:'pearl',title:'从校园，到云端',titleEn:'From campus to the clouds',tag:'上海 · 路线',tagEn:'SHANGHAI · GETTING AROUND',image:'/images/pearl.jpg',prompt:'我在上海复旦大学邯郸校区，去东方明珠怎么走？',promptEn:'How do I get from Fudan University Handan Campus in Shanghai to the Oriental Pearl Tower?'},
 {id:'bund',title:'把夜晚交给外滩',titleEn:'A night along the Bund',tag:'上海 · 城市漫游',tagEn:'SHANGHAI · EXPLORE',image:'/images/bund.jpg',prompt:'我在上海人民广场，想去外滩看夜景，怎么走？',promptEn:'How do I get from People’s Square in Shanghai to the Bund for the night view?'},
 {id:'fudan',title:'下一站，复旦大学',titleEn:'Next stop, Fudan University',tag:'上海 · 我的日常',tagEn:'SHANGHAI · EVERYDAY',image:'/images/fudan.jpg',prompt:'请规划从我当前位置到上海复旦大学江湾校区的路线。',promptEn:'Please find a route from my current location to Fudan University Jiangwan Campus, Shanghai.'},
 {id:'tea',title:'甜度，刚刚好',titleEn:'Just the right sweetness',tag:'饮品 · 点单',tagEn:'DRINKS · ORDER',image:'/images/tea.jpg',prompt:'我想要一杯珍珠奶茶，少糖、少冰。',promptEn:'I would like a bubble milk tea, low sugar and less ice.'},
 {id:'dumpling',title:'尝一口上海',titleEn:'A little taste of Shanghai',tag:'美食 · 点餐',tagEn:'FOOD · ORDER',image:'/images/dumpling.jpg',prompt:'我想点一笼小笼包，不加辣。',promptEn:'I would like one basket of xiaolongbao, no chilli, please.'},
 {id:'coffee',title:'旅途中的咖啡时间',titleEn:'A moment for coffee',tag:'咖啡 · 点单',tagEn:'COFFEE · ORDER',image:'/images/coffee.jpg',prompt:'我想要一杯热卡布奇诺，不额外加糖。',promptEn:'One hot cappuccino with no added sugar, please.'},
 {id:'stay',title:'在上海，住一晚',titleEn:'Make yourself at home',tag:'上海 · 酒店',tagEn:'SHANGHAI · STAYS',image:'/images/pearl.jpg',prompt:'我想预订上海的酒店。',promptEn:'I would like to book a hotel in Shanghai.'},
 {id:'wall',title:'与长城相遇',titleEn:'Meet the Great Wall',tag:'北京 · 门票',tagEn:'BEIJING · TICKETS',image:'/images/great-wall.jpg',prompt:'我持有外国护照，想购买明天上午八达岭长城的成人门票。',promptEn:'I have a foreign passport and would like an adult ticket for Badaling Great Wall tomorrow morning.'}
]
const KEY='china-companion-preferences-v3'
function read(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch{return null}}
const stored=read(),valid=code=>languages.some(l=>l.code===code)
const validImage=s=>typeof s==='string'&&(s.startsWith('/images/')||/^data:image\/(jpeg|png|webp);base64,/.test(s))
const cleanCard=(c,i)=>({id:String(c.id||'custom-'+i),title:String(c.title||'快捷指令').slice(0,70),titleEn:String(c.titleEn||c.title||'Quick request').slice(0,100),tag:String(c.tag||'我的快捷指令').slice(0,50),tagEn:String(c.tagEn||'MY SHORTCUT').slice(0,70),prompt:String(c.prompt||'').slice(0,1500),promptEn:String(c.promptEn||c.prompt||'').slice(0,1500),image:validImage(c.image)?c.image:'/images/pearl.jpg'})
export const preferences=ref({source:valid(stored?.source)?stored.source:'en',target:valid(stored?.target)?stored.target:'zh',uiLang:valid(stored?.uiLang)?stored.uiLang:'en',autoplay:stored?.autoplay!==false,cards:Array.isArray(stored?.cards)&&stored.cards.length?stored.cards.slice(0,20).map(cleanCard):structuredClone(defaultCards)})
export const storageError=ref('')
export function savePreferences(value){
 try{const serialized=JSON.stringify(value);localStorage.setItem(KEY,serialized);preferences.value=JSON.parse(serialized);storageError.value='';return true}
 catch{storageError.value='保存失败：本机存储空间不足。请减少上传照片的数量或大小后重试。';return false}
}
watch(()=>preferences.value.uiLang,()=>{try{localStorage.setItem(KEY,JSON.stringify(preferences.value))}catch{}})

// The device preview host receives language updates from its product iframe.
window.addEventListener('storage',event=>{if(event.key===KEY){const value=read();if(value&&valid(value.uiLang))preferences.value=value}})
