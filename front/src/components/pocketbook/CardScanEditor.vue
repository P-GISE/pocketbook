<template>
    <section class="scan-editor" aria-labelledby="scan-editor-title">
        <div class="editor-heading">
            <div><h2 id="scan-editor-title" tabindex="-1" ref="heading">배경 자르기 · 기울기 보정</h2><p>자동으로 카드 모서리를 찾아 보정합니다. 결과가 어긋나면 네 점을 직접 조절할 수 있어요.</p></div>
            <button type="button" @click="$emit('retake')">다시 촬영</button>
        </div>
        <div class="editor-grid">
            <div>
                <h3>카드 영역 선택</h3>
                <div class="source-image" :style="{ aspectRatio: `${frame.width} / ${frame.height}` }">
                    <img :src="original" alt="배경을 포함한 자동 촬영 원본" draggable="false" />
                    <svg ref="overlay" :viewBox="`0 0 ${frame.width} ${frame.height}`" preserveAspectRatio="none" @pointermove="moveCorner" @pointerup="endDrag" @pointercancel="endDrag" @lostpointercapture="endDrag">
                        <path :d="mask" fill="#14201899" fill-rule="evenodd" pointer-events="none" />
                        <polygon :points="polygon" fill="none" stroke="#b6ffab" stroke-width="3" vector-effect="non-scaling-stroke" />
                        <g v-for="(point, index) in corners" :key="index" :transform="`translate(${point.x * frame.width},${point.y * frame.height})`" @pointerdown.prevent="beginDrag($event, index)" @keydown="nudge($event, index)" tabindex="0" role="button" :aria-label="`${['왼쪽 위', '오른쪽 위', '오른쪽 아래', '왼쪽 아래'][index]} 모서리, 방향키로 조절`">
                            <circle :r="frame.width * 0.045" fill="transparent" />
                            <circle :r="frame.width * 0.018" fill="#fff" stroke="#315b47" stroke-width="2" vector-effect="non-scaling-stroke" />
                        </g>
                    </svg>
                </div>
                <div class="editor-actions">
                    <button type="button" :disabled="busy" @click="autoCorrect">자동 보정 다시 시도</button>
                    <button type="button" :disabled="busy" @click="reset">선택 초기화</button>
                    <button type="button" class="apply" :disabled="busy || !valid" @click="apply">{{ busy ? '보정 중…' : '배경 자르기 · 기울기 보정' }}</button>
                </div>
                <label class="quality-option"><input type="checkbox" v-model="enhance" :disabled="busy" @change="apply" /> 선명도·대비 개선</label>
                <p role="status">{{ message }}</p>
            </div>
            <div class="result-panel">
                <h3>보정 결과</h3>
                <img v-if="result" :src="result" alt="카드 배경을 자르고 기울기를 편 이미지" class="edited-card" />
                <div v-else class="result-placeholder">{{ busy ? '카드 영역을 자동 보정하고 있어요…' : '자동 보정이 어려우면 네 모서리를 조절해주세요.' }}</div>
                <a v-if="result" :href="result" download="photocard-scan.jpg">보정한 카드 이미지 저장</a>
                <p>기울기는 펼칠 수 있지만 빛 반사·흠집·가려진 그림은 복원하지 않습니다. 반사가 심하면 다시 촬영해주세요.</p>
            </div>
        </div>
    </section>
</template>

<script>
import { prepareCardDetection } from '@/lib/cardVision'
import { validateCardCorners, findCardOutline, warpCardRegion } from '@/lib/cardScan'

