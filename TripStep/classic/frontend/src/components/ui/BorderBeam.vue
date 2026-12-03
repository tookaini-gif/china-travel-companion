<!-- Adapted from unovue/inspira-ui, MIT. Source retained in docs/upstream. -->
<script setup>
defineProps({ duration: { default: 9 }, colorFrom: { default: '#42c9f7' }, colorTo: { default: '#2b63f3' } })
</script>
<template>
  <div class="border-beam" aria-hidden="true" :style="{ '--beam-duration': `${duration}s`, '--beam-from': colorFrom, '--beam-to': colorTo }" />
</template>
<style scoped>
.border-beam { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; border: 1px solid transparent; mask: linear-gradient(transparent, transparent), linear-gradient(white,white); mask-clip: padding-box, border-box; mask-composite: intersect; }
.border-beam::after { content: ''; position: absolute; width: 160px; aspect-ratio: 1; background: linear-gradient(to left, var(--beam-from), var(--beam-to), transparent); offset-path: rect(0 auto auto 0 round 160px); offset-anchor: 90% 50%; animation: beam var(--beam-duration) infinite linear; }
@keyframes beam { to { offset-distance: 100%; } }
@media (prefers-reduced-motion: reduce) { .border-beam::after { animation: none; } }
</style>
