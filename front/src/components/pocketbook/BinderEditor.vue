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
                    <h2>{{ editing ? '바인더 수정' : '새 바인더 만들기' }}</h2>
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
                <label>속지 페이지 수<input v-model.number="pageCount" type="number" min="2" max="60" step="2" required aria-label="속지 페이지 수" /></label>
                <section class="customizer-options">
                    <p class="eyebrow">MAKE IT YOURS</p>
                    <div class="binder-presets"><button v-for="preset in presets" :key="preset.name" type="button" @click="applyPreset(preset)">{{preset.name}}</button></div>
                    <div class="theme-row">
                        <label>바인더 형태<select v-model="theme.shape" aria-label="바인더 형태"><option value="classic">클래식</option><option value="rounded">둥근 모서리</option><option value="slim">슬림 앨범</option><option value="custom">직접 조절</option></select></label>
                        <label>재질<select v-model="theme.material" aria-label="표지 재질"><option value="matte">무광</option><option value="leather">가죽 질감</option><option value="quilt">퀼팅</option><option value="holographic">홀로그램</option></select></label>
                    </div>
                    <label>잠금 장식<select v-model="theme.closure" aria-label="잠금 장식"><option value="none">없음</option><option value="snap">스냅 스트랩</option><option value="zipper">지퍼 테두리</option></select></label>
                    <label v-if="theme.shape==='custom'">모서리 둥글기 {{theme.cornerRadius}}<input v-model.number="theme.cornerRadius" type="range" min="4" max="48" aria-label="모서리 둥글기" /></label>
                    <label>책등 너비 {{theme.spineWidth}}<input v-model.number="theme.spineWidth" type="range" min="6" max="36" aria-label="책등 너비" /></label>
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
                        <label>사진 붙이기 <small>최대 6장 · 끌어서 배치</small><input type="file" accept="image/*" aria-label="꾸미기 사진 추가" :disabled="imageBusy" @change="addPhoto" /></label>
                        <div v-if="theme.imageLayers.length" class="photo-layer-list"><button v-for="(layer,i) in theme.imageLayers" :key="i" type="button" :aria-pressed="selectedPhoto===i" @click="selectedPhoto=i">사진 {{i+1}}</button></div>
                        <div v-if="theme.imageLayers[selectedPhoto]" class="photo-layer-controls">
                            <label>크기 {{theme.imageLayers[selectedPhoto].width}}%<input v-model.number="theme.imageLayers[selectedPhoto].width" type="range" min="12" max="90" aria-label="사진 크기" /></label>
                            <label>회전 {{theme.imageLayers[selectedPhoto].rotation}}°<input v-model.number="theme.imageLayers[selectedPhoto].rotation" type="range" min="-180" max="180" aria-label="사진 회전" /></label>
                            <div class="theme-row"><label>가로 위치<input v-model.number="theme.imageLayers[selectedPhoto].x" type="range" min="5" max="95" aria-label="사진 가로 위치" /></label><label>세로 위치<input v-model.number="theme.imageLayers[selectedPhoto].y" type="range" min="5" max="95" aria-label="사진 세로 위치" /></label></div>
                            <label>사진 모양<select v-model="theme.imageLayers[selectedPhoto].frame" aria-label="사진 모양"><option value="plain">원본 비율</option><option value="round">둥근 사각형</option><option value="circle">원형</option><option value="heart">하트</option></select></label>
                            <button type="button" @click="theme.imageLayers.splice(selectedPhoto,1);selectedPhoto=null">선택 사진 삭제</button>
                        </div>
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
                    {{ editing ? '수정 사항 저장' : '바인더 만들기' }}
                </button>
            </div>
            <aside class="customizer-preview">
                <p class="eyebrow">LIVE PREVIEW</p>
                <div
                    id="coverPreview"
                    ref="cover"
                    class="custom-cover"
                    :data-font="theme.font"
                    :data-shape="theme.shape"
                    :data-closure="theme.closure"
                    :style="coverStyle(theme)"
                >
                    <span class="preview-title">{{ name.trim() || '나의 작은 컬렉션' }}</span>
                    <button v-for="(layer,i) in theme.imageLayers" :key="'photo'+i" type="button" class="cover-photo-layer editable-photo" :aria-label="'사진 '+(i+1)+' 이동'" :aria-pressed="selectedPhoto===i" :style="layerStyle(layer)" @pointerdown="photoStart($event,i)" @pointermove="photoMove($event,i)" @pointerup="photoDrag=null" @pointercancel="photoDrag=null" @keydown="photoKey($event,i)"><img :src="layer.src" alt="" draggable="false" /></button>
                    <span v-if="theme.closure!=='none'" class="cover-closure" :class="theme.closure" aria-hidden="true"></span>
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
import { normalizeTheme, STICKERS, coverStyle, contrastColor, fileImage, imageLayerStyle } from '@/lib/pocketbook'
export default {
    emits: ['save', 'notice'],
    data() {
        return {
            editing: null,
            name: '',
            layout: '3,3',
            pageCount:6,
            selectedPhoto:null,photoDrag:null,
            presets:[{name:'클래식',shape:'classic',material:'matte',closure:'none',cover:'#bc8f94'},{name:'퀼팅 스냅',shape:'rounded',material:'quilt',closure:'snap',cover:'#d9c8d4'},{name:'지퍼형',shape:'rounded',material:'leather',closure:'zipper',cover:'#3e4849'},{name:'홀로그램',shape:'rounded',material:'holographic',closure:'snap',cover:'#9cc9cf'},{name:'슬림 앨범',shape:'slim',material:'matte',closure:'none',cover:'#b4a16a'}],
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
        layerStyle: imageLayerStyle,
        applyPreset(preset){const {name,...theme}=preset;Object.assign(this.theme,theme)},
        async addPhoto(e){
            const file=e.target.files[0];if(!file)return
            if(this.theme.imageLayers.length>=6){this.$emit('notice','사진은 최대 6장까지 붙일 수 있어요.');e.target.value='';return}
            const run=++this.imageRun;this.imageBusy=true
            try{const canvas=await fileImage(file,480,640);if(run!==this.imageRun)return;const src=canvas.toDataURL('image/webp',.8);if(src.length>=350000)throw Error('사진이 복잡하거나 커서 저장할 수 없어요. 더 작은 이미지를 선택해주세요.');this.theme.imageLayers.push({src,x:50,y:50,width:42,rotation:0,frame:'plain'});this.selectedPhoto=this.theme.imageLayers.length-1;this.imageStatus='미리보기에서 사진을 끌어 배치하세요.'}
            catch(error){if(run===this.imageRun)this.imageStatus=error.message}
            finally{e.target.value='';if(run===this.imageRun)this.imageBusy=false}
        },
        photoStart(e,i){e.preventDefault();this.selectedPhoto=i;this.photoDrag=i;e.currentTarget.setPointerCapture(e.pointerId)},
        photoMove(e,i){if(this.photoDrag!==i)return;const rect=this.$refs.cover.getBoundingClientRect();Object.assign(this.theme.imageLayers[i],{x:Math.max(5,Math.min(95,(e.clientX-rect.left)/rect.width*100)),y:Math.max(5,Math.min(95,(e.clientY-rect.top)/rect.height*100))})},
        photoKey(e,i){const delta={ArrowLeft:[-2,0],ArrowRight:[2,0],ArrowUp:[0,-2],ArrowDown:[0,2]}[e.key];if(!delta)return;e.preventDefault();this.selectedPhoto=i;const layer=this.theme.imageLayers[i];layer.x=Math.max(5,Math.min(95,layer.x+delta[0]));layer.y=Math.max(5,Math.min(95,layer.y+delta[1]))},
        coverStyle,
        contrastColor,
        open(binder) {
            this.imageRun++
            this.editing = binder?.id || null
            this.name = binder?.name || ''
            this.layout = binder ? binder.cols + ',' + binder.rows : '3,3'
            this.pageCount=binder?.pages.length||6
            this.theme = normalizeTheme(binder?.theme)
            this.selectedPhoto=null;this.photoDrag=null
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
                pageCount:this.pageCount,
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
