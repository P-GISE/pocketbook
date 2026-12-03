<template>
    <div class="journey-backdrop" :class="['journey-'+journey.theme, { 'book-closed': closed }]" :style="{ '--journey-color': journey.color }">
        <div class="journey-scenery" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="journey-note" :aria-hidden="!closed">
            <span class="trainer-kicker">CURRENT JOURNEY</span>
            <strong>{{ journey.label }}</strong>
            <div class="journey-note-count"><span>카드 {{ journey.count }} / {{ journey.target }}장</span><small>{{ journey.unlockedGymCount }} / 8 배지</small></div>
            <progress :value="Math.min(journey.count, journey.target)" :max="journey.target" :aria-label="journey.label + ' 수집 진행도'"></progress>
            <small>{{ journey.isChampion ? '나만의 컬렉션, 모험은 계속돼요.' : (journey.nextGym ? '다음 배지까지 ' : '챔피언까지 ') + journey.remaining + '장' }}</small>
        </div>
        <div class="journey-companions" aria-hidden="true"><img v-for="(pokemon,index) in companions" :key="pokemon.id" :src="pokemon.src" alt="" :class="'companion-'+index" loading="lazy" /></div>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import { getJourney } from '@/lib/trainerJourney'
import { selectCompanions } from '@/lib/decorPokemon'
const props = defineProps({ cardCount: { type:Number, required:true }, closed: { type:Boolean, default:false } })
const journey = computed(() => getJourney(props.cardCount))
const companionGroups = new Map()
const companions = computed(() => {
    const theme = journey.value.theme
    if (!companionGroups.has(theme)) companionGroups.set(theme, selectCompanions(theme, 3))
    return companionGroups.get(theme)
})
</script>

<style scoped>
.journey-backdrop { position:absolute; z-index:-1; inset:0; overflow:hidden; border-radius:18px; pointer-events:none; color:var(--trainer-navy); background:radial-gradient(ellipse at 50% 75%,color-mix(in srgb,var(--journey-color),transparent 93%),transparent 70%); }
.journey-backdrop.book-closed { background:radial-gradient(ellipse at 50% 70%,color-mix(in srgb,var(--journey-color),transparent 78%),transparent 72%); }
.journey-scenery { position:absolute; inset:0; opacity:.08; transition:opacity 180ms; }
.book-closed .journey-scenery { opacity:.28; }
.journey-scenery i { position:absolute; bottom:6%; width:19%; height:15%; background:color-mix(in srgb,var(--journey-color),transparent 40%); }
.journey-scenery i:first-child { left:3%; }
.journey-scenery i:nth-child(2) { right:2%; width:23%; height:21%; }
.journey-scenery i:nth-child(3) { right:9%; bottom:25%; width:7%; height:9%; opacity:.55; }
.journey-rock i,.journey-ground i { clip-path:polygon(5% 100%,0 62%,25% 14%,55% 0,90% 42%,100% 100%); }
.journey-water i { background:transparent; border:3px solid var(--journey-color); border-width:3px 0; border-radius:50%; height:6%; transform:rotate(-9deg); }
.journey-electric i { clip-path:polygon(55% 0,5% 56%,44% 56%,30% 100%,95% 37%,59% 37%,77% 0); width:9%; height:20%; }
.journey-grass i { border-radius:0 100% 0 100%; transform:rotate(-20deg); }
.journey-poison i { filter:blur(16px); border-radius:50%; width:40%; height:18%; }
.journey-psychic i { clip-path:polygon(50% 0,61% 37%,100% 50%,61% 63%,50% 100%,39% 63%,0 50%,39% 37%); width:8%; height:11%; box-shadow:0 0 18px color-mix(in srgb,var(--journey-color),transparent 70%); }
.journey-fire i { border-radius:90% 10% 70% 30%; transform:rotate(-30deg); width:12%; }
.journey-finale i,.journey-champion i { clip-path:polygon(50% 0,62% 37%,100% 50%,62% 63%,50% 100%,38% 63%,0 50%,38% 37%); width:9%; }
.journey-note { box-sizing:border-box; position:absolute; left:3%; bottom:6%; display:grid; gap:6px; width:clamp(200px,22%,240px); padding:12px 14px; border:1px solid color-mix(in srgb,var(--journey-color),transparent 48%); border-radius:14px; background:linear-gradient(130deg,color-mix(in srgb,var(--journey-color),white 84%),#ffffffb8); box-shadow:0 5px 16px #263c5d0b; backdrop-filter:blur(4px); font-size:12px; opacity:0; transition:opacity 180ms; }
.book-closed .journey-note { opacity:1; }
.journey-note strong { font-size:15px; line-height:1.4; }
.journey-note small { color:var(--trainer-muted); font-size:11px; line-height:1.5; }
.journey-note-count { display:flex; justify-content:space-between; gap:6px; }
.journey-note progress { appearance:none; width:100%; height:5px; overflow:hidden; border:0; border-radius:999px; background:#fff; }
.journey-note progress::-webkit-progress-bar { background:#fff; }
.journey-note progress::-webkit-progress-value { border-radius:999px; background:var(--trainer-navy); }
.journey-note progress::-moz-progress-bar { background:var(--trainer-navy); }
.journey-companions { position:absolute; right:2%; bottom:7%; width:200px; height:126px; opacity:0; transition:opacity 180ms; }
.book-closed .journey-companions { opacity:.9; }
.journey-companions img { position:absolute; object-fit:contain; width:90px; height:90px; image-rendering:pixelated; filter:drop-shadow(0 5px 4px #263c5d17); }
.journey-companions .companion-0 { left:0; bottom:0; width:104px; height:104px; }
.journey-companions .companion-1 { right:0; bottom:5px; width:86px; height:86px; }
.journey-companions .companion-2 { left:66px; bottom:60px; width:72px; height:72px; }
@container(max-width:950px) { .journey-note,.journey-companions { display:none; } }
@media(max-width:1179px) { .journey-note,.journey-companions { display:none; } }
@media(prefers-reduced-motion:reduce) { .journey-note,.journey-companions,.journey-scenery { transition:none; } }
</style>
