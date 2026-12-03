<script setup>
import {translate,cardText} from '../lib/i18n'

import {ref,watch,nextTick,onUnmounted} from 'vue'
import {DialogRoot,DialogPortal,DialogOverlay,DialogContent,DialogTitle,DialogDescription,DialogClose} from 'reka-ui'
import {X,Plus,GripVertical,Pencil,Trash2,ArrowUp,ArrowDown,ArrowRight,Upload,Check} from '@lucide/vue'
import {preferences,savePreferences,defaultCards,languages,storageError} from '../lib/preferences'
const p=defineProps(['open','uiLang']),emit=defineEmits(['update:open'])
const draft=ref(null),editing=ref(null),error=ref(''),dragging=ref(null),over=ref(null)
const c=(en,zh)=>translate(p.uiLang,en,zh)
watch(()=>p.open,value=>{if(value){draft.value=structuredClone(JSON.parse(JSON.stringify(preferences.value)));editing.value=null;error.value='';storageError.value=''}})
function edit(card){editing.value={...card};error.value='';nextTick(()=>document.querySelector('.card-editor')?.scrollIntoView({block:'nearest',behavior:'smooth'}))}
function add(){edit({id:'custom-'+Date.now(),title:'',titleEn:'',tag:'我的快捷指令',tagEn:'MY SHORTCUT',image:'/images/fudan.jpg',prompt:'',promptEn:''})}
function keep(){
 if(!editing.value.title.trim()||!editing.value.prompt.trim()){error.value=c('Please enter a title and an instruction.','请填写标题和快捷指令。');return}
 const card={...editing.value};card.titleEn=card.titleEn||card.title;card.promptEn=card.promptEn||card.prompt
 const i=draft.value.cards.findIndex(x=>x.id===card.id)
 if(i<0){if(draft.value.cards.length>=20){error.value=c('Up to 20 cards.','最多保存 20 张卡片。');return}draft.value.cards.push(card)}else draft.value.cards[i]=card
 editing.value=null;error.value=''
}
function remove(i){if(draft.value.cards.length===1){error.value=c('Keep at least one card.','请至少保留一张卡片。');return}draft.value.cards.splice(i,1)}
function move(from,to){if(to<0||to>=draft.value.cards.length||from===to)return;draft.value.cards.splice(to,0,...draft.value.cards.splice(from,1))}
function beginDrag(e,i){dragging.value=i;over.value=i;e.currentTarget.setPointerCapture(e.pointerId)}
function drag(e){if(dragging.value===null)return;const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-card-index]');if(row)over.value=Number(row.dataset.cardIndex)}
function endDrag(){if(dragging.value!==null&&over.value!==null)move(dragging.value,over.value);dragging.value=null;over.value=null}
function save(){if(savePreferences(draft.value))emit('update:open',false)}
async function upload(e){
 const file=e.target.files?.[0];if(!file)return
 try{
  if(!file.type.startsWith('image/'))throw new Error('image')
  const bitmap=await createImageBitmap(file);const scale=Math.min(1,1000/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();editing.value.image=canvas.toDataURL('image/jpeg',.82)
 }catch{error.value=c('Could not read this photo. Try JPG or PNG.','无法读取这张照片，请换用 JPG 或 PNG。')}
 e.target.value=''
}
onUnmounted(endDrag)
</script>
<template>
 <DialogRoot :open="open" @update:open="emit('update:open',$event)"><DialogPortal><DialogOverlay class="settings-overlay"/><DialogContent :lang="uiLang" :dir="uiLang==='ar'?'rtl':'ltr'" class="settings-panel" v-if="draft">
  <div class="settings-heading"><div><DialogTitle>{{c('Settings','设置')}}</DialogTitle></div><DialogClose class="settings-close" :aria-label="c('Close settings','关闭设置')"><X :size="21"/></DialogClose></div>
  <DialogDescription class="sr-only">{{c('Languages and shortcut cards','语言与快捷卡片')}}</DialogDescription>
  <div class="settings-scroll">
   <section class="settings-section"><h3>{{c('Interface language','界面语言')}}</h3><label class="interface-language"><select data-interface-language v-model="draft.uiLang" :aria-label="c('Interface language','界面语言')"><option v-for="l in languages" :key="l.code" :value="l.code">{{l.name}}</option></select></label></section>
   <section class="settings-section"><h3>{{c('Conversation languages','对话语言')}}</h3><div class="language-pair"><label>{{c('I speak','我使用的语言')}}<select v-model="draft.source" :aria-label="c('I speak','我使用的语言')"><option v-for="l in languages" :value="l.code" :key="l.code">{{l.name}}</option></select></label><ArrowRight :size="18"/><label>{{c('Translate into','翻译成')}}<select v-model="draft.target" :aria-label="c('Translate into','翻译成')"><option v-for="l in languages" :value="l.code" :key="l.code">{{l.name}}</option></select></label></div></section>
   <section class="settings-section"><div class="settings-section-heading"><h3>{{c('My shortcut cards','我的快捷卡片')}} <small>{{draft.cards.length}} / 20</small></h3><button class="small-primary" @click="add" :disabled="!!editing||draft.cards.length>=20"><Plus :size="15"/>{{c('Add','添加')}}</button></div>
    <label class="autoplay-toggle"><input type="checkbox" v-model="draft.autoplay"/>{{c('Automatically flip examples','自动翻动案例卡片')}}</label>

    <div class="editable-card-list"><div v-for="(card,i) in draft.cards" :key="card.id" class="editable-card-row" :class="{'drag-target':over===i,'drag-source':dragging===i}" :data-card-index="i">
     <button class="drag-handle" :aria-label="c('Drag to reorder ','拖动排序 ')+(i+1)" @pointerdown.prevent="beginDrag($event,i)" @pointermove="drag" @pointerup="endDrag" @pointercancel="endDrag" @lostpointercapture="endDrag"><GripVertical :size="18"/></button><img :src="card.image" alt=""/><div class="editable-card-name"><strong>{{cardText(card,'title',uiLang,defaultCards)}}</strong><small>{{cardText(card,'prompt',uiLang,defaultCards)}}</small></div><div class="card-row-actions"><button @click="move(i,i-1)" :disabled="i===0" :aria-label="c('Move up ','上移 ')+(i+1)"><ArrowUp :size="14"/></button><button @click="move(i,i+1)" :disabled="i===draft.cards.length-1" :aria-label="c('Move down ','下移 ')+(i+1)"><ArrowDown :size="14"/></button><button @click="edit(card)" :aria-label="c('Edit ','编辑 ')+(i+1)"><Pencil :size="14"/></button><button @click="remove(i)" :aria-label="c('Delete ','删除 ')+(i+1)"><Trash2 :size="14"/></button></div>
    </div></div>
    <form v-if="editing" class="card-editor" @submit.prevent="keep"><h4>{{c('Edit shortcut','编辑快捷卡片')}}</h4><label>{{c('Title','标题')}}<input v-model="editing.title" maxlength="70" :placeholder="c('For example: my daily trip to Fudan','例如：每天去复旦大学')" required/></label><label>{{c('Instruction','快捷指令')}}<textarea v-model="editing.prompt" maxlength="1500" :placeholder="c('Route from my location to Fudan University.','从当前位置到复旦大学的路线。')" required rows="3"/></label><details><summary>{{c('English version (optional)','英文版本（可选）')}}</summary><label>{{c('English title','英文标题')}}<input v-model="editing.titleEn" maxlength="100"/></label><label>{{c('English instruction','英文指令')}}<textarea v-model="editing.promptEn" maxlength="1500" rows="2"/></label></details><label>{{c('Photo','照片')}}</label><div class="editor-photo-choices"><button v-for="card in defaultCards.slice(0,6)" :key="card.id" type="button" @click="editing.image=card.image" :class="{selected:editing.image===card.image}" :aria-label="card.title"><img :src="card.image" alt=""/></button><label class="upload-photo"><Upload :size="18"/><input type="file" accept="image/*" @change="upload" hidden/><span>{{c('Upload','上传')}}</span></label></div><div class="editor-actions"><button type="button" @click="editing=null">{{c('Cancel','取消')}}</button><button class="small-primary" type="submit"><Check :size="15"/>{{c('Keep card','完成卡片')}}</button></div></form>
   </section>
   <details class="photo-credit-list"><summary>{{c('Photo credits','照片来源与许可')}}</summary><a href="/photo-credits.json" target="_blank">Wikimedia Commons · CC BY / CC BY-SA / CC0</a><a href="https://unsplash.com/license" target="_blank" rel="noopener">Great Wall · Unsplash License</a></details>
  </div>
  <p v-if="error||storageError" class="settings-error" role="alert">{{error||(storageError?c('Storage full. Reduce uploaded photos.','本机存储空间不足，请减少上传照片。'):'')}}</p>
  <footer class="settings-footer"><DialogClose>{{c('Cancel','取消')}}</DialogClose><button class="settings-save" @click="save" :disabled="!!editing"><Check :size="17"/>{{c('Save changes','保存设置')}}</button></footer>
 </DialogContent></DialogPortal></DialogRoot>
</template>
