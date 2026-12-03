<template>
    <div class="adventure-loading" role="status" aria-live="polite" aria-label="모험하러 가는 중">
        <div class="adventure-loading-scene" aria-hidden="true">
            <img v-for="pokemon in companions" :key="pokemon.id" :src="pokemon.src" alt="" />
        </div>
        <span class="trainer-kicker">ADVENTURE LOADING</span>
        <h2>모험하러 가는 중…</h2>
        <p>나만의 컬렉션을 준비하고 있어요.</p>
        <span class="loading-ball" aria-hidden="true"></span>
        <small>COLLECT LITTLE JOYS</small>
    </div>
</template>
<script setup>
import { selectCompanions } from '@/lib/decorPokemon'
const companions = selectCompanions('grass', 3)
</script>
<style scoped>
.adventure-loading { position:fixed; z-index:100; inset:48px 0 0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; background:radial-gradient(ellipse at 50% 35%,#fff8d2ee,transparent 65%),var(--trainer-pastel); color:var(--trainer-navy); text-align:center; padding:24px; }
.adventure-loading h2 { margin:0; font-size:clamp(23px,4vw,32px); }
.adventure-loading p { margin:0; font-size:14px; }
.adventure-loading small { margin-top:18px; font-size:10px; letter-spacing:.18em; color:var(--trainer-muted); }
.adventure-loading-scene { display:flex; gap:6px; align-items:end; padding-bottom:6px; border-bottom:2px dashed #dce5f4; }
.adventure-loading-scene img { width:64px; height:64px; object-fit:contain; }
.adventure-loading-scene img:nth-child(2) { width:80px; height:80px; }
.loading-ball { width:28px; height:28px; border:2px solid var(--trainer-navy); border-radius:50%; background:linear-gradient(#ffb45d 0 45%,#263c5d 45% 55%,#fff 55%); animation:adventure-breathe 1.2s ease-in-out infinite; }
@keyframes adventure-breathe { 50% { opacity:.4; transform:translateY(-3px); } }
@media(prefers-reduced-motion:reduce) { .loading-ball { animation:none; } }
</style>
