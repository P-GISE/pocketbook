<template>
    <section id="detail" class="detail" aria-labelledby="detail-heading">
        <div class="card-preview-heading">
            <span class="trainer-mark" aria-hidden="true"></span>
            <div class="detail-title">
                <span class="detail-kicker">COLLECTION FILE</span>
                <h2 id="detail-heading" :title="selectedCard?.name">{{ selectedCard?.name || '나의 카드' }}</h2>
            </div>
            <button v-if="selectedCard" type="button" class="detail-cta" @click="$emit('open-detail')">상세보기 <span aria-hidden="true">↗</span></button>
        </div>
        <div ref="detailScroll" class="sidebar-scroll detail-scroll" tabindex="0" role="region" aria-label="선택한 카드 정보">
            <div v-if="selectedCard" :key="selectedCard.id" class="selected-card-detail" :class="{ portrait }">
                <button type="button" class="preview-button" :aria-label="selectedCard.name + ' 상세 보기'" @click="$emit('open-detail')">
                    <img class="preview" :src="selectedCard.image" :alt="selectedCard.name" @load="portrait = $event.target.naturalHeight > $event.target.naturalWidth" />
                </button>
                <dl class="detail-fields">
                    <div><dt>인물·그룹·캐릭터</dt><dd :class="{ unfilled: !selectedCard.person }">{{ selectedCard.person || '미입력' }}</dd></div>
                    <div><dt>{{ selectedCard.cardType === 'pokemon' ? '확장팩' : '앨범·특전·세트' }}</dt><dd :class="{ unfilled: !selectedCard.clue }">{{ selectedCard.clue || '미입력' }}</dd></div>
                    <div><dt>메모</dt><dd :class="{ unfilled: !selectedCard.memo }">{{ selectedCard.memo || '미입력' }}</dd></div>
                </dl>
                <GradingReadiness :card="selectedCard" />
                <ManualGrading :card="selectedCard" />
            </div>
            <p v-else>카드를 등록하거나 서랍에서 선택해보세요.</p>
        </div>
    </section>
</template>

<script setup>
import { ref, watch } from 'vue'
import GradingReadiness from './GradingReadiness.vue'
import ManualGrading from './ManualGrading.vue'

const props = defineProps({ selectedCard: { type: Object, default: null } })
defineEmits(['open-detail'])
const detailScroll = ref(null)
const portrait = ref(false)

watch(() => props.selectedCard?.id, () => {
    portrait.value = false
    detailScroll.value?.scrollTo(0, 0)
})
</script>

<style scoped>
.card-preview-heading { display:flex; align-items:center; gap:8px; border-bottom:1px solid #dce5f4; }
.detail-title { flex:1; min-width:0; }
.detail-kicker { display:block; color:#687898; font-size:9px; font-weight:800; letter-spacing:.14em; line-height:1.25; }
#detail-heading { margin:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; text-align:left; color:#263c5d; font-size:14px; line-height:1.4; }
.detail .card-preview-heading .detail-cta { flex:none; width:auto; min-height:32px; margin:0; padding:5px 9px; border:0; border-radius:999px; background:#263c5d; color:#fff; font-size:12px; box-shadow:0 3px 8px #52341f25; transition:transform .18s; }
.detail .card-preview-heading .detail-cta:hover { background:#172b49; }
.detail-cta:active { transform:translateY(1px); }
.detail-cta:focus-visible,.preview-button:focus-visible { outline:2px solid #263c5d; outline-offset:2px; }
.detail-scroll { container-type:size; }
.selected-card-detail { display:grid; gap:8px; }
.detail .preview-button { display:flex; align-items:center; justify-content:center; width:100%; min-width:0; border:0; background:transparent; padding:0; margin:0; cursor:zoom-in; }
.detail .preview { display:block; width:auto; height:auto; max-width:100%; max-height:clamp(110px,calc(100cqh - 120px),260px); object-fit:contain; border-radius:6px; box-shadow:0 3px 8px #263c5d1a; }
.detail-fields { min-width:0; margin:0; display:grid; align-content:start; gap:6px; }
.detail-fields > div { display:grid; grid-template-columns:minmax(0,.95fr) minmax(0,1fr); align-items:baseline; gap:8px; }
.detail-fields dt { color:#687898; font-size:12px; line-height:1.5; overflow-wrap:anywhere; }
.detail-fields dd { min-width:0; margin:0; color:#263c5d; font-size:13px; line-height:1.5; white-space:pre-wrap; overflow-wrap:anywhere; }
.detail-fields dd.unfilled { color:#778096; }
@container(min-width:420px) {
    .selected-card-detail.portrait { grid-template-columns:minmax(0,1fr) minmax(0,1fr); align-items:center; gap:12px; }
    .portrait .preview { max-height:clamp(110px,calc(100cqh - 8px),340px); }
}
@media(pointer:coarse) { .detail .card-preview-heading .detail-cta { min-height:44px; } }
@media(prefers-reduced-motion:reduce) { .detail .card-preview-heading .detail-cta { transition:none; } }
</style>
