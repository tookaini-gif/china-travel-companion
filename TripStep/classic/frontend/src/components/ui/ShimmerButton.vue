<!-- Adapted from Inspira UI ShimmerButton, MIT. Portable CSS for Tailwind 3. -->
<script setup>
defineProps({ disabled: Boolean, label: String })
</script>
<template>
  <button class="shimmer-button" :disabled="disabled" :aria-label="label">
    <span class="shimmer-orbit" aria-hidden="true" />
    <span class="shimmer-content"><slot /></span>
  </button>
</template>
<style scoped>
.shimmer-button { position: relative; overflow: hidden; isolation: isolate; border: 0; border-radius: 13px; background: #2463eb; color: white; padding: 12px 19px; cursor: pointer; transition: transform .25s, box-shadow .25s; box-shadow: 0 4px 12px #2463eb20; }
.shimmer-button::after { content:''; position: absolute; inset: 1px; background: linear-gradient(135deg, #3677f7, #2359d8); border-radius: 12px; z-index: -1; }
.shimmer-orbit { position: absolute; width: 200%; aspect-ratio: 1; inset: -50%; z-index: -2; background: conic-gradient(transparent 65%, #b7eefe 80%, transparent 95%); animation: orbit 5s linear infinite; }
.shimmer-content { position: relative; display: flex; align-items: center; gap: 10px; font-weight: 650; font-size: 13px; }
.shimmer-button:hover { transform: translateY(-2px); box-shadow: 0 7px 22px #2463eb35; }
.shimmer-button:active { transform: translateY(0); }
.shimmer-button:disabled { cursor: wait; opacity: .55; transform: none; }
@keyframes orbit { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .shimmer-orbit { animation: none; } }
</style>
