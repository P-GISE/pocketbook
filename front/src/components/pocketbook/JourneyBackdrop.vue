<template>
    <div class="journey-backdrop" :class="['journey-'+journey.theme, { 'book-closed': closed }]" :style="{ '--journey-color': journey.color }">
        <div class="journey-scenery" aria-hidden="true"><i></i><i></i><i></i></div>
        <div v-if="closed" class="journey-note">
            <span class="trainer-kicker">CURRENT JOURNEY</span>
            <strong>{{ journey.label }}</strong>
            <span>카드 {{ journey.count }} / {{ journey.target }}장</span>
            <progress :value="Math.min(journey.count, journey.target)" :max="journey.target" :aria-label="journey.label + ' 수집 진행도'"></progress>
            <small>{{ journey.isChampion ? '나만의 컬렉션, 모험은 계속돼요.' : (journey.nextGym ? '다음 배지까지 ' : '챔피언까지 ') + journey.remaining + '장' }}</small>
        </div>
        <img v-if="closed" class="journey-companion" :src="journey.sprite" alt="" aria-hidden="true" loading="lazy" />
    </div>
</template>

<script setup>
import { computed } from 'vue'
import { getJourney } from '@/lib/trainerJourney'
const props = defineProps({ cardCount: { type:Number, required:true }, closed: { type:Boolean, default:false } })
const journey = computed(() => getJourney(props.cardCount))
</script>

<style scoped>
.journey-backdrop { position:absolute; z-index:-1; inset:0; overflow:hidden; border-radius:18px; pointer-events:none; color:var(--trainer-navy); background:radial-gradient(ellipse at 50% 75%,color-mix(in srgb,var(--journey-color),transparent 90%),transparent 70%); }
.journey-backdrop.book-closed { background:radial-gradient(ellipse at 50% 70%,color-mix(in srgb,var(--journey-color),transparent 73%),transparent 72%); }
.journey-scenery { position:absolute; inset:0; opacity:.12; }
.book-closed .journey-scenery { opacity:.35; }
.journey-scenery i { position:absolute; bottom:6%; width:19%; height:15%; background:color-mix(in srgb,var(--journey-color),transparent 40%); }
.journey-scenery i:first-child { left:3%; }
.journey-scenery i:nth-child(2) { right:2%; width:23%; height:21%; }
.journey-scenery i:nth-child(3) { right:9%; bottom:25%; width:7%; height:9%; opacity:.55; }
.journey-rock i,.journey-ground i { clip-path:polygon(5% 100%,0 62%,25% 14%,55% 0,90% 42%,100% 100%); }
.journey-water i { background:transparent; border:3px solid var(--journey-color); border-width:3px 0; border-radius:50%; height:6%; transform:rotate(-9deg); }
.journey-electric i { clip-path:polygon(55% 0,5% 56%,44% 56%,30% 100%,95% 37%,59% 37%,77% 0); width:9%; height:20%; }
.journey-grass i { border-radius:0 100% 0 100%; transform:rotate(-20deg); }
.journey-poison i { filter:blur(16px); border-radius:50%; width:40%; height:18%; }
.journey-psychic i { background:transparent; border:2px solid var(--journey-color); border-radius:50%; box-shadow:0 0 0 18px color-mix(in srgb,var(--journey-color),transparent 84%); }
.journey-fire i { border-radius:90% 10% 70% 30%; transform:rotate(-30deg); width:12%; }
.journey-champion i { clip-path:polygon(50% 0,62% 37%,100% 50%,62% 63%,50% 100%,38% 63%,0 50%,38% 37%); width:9%; }
.journey-note { position:absolute; left:4%; bottom:12%; display:grid; gap:6px; width:155px; font-size:13px; }
.journey-note strong { font-size:16px; line-height:1.4; }
.journey-note small { color:var(--trainer-muted); font-size:12px; line-height:1.6; }
.journey-note progress { appearance:none; width:100%; height:5px; overflow:hidden; border:0; border-radius:999px; background:#fff; }
.journey-note progress::-webkit-progress-bar { background:#fff; }
.journey-note progress::-webkit-progress-value { border-radius:999px; background:var(--trainer-navy); }
.journey-note progress::-moz-progress-bar { background:var(--trainer-navy); }
.journey-companion { position:absolute; right:4%; bottom:11%; width:100px; height:100px; object-fit:contain; image-rendering:pixelated; opacity:.75; filter:drop-shadow(0 6px 5px #263c5d12); }
@container(max-width:950px) { .journey-note,.journey-companion { display:none; } }
@media(max-width:1179px) { .journey-note,.journey-companion { display:none; } }
</style>
