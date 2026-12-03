import v3Locales from './v3-locales.json'
import en from './locales/en.json'
import zh from './locales/zh.json'
import es from './locales/es.json'
import hi from './locales/hi.json'
import ar from './locales/ar.json'
import pt from './locales/pt.json'
import fr from './locales/fr.json'
import ru from './locales/ru.json'
import ja from './locales/ja.json'
import ko from './locales/ko.json'
export const catalogs={en,zh,es,hi,ar,pt,fr,ru,ja,ko}
for (const [lang, entries] of Object.entries(v3Locales)) {
 for (const [key, value] of Object.entries(entries)) {
  if (!(key in catalogs[lang])) catalogs[lang][key] = value
 }
}
const aliases={
 'New conversation':'New chat', 'Show this at the store':'Please show this to the staff',
 'Step-by-step route unavailable right now — use the map buttons below instead.':'Route unavailable. Open a map app.',
 'Finding the best route...':'Finding the best route…', 'Finding the nearest places...':'Finding nearby places…',
 'Nothing found within 5 km. Try searching in the map app instead.':'No places found within 5 km.',
 'Location is not supported in this browser.':'Location unavailable. Open a map app.',
 'Location access denied — use the map buttons below for the route.':'Location permission denied.',
 'Getting your location took too long — use the map buttons below for the route.':'Location request timed out.',
 'Your location is unavailable right now — use the map buttons below for the route.':'Location unavailable. Open a map app.',
 'Could not fetch the route — use the map buttons below instead.':'Route unavailable. Open a map app.',
 'Speech recognition is not supported in this browser. Please use Chrome or Edge.':'Use Chrome or Edge for voice input.',
 'Microphone access denied. Please allow microphone permission in the browser settings.':'Microphone permission denied.',
 'No microphone found. Please check your device.':'No microphone found.',
 'No speech detected. Please try again, speaking closer to the microphone.':'No speech detected. Try again.',
 "Speech service unreachable (network error). Chrome's speech recognition requires Google servers — if you're in mainland China, try Edge (Microsoft servers) or Safari (Apple servers), or type instead.":'Voice service unavailable. Please type instead.',
 'Please describe your need in the input box below, e.g., "I want a chocolate cake, no cream".':'Describe your request below.',
 'Failed to process the image, please try another one.':'Image processing failed. Try another photo.',
 'Thinking...':'Thinking it through', 'Recording...':'Listening · tap the microphone to finish',
 'Generating':'Thinking it through', 'Understanding your request...':'Thinking it through',
 'One more thing':'Needs confirmation', 'Action Card':'Bilingual action card',
 'Your Route':'YOUR WAY THERE', 'Open in a map app':'Show options', 'By car':'Call a car',
 'Call a car (Didi)':'Call a car', 'Board at':'From', 'Get off at':'YOUR WAY THERE',
 'Go to Trip.com':'Open Trip.com', 'Book a train on Trip.com':'Book a train', 'Nearest to you':'PLACES AROUND YOU',
 'e.g., I want something fruity, not too sweet...':'Ask anything…'
}
export function translate(lang,english,chinese='',params={}){
 const raw=english.trim(),key=aliases[raw]||raw
 const value=lang==='zh'&&chinese?chinese:(catalogs[lang]?.[key]||catalogs.en[key]||english)
 return value.replace(/\{(\w+)\}/g,(_,name)=>String(params[name]??'{'+name+'}'))+(english.endsWith(' ')?' ':'')
}
export function interfaceStrings(lang,legacy){
 if(lang==='en'||lang==='zh')return legacy[lang]
 const table=Object.fromEntries(Object.entries(legacy.en).map(([key,value])=>[key,typeof value==='string'?translate(lang,value,legacy.zh[key]):value]))
 table.stops=n=>translate(lang,n===1?'{n} stop':'{n} stops','',{n})
 table.crossCity=(from,to)=>translate(lang,'From {from} to {to}: take a train or flight first.','',{from,to})
 return table
}
export function cardText(card,key,lang,defaults=[]){
 const original=defaults.find(item=>item.id===card.id)
 if(original&&card[key]===original[key]&&card[key+'En']===original[key+'En'])return translate(lang,original[key+'En'],original[key])
 return lang==='zh'?card[key]:(card[key+'En']||card[key])
}
