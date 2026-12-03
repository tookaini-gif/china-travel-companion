<script setup>
import {translate} from '../lib/i18n'

import {ref,watch,onMounted,onUnmounted} from 'vue'
import {Motion,useReducedMotion} from 'motion-v'
import {Check,RotateCcw,ChevronLeft,ChevronRight} from '@lucide/vue'
const p=defineProps(['record','branch','uiLang','disabled']),emit=defineEmits(['select','reselect','branch'])
const reduced=useReducedMotion(),selected=ref(p.record.animated?p.record.selected:null)
let enterTimer
onMounted(()=>{if(p.record.animated)return;enterTimer=setTimeout(()=>{selected.value=p.record.selected},reduced.value?0:100)})
watch(()=>p.record.selected,value=>{selected.value=value})
onUnmounted(()=>clearTimeout(enterTimer))
const transition=()=>reduced.value?{duration:0}:{duration:.48,ease:[.22,1,.36,1]}
const c=(en,zh)=>translate(p.uiLang,en,zh)
</script>
<template>
 <Motion class="choice-record" :data-choice-id="record.id" :initial="record.animated?false:{opacity:0,y:reduced?0:28}" :animate="{opacity:1,y:0}" :transition="transition()">
  <p class="choice-question">{{record.question}}</p>
  <div class="choice-grid" :class="{'has-selection':selected!==null}">
   <Motion v-for="(item,i) in record.items" :key="i" layout class="choice-slot" :class="{'choice-picked':selected===i,'choice-muted':selected!==null&&selected!==i}" :style="{order:selected===i?-1:i}" :transition="transition()">
    <component :is="item.href?'a':'button'" :href="item.href" :target="item.href?'_blank':undefined" :rel="item.href?'noopener':undefined" class="choice-item" :class="item.color||'sky'" :disabled="disabled||(selected!==null&&selected!==i)" :aria-disabled="selected!==null&&selected!==i" :aria-pressed="selected===i" @click="e=>{if(disabled||selected!==null){e.preventDefault();return}emit('select',item,i)}">
     <span class="choice-symbol"><component v-if="item.icon" :is="item.icon" :size="18"/><span v-else>{{String.fromCharCode(65+i)}}</span></span><strong>{{item.label}}</strong><Check v-if="selected===i" :size="18" class="choice-check"/>
    </component>
   </Motion>
  </div>
  <footer v-if="selected!==null||branch?.total>1" class="choice-footer"><nav v-if="branch?.total>1" class="branch-switch" :aria-label="c('Conversation branches','对话分支')"><button :disabled="disabled||branch.current<=1" @click="emit('branch',-1)" :aria-label="c('Previous branch','上一个分支')"><ChevronLeft :size="14"/></button><span aria-live="polite">{{branch.current}} / {{branch.total}}</span><button :disabled="disabled||branch.current>=branch.total" @click="emit('branch',1)" :aria-label="c('Next branch','下一个分支')"><ChevronRight :size="14"/></button></nav><span v-else/><button v-if="selected!==null" class="choice-reselect" @click="emit('reselect')" :disabled="disabled" :aria-label="c('Choose again','重新选择')"><RotateCcw :size="17"/></button></footer>
 </Motion>
</template>
