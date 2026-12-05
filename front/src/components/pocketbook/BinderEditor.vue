<template>
    <dialog ref="dialog" id="binderEditor" aria-labelledby="workshop-title" @close="imageRun++">
        <form class="customizer-form studio" novalidate @submit.prevent="submit">
            <header class="studio-header">
                <div>
                    <p class="eyebrow">{{ themePresentation.profileKicker }} · BINDER STUDIO</p>
                    <h2 id="workshop-title">{{ editing ? '나만의 바인더 수정' : '나만의 바인더 만들기' }}</h2>
                </div>
                <button type="button" aria-label="닫기" @click="close">✕</button>
            </header>
            <div class="studio-workspace">
                <div class="studio-settings">
                    <div class="studio-tabs" role="tablist" aria-label="바인더 설정" @keydown="navigateTabs($event, tabs, activeTab, 'activeTab')">
                        <button v-for="[id,label] in tabs" :id="'workshop-tab-'+id" :key="id" type="button" role="tab"
                            :aria-selected="activeTab===id" :aria-controls="'workshop-panel-'+id"
                            :tabindex="activeTab===id ? 0 : -1" @click="activeTab=id">{{ label }}</button>
                    </div>
                    <div ref="studioFields" class="customizer-fields studio-fields">
                        <section v-show="activeTab==='basic'" id="workshop-panel-basic" role="tabpanel" aria-labelledby="workshop-tab-basic">
                            <h3>기본 정보</h3>
                            <p class="hint">컬렉션에 이름을 붙이고 속지 구성을 정하세요.</p>
                            <label>바인더 이름
                                <input id="binderName" ref="binderName" v-model="name" required @input="$event.target.setCustomValidity('')" maxlength="60" :placeholder="'예: '+themePresentation.title" />
                            </label>
                            <div class="studio-basic-options" :class="{ 'editing-layout': editing }">
                            <div v-if="!editing">
                        <fieldset class="studio-choices">
                            <legend>포켓 크기</legend>
                            <div class="studio-chip-list pocket-layout-choices">
                                <label v-for="[value,label] in layouts" :key="value" class="studio-chip pocket-layout-choice">
                                    <input v-model="layout" type="radio" name="layout" :value="value" />
                                    <span class="pocket-layout-miniature" aria-hidden="true" :style="{ gridTemplateColumns: 'repeat(' + value.split(',')[0] + ',1fr)' }">
                                        <i v-for="pocket in Number(value.split(',')[0]) * Number(value.split(',')[1])" :key="pocket"></i>
                                    </span>
                                    <span>{{ label }}</span>
                                </label>
                            </div>
                        </fieldset>

                            </div>
                            <label>속지 페이지 수
                                <input ref="pageCount" v-model.number="pageCount" type="number" min="2" max="60" step="2" required aria-label="속지 페이지 수" />
                            </label>
                            </div>
                        </section>
                        <section v-show="activeTab==='style'" id="workshop-panel-style" role="tabpanel" aria-labelledby="workshop-tab-style">
                            <h3>스타일</h3>
                            <p class="hint">표지 컨셉을 고르고 재질과 잠금 장식을 조합하세요.</p>
                            <div class="binder-presets">
                                <button v-for="preset in presets" :key="preset.name" type="button" class="preset-choice"
                                    :aria-pressed="isPreset(preset)" @click="applyPreset(preset)">
                                    <BinderCover :binder="{name:preset.name,theme:preset}" miniature class="custom-cover"
                                        :data-closure="preset.closure" :data-shape="preset.shape" :style="coverStyle(preset)" />
                                    <span>{{ preset.name }}</span>
                                </button>
                            </div>
                            <label>바인더 형태<select v-model="theme.shape" aria-label="바인더 형태"><option value="classic">클래식</option><option value="rounded">둥근 모서리</option><option value="slim">슬림 앨범</option><option value="custom">직접 조절</option></select></label>
                        <fieldset class="studio-choices">
                            <legend>표지 재질</legend>
                            <div class="studio-chip-list">
                                <label v-for="[value,label] in materials" :key="value" class="studio-chip">
                                    <input v-model="theme.material" type="radio" name="material" :value="value" />
                                    <i class="material-swatch" :style="{backgroundImage:coverStyle({...theme,material:value})['--cover-finish']}"></i><span>{{ label }}</span>
                                </label>
                            </div>
                        </fieldset>
                        <fieldset class="studio-choices">
                            <legend>잠금 장식</legend>
                            <div class="studio-chip-list">
                                <label v-for="[value,label] in closures" :key="value" class="studio-chip">
                                    <input v-model="theme.closure" type="radio" name="closure" :value="value" />
                                    <i class="closure-swatch" :data-closure="value" aria-hidden="true"></i><span>{{ label }}</span>
                                </label>
                            </div>
                        </fieldset>

                            <label v-if="theme.shape==='custom'">모서리 둥글기 {{theme.cornerRadius}}<input v-model.number="theme.cornerRadius" type="range" min="4" max="48" aria-label="모서리 둥글기" /></label>
                            <label>책등 너비 {{theme.spineWidth}}<input v-model.number="theme.spineWidth" type="range" min="6" max="36" aria-label="책등 너비" /></label>
                        </section>
                        <section v-show="activeTab==='decorate'" id="workshop-panel-decorate" role="tabpanel" aria-labelledby="workshop-tab-decorate">
                            <h3>표지 꾸미기</h3>
                            <p class="hint">색상과 패턴을 고르고 사진과 스티커를 배치하세요.</p>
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
                    <label>
                        안쪽 페이지 색상
                        <input
                            id="pageColor"
                            v-model="theme.page"
                            type="color"
                            aria-label="안쪽 페이지 색상"
                        />
                    </label>
                        <fieldset class="studio-choices">
                            <legend>표지 패턴</legend>
                            <div class="studio-chip-list">
                                <label v-for="[value,label] in patterns" :key="value" class="studio-chip">
                                    <input v-model="theme.pattern" type="radio" name="pattern" :value="value" />
                                    <i class="pattern-swatch" :style="coverStyle({...theme,image:null,pattern:value})"></i><span>{{ label }}</span>
                                </label>
                            </div>
                        </fieldset>
                        <fieldset class="studio-choices">
                            <legend>제목 글꼴</legend>
                            <div class="studio-chip-list">
                                <label v-for="[value,label] in fonts" :key="value" class="studio-chip">
                                    <input v-model="theme.font" type="radio" name="font" :value="value" />
                                    <i class="font-sample" :class="{serif:value==='serif'}">Aa</i><span>{{ label }}</span>
                                </label>
                            </div>
                        </fieldset>

                            <h3 class="studio-decoration-title">커스텀 꾸미기</h3>
                    <label class="upload-tile">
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
                        <label class="upload-tile">사진 붙이기 <small>최대 6장 · 끌어서 배치</small><input type="file" accept="image/*" aria-label="꾸미기 사진 추가" :disabled="imageBusy" @change="addPhoto" /></label>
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
                    </div>
                </div>
                <aside class="customizer-preview studio-preview" aria-label="실시간 미리보기">
                    <p class="eyebrow">LIVE PREVIEW</p>
                    <div class="studio-preview-tabs" role="tablist" aria-label="미리보기 모드" @keydown="navigateTabs($event, previewTabs, previewMode, 'previewMode')">
                        <button v-for="[id,label] in previewTabs" :id="'preview-tab-'+id" :key="id" type="button" role="tab"
                            :aria-selected="previewMode===id" :aria-controls="'preview-panel-'+id"
                            :tabindex="previewMode===id ? 0 : -1" @click="previewMode=id">{{ label }}</button>
                    </div>
                    <div class="studio-preview-stage">
                        <div v-show="previewMode==='cover'" id="preview-panel-cover" role="tabpanel" aria-labelledby="preview-tab-cover">
                            <div id="coverPreview" ref="cover" class="custom-cover" :data-shape="theme.shape" :data-closure="theme.closure" :style="coverStyle(theme)">
                                <BinderCover :binder="{name:name.trim() || '나의 작은 컬렉션',theme}" workshop>
                                    <template #photos>
                    <button v-for="(layer,i) in theme.imageLayers" :key="'photo'+i" type="button" class="cover-photo-layer editable-photo" :aria-label="'사진 '+(i+1)+' 이동'" :aria-pressed="selectedPhoto===i" :style="layerStyle(layer)" @pointerdown="photoStart($event,i)" @pointermove="photoMove($event,i)" @pointerup="photoDrag=null" @pointercancel="photoDrag=null" @keydown="photoKey($event,i)"><img :src="layer.src" alt="" draggable="false" /></button>

                                    </template>
                                    <template #stickers>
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

                                    </template>
                                </BinderCover>
                            </div>
                        </div>
                        <div v-show="previewMode==='inside'" id="preview-panel-inside" role="tabpanel" aria-labelledby="preview-tab-inside">
                <div
                    id="pagePreview" v-show="previewMode === 'inside'"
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

                        </div>
                    </div>
                    <ul class="studio-preview-meta" aria-label="선택한 스타일">
                        <li>{{ currentStyle }}</li>
                        <li>{{ materials.find(([value])=>value===theme.material)?.[1] }}</li>
                        <li>{{ layout.replace(',', ' × ') }}</li>
                        <li>{{ pageCount }}쪽</li>
                        <li :title="'표지 색상 ' + theme.cover.toUpperCase()"><i :style="{backgroundColor:theme.cover}" aria-hidden="true"></i>표지 색상</li>
                    </ul>
                </aside>
            </div>
            <footer class="studio-actions">
                <button type="button" @click="close">취소</button>
                <button id="submitBinder" type="submit" class="studio-primary" :disabled="imageBusy">
                    {{ editing ? '수정 사항 저장' : '바인더 만들기' }} <span aria-hidden="true">↗</span>
                </button>
            </footer>
        </form>
    </dialog>
