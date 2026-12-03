<template>
    <section class="champion-road-route" aria-labelledby="gym-heading">
        <div class="road-topline">
            <div><span class="road-kicker">YOUR KANTO ROUTE</span><h2 id="gym-heading">체육관 배지</h2></div>
            <span class="road-progress" :aria-label="'체육관 배지 ' + unlockedGymCount + '개 획득'">{{ unlockedGymCount }} / {{ gyms.length }}</span>
        </div>
        <div class="sidebar-scroll gym-scroll" tabindex="0" role="region" aria-label="체육관 도전 진행 상황">
            <div class="gym-route" role="list" aria-label="관동 체육관 배지 진행 상황">
                <div v-for="gym in gyms" :key="gym.leader" role="listitem">
                    <details class="gym-stop" :class="['gym-'+gym.type,{ 'is-cleared': cardCount >= gym.threshold }]">
                        <summary :title="gym.leader + ' 체육관 · ' + gym.badge + ' · 카드 ' + gym.threshold + '장'" :aria-label="gym.leader + ' · ' + gym.badge + ' · 카드 ' + gym.threshold + '장 · ' + (cardCount >= gym.threshold ? '획득' : '미획득')">
                            <span class="gym-badge">
                                <img :src="gym.sprite" alt="" loading="lazy" />
                                <i aria-hidden="true">{{ cardCount >= gym.threshold ? '✓' : '−' }}</i>
                            </span>
                            <strong>{{ gym.leader }}</strong>
                            <span class="gym-threshold">{{ gym.threshold }}장</span>
                        </summary>
                        <span class="badge-description">{{ gym.badge }} · {{ cardCount >= gym.threshold ? '획득' : '미획득' }}</span>
                    </details>
                </div>
            </div>
            <p class="criteria-note">배지는 카드 {{ gyms[0]?.threshold }}장마다 · 챔피언은 {{ journey.championTarget }}장부터</p>
            <p class="road-next"><template v-if="nextGym">다음 배지까지 {{ nextGym.threshold - cardCount }}장</template><template v-else>모든 체육관 배지 획득</template></p>
            <div class="champion-finale" :class="{ 'is-cleared': journey.isChampion }">
                <span class="finale-star" aria-hidden="true">✦</span>
                <div class="finale-info">
                    <small>FINAL BATTLE</small>
                    <div class="finale-count"><strong>챔피언</strong><span>{{ cardCount }} / {{ journey.championTarget }}장</span></div>
                    <small>{{ journey.isChampion ? '챔피언 달성' : '달성까지 ' + journey.championRemaining + '장' }}</small>
                </div>
                <img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/149.png" alt="" loading="lazy" />
            </div>
        </div>
    </section>
</template>

<script setup>
import { computed } from 'vue'
import { getJourney } from '@/lib/trainerJourney'
const props = defineProps({
    gyms: { type: Array, required: true },
    cardCount: { type: Number, required: true },
    nextGym: { type: Object, default: null },
    unlockedGymCount: { type: Number, required: true }
})
const journey = computed(() => getJourney(props.cardCount))
</script>

<style scoped>
.champion-road-route { position:relative; display:flex; flex-direction:column; background:linear-gradient(115deg,#e4f8ff 0%,#f2edff 52%,#fff0dc 100%); border:1px solid #dce5f4; }
.road-topline { display:flex; flex:none; align-items:center; justify-content:space-between; gap:8px; border-bottom:1px solid #dce5f4; }
.road-topline > div { display:grid; gap:3px; }
.road-kicker { color:#687898; font-size:9px; font-weight:800; letter-spacing:1.3px; }
.road-topline h2 { margin:0; font-size:14px; color:#263c5d; }
.road-progress { padding:4px 8px; border-radius:999px; background:#ffffffb8; color:#59647d; font-size:12px; font-weight:700; }
.gym-scroll { display:grid; align-content:start; gap:8px; }
.gym-route { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); align-items:start; gap:8px 4px; }
.gym-stop { min-width:0; text-align:center; }
.gym-stop summary { display:grid; justify-items:center; align-content:start; gap:2px; border-radius:8px; cursor:pointer; list-style:none; }
.gym-stop summary::-webkit-details-marker { display:none; }
.gym-stop summary:focus-visible { outline:2px solid #263c5d; outline-offset:2px; }
.gym-stop summary:hover { background:#ffffff70; }
.gym-badge { position:relative; display:grid; place-items:center; width:40px; height:40px; border-radius:50%; background:var(--gym-color); }
.gym-badge img { width:36px; height:36px; object-fit:contain; image-rendering:pixelated; }
.gym-badge i { position:absolute; right:-2px; bottom:0; display:grid; place-items:center; width:14px; height:14px; border:1px solid #fff; border-radius:50%; background:#566174; color:#fff; font-size:10px; font-style:normal; }
.gym-stop.is-cleared .gym-badge i { background:#39a66d; }
.gym-stop strong { max-width:100%; overflow:hidden; color:#354057; font-size:12px; line-height:1.4; text-overflow:ellipsis; white-space:nowrap; }
.gym-threshold { color:#59647d; font-size:12px; line-height:1.4; }
.badge-description { display:block; color:#59647d; font-size:12px; line-height:1.4; overflow-wrap:anywhere; }
.gym-stop:not([open]) .badge-description { display:none; }
.gym-stop:has(summary:focus-visible) .badge-description { display:block; }
.gym-rock { --gym-color:#d8c7a6 }.gym-water { --gym-color:#80c9eb }.gym-electric { --gym-color:#ffe176 }.gym-grass { --gym-color:#a6d78d }.gym-poison { --gym-color:#d8a2d3 }.gym-psychic { --gym-color:#c8a3ee }.gym-fire { --gym-color:#ffad7b }.gym-ground { --gym-color:#c8b883 }
.criteria-note { margin:0; color:#687898; font-size:10px; line-height:1.4; }
.road-next { margin:0; color:#59647d; font-size:12px; line-height:1.4; }
.champion-finale { position:relative; display:flex; align-items:center; gap:6px; min-height:56px; padding:6px 44px 6px 8px; border-radius:10px; background:linear-gradient(145deg,#fff8d2,#ffcc87); color:#563e3b; }
.finale-star { align-self:flex-start; color:#d58c2e; font-size:15px; }
.finale-info { flex:1; min-width:0; display:grid; gap:2px; }
.champion-finale small { font-size:10px; line-height:1.3; }
.finale-count { display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:2px 6px; font-size:12px; }
.finale-count strong { font-size:13px; }
.champion-finale img { position:absolute; right:2px; bottom:0; width:42px; height:42px; object-fit:contain; }
</style>
