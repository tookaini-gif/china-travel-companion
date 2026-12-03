<script setup>
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui'
import { Camera, UtensilsCrossed, X, ArrowRight } from '@lucide/vue'
import { translate } from '../lib/i18n'
const props = defineProps(['open', 'uiLang'])
const emit = defineEmits(['update:open', 'choose'])
const c = (en, zh) => translate(props.uiLang, en, zh)
function choose(mode) { emit('update:open', false); emit('choose', mode) }
</script>
<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay class="staff-overlay" />
      <DialogContent class="photo-picker" :dir="uiLang==='ar'?'rtl':'ltr'">
        <DialogTitle>{{ c('Use a photo', '拍照或上传照片') }}</DialogTitle>
        <DialogDescription class="sr-only">{{ c('Choose how to use your photo', '选择照片用途') }}</DialogDescription>
        <DialogClose class="photo-close" :aria-label="c('Close', '关闭')"><X :size="20" /></DialogClose>
        <button @click="choose('menu')"><UtensilsCrossed :size="22" /><span><strong>{{ c('Translate a menu', '翻译菜单') }}</strong><small>{{ c('Read dishes, prices and build an order', '识别菜名、价格，生成点单卡') }}</small></span><ArrowRight :size="18" /></button>
        <button @click="choose('intent')"><Camera :size="22" /><span><strong>{{ c('Understand a photo', '识别其他照片') }}</strong><small>{{ c('Keep using photo assistance', '识别图片中的需求，生成沟通卡') }}</small></span><ArrowRight :size="18" /></button>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
<style scoped>
.photo-picker{position:fixed;z-index:1001;inset:50% auto auto 50%;transform:translate(-50%,-50%);width:min(420px,calc(100vw - 32px));padding:28px 22px 22px;border-radius:26px;background:#fff;color:#203651;box-shadow:0 18px 70px #203c6230}.photo-picker h2{font-size:20px;margin:0 32px 20px 0}.photo-picker>button:not(.photo-close){display:flex;align-items:center;gap:14px;width:100%;padding:18px 14px;margin-top:10px;text-align:start;border:1px solid #e4edf8;border-radius:18px;color:#3978bd;background:#f5f9ff}.photo-picker button span{flex:1}.photo-picker strong,.photo-picker small{display:block}.photo-picker strong{font-size:15px}.photo-picker small{font-size:12px;color:#7891ac;margin-top:7px;line-height:1.5}.photo-close{position:absolute;top:22px;right:20px;border:0;background:transparent;color:#7891ac;padding:4px}.photo-picker button:focus-visible{outline:2px solid #3485dc;outline-offset:3px}
</style>