</template>

<script>
import BinderCover from '@/components/pocketbook/BinderCover.vue'
import {pocketbookTemplate,templatePresentation} from '@/lib/pocketbook-template'
import { normalizeTheme, STICKERS, coverStyle, contrastColor, fileImage, imageLayerStyle } from '@/lib/pocketbook'
export default {
    components: { BinderCover },
    emits: ['save', 'notice'],
    data() {
        return {
            editing: null,
            activeTab:'basic', previewMode:'cover',
            tabs:[['basic','기본'],['style','스타일'],['decorate','꾸미기']],
            previewTabs:[['cover','표지'],['inside','안쪽 페이지']],
            layouts:[['2,2','2 × 2'],['3,2','3 × 2'],['3,3','3 × 3']],
            materials:[['matte','무광'],['leather','가죽 질감'],['quilt','퀼팅'],['holographic','홀로그램']],
            closures:[['none','없음'],['snap','스냅 스트랩'],['zipper','지퍼 테두리']],
            patterns:[['plain','단색'],['dots','도트'],['grid','체크'],['stripes','스트라이프']],
            fonts:[['sans','깔끔한 글꼴'],['serif','클래식 글꼴']],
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
        themePresentation(){return templatePresentation(pocketbookTemplate.value)},
        currentStyle() {
            return this.presets.find(this.isPreset)?.name || {classic:'클래식',rounded:'둥근 모서리',slim:'슬림 앨범',custom:'직접 조절'}[this.theme.shape]
        },
        pocketCount() {
            return this.layout.split(',').reduce((a, n) => a * Number(n), 1)
        }
    },
    watch: {
        activeTab() { this.$refs.studioFields?.scrollTo(0, 0) }
    },
    methods: {
        layerStyle: imageLayerStyle,
        isPreset({name,...settings}) { return Object.entries(settings).every(([key,value])=>this.theme[key]===value) },
        navigateTabs(event, tabs, current, property) {
            const index = tabs.findIndex(([id]) => id===current)
            const count = tabs.length
            const target = {ArrowLeft:(index+count-1)%count,ArrowRight:(index+1)%count,Home:0,End:count-1}[event.key]
            if (target === undefined) return
            event.preventDefault()
            const button = event.currentTarget.querySelectorAll('[role="tab"]')[target]
            this[property] = tabs[target][0]
            button?.focus()
        },
        applyPreset(preset){const {name,...theme}=preset;Object.assign(this.theme,theme)},
        async addPhoto(e){
            const file=e.target.files[0];if(!file)return
            if(this.theme.imageLayers.length>=6){this.$emit('notice','사진은 최대 6장까지 붙일 수 있어요.');e.target.value='';return}
            const run=++this.imageRun;this.imageBusy=true
            try{const canvas=await fileImage(file,480,640);if(run!==this.imageRun)return;const src=canvas.toDataURL('image/webp',.8);if(src.length>=350000)throw Error('사진이 복잡하거나 커서 저장할 수 없어요. 더 작은 이미지를 선택해주세요.');this.theme.imageLayers.push({src,x:50,y:50,width:42,rotation:0,frame:'plain'});this.selectedPhoto=this.theme.imageLayers.length-1;this.previewMode='cover';this.imageStatus='미리보기에서 사진을 끌어 배치하세요.'}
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
            this.activeTab = 'basic'
            this.previewMode = 'cover'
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
            const name = this.$refs.binderName
            const pages = this.$refs.pageCount
            name.setCustomValidity(this.name.trim() ? '' : '바인더 이름을 입력해 주세요.')
            const invalid = [name,pages].find(input=>!input.validity.valid)
            if (invalid) {
                this.activeTab = 'basic'
                this.$nextTick(() => invalid.reportValidity())
                return
            }
            this.$emit('save', {
                id: this.editing,
                name: this.name.trim(),
                layout: this.layout,
                pageCount:this.pageCount,
                theme: normalizeTheme(this.theme)
            })
        },
        addSticker(symbol) {
            this.previewMode = 'cover'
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
                this.previewMode = 'cover'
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

<style scoped src="@/assets/pocketbook/binder-workshop.css"></style>
