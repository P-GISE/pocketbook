<template>
    <section class="collector-showcase" aria-label="카드 감상 공간">
        <span class="showcase-kicker">COLLECTOR'S SHOWCASE</span>
        <div class="showcase-stage" @pointermove="reflect" @pointerleave="reset" @pointercancel="reset">
            <button type="button" class="showcase-card" :class="{ 'effects-on': effects }" :style="{ ...light, '--image-ratio': imageRatio }" :aria-label="name + ' 이미지 확대'" @click="openViewer">
                <img :src="image" :alt="name" @load="imageRatio = $event.target.naturalWidth / $event.target.naturalHeight || 2 / 3" />
                <span v-if="effects" class="showcase-shine" aria-hidden="true"></span>
            </button>
        </div>
        <div class="showcase-actions">
            <button type="button" class="trainer-button" @click="openViewer">이미지 확대 <span aria-hidden="true">↗</span></button>
            <button type="button" class="trainer-button secondary" :aria-pressed="effects" @click="effects = !effects; reset()">감상 효과 {{ effects ? '켜짐' : '꺼짐' }}</button>
        </div>
        <p class="showcase-note">{{ effects ? '감상용 빛 효과 · 실제 카드의 홀로그램 여부와 무관해요.' : '원본의 색과 비율 그대로 감상해요.' }}</p>
        <Teleport to="body">
            <dialog ref="viewer" class="original-card-viewer" aria-label="카드 이미지 확대" @click="closeBackdrop">
                <header><span>COLLECTOR'S VIEW</span><button type="button" aria-label="이미지 확대 닫기" @click="viewer.close()">✕</button></header>
                <img :src="image" :alt="name" />
            </dialog>
        </Teleport>
    </section>
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue'

defineProps({ image: { type: String, required: true }, name: { type: String, required: true } })
const effects = ref(false)
const imageRatio = ref(2 / 3)
const light = ref({})
const viewer = ref(null)
function reset() { light.value = {} }
function reflect(event) {
    if (!effects.value || event.pointerType !== 'mouse' || !matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
    light.value = { '--tilt-x': `${(0.5 - y) * 5}deg`, '--tilt-y': `${(x - 0.5) * 5}deg`, '--light-x': `${x * 100}%`, '--light-y': `${y * 100}%` }
}
function openViewer() { reset(); viewer.value?.showModal() }
function closeBackdrop(event) { if (event.target === viewer.value) viewer.value.close() }
onBeforeUnmount(() => viewer.value?.close())
</script>

<style scoped>
.collector-showcase { box-sizing:border-box; width:100%; min-width:0; min-height:0; display:flex; flex-direction:column; align-items:center; gap:12px; height:100%; padding:18px 16px 12px; border-radius:16px; background:radial-gradient(circle at 50% 44%,#ffffffc9,transparent 60%),var(--trainer-pastel); position:relative; overflow:hidden; }
.collector-showcase::before { content:""; position:absolute; width:85%; aspect-ratio:1; top:16%; border:1px solid #ffffffa3; border-radius:50%; box-shadow:0 0 0 18px #ffffff2e,0 0 0 19px #ffffff5c; pointer-events:none; }
.showcase-kicker { position:relative; flex:none; font-size:10px; font-weight:800; color:var(--trainer-muted); letter-spacing:.16em; }
.showcase-stage { position:relative; display:flex; justify-content:center; align-items:center; flex:1 1 0; min-height:160px; width:100%; perspective:900px; container-type:size; }
.collector-showcase .showcase-card { position:relative; display:inline-flex; align-items:center; justify-content:center; width:min(100cqw,calc(min(100cqh,480px) * var(--image-ratio,0.667))); aspect-ratio:var(--image-ratio,0.667); height:auto; min-width:0; max-width:100%; max-height:100%; padding:0; margin:0; background:transparent; border:0; border-radius:8px; box-shadow:0 12px 24px #263c5d26; cursor:zoom-in; overflow:hidden; transform:rotateX(var(--tilt-x,0deg)) rotateY(var(--tilt-y,0deg)); transition:transform 180ms; }
.collector-showcase .showcase-card img { display:block; width:100%; height:100%; max-width:100%; max-height:100%; object-fit:contain; border-radius:7px; }
.showcase-card:focus-visible { outline:2px solid var(--trainer-navy); outline-offset:5px; }
.showcase-shine { position:absolute; inset:0; pointer-events:none; opacity:.25; background:radial-gradient(circle at var(--light-x,50%) var(--light-y,35%),#fff8d2aa,transparent 48%),linear-gradient(120deg,transparent 18%,#80c9eb66 35%,#c8a3ee66 48%,#ffe17666 60%,transparent 80%); mix-blend-mode:screen; }
.showcase-actions { position:relative; display:flex; flex:none; flex-wrap:wrap; justify-content:center; gap:8px; }
.collector-showcase .showcase-actions .trainer-button { width:auto; min-height:34px; margin:0; padding:6px 12px; border:1px solid transparent; border-radius:999px; background:var(--trainer-navy); color:#fff; font-size:13px; line-height:1.4; }
.collector-showcase .showcase-actions .trainer-button:hover { background:var(--trainer-hover); color:#fff; }
.collector-showcase .showcase-actions .trainer-button.secondary { border-color:var(--trainer-line); background:#fff; color:var(--trainer-navy); }
.collector-showcase .showcase-actions .trainer-button.secondary:hover { background:#f2edff; }
.showcase-note { position:relative; flex:none; margin:0; text-align:center; color:var(--trainer-muted); font-size:11px; line-height:1.5; }
.original-card-viewer { box-sizing:border-box; width:min(1200px,96vw); height:94dvh; max-height:94dvh; margin:auto; padding:12px; border:1px solid var(--trainer-line); border-radius:16px; background:#fff; overflow:hidden; }
.original-card-viewer[open] { display:flex; flex-direction:column; gap:12px; }
.original-card-viewer::backdrop { background:#172b49bd; }
.original-card-viewer header { display:flex; flex:none; align-items:center; justify-content:space-between; color:var(--trainer-muted); font-size:11px; font-weight:800; letter-spacing:.1em; }
.original-card-viewer header button { width:44px; height:44px; padding:0; border:1px solid var(--trainer-line); border-radius:50%; background:#fff; color:var(--trainer-navy); cursor:pointer; }
.original-card-viewer > img { display:block; width:100%; height:0; min-height:0; flex:1; object-fit:contain; }
@media(max-width:700px) { .collector-showcase { min-height:280px; gap:10px; padding:12px; } .collector-showcase .showcase-card { width:min(100cqw,calc(min(34dvh,100cqh) * var(--image-ratio,0.667))); } }
@media(pointer:coarse) { .collector-showcase .showcase-actions .trainer-button { min-height:44px; } }
@media(pointer:coarse), (prefers-reduced-motion:reduce) { .collector-showcase .showcase-card { transform:none; transition:none; } .showcase-shine { opacity:.12; } }
</style>
