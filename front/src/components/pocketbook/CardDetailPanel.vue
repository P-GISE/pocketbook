<template>
    <section id="detail" class="detail" aria-labelledby="detail-heading">
        <div class="card-preview-heading">
            <span class="trainer-mark" aria-hidden="true"></span>
            <div class="detail-title">
                <span class="detail-kicker">COLLECTION FILE</span>
                <h2 id="detail-heading" :title="selectedCard?.name">{{ selectedCard?.name || '나의 카드' }}</h2>
            </div>
        </div>
        <div ref="detailScroll" class="sidebar-scroll detail-scroll" tabindex="0" role="region" aria-label="선택한 카드 정보">
            <div v-if="selectedCard" :key="selectedCard.id" class="selected-card-detail">
                <button type="button" class="preview-button" :aria-label="selectedCard.name + ' 상세 보기'" @click="$emit('open-detail')">
                    <span class="card-showcase" @pointermove="moveReflection">
                        <img class="preview" :src="selectedCard.image" :alt="selectedCard.name" />
                    </span>
                    <span class="detail-cta">카드 상세보기 ↗</span>
                </button>
                <dl class="detail-fields">
                    <div><dt>인물·그룹·캐릭터</dt><dd>{{ selectedCard.person || '미입력' }}</dd></div>
                    <div><dt>{{ selectedCard.cardType === 'pokemon' ? '확장팩' : '앨범·특전·세트' }}</dt><dd>{{ selectedCard.clue || '미입력' }}</dd></div>
                    <div><dt>메모</dt><dd>{{ selectedCard.memo || '미입력' }}</dd></div>
                </dl>
            </div>
            <p v-else>카드를 등록하거나 서랍에서 선택해보세요.</p>
        </div>
    </section>
</template>

<script setup>
import { ref, watch } from 'vue'

const props = defineProps({ selectedCard: { type: Object, default: null } })
defineEmits(['open-detail'])
const detailScroll = ref(null)

watch(() => props.selectedCard?.id, () => detailScroll.value?.scrollTo(0, 0))

function moveReflection(event) {
    if (event.pointerType !== 'mouse' || !matchMedia('(prefers-reduced-motion:no-preference)').matches) return
    const frame = event.currentTarget
    const bounds = frame.getBoundingClientRect()
    frame.style.setProperty('--light-x', 100 * (event.clientX - bounds.left) / bounds.width + '%')
    frame.style.setProperty('--light-y', 100 * (event.clientY - bounds.top) / bounds.height + '%')
}
</script>

<style scoped>
.detail .preview-button { display:block; border:0; background:transparent; padding:0; margin:0; cursor:zoom-in; }
.card-preview-heading { display:flex; border-bottom:1px solid #dce5f4; }
.card-preview-heading h2 { margin:0; max-width:100%; color:#293d36; font-size:clamp(16px,1.2vw,20px); font-weight:700; line-height:1.4; letter-spacing:-.035em; text-align:center; overflow-wrap:anywhere; }
.detail-fields { margin:10px 0 0; display:grid; gap:8px; }
.detail-fields dt { margin-bottom:1px; color:#64725f; font-size:var(--ui-label); }
.detail-fields dd { margin:0; font-size:var(--ui-text); line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere; }
.card-preview-heading { justify-content:flex-start; align-items:center; gap:8px; border-bottom-color:#dce5f4; }
#detail-heading { overflow:hidden; overflow-wrap:normal; white-space:nowrap; text-overflow:ellipsis; text-align:left; color:#263c5d; }
.detail .preview-button { width:100%; text-align:center; }
.detail-title { min-width:0; }
.detail-kicker { display:block; color:#687898; font-size:9px; font-weight:800; letter-spacing:.14em; line-height:1.25; }
.card-showcase {
    position:relative; display:table; max-width:100%; overflow:hidden; margin:0 auto 8px;
    border-radius:8px; box-shadow:0 5px 12px #263c5d22;
}
.detail .preview-button .preview { width:auto; height:auto; max-width:100%; max-height:clamp(116px,22vh,196px); margin:0; object-fit:contain; display:block; }
.detail .preview-button .detail-cta {
    display:inline-block; padding:4px 10px; border-radius:999px; background:#263c5d;
    color:white; font-size:12px; box-shadow:0 3px 8px #52341f25;
}
.detail .preview-button:hover .detail-cta { background:#172b49; }
@media(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference) {
    .card-showcase::after {
        content:""; position:absolute; inset:0; pointer-events:none; opacity:0;
        background:radial-gradient(circle at var(--light-x,50%) var(--light-y,50%),#fffbd0a0,transparent 53%);
        mix-blend-mode:screen; transition:opacity .18s ease;
    }
    .card-showcase:hover::after { opacity:.7; }
}
</style>
