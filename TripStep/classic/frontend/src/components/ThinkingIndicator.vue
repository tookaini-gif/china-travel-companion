<script setup>
import {translate} from '../lib/i18n'

const p=defineProps(['uiLang','text'])
const c=(en,zh)=>translate(p.uiLang,en,zh)
</script>
<template>
 <div class="thinking-card thinking-stream" role="status" aria-live="polite">
  <div class="thinking-line"><span class="thinking-dots" aria-hidden="true"><i/><i/><i/></span><h3>{{c('Thinking it through','正在为你想一想')}}</h3></div>
  <p v-if="text">{{text}}</p>
  <div class="thinking-skeleton" aria-hidden="true"><span/><span/></div>
 </div>
</template>
