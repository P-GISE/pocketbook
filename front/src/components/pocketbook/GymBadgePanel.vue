<template>
    <section class="champion-road-route" aria-labelledby="gym-heading">
        <div class="road-topline">
            <div><span class="road-kicker">YOUR KANTO ROUTE</span><h2 id="gym-heading">체육관 배지</h2></div>
            <span class="road-progress">{{ unlockedGymCount }} / {{ gyms.length }}</span>
        </div>
        <div class="sidebar-scroll gym-scroll" tabindex="0" role="region" aria-label="체육관 도전 진행 상황">
            <div class="gym-route" role="list" aria-label="관동 체육관 배지 진행 상황">
                <div v-for="(gym,index) in gyms" :key="gym.leader" class="gym-stop" :class="['gym-'+gym.type,{ 'is-cleared': cardCount >= gym.threshold }]" role="listitem" :title="gym.leader + ' 체육관 · ' + gym.badge + ' · 카드 ' + gym.threshold + '장'">
                    <span class="gym-badge">
                        <img :src="gym.sprite" alt="" loading="lazy" />
                        <i><Transition name="badge-earned"><span v-if="cardCount >= gym.threshold">✓</span></Transition><span v-if="cardCount < gym.threshold">{{ String(index+1).padStart(2,'0') }}</span></i>
                    </span>
                    <strong>{{ gym.leader }}</strong>
                    <small>{{ gym.badge }}</small>
                    <span class="gym-threshold">{{ gym.threshold }}장</span>
                </div>
            </div>
            <p class="road-next"><template v-if="nextGym">다음 배지까지 {{ nextGym.threshold - cardCount }}장</template><template v-else>모든 체육관 배지 획득</template> · 카드 {{ cardCount }}장 수집</p>
            <div class="champion-finale" :class="{ 'is-cleared': cardCount >= 40 }">
                <span class="finale-star">✦</span><span><small>FINAL BATTLE</small><strong>챔피언</strong><small>{{ cardCount >= 40 ? '달성' : '40장까지 ' + (40 - cardCount) + '장' }}</small></span>
                <img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/149.png" alt="" loading="lazy" />
            </div>
        </div>
    </section>
</template>

<script setup>
defineProps({
    gyms: { type: Array, required: true },
    cardCount: { type: Number, required: true },
    nextGym: { type: Object, default: null },
    unlockedGymCount: { type: Number, required: true }
})
</script>

<style scoped>
.champion-road-route { display:flex; flex-direction:column; justify-content:space-between; padding:8px 12px 6px; background:linear-gradient(115deg,#e4f8ff 0%,#f2edff 52%,#fff0dc 100%); border:1px solid #dce5f4; box-shadow:0 8px 18px #98b1d11f; }
.champion-road-route::after { content:""; position:absolute; inset:0; pointer-events:none; opacity:.27; background-image:radial-gradient(#93a8d5 1px,transparent 1px); background-size:13px 13px; mask-image:linear-gradient(90deg,transparent,#000 38%,#000); }
.road-topline { position:relative; z-index:2; display:flex; align-items:center; justify-content:space-between; gap:12px; }
.road-topline > div { display:flex; align-items:baseline; gap:8px; }.road-kicker { color:#687898; font-size:7px; letter-spacing:1.3px; }.road-topline strong { font-size:11px; }
.road-progress { padding:4px 8px; border-radius:999px; background:#ffffffb8; color:#59647d; font-size:8px; font-weight:700; }
.gym-route { position:relative; z-index:1; display:grid; align-items:center; }
.gym-stop { display:grid; justify-items:center; align-content:start; gap:2px; min-width:0; text-align:center; }
.gym-badge { position:relative; display:grid; place-items:center; width:40px; height:40px; border:3px solid #fff; border-radius:50%; background:var(--gym-color); box-shadow:0 2px 5px #35405a24; transition:transform .2s,filter .2s; }
.gym-badge img { width:33px; height:33px; object-fit:contain; image-rendering:pixelated; filter:drop-shadow(0 2px 2px #2223); }
.gym-badge i { position:absolute; right:-2px; bottom:-1px; display:grid; place-items:center; width:16px; height:16px; border:2px solid #fff; border-radius:50%; background:#566174; color:#fff; font-size:7px; font-style:normal; font-weight:800; }
.gym-stop.is-cleared .gym-badge { transform:translateY(-2px); filter:saturate(1.15); box-shadow:0 3px 9px color-mix(in srgb,var(--gym-color),transparent 34%); }.gym-stop.is-cleared .gym-badge i { background:#39a66d; }
.gym-stop strong { max-width:100%; overflow:hidden; color:#354057; font-size:8px; line-height:1.3; text-overflow:ellipsis; white-space:nowrap; }
.gym-stop small { display:none; color:#74809a; font-size:6px; white-space:nowrap; }.gym-stop.is-cleared small { display:block; }
.gym-threshold { color:#778096; font-size:7px; }
.gym-rock { --gym-color:#d8c7a6 }.gym-water { --gym-color:#80c9eb }.gym-electric { --gym-color:#ffe176 }.gym-grass { --gym-color:#a6d78d }.gym-poison { --gym-color:#d8a2d3 }.gym-psychic { --gym-color:#c8a3ee }.gym-fire { --gym-color:#ffad7b }.gym-ground { --gym-color:#c8b883 }
.champion-finale { position:absolute; z-index:2; top:50%; right:10px; display:flex; align-items:center; gap:4px; width:75px; min-height:63px; padding:5px; transform:translateY(-39%); border:1px solid #fff; border-radius:12px; background:linear-gradient(145deg,#fff8d2,#ffcc87); color:#563e3b; box-shadow:0 4px 9px #68658524; }
.champion-finale img { position:absolute; right:-5px; bottom:-5px; width:40px; height:40px; object-fit:contain; filter:drop-shadow(0 2px 2px #5535); }.finale-star { align-self:flex-start; color:#d58c2e; font-size:15px; }.champion-finale > span:nth-child(2) { display:grid; align-self:flex-start; gap:2px; }.champion-finale small { font-size:5px; font-weight:800; letter-spacing:.4px; }.champion-finale strong { font-size:9px; }.champion-finale.is-cleared { box-shadow:0 0 0 2px #ffd554,0 4px 9px #68658524; }
@media(prefers-reduced-motion:reduce) { .gym-badge { transition:none; } }
.badge-earned-enter-active { animation:badge-earned .24s ease-out; }
@keyframes badge-earned { from { opacity:0; transform:scale(.72); } }
@media(prefers-reduced-motion:reduce) { .badge-earned-enter-active { animation:none; } }
.road-topline { border-bottom:1px solid #dce5f4; }
.gym-scroll { position:relative; z-index:1; display:grid; align-content:start; gap:8px; padding-bottom:4px; }
.gym-route { grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px 4px; margin:0; }
.gym-stop strong,.gym-threshold { font-size:10px; }
.gym-stop small { max-width:100%; overflow:hidden; text-overflow:ellipsis; }
.road-topline > div { display:grid; gap:3px; }
.road-topline h2 { margin:0; font-size:13px; color:#263c5d; }
.champion-road-route .road-next { margin:0; font-size:11px; position:relative; z-index:1; }
.champion-finale { position:relative; inset:auto; transform:none; width:100%; min-height:44px; gap:6px; padding:5px 40px 5px 8px; }
.champion-finale img { right:4px; bottom:0; }
.champion-finale small { font-size:8px; }
.champion-finale strong { font-size:11px; }

.gym-stop small { font-size:8px; }
.road-kicker { display:block; font-weight:800; }

</style>
