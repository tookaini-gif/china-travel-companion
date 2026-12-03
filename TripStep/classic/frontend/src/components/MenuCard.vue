<script setup>
import { computed, ref } from 'vue'
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui'
import { UtensilsCrossed, Plus, Minus, X, Volume2, Expand, LoaderCircle } from '@lucide/vue'
import UiCard from './ui/UiCard.vue'
import { translate } from '../lib/i18n'
const props = defineProps(['menu', 'uiLang'])
const emit = defineEmits(['update-order', 'cancel', 'speak'])
const expanded = ref(false)
const c = (en, zh) => translate(props.uiLang, en, zh)
const busy = computed(() => props.menu.stage !== 'done')
const count = computed(() => props.menu.order.reduce((sum, item) => sum + item.quantity, 0))
const entries = computed(() => props.menu.order.map(entry => ({...entry, en: props.menu.items.find(item=>item.id===entry.id)?.en || entry.en || entry.zh})))
const orderZh = computed(() => '你好，我想要：\n' + entries.value.map(e => `${e.zh}${e.optionZh ? '（'+e.optionZh+'）' : ''} × ${e.quantity}`).join('\n') + '\n谢谢。')
const orderEn = computed(() => 'Hello, I would like:\n' + entries.value.map(e => `${e.en}${e.optionEn ? ' ('+e.optionEn+')' : ''} × ${e.quantity}`).join('\n') + '\nThank you.')
function change(item, option, amount) {
  const key = `${item.id}:${option?.zh || ''}`
  const order = props.menu.order.map(entry => ({...entry}))
  const existing = order.find(entry => entry.key === key)
  if (existing) existing.quantity = Math.min(99, existing.quantity + amount)
  else if (amount > 0) order.push({key, id:item.id, zh:item.zh, en:item.en, optionZh:option?.zh || '', optionEn:option?.en || '', quantity:1})
  emit('update-order', order.filter(entry => entry.quantity > 0))
}
function quantity(item, option) { return props.menu.order.find(e => e.key === `${item.id}:${option?.zh || ''}`)?.quantity || 0 }
</script>
<template>
  <UiCard class="menu-card">
    <div class="menu-heading"><span class="result-kicker"><UtensilsCrossed :size="15" />{{ c('Menu translation', '菜单翻译') }}</span><button v-if="busy" @click="emit('cancel')">{{ c('Stop reading', '停止读取') }}</button></div>
    <p class="menu-progress" role="status"><LoaderCircle v-if="busy" :size="15" class="spin" />{{ busy ? (menu.stage==='translating' ? c('Translating dishes…','正在翻译菜名…') : c('Reading menu…','正在读取菜单…')) : c('Choose dishes for your order','选择菜品，生成点单卡') }} <span>{{menu.items.length}}</span></p>
    <p v-if="menu.error" class="menu-note" role="alert">{{ menu.error==='model_not_configured' ? c('Configure a model key to translate menus.','请先配置模型密钥，再使用菜单翻译。') : menu.error==='cancelled' ? c('Reading stopped. Dishes already read are kept.','已停止读取，保留已识别的菜品。') : c('Some dishes could not be read. Try another photo.','部分菜品未能识别，请换一张清晰照片重试。') }}</p>
    <div v-for="item in menu.items" :key="item.id" class="menu-dish">
      <div class="dish-copy"><strong>{{item.zh}}</strong><span>{{item.en || (busy ? c('Translating…','正在翻译…') : c('Translation unavailable','译文暂不可用'))}}</span><small v-if="item.desc">{{item.desc}}</small><p>{{uiLang==='zh' ? item.price : item.price_en}}</p><small v-if="item.unclear" class="menu-note">{{c('Check unclear text with staff','文字不清晰，请向店员核对')}}</small></div>
      <div v-for="option in (item.options.length ? item.options : [null])" :key="option?.zh || 'single'" class="dish-option"><span v-if="option">{{uiLang==='zh' ? option.zh : option.en}}</span><div class="quantity"><button @click="change(item,option,-1)" :disabled="!quantity(item,option)" :aria-label="c('Remove one','减一份')"><Minus :size="16" /></button><output :aria-label="c('Quantity','数量')">{{quantity(item,option)}}</output><button @click="change(item,option,1)" :aria-label="c('Add one','加一份')"><Plus :size="16" /></button></div></div>
    </div>
    <div v-if="count" class="order-actions"><button @click="expanded=true"><Expand :size="17" />{{c('Show order to staff','出示点单卡')}} · {{count}}</button><button @click="emit('update-order', [])">{{c('Clear order','清空点单')}}</button></div>
    <DialogRoot v-model:open="expanded"><DialogPortal><DialogOverlay class="staff-overlay" /><DialogContent class="staff-display menu-order-display" :dir="uiLang==='ar'?'rtl':'ltr'"><DialogTitle class="sr-only">{{c('Show order to staff','出示点单卡')}}</DialogTitle><DialogDescription class="sr-only">{{c('Check your order before showing it to staff','确认菜品和数量后出示给店员')}}</DialogDescription><DialogClose class="staff-close" :aria-label="c('Close','关闭')"><X :size="21" /></DialogClose><p dir="ltr">{{orderZh}}</p><hr /><p class="staff-english" dir="ltr">{{orderEn}}</p><button class="staff-play" @click="emit('speak',orderZh,'zh-CN')"><Volume2 :size="21" />{{c('Play Chinese','播放中文')}}</button></DialogContent></DialogPortal></DialogRoot>
  </UiCard>
</template>
<style scoped>
.menu-card{padding:24px;border-radius:26px;background:#fff;border:1px solid #e9f0f8;box-shadow:0 8px 35px #294a7b09}.menu-heading{display:flex;justify-content:space-between;gap:12px;align-items:center}.menu-heading>button{border:0;background:#edf5ff;border-radius:12px;padding:8px 10px;color:#3978bd;font-size:12px}.menu-progress{display:flex;align-items:center;gap:8px;font-size:13px;color:#7891ac;margin:18px 0}.menu-progress>span{margin-inline-start:auto}.menu-note{color:#9b673c;font-size:12px;line-height:1.6}.menu-dish{padding:16px 0;border-top:1px solid #edf2f8}.dish-copy strong,.dish-copy>span,.dish-copy>small{display:block;line-height:1.5}.dish-copy strong{font-size:17px;font-weight:600}.dish-copy>span{font-size:14px;color:#6583a4;margin-top:4px}.dish-copy>small{font-size:12px;color:#8ba0b7;margin-top:5px}.dish-copy>p{font-size:13px;color:#3978bd;margin:7px 0}.dish-option{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:7px}.dish-option>span{flex:1;font-size:12px;color:#7891ac}.quantity{display:flex;align-items:center;gap:9px}.quantity button{width:32px;height:32px;border:0;border-radius:11px;display:grid;place-items:center;background:#edf5ff;color:#347bd4}.quantity button:disabled{opacity:.35}.quantity output{min-width:18px;text-align:center;font-size:13px}.order-actions{display:flex;gap:8px;flex-wrap:wrap;padding-top:18px;border-top:1px solid #edf2f8;margin-top:14px}.order-actions button{display:flex;align-items:center;gap:7px;border:0;border-radius:13px;padding:12px;background:#edf5ff;color:#347bd4;font-size:13px}.order-actions button:last-child{background:none;color:#8ba0b7}.menu-order-display p{white-space:pre-line}.menu-card button:focus-visible{outline:2px solid #3485dc;outline-offset:3px}
</style>