export default {
    name: 'CardScanEditor',
    props: { frame: { type: Object, required: true }, original: { type: String, required: true }, initialPoints: { type: Array, required: true } },
    emits: ['retake'],
    data() {
        return { corners: this.initialPoints.map(p => ({ ...p })), drag: null, result: '', busy: false, enhance: true, message: '', revision: 0 }
    },
    computed: {
        polygon() { return this.corners.map(p => `${p.x * this.frame.width},${p.y * this.frame.height}`).join(' ') },
        mask() { return `M0 0 H${this.frame.width} V${this.frame.height} H0 Z M${this.corners.map(p => `${p.x * this.frame.width} ${p.y * this.frame.height}`).join(' L')} Z` },
        valid() { return validateCardCorners(this.corners, this.frame.width, this.frame.height) }
    },
    mounted() { this.$refs.heading.focus({ preventScroll: true }); this.autoCorrect() },
    beforeUnmount() { this.revision++ },
    methods: {
        changed() { this.revision++; this.result = ''; this.message = '' },
        beginDrag(event, index) { if (this.busy) return; this.drag = index; this.$refs.overlay.setPointerCapture(event.pointerId) },
        endDrag() { this.drag = null },
        moveCorner(event) {
            if (this.drag === null || this.busy) return
            const rect = this.$refs.overlay.getBoundingClientRect()
            this.corners[this.drag] = { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) }
            this.changed()
        },
        nudge(event, index) {
            const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
            if (!delta || this.busy) return
            event.preventDefault()
            const amount = event.shiftKey ? 0.01 : 0.002
            this.corners[index] = { x: Math.max(0, Math.min(1, this.corners[index].x + delta[0] * amount)), y: Math.max(0, Math.min(1, this.corners[index].y + delta[1] * amount)) }
            this.changed()
        },
        reset() { this.corners = this.initialPoints.map(p => ({ ...p })); this.changed() },
        renderResult(cv) {
            const output = document.createElement('canvas')
            warpCardRegion(cv, this.frame, output, this.corners, { enhance: this.enhance })
            this.result = output.toDataURL('image/jpeg', 0.95)
        },
        async autoCorrect() {
            if (this.busy) return
            const revision = this.revision
            this.busy = true
            this.result = ''
            this.message = '카드 모서리를 찾아 자동으로 배경과 기울기를 보정하고 있어요.'
            try {
                const { cv } = await prepareCardDetection()
                if (revision !== this.revision) return
                const corners = findCardOutline(cv, this.frame, this.initialPoints)
                if (!corners) {
                    this.message = '카드 모서리를 확실히 찾지 못했어요. 네 점을 직접 맞추거나 반사를 피해 다시 촬영해주세요.'
                    return
                }
                this.corners = corners
                this.renderResult(cv)
                this.message = '자동 보정했습니다. 카드 테두리와 반사를 확인해주세요. 원본은 그대로 보존됩니다.'
            } catch (error) {
                if (revision === this.revision) this.message = error.message || '자동 보정하지 못했습니다. 모서리를 직접 맞춰주세요.'
            } finally { this.busy = false }
        },
        async apply() {
            if (this.busy || !this.valid) return
            const revision = this.revision
            this.busy = true
            this.message = '선택한 네 모서리를 기준으로 배경을 자르고 기울기를 펴고 있어요.'
            try {
                const { cv } = await prepareCardDetection()
                if (revision !== this.revision) return
                this.renderResult(cv)
                this.message = '보정 결과를 확인해주세요. 원본 사진은 그대로 보존되어 있습니다.'
            } catch (error) {
                if (revision === this.revision) this.message = error.message || '보정하지 못했습니다. 모서리를 확인해주세요.'
            } finally { this.busy = false }
        }
    }
}
</script>

<style scoped>
.editor-heading { display:flex; justify-content:space-between; align-items:start; gap:16px; margin-bottom:16px; }
h2 { font-size:20px; } h3 { font-size:14px; margin-bottom:10px; } p { font-size:12px; line-height:1.6; color:#69776b; margin:8px 0; }
.editor-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:24px; }
.source-image { position:relative; height:min(480px,calc(100dvh - 325px)); min-height:120px; max-width:100%; margin:auto; background:#15251d; }
.source-image img,.source-image svg { position:absolute; inset:0; width:100%; height:100%; }
.source-image svg { touch-action:none; overflow:visible; } .source-image g { cursor:grab; } .source-image g:focus circle { stroke:#005fcc; }
.editor-actions { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin-top:14px; }
.quality-option { display:flex; justify-content:center; align-items:center; gap:8px; margin:12px 0; font-size:12px; color:#315b47; }
.quality-option input { width:auto; }
button { padding:9px 12px; border:1px solid #dce2d8; border-radius:8px; cursor:pointer; } button:disabled { opacity:.5; cursor:default; } .apply { background:#315b47; color:white; }
.result-panel { padding:16px; background:#f1f4ed; border-radius:12px; }
.edited-card { display:block; max-width:100%; max-height:420px; margin:0 auto 12px; object-fit:contain; }
.result-placeholder { min-height:180px; display:grid; place-items:center; text-align:center; font-size:13px; color:#69776b; }
a { color:#315b47; }
@media(max-width:700px) { .editor-grid { grid-template-columns:1fr; } .editor-heading { gap:8px; } .source-image { height:min(400px,45dvh); } }
</style>
