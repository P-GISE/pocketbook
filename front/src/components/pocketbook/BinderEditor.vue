<template>
    <dialog
        ref="dialog"
        id="binderEditor"
        @close="imageRun++"
    >
        <form
            class="customizer-form"
            @submit.prevent="submit"
        >
            <div class="customizer-fields">
                <div class="sectiontitle">
                    <h2>{{ editing ? '나의 바인더 꾸미기' : '새 바인더 만들기' }}</h2>
                    <button
                        type="button"
                        aria-label="닫기"
                        @click="$refs.dialog.close()"
                    >
                        ✕
                    </button>
                </div>
                <label>
                    바인더 이름
                    <input
                        id="binderName"
                        v-model="name"
                        required
                        maxlength="60"
                        placeholder="예: 장원영 컬렉션"
                    />
                </label>
                <label v-if="!editing">
                    포켓 크기
                    <select
                        id="binderLayout"
                        v-model="layout"
                    >
                        <option value="2,2">2 × 2</option>
                        <option value="3,2">3 × 2</option>
                        <option value="3,3">3 × 3</option>
                    </select>
                </label>
                <section class="customizer-options">
                    <p class="eyebrow">MAKE IT YOURS</p>
                    <label>
                        표지 색상
                        <input
                            id="coverColor"
                            v-model="theme.cover"
                            type="color"
                            aria-label="표지 색상"
                        />
                    </label>
                    <div id="coverSwatches">
                        <button
                            v-for="color in colors"
                            :key="color"
                            type="button"
                            class="color-swatch"
                            :style="{ backgroundColor: color }"
                            :aria-label="'표지 색상 ' + color"
                            :aria-pressed="theme.cover === color"
                            @click="theme.cover = color"
                        ></button>
                    </div>
                    <div class="theme-row">
                        <label>
                            표지 패턴
                            <select
                                id="coverPattern"
                                v-model="theme.pattern"
                            >
                                <option value="plain">단색</option>
                                <option value="dots">도트</option>
                                <option value="grid">체크</option>
                                <option value="stripes">스트라이프</option>
                            </select>
                        </label>
                        <label>
                            제목 글꼴
                            <select
                                id="coverFont"
                                v-model="theme.font"
                            >
                                <option value="sans">깔끔한 글꼴</option>
                                <option value="serif">클래식 글꼴</option>
                            </select>
                        </label>
                    </div>
                    <label>
                        안쪽 페이지 색상
                        <input
                            id="pageColor"
                            v-model="theme.page"
                            type="color"
                            aria-label="안쪽 페이지 색상"
                        />
                    </label>
                    <label>
                        내 사진으로 표지 꾸미기
                        <input
                            id="coverPhoto"
                            ref="photo"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            @change="coverPhoto"
                        />
                    </label>
                    <p
                        class="hint"
                        role="status"
                    >
                        {{ imageStatus }}
                    </p>
                    <button
                        v-if="theme.image"
                        type="button"
                        @click="theme.image = null"
                    >
                        표지 사진 제거
                    </button>
                    <div class="sticker-section">
                        <label>
                            스티커 꾸미기
                            <small>최대 12개</small>
                        </label>
                        <div id="stickerChoices">
                            <button
                                v-for="symbol in symbols"
                                :key="symbol"
                                type="button"
                                :aria-label="symbol + ' 스티커 추가'"
                                @click="addSticker(symbol)"
                            >
                                {{ symbol }}
                            </button>
                        </div>
                        <button
                            id="removeSticker"
                            type="button"
                            :disabled="selectedSticker === null"
                            @click="removeSticker"
                        >
                            선택 스티커 삭제
                        </button>
                        <p class="hint">스티커를 끌어 이동하거나 방향키로 위치를 조절하세요.</p>
                    </div>
                </section>
                <p class="hint">카드 배치는 유지하고 바인더 디자인을 따로 저장해요.</p>
                <button
                    id="submitBinder"
                    type="submit"
                    class="primary wide"
                    :disabled="imageBusy"
                >
                    {{ editing ? '디자인 저장' : '바인더 만들기' }}
                </button>
            </div>
            <aside class="customizer-preview">
                <p class="eyebrow">LIVE PREVIEW</p>
                <div
                    id="coverPreview"
                    ref="cover"
                    class="custom-cover"
                    :data-font="theme.font"
                    :style="coverStyle(theme)"
                >
                    <span class="preview-title">{{ name.trim() || '나의 작은 컬렉션' }}</span>
                    <button
                        v-for="(s, i) in theme.stickers"
                        :key="i"
                        type="button"
                        class="cover-sticker"
                        :aria-label="s.symbol + ' 스티커 이동'"
                        :aria-pressed="selectedSticker === i"
                        :style="{ left: s.x + '%', top: s.y + '%' }"
                        @pointerdown="stickerStart($event, i)"
                        @pointermove="stickerMove($event, i)"
                        @pointerup="stickerDrag = null"
                        @pointercancel="stickerDrag = null"
                        @keydown="stickerKey($event, i)"
                    >
                        {{ s.symbol }}
                    </button>
                </div>
                <p class="hint">나만의 표지</p>
                <div
                    id="pagePreview"
                    :style="{
                        backgroundColor: theme.page,
                        borderColor: theme.cover,
                        color: contrastColor(theme.page)
                    }"
                >
                    <span>page 01</span>
                    <div
                        class="preview-pockets"
                        :style="{ gridTemplateColumns: 'repeat(' + layout.split(',')[0] + ',1fr)' }"
                    >
                        <i
                            v-for="i in pocketCount"
                            :key="i"
                        ></i>
                    </div>
                </div>
                <p class="hint">안쪽 페이지</p>
            </aside>
        </form>
    </dialog>
