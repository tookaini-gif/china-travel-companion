<script setup>
import { ref } from 'vue'
import { Ticket, ArrowUpRight, Copy, Check } from '@lucide/vue'
import { translate } from '../lib/i18n'
const props = defineProps(['booking', 'uiLang'])
const copied = ref(false)
const c = (en, zh) => translate(props.uiLang, en, zh)
async function copyChannel() {
  try { await navigator.clipboard.writeText(props.booking.wechat); copied.value=true }
  catch {
    const field = document.createElement('textarea')
    field.value = props.booking.wechat
    field.setAttribute('readonly', '')
    field.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(field)
    try { field.focus({preventScroll:true}); field.select(); field.setSelectionRange(0,field.value.length); copied.value=document.execCommand('copy') }
    catch { copied.value=false }
    finally { field.remove() }
  }
}
const safeUrl = value => { try { const u = new URL(value); return u.protocol==='https:' ? u.href : null } catch { return null } }
</script>
<template>
  <section class="booking-notice">
    <span class="result-kicker"><Ticket :size="15" />{{c('Visit and booking','参观与预约')}}</span>
    <strong>{{uiLang==='zh' ? booking.name_zh : booking.name_en}}</strong>
    <p v-for="(fact,i) in (uiLang==='zh' ? booking.facts_zh : booking.facts_en)" :key="i">{{fact}}</p>
    <a v-if="safeUrl(booking.url)" :href="safeUrl(booking.url)" class="service-link" target="_blank" rel="noopener">{{c('Official website','官方网站')}}<ArrowUpRight :size="15" /></a>
    <div v-if="booking.wechat" class="wechat-channel"><span>{{c('Search in WeChat','微信搜索')}} <strong>{{booking.wechat}}</strong></span><button @click="copyChannel" :aria-label="c('Copy channel name','复制渠道名称')"><Check v-if="copied" :size="15" /><Copy v-else :size="15" /></button></div>
  </section>
</template>
<style scoped>
.booking-notice{background:#f5f9ff;border:1px solid #e4edf8;border-radius:18px;padding:17px;margin-top:18px}.booking-notice>strong{display:block;font-size:16px;margin:12px 0}.booking-notice>p{font-size:13px;line-height:1.65;color:#6583a4;margin:8px 0}.wechat-channel{display:flex;align-items:center;gap:10px;font-size:12px;color:#7891ac;margin-top:12px}.wechat-channel>span{flex:1;overflow-wrap:anywhere}.wechat-channel strong{display:block;color:#3978bd;font-size:13px;margin-top:4px}.wechat-channel button{border:0;background:#e5effb;color:#3978bd;border-radius:10px;padding:10px}
</style>
