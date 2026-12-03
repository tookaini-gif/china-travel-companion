<script setup>
import {translate} from '../lib/i18n'

import { ref,onMounted,onUnmounted,watch } from 'vue'
import { Motion,useReducedMotion } from 'motion-v'
import { X,ArrowUpRight,Sparkles,Check } from '@lucide/vue'
import RippleButton from './ui/RippleButton.vue'
const p=defineProps(['open','question','items','uiLang','clarifying','hasResult','disabled'])
const emit=defineEmits(['close','select','height-change','closed'])
const reduced=useReducedMotion()
const body=ref(null)
let observer
onMounted(()=>{observer=new ResizeObserver(entries=>emit('height-change',body.value?.offsetHeight||300));if(body.value)observer.observe(body.value)})
watch(body,node=>{observer?.disconnect();if(node)observer?.observe(node)})
onUnmounted(()=>observer?.disconnect())
const spring={type:'spring',stiffness:270,damping:27,mass:.9}
const c=(en,zh)=>translate(p.uiLang,en,zh)
</script>
<template>
 <Transition name="tray-slide" @after-leave="emit('closed')">
  <div v-if="open" class="options-tray">
   <div ref="body" class="tray-body" id="companion-options" role="region" :aria-label="c('Choose an option','选择一个选项')">
    <div class="tray-handle" aria-hidden="true"/>
    <div class="tray-kicker"><button @click="emit('close')" class="tray-close" :aria-label="c('Close options','收起选项')"><X :size="16"/></button></div>
    <h2>{{ question }}</h2>
    <div class="tray-options">
     <Motion v-for="(item,i) in items" :key="item.id||item.label" :initial="{opacity:0,y:reduced?0:24,scale:reduced?1:.94}" :animate="{opacity:1,y:0,scale:1}" :transition="reduced?{duration:0}:{...spring,delay:.12+i*.065}">
      <a v-if="item.href" :href="item.href" target="_blank" rel="noopener" @click="e=>{if(disabled){e.preventDefault();return}emit('select',item)}" class="tray-option" :class="item.color||'sky'"><span class="option-symbol"><component :is="item.icon" :size="19"/></span><strong>{{item.label}}</strong><ArrowUpRight :size="15" class="option-arrow"/></a>
      <RippleButton :disabled="disabled" v-else @click="e=>{if(disabled){e.preventDefault();return}emit('select',item)}" class="tray-option" :class="item.color||'sky'">
       <span class="option-symbol"><component v-if="item.icon" :is="item.icon" :size="19"/><span v-else>{{ String(i+1).padStart(2,'0') }}</span></span>
       <strong>{{ item.label }}</strong><ArrowUpRight :size="15" class="option-arrow"/>
      </RippleButton>
     </Motion>
    </div>
   </div>
  </div>
 </Transition>
</template>

<style>
.tray-slide-enter-active{transition:transform .42s cubic-bezier(.22,1,.36,1),opacity .3s;will-change:transform,opacity}
.tray-slide-leave-active{transition:transform .28s cubic-bezier(.4,0,.2,1),opacity .24s;will-change:transform,opacity;pointer-events:none}
.tray-slide-enter-from{transform:translate3d(0,65px,0);opacity:0}
.tray-slide-leave-to{transform:translate3d(0,45px,0);opacity:0}
@media(prefers-reduced-motion:reduce){.tray-slide-enter-active,.tray-slide-leave-active{transition:none}}
</style>