</template>

<script>
import { normalizeTheme, STICKERS, coverStyle, contrastColor, fileImage } from '@/lib/pocketbook'
export default {
    emits: ['save', 'notice'],
    data() {
        return {
            editing: null,
            name: '',
            layout: '3,3',
            theme: normalizeTheme(),
            colors: ['#bc8f94', '#7e96bc', '#829e88', '#b29dc9', '#d4b879', '#3e4849'],
            symbols: STICKERS,
            selectedSticker: null,
            stickerDrag: null,
            imageRun: 0,
            imageBusy: false,
            imageStatus: ''
        }
    },
    computed: {
        pocketCount() {
            return this.layout.split(',').reduce((a, n) => a * Number(n), 1)
        }
    },
    methods: {
        coverStyle,
        contrastColor,
        open(binder) {
            this.imageRun++
            this.editing = binder?.id || null
            this.name = binder?.name || ''
            this.layout = binder ? binder.cols + ',' + binder.rows : '3,3'
            this.theme = normalizeTheme(binder?.theme)
            this.selectedSticker = null
            this.stickerDrag = null
            this.imageStatus = ''
            this.imageBusy = false
            if (this.$refs.photo) this.$refs.photo.value = ''
            this.$refs.dialog.showModal()
        },
        close() {
            this.$refs.dialog.close()
        },
        submit() {
            if (!this.name.trim()) return
            this.$emit('save', {
                id: this.editing,
                name: this.name.trim(),
                layout: this.layout,
                theme: normalizeTheme(this.theme)
            })
        },
        addSticker(symbol) {
            if (this.theme.stickers.length >= 12) {
                this.$emit('notice', '스티커는 최대 12개까지 붙일 수 있어요.')
                return
            }
            const n = this.theme.stickers.length
            this.theme.stickers.push({
                symbol,
                x: 18 + (n % 4) * 21,
                y: 18 + Math.floor(n / 4) * 23
            })
            this.selectedSticker = n
        },
        removeSticker() {
            if (this.selectedSticker === null) return
            this.theme.stickers.splice(this.selectedSticker, 1)
            this.selectedSticker = null
        },
        stickerStart(e, i) {
            e.preventDefault()
            this.selectedSticker = i
            this.stickerDrag = i
            e.currentTarget.setPointerCapture(e.pointerId)
        },
        stickerMove(e, i) {
            if (this.stickerDrag !== i) return
            const r = this.$refs.cover.getBoundingClientRect()
            Object.assign(this.theme.stickers[i], {
                x: Math.max(4, Math.min(96, (100 * (e.clientX - r.left)) / r.width)),
                y: Math.max(4, Math.min(96, (100 * (e.clientY - r.top)) / r.height))
            })
        },
        stickerKey(e, i) {
            const move = {
                ArrowLeft: [-2, 0],
                ArrowRight: [2, 0],
                ArrowUp: [0, -2],
                ArrowDown: [0, 2]
            }[e.key]
            if (!move) return
            e.preventDefault()
            this.selectedSticker = i
            const s = this.theme.stickers[i]
            s.x = Math.max(4, Math.min(96, s.x + move[0]))
            s.y = Math.max(4, Math.min(96, s.y + move[1]))
        },
        async coverPhoto(e) {
            const f = e.target.files[0]
            if (!f) return
            const run = ++this.imageRun
            this.imageBusy = true
            this.imageStatus = '표지 사진 준비 중…'
            try {
                const image = await fileImage(f)
                if (run !== this.imageRun) return
                this.theme.image = image.toDataURL('image/jpeg', 0.82)
                this.imageStatus = '표지 사진을 준비했어요.'
            } catch (error) {
                if (run === this.imageRun) this.imageStatus = error.message
            } finally {
                if (run === this.imageRun) this.imageBusy = false
            }
        }
    }
}
</script>
<style scoped src="@/assets/pocketbook/style.css"></style>
<style scoped src="@/assets/pocketbook/binders.css"></style>
<style scoped src="@/assets/pocketbook/binder-customize.css"></style>
<style scoped src="@/assets/pocketbook/modal.css"></style>
