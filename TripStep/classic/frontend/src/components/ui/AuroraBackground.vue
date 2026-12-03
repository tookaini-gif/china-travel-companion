<!-- Adapted from Inspira UI AuroraBackground, MIT. See docs/upstream. -->
<template><div class="aurora-backdrop" aria-hidden="true"><div class="aurora-ribbon" /><div class="aurora-orbit orbit-a"/><div class="aurora-orbit orbit-b"/></div></template>
<style scoped>
.aurora-backdrop{position:absolute;inset:0;overflow:hidden;pointer-events:none;opacity:.7;transition:opacity 1s}
.aurora-ribbon{position:absolute;inset:-30% -70%;background-image:repeating-linear-gradient(100deg,#fff 0%,#fff 7%,transparent 10%,transparent 12%,#fff 16%),repeating-linear-gradient(100deg,#b8d5ff 10%,#d0d0f8 15%,#c0e7fb 20%,#e1dcf6 25%,#b2dfef 30%);background-size:300% 200%,200% 200%;background-position:50% 50%;filter:blur(28px);opacity:.4;mask-image:radial-gradient(ellipse at 70% 10%,black 8%,transparent 66%);animation:aurora 32s linear infinite;will-change:transform}
.aurora-ribbon::after{content:'';position:absolute;inset:0;background:inherit;background-size:200% 100%;mix-blend-mode:soft-light;animation:aurora 38s linear infinite reverse}
.aurora-orbit{position:absolute;width:400px;height:400px;border:1px solid #99bdd826;border-radius:50%;left:calc(50% - 200px);top:15%;animation:float-orbit 18s ease-in-out infinite}
.orbit-b{width:510px;height:510px;left:calc(50% - 255px);top:9%;animation-delay:-7s;border-style:dashed;border-color:#a7c6e51f}
@keyframes aurora{0%{background-position:50% 50%,50% 50%;transform:rotate(-4deg) scale(1)}50%{transform:rotate(4deg) scale(1.1)}100%{background-position:350% 50%,350% 50%;transform:rotate(-4deg) scale(1)}}
@keyframes float-orbit{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-25px) rotate(18deg)}}
@media(prefers-reduced-motion:reduce){.aurora-ribbon,.aurora-ribbon::after,.aurora-orbit{animation:none;will-change:auto}}
</style>
