<script setup>
import {ref,computed,onMounted,onUnmounted} from 'vue'
import {preferences} from './lib/preferences'
import {translate} from './lib/i18n'
import {Smartphone,Tablet} from '@lucide/vue'
const c=(en,zh)=>translate(preferences.value.uiLang,en,zh)
const device=ref('phone'),width=ref(window.innerWidth),height=ref(window.innerHeight)
try{device.value=localStorage.getItem('companion-preview-device')==='tablet'?'tablet':'phone'}catch{}
const size=computed(()=>device.value==='phone'?{w:390,h:844}:{w:1024,h:768})
// Fit the device to the window in both directions, including upscaling on 4K displays.
const scale=computed(()=>Math.max(.15,Math.min((width.value-64)/size.value.w,(height.value-144)/size.value.h)))
const style=computed(()=>({width:size.value.w+'px',height:size.value.h+'px',transform:`translate(-50%,-50%) scale(${scale.value})`,borderRadius:device.value==='phone'?'38px':'28px'}))
const params=new URLSearchParams(window.location.search);params.set('embedded','1')
const url=window.location.pathname+'?'+params.toString()
function choose(value){device.value=value;try{localStorage.setItem('companion-preview-device',value)}catch{}}
function resize(){width.value=window.innerWidth;height.value=window.innerHeight}
onMounted(()=>window.addEventListener('resize',resize));onUnmounted(()=>window.removeEventListener('resize',resize))
</script>
<template><div class="preview-workspace"><div class="preview-heading"><span class="preview-dot"/>TRIP.COM <span>UI STUDIO</span></div><div class="device-frame" :class="device" :style="style"><iframe :src="url" :title="c('Preview device','预览设备')" :width="size.w" :height="size.h" allow="camera; microphone; geolocation"/></div><div class="preview-switcher" role="group" :aria-label="c('Preview device','预览设备')"><button @click="choose('phone')" :class="{selected:device==='phone'}"><Smartphone :size="19"/><span>{{c('Phone','手机')}}<small>390 × 844</small></span></button><button @click="choose('tablet')" :class="{selected:device==='tablet'}"><Tablet :size="20"/><span>{{c('Tablet','平板')}}<small>1024 × 768</small></span></button></div><span class="preview-scale">{{Math.round(scale*100)}}% · {{c('Fits your window','自动适合窗口')}}</span></div></template>
<style>
.preview-workspace{height:100dvh;background:radial-gradient(ellipse at 50% 40%,#fbfcff,#eaf0f7 85%);overflow:hidden;position:relative;color:#3b5370}.preview-heading{position:absolute;top:27px;left:32px;font-size:11px;letter-spacing:2px;font-weight:800;display:flex;align-items:center;gap:10px}.preview-heading>span:last-child{color:#9cabbc;font-weight:500;letter-spacing:1.4px;border-left:1px solid #d7e0eb;padding-left:12px}.preview-dot{width:6px;height:6px;border-radius:50%;background:#75acf5}.device-frame{position:absolute;top:50%;left:50%;transform-origin:center;border:1px solid #dce5f0;box-shadow:0 28px 85px -22px #203c622e,0 8px 22px -8px #203c6212;overflow:hidden;background:#f6faff;transition:width .55s cubic-bezier(.22,1,.36,1),height .55s cubic-bezier(.22,1,.36,1),transform .55s cubic-bezier(.22,1,.36,1),border-radius .5s}.device-frame iframe{display:block;border:0;width:100%;height:100%;background:#f6faff}.preview-switcher{position:absolute;right:28px;bottom:24px;display:flex;gap:5px;padding:6px;background:#fff;border:1px solid #e6edf5;border-radius:20px;box-shadow:0 7px 30px #1e46750b}.preview-switcher button{display:flex;gap:9px;align-items:center;padding:10px 16px;border-radius:14px;border:0;color:#8e9fb4;background:none;transition:background .25s,color .25s}.preview-switcher button.selected{background:#e7f1ff;color:#347bd4}.preview-switcher span{font-size:12px;font-weight:600;text-align:left}.preview-switcher small{display:block;font-size:9px;margin-top:3px;font-weight:500;letter-spacing:.4px;opacity:.7}.preview-scale{position:absolute;left:32px;bottom:40px;font-size:10px;color:#96a8bc;letter-spacing:.3px}@media(max-width:600px){.preview-heading{left:16px;top:16px}.preview-switcher{right:16px;bottom:16px}.preview-scale{left:16px;bottom:39px;font-size:8px}}@media(prefers-reduced-motion:reduce){.device-frame{transition:none}}
</style>
