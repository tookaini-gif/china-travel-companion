<script setup>
import {translate,cardText} from '../lib/i18n'

import {ref,computed,watch,onMounted,onUnmounted} from 'vue'
import {useReducedMotion} from 'motion-v'
import {defaultCards} from '../lib/preferences'
import {ArrowUpRight, ArrowLeft, ArrowRight} from '@lucide/vue'
const p=defineProps(['cards','uiLang','autoplay','paused']),emit=defineEmits(['launch'])
const index=ref(0),travelDirection=ref(1),dragX=ref(0),dragging=ref(false),phase=ref('idle'),returning=ref(null),hover=ref(false)
const stack=ref(null),reduced=useReducedMotion()
const c=(en,zh)=>translate(p.uiLang,en,zh)
const text=(card,k)=>cardText(card,k,p.uiLang,defaultCards)
const width=()=>stack.value?.clientWidth||330
const wrap=n=>(n+p.cards.length)%p.cards.length
const nextIndex=computed(()=>wrap(index.value+travelDirection.value))
let timer,flightTimer,returnTimer,down=null,lastPoint=null,velocity=0
function slot(i){
 if(i===index.value)return 0
 if(returning.value===p.cards[i]?.id)return 2
 if(i===nextIndex.value)return 1
 if(i===wrap(index.value+travelDirection.value*2)&&returning.value===null)return 2
 return 3
}
function style(i){
 const depth=slot(i),progress=Math.min(1,Math.abs(dragX.value)/width())
 if(depth===0)return {transform:`translate3d(${dragX.value}px,${-progress*8}px,0) rotate(${dragX.value/width()*13}deg) scale(${1-progress*.025})`,opacity:1,zIndex:4}
 if(depth===1)return {transform:`translate3d(0,${-11*(1-progress)}px,0) rotate(${travelDirection.value*3.5*(1-progress)}deg) scale(${.968+.032*progress})`,opacity:1,zIndex:3}
 if(depth===2)return {transform:`translate3d(0,-21px,0) rotate(${-travelDirection.value*4.5}deg) scale(.92)`,opacity:.72,zIndex:2}
 return {transform:'translate3d(0,-22px,0) scale(.90)',opacity:0,zIndex:0,pointerEvents:'none'}
}
function resetTimer(){
 clearInterval(timer)
 timer=setInterval(()=>{if(p.autoplay&&!p.paused&&!hover.value&&!reduced.value&&!document.hidden&&phase.value==='idle'&&!dragging.value)flip(1)},7500)
}
function flip(direction){
 if(p.cards.length<2||phase.value==='flying'||phase.value==='returning')return
 travelDirection.value=direction;dragging.value=false;phase.value='flying'
 const oldId=p.cards[index.value].id
 dragX.value=-direction*width()*1.14
 clearTimeout(flightTimer);clearTimeout(returnTimer)
 flightTimer=setTimeout(()=>{
  returning.value=oldId;index.value=wrap(index.value+direction);dragX.value=0;phase.value='returning'
  returnTimer=setTimeout(()=>{returning.value=null;phase.value='idle';resetTimer()},reduced.value?0:440)
 },reduced.value?0:210)
}
function begin(e){
 if(e.button!==undefined&&e.button!==0)return
 if(phase.value==='flying'||phase.value==='returning')return
 clearTimeout(returnTimer);phase.value='idle'
 down={x:e.clientX,y:e.clientY,instruction:!!e.target.closest?.('.example-instruction'),id:e.pointerId}
 lastPoint={x:e.clientX,time:performance.now()};velocity=0
 e.currentTarget.setPointerCapture(e.pointerId)
}
function move(e){
 if(!down||e.pointerId!==down.id)return
 const dx=e.clientX-down.x,dy=e.clientY-down.y
 if(!dragging.value&&Math.abs(dx)<7)return
 if(!dragging.value&&Math.abs(dy)>Math.abs(dx)){cancel();return}
 dragging.value=true;travelDirection.value=dx>0?-1:1
 const now=performance.now();velocity=(e.clientX-lastPoint.x)/Math.max(8,now-lastPoint.time);lastPoint={x:e.clientX,time:now}
 dragX.value=p.cards.length>1?dx:dx*.15
}
function finish(e){
 if(!down||e.pointerId!==down.id)return
 const wasInstruction=down.instruction,wasDrag=dragging.value,dx=dragX.value
 const recent=lastPoint&&performance.now()-lastPoint.time<100
 down=null;dragging.value=false
 if(wasDrag&&p.cards.length>1&&(Math.abs(dx)>width()*.22||(recent&&Math.abs(velocity)>.45&&Math.abs(dx)>28))){flip(dx>0?-1:1);return}
 phase.value='settling';dragX.value=0
 clearTimeout(returnTimer);returnTimer=setTimeout(()=>{phase.value='idle';resetTimer()},reduced.value?0:400)
 if(wasInstruction&&!wasDrag)emit('launch',p.cards[index.value])
}
function cancel(){down=null;dragging.value=false;dragX.value=0;phase.value='settling';clearTimeout(returnTimer);returnTimer=setTimeout(()=>{phase.value='idle'},400)}
function keyboard(e){if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();flip(e.key==='ArrowLeft'?-1:1)}}
function clear(){clearInterval(timer);clearTimeout(flightTimer);clearTimeout(returnTimer)}
watch(()=>p.cards,()=>{clear();down=null;dragX.value=0;dragging.value=false;phase.value='idle';returning.value=null;index.value=0;resetTimer()})
onMounted(resetTimer);onUnmounted(clear)
</script>
<template>
 <section class="example-deck" :aria-label="c('Travel examples: drag left or right','旅行案例：左右拖动切换')" aria-roledescription="carousel" @mouseenter="hover=true" @mouseleave="hover=false" @focusin="hover=true" @focusout="hover=false">
  <div ref="stack" class="album-stack" :class="{dragging, flying:phase==='flying', returning:phase==='returning'}" @pointerdown="begin" @pointermove="move" @pointerup="finish" @pointercancel="cancel" @lostpointercapture="down&&cancel()" @keydown="keyboard" tabindex="0">
   <article v-for="(card,i) in cards" :key="card.id" class="album-layer" :class="{'is-front':slot(i)===0,'is-next':slot(i)===1,'is-back':slot(i)>0}" :style="style(i)" :aria-hidden="slot(i)!==0" :inert="slot(i)!==0">
    <img class="album-photo" :src="card.image" :alt="text(card,'title')" draggable="false"/>
    <div class="album-shade"/>
    <div class="album-caption"><span>{{text(card,'tag')}}</span><h2>{{text(card,'title')}}</h2></div>
    <button class="example-instruction" @click="e=>{if(e.detail===0&&slot(i)===0)emit('launch',card)}" :tabindex="slot(i)===0?0:-1" :aria-label="c('Start a new conversation: ','开启新对话：')+text(card,'prompt')">
     <span class="instruction-copy"><strong>{{text(card,'prompt')}}</strong></span><span class="instruction-arrow"><ArrowUpRight :size="22"/></span>
    </button>
   </article>
   <span class="sr-only">{{c('Use left and right arrow keys, or drag a card.','使用左右方向键，或横向拖动卡片。')}} {{index+1}} / {{cards.length}}</span>
  </div>
  <div class="album-navigation">
   <span class="album-count"><strong>{{String(index+1).padStart(2,'0')}}</strong><span>/ {{String(cards.length).padStart(2,'0')}}</span></span>
   <span class="album-nav-label">{{c('A little inspiration','旅行灵感，翻一翻')}}</span>
   <div class="album-nav-buttons"><button type="button" @click="flip(-1)" :disabled="cards.length<2||phase==='flying'||phase==='returning'" :aria-label="c('Previous inspiration','上一张灵感')"><ArrowLeft :size="17"/></button><button type="button" @click="flip(1)" :disabled="cards.length<2||phase==='flying'||phase==='returning'" :aria-label="c('Next inspiration','下一张灵感')"><ArrowRight :size="17"/></button></div>
  </div>
 </section>
</template>
