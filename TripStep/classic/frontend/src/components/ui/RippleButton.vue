<!-- Adapted from Inspira UI RippleButton, MIT. -->
<script setup>
import { ref, onUnmounted } from 'vue'
const props=defineProps({rippleColor:{default:'#b5d8ff'},duration:{default:650},disabled:Boolean})
const emit=defineEmits(['click'])
const ripples=ref([])
const timers=new Set()
let id=0
function click(event){
 if(props.disabled)return
 if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
  const rect=event.currentTarget.getBoundingClientRect(),size=Math.max(rect.width,rect.height),key=++id
  const x=event.detail?event.clientX-rect.left:rect.width/2,y=event.detail?event.clientY-rect.top:rect.height/2
  ripples.value.push({x:x-size/2,y:y-size/2,size,key})
  const timer=setTimeout(()=>{ripples.value=ripples.value.filter(r=>r.key!==key);timers.delete(timer)},props.duration)
  timers.add(timer)
 }
 emit('click',event)
}
onUnmounted(()=>timers.forEach(clearTimeout))
</script>
<template><button class="ripple-button" :disabled="disabled" @click="click"><span class="ripple-content"><slot/></span><span v-for="r in ripples" :key="r.key" class="ripple-ink" aria-hidden="true" :style="{width:r.size+'px',height:r.size+'px',left:r.x+'px',top:r.y+'px',background:props.rippleColor,animationDuration:props.duration+'ms'}"/></button></template>
<style scoped>
.ripple-button{position:relative;overflow:hidden;isolation:isolate}.ripple-content{position:relative;z-index:1;display:contents}.ripple-ink{position:absolute;border-radius:50%;pointer-events:none;animation:ink ease-out forwards;transform:scale(0);opacity:.5}
@keyframes ink{to{transform:scale(2.5);opacity:0}}
</style>
