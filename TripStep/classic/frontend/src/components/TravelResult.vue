<script setup>
import {translate,cardText} from '../lib/i18n'

import { ref } from 'vue'
import { DialogRoot, DialogTrigger, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui'
import { Check, ArrowUpRight, Volume2, Navigation, MapPin, Footprints, TrainFront, CarFront, Ticket, X, Expand, MessageCircle, ArrowRight } from '@lucide/vue'
import UiCard from './ui/UiCard.vue'
import MenuCard from './MenuCard.vue'
import BookingNotice from './BookingNotice.vue'
import { languages } from '../lib/preferences'

const p = defineProps(['result','t','uiLang','sourceLanguage','targetLanguage','isRouteCard','isNearbySearch','selectedPlace','nearbyInfo','nearbyLoading','nearbyError','routeInfo','routeLoading','routeError','navOrigin','navQuery','amapSearchUrl','amapNavUrl','baiduNavUrl','didiUrl','llmNames','formatDistance','placeLabel','placeEn','stopsLabel'])
const emit = defineEmits(['quick-reply','speak','select-place','show-options','menu-order','menu-cancel'])
const expanded = ref(false)
defineExpose({showCard:()=>{expanded.value=true}})
const c = (en, zh) => translate(p.uiLang,en,zh)
const languageName=code=>languages.find(l=>l.code===code)?.name||code
const rtl=code=>code==='ar'?'rtl':'auto'
</script>

<template>
  <div class="result-content">
    <div v-if="result.status === 'clarify'" class="clarify-message">
      <p>{{result.question}}</p>
      <button @click="emit('show-options')"><MessageCircle :size="15" />{{ c('Choose an option','展开选项') }}<ArrowRight :size="15" /></button>
    </div>

    <MenuCard v-else-if="result.menu" :key="result.menu.id" :menu="result.menu" :ui-lang="uiLang" @update-order="emit('menu-order',$event)" @cancel="emit('menu-cancel')" @speak="(text,lang)=>emit('speak',text,lang)" />

    <UiCard v-else-if="isRouteCard" class="route-card">
      <span class="result-kicker"><Navigation :size="15" /> {{ isNearbySearch ? c('PLACES AROUND YOU','发现附近') : c('YOUR WAY THERE','你的出行路线') }}</span>
      <h3 class="route-title">
        <template v-if="isNearbySearch && selectedPlace">{{ placeLabel(selectedPlace.name, placeEn(selectedPlace)) }}</template>
        <template v-else-if="routeInfo?.ok">{{ placeLabel(routeInfo.destination_name, routeInfo.destination_name_en) }}</template>
        <template v-else>{{ navQuery }}</template>
      </h3>
      <p v-if="navOrigin" class="muted result-description">{{ c('From','出发地') }} {{ navOrigin }}</p>
      <template v-if="isNearbySearch">
        <div v-if="nearbyLoading" class="route-skeleton"><span /><span /><span /></div>
        <div v-else-if="nearbyInfo?.ok" class="nearby-list">
          <button v-for="(place,i) in nearbyInfo.places" :key="`${place.lon},${place.lat}`" @click="emit('select-place',i)" :class="{ selected: selectedPlace === place }">
            <span class="place-number">{{ String(i+1).padStart(2,'0') }}</span>
            <span class="place-name">{{ place.name }}<small v-if="uiLang==='en'">{{ placeEn(place) }}</small></span>
            <span class="place-distance">{{ formatDistance(place.distance_m) }}</span>
          </button>
        </div>
        <p v-else class="muted route-error">{{ nearbyError || t.noneNearby }}</p>
        <div v-if="result.card_content?.zh" class="store-request"><small>{{ t.showAtStore }}</small><p>{{ result.card_content.zh }}</p><span>{{ result.card_content.en }}</span></div>
      </template>
      <template v-else>
        <div v-if="routeLoading" class="route-skeleton"><span /><span /><span /></div>
        <div v-else-if="routeInfo?.ok">
          <div class="route-summary"><span>{{ routeInfo.duration_min }} <small>{{ t.min }}</small></span><span>{{ routeInfo.distance_km }} <small>km</small></span><span v-if="routeInfo.cost_cny">¥{{ routeInfo.cost_cny }}</span></div>
          <div class="route-timeline">
            <div v-for="(step,i) in routeInfo.steps" :key="i" class="route-step">
              <span class="step-icon"><Footprints v-if="step.type==='walk'" :size="17" /><TrainFront v-else :size="17" /></span>
              <div v-if="step.type==='walk'"><strong>{{ t.walk }} · {{ step.distance_m }}m</strong><small>{{ step.duration_min }} {{ t.min }}</small></div>
              <div v-else><strong>{{ uiLang==='en' ? (llmNames[step.line] || step.line_en || step.line) : step.line }}</strong><p>{{ placeLabel(step.from,step.from_en) }} <ArrowRight :size="12" /> {{ placeLabel(step.to,step.to_en) }}</p><small>{{ stopsLabel(step) }} · {{ step.duration_min }} {{ t.min }}</small></div>
            </div>
          </div>
        </div>
        <div v-else-if="routeInfo?.reason==='cross_city'" class="cross-city"><TrainFront :size="25" /><p>{{ t.crossCity(placeLabel(routeInfo.origin_city,routeInfo.origin_city_en),placeLabel(routeInfo.destination_city,routeInfo.destination_city_en)) }}</p></div>
        <p v-else class="muted route-error">{{ routeError || t.routeUnavailable }}</p>
      </template>
      <a v-if="isNearbySearch && !nearbyLoading && !nearbyInfo?.ok" :href="amapSearchUrl" class="service-link" target="_blank" rel="noopener"><MapPin :size="16" />{{ t.searchInAmap }}<ArrowUpRight :size="15" /></a>

    </UiCard>

    <UiCard v-else-if="result.status==='success'" class="action-card">
      <div v-if="result.localized_card?.target && result.localized_card?.source" class="bilingual-card localized-card"><span class="localized-caption">{{languageName(result.localized_card.target_language)}}</span><p class="localized-target" :dir="rtl(result.localized_card.target_language)">{{result.localized_card.target}}</p><hr/><span class="localized-caption">{{languageName(result.localized_card.source_language)}}</span><p class="localized-source" :dir="rtl(result.localized_card.source_language)">{{result.localized_card.source}}</p></div>
      <div v-else class="bilingual-card"><span class="language-label">{{languageName('zh')}}</span><p class="card-chinese" dir="ltr">{{ result.card_content?.zh }}</p><div class="card-divider" /><span class="language-label">{{languageName('en')}}</span><p class="card-english" dir="ltr">{{ result.card_content?.en }}</p><p v-if="!['en','zh'].includes(sourceLanguage)||!['en','zh'].includes(targetLanguage)" class="translation-missing">{{c('The selected translation was unavailable. The original Chinese and English card is shown.','本次未返回所选语言的译文，暂时显示原有中英沟通卡。')}}</p></div>

      <div v-if="result.next_action" class="next-action"><span class="next-action-icon"><ArrowRight :size="17" /></span><div><strong>{{ t.nextStep }}</strong><p>{{ result.localized_ui?.language===uiLang ? result.localized_ui.instruction : (typeof result.next_action.instruction==='string' ? result.next_action.instruction : result.next_action.instruction?.[uiLang==='zh'?'zh':'en']) }}</p></div></div>

    </UiCard>
    <UiCard v-else class="clarify-card"><span class="result-kicker"><MessageCircle :size="15" />{{ t.errorTitle }}</span><h3>{{ result.question || result.card_content?.zh }}</h3><p>{{ result.card_content?.en }}</p></UiCard>

    <BookingNotice v-if="result.next_action?.booking" :booking="result.next_action.booking" :ui-lang="uiLang" />

    <DialogRoot v-model:open="expanded">
      <DialogPortal>
        <DialogOverlay class="staff-overlay" />
        <DialogContent :lang="uiLang" :dir="uiLang==='ar'?'rtl':'ltr'" class="staff-display">
          <DialogTitle class="sr-only">{{ c('Bilingual action card','双语沟通卡') }}</DialogTitle>
          <DialogDescription class="sr-only">{{ c('Please show this to the staff','请将这张卡片出示给店员') }}</DialogDescription>
          <DialogClose class="staff-close" :aria-label="c('Close card','关闭卡片')"><X :size="21" /></DialogClose>
          <p :dir="rtl(result.localized_card?.target_language)">{{ result.localized_card?.target || result.card_content?.zh }}</p><hr /><p class="staff-english" :dir="rtl(result.localized_card?.source_language)">{{ result.localized_card?.source || result.card_content?.en }}</p>
          <button class="staff-play" @click="emit('speak',result.localized_card?.target || result.card_content?.zh,languages.find(l=>l.code===result.localized_card?.target_language)?.voice||'zh-CN')"><Volume2 :size="21" />{{result.localized_card?.target?c('Play translation','播放译文'):c('Play Chinese','播放中文')}}</button>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>
