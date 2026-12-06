<template>
    <dialog
        ref="dialog"
        id="modal"
        class="card-scanner"
        :data-theme="themeKey"
        :data-step="step"
        :aria-label="'카드 등록 · ' + ['카드 종류', '촬영', '이미지 편집', '정보 입력'][step]"
        :class="{ 'info-dialog': step === 3 }"
        @close="
            stopCamera();
            invalidate();
        "
    >
        <form
            id="register"
            @submit.prevent="submit"
        >
            <div class="sectiontitle">
                <div>
                    <p class="eyebrow">{{ scanner.kicker }}</p>
                    <h2><span class="scanner-ball" aria-hidden="true"></span>{{ scanner.title }}</h2>
                    <p class="scanner-intro">{{ scanner.intro }}</p>
                </div>
                <button
                    type="button"
                    aria-label="닫기"
                    @click="$refs.dialog.close()"
                >
                    ✕
                </button>
            </div>
            <ol class="scan-progress" aria-label="등록 단계">
                <li v-for="(label, index) in ['카드 종류', '촬영', '이미지 편집', '정보 입력']" :key="label" :class="{ active: step === index, complete: step > index }" :aria-current="step === index ? 'step' : undefined">
                    <span>{{ step > index ? '✓' : index + 1 }}</span>{{ label }}
                </li>
            </ol>
            <div ref="viewport" class="scan-viewport">
            <div class="scan-track">
                <section class="scan-step kind-step" :class="{ current: step === 0 }" :inert="step !== 0 ? '' : null">
                    <h3><em>01</em>어떤 카드를 등록할까요?</h3>
                    <p class="kind-intro">카드 종류에 맞춰 촬영과 정보 확인 방식을 준비할게요.</p>
                    <div class="card-kind-options" role="group" aria-label="등록할 카드 종류">
                        <button type="button" class="card-kind-card pokemon-kind" @click="chooseCardType('pokemon')">
                            <span class="kind-visual pokemon-visual" aria-hidden="true"><i></i><b>TCG</b><span>✦</span></span>
                            <span class="kind-copy"><strong>포켓몬 카드</strong><small>포켓몬 도감과 판본을 비교해요</small><em>Pokémon TCG</em></span>
                            <span class="kind-arrow" aria-hidden="true">→</span>
                        </button>
                        <button type="button" class="card-kind-card general-kind" @click="chooseCardType('photo')">
                            <span class="kind-visual general-visual" aria-hidden="true"><i>★</i><b>PHOTO</b></span>
                            <span class="kind-copy"><strong>{{ scanner.photoKind }}</strong><small>{{ scanner.photoHint }}</small><em>{{ presentation.collectionKicker }}</em></span>
                            <span class="kind-arrow" aria-hidden="true">→</span>
                        </button>
                    </div>
                    <p class="kind-note"><span>✦</span> 종류를 고르면 바로 촬영 단계로 이동합니다.</p>
                </section>
                <section class="scan-step capture-step" :class="{ current: step === 1 }" :inert="step !== 1 ? '' : null">
                    <div class="capture-heading-row">
                        <h3><em>{{ scanner.captureKicker }}</em>{{ scanner.captureTitle }}</h3>
                        <button type="button" class="step-back-compact" @click="goStep(0)">← 카드 종류</button>
                    </div>
                    <div class="capturebar">
                        <button
                            id="cameraStart"
                            type="button"
                            class="primary"
                            :disabled="cameraPending"
                            @click="startCamera"
                        >
                            ◎ 카메라 촬영
                        </button>
                        <label class="filebutton">
                            사진 업로드
                            <input
                                id="file"
                                ref="file"
                                type="file"
                                accept="image/*"
                                @change="upload"
                            />
                        </label>
                        <button v-if="cameraPending" type="button" @click="stopCamera(); cameraStatus = '카메라 요청을 취소했어요. 다시 시도하거나 사진 업로드를 이용하세요.'">카메라 요청 취소</button>
                    </div>
                    <div
                        v-show="cameraActive"
                        id="cameraPanel"
                    >
                        <div class="cameraView">
                            <video
                                ref="video"
                                id="cameraVideo"
                                autoplay
                                muted
                                playsinline
                            ></video>
                            <div class="cameraGuide" :class="{ detected: autoProgress > 0 }"></div>
                            <div v-if="autoProgress > 0" class="auto-capture-progress" :style="{ width: `${autoProgress * 100}%` }"></div>
                        </div>
                        <p class="hint">가이드 안에 카드를 맞추고 잠시 멈추면 자동으로 촬영해요.</p>
                        <div class="camera-controls">
                        <button
                            id="cameraStop"
                            type="button"
                            @click="stopCamera(); cameraStatus = '카메라를 껐어요. 다시 시도하거나 사진 업로드를 이용하세요.'"
                        >
                            카메라 끄기
                        </button>
                        </div>
                    </div>
                    <p
                        v-if="cameraStatus"
                        class="hint"
                        role="status"
                    >
                        {{ cameraStatus }}
                    </p>
                    <div v-if="!cameraActive" class="capture-placeholder">
                        <span class="scanner-ball" aria-hidden="true"></span><strong>{{ scanner.ready }}</strong>
                        <p>카메라를 켜거나 사진 한 장을 업로드하세요.</p>
                    </div>
                    <button v-if="photo" type="button" class="primary wide" @click="goStep(2)">이 사진 편집하기 →</button>
                </section>
                <section class="scan-step edit-step" :class="{ current: step === 2 }" :inert="step !== 2 ? '' : null">
                    <h3><em>{{ scanner.editKicker }}</em>소중한 카드를 다듬어 볼까요?</h3>
                    <div v-if="registrationMode === 'photo'" class="photocard-search-choice">
                        <label><input v-model="photocardAutoSearch" type="checkbox" /> 사진으로 카드 정보 자동 검색</label>
                        <p class="hint">선택한 상태로 다음 단계에 가면 편집한 사진을 외부 SerpApi(Google Lens)와 Claude에 전송해 정보를 찾습니다. 외부 전송을 원하지 않으면 선택을 해제하고 직접 입력하세요.</p>
                    </div>
                    <div class="edit-studio">
                    <div ref="cropFrame" class="edit-preview">
                    <canvas
                        ref="crop"
                        id="crop"
                        @pointerdown="cropStart"
                        @pointermove="cropMove"
                        @pointerup="cropEnd"
                        @pointercancel="cropEnd"
                    ></canvas>
                    </div>
                    <aside class="edit-tools" aria-label="카드 이미지 편집 도구">
                    <div class="edit-toolbar">
                        <strong>이미지 편집</strong>
                        <p class="hint">{{ cornerPoints ? '노란 점 네 개를 카드의 바깥 꼭짓점으로 옮긴 뒤 적용하세요.' : '자동 추출하거나 모서리 조절로 카드의 네 꼭짓점을 맞춰주세요.' }}</p>
                        <button type="button" :disabled="visionBusy" @click="restoreOriginal">↶ 원본 되돌리기</button>
                    </div>
                    <div class="cropactions">
                        <button type="button" :class="{ 'corners-active': !!cornerPoints }" :aria-pressed="!!cornerPoints" :disabled="visionBusy" @click="cornerPoints ? applyCorners() : editCorners()">{{ cornerPoints ? '모서리 적용' : '모서리 사용' }}</button>
                        <button
                            id="straighten"
                            type="button"
                            :disabled="visionBusy"
                            @click="straighten"
                        >
                            자동 편집
                        </button>
                    </div>
                    <p
                        class="hint edit-status"
                        role="status"
                    >
                        {{ visionStatus }}
                    </p>
                    <p class="scanner-image-note">꾸밈 요소는 저장되는 사진에 포함되지 않아요.</p>
                    </aside>
                    </div>
                </section>
                <section class="scan-step info-step" :class="{ current: step === 3 }" :inert="step !== 3 ? '' : null">
                    <template v-if="registrationMode === 'photo'">
                        <figure class="photo-registration-preview">
                            <img v-if="scanPreview" :src="scanPreview" decoding="async" alt="등록할 사진" />
                        </figure>
                        <div class="registration-result">
                            <h3><em>{{ scanner.resultKicker }}</em>새로운 컬렉션을 확인해요.</h3>
                            <p class="photocard-search-status" role="status" aria-live="polite" :aria-busy="photocardBusy">{{ photocardStatus }}</p>
                            <div v-if="photocardImages.length" class="photocard-lens-candidates" aria-label="Lens 이미지 후보">
                                <a v-for="candidate in photocardImages" :key="candidate.url" :href="candidate.sourceUrl" target="_blank" rel="noopener noreferrer">
                                    <img :src="candidate.url" :alt="candidate.title || '검색된 카드 후보'" loading="lazy" referrerpolicy="no-referrer" />
                                    <span>{{ candidate.title || '출처 확인' }}</span>
                                </a>
                            </div>
                            <ul v-if="photocardSources.length" class="photocard-sources" aria-label="카드 정보 검색 출처">
                                <li v-for="source in photocardSources" :key="source.url"><a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title || '자료 출처' }}</a></li>
                            </ul>
                            <CardInfoFields :form="form" />
                        </div>
                    </template>
                    <template v-else>
                    <div class="image-options" aria-label="등록할 이미지 선택">
                        <button type="button" class="image-option" :class="{ selected: selectedImage === 'scan' }" :aria-pressed="selectedImage === 'scan'" @click="selectedImage = 'scan'">
                            <img v-if="scanPreview" :src="scanPreview" decoding="async" alt="이미지 편집에서 보정한 카드" />
                            <b>편집한 사진</b>
                            <span>{{ selectedImage === 'scan' ? '선택됨' : '이 이미지 사용' }}</span>
                        </button>
                        <button type="button" class="image-option" :class="{ selected: selectedImage === 'reference', 'is-searching': catalogBusy && !catalogMatch }" :aria-pressed="selectedImage === 'reference'" :disabled="!catalogMatch?.image" @click="selectedImage = 'reference'">
                            <img v-if="catalogMatch?.image" :src="catalogMatch.image" decoding="async" fetchpriority="high" :alt="catalogMatch.name + ' 찾은 이미지'" />
                            <span v-else-if="catalogBusy" class="reference-empty">
                                <span class="catalog-search" aria-hidden="true">
                                    <span class="scanner-ball"></span>
                                    <span class="catalog-search-caption">
                                        <strong>도감에서 카드 찾는 중</strong>
                                        <small class="catalog-elapsed">{{ catalogElapsed }}초</small>
                                    </span>
                                    <span class="catalog-search-track" aria-hidden="true"></span>
                                </span>
                            </span>
                            <span v-else class="reference-empty">{{ catalogMatch ? '기준 이미지 없음' : '자동 비교 후보 없음' }}</span>
                            <b>{{ catalogMatch?.image ? '찾은 이미지' : '기준 이미지' }}</b>
                            <span>{{ catalogBusy && !catalogMatch ? '조회 중' : !catalogMatch?.image ? '선택할 이미지 없음' : selectedImage === 'reference' ? '선택됨' : '이 이미지 사용' }}</span>
                        </button>
                    </div>
                    <div class="registration-result">
                    <h3><em>{{ scanner.resultKicker }}</em>새로운 컬렉션을 확인해요.</h3>
                    <p class="hint catalog-status" :class="{ 'catalog-status-busy': catalogBusy && !catalogMatch }" role="status">{{ catalogStatus }}</p>
                    <p v-if="catalogMatch && describeRecognition(catalogMatch)" class="hint" role="status">{{ describeRecognition(catalogMatch) }}</p>
                    <fieldset v-if="catalogMatches.length > 1" class="candidate-comparison" aria-label="카드 후보 선택">
                        <legend>어느 판본인가요?</legend>
                        <button v-for="card in catalogMatches.slice(0,3)" :key="card.id" type="button"
                            :aria-pressed="catalogMatch?.id === card.id" @click="chooseCandidate(card)">
                            <img :src="card.image" :alt="card.name + ' 후보 이미지'" />
                            <span><strong>{{ card.name }}</strong><small>{{ describePrinting(card) }}</small>
                                <small v-if="catalogMatch?.id === card.id">선택됨</small></span>
                        </button>
                    </fieldset>
                    <details class="reference-search">
                        <summary>이름·번호·세트로 기준 이미지 찾기</summary>
                        <p class="hint">자동 비교가 어렵다면 API에서 판본을 골라 정보를 가져오거나 사진을 비교하세요.</p>
                        <div class="reference-search-controls">
                            <label>카드 검색어<input v-model="referenceQuery" maxlength="100" placeholder="카드 이름·번호·세트" @keydown.enter.prevent="searchReferences(true)" /></label>
                            <label>카드 언어<select v-model="referenceLanguage" @change="searchReferences(true)"><option value="all">전체 언어</option><option value="ko">한국어</option><option value="ja">일본어</option><option value="en">영어</option></select></label>
                            <button type="button" :disabled="catalogBusy" @click="searchReferences(true)">API 검색</button>
                        </div>
                        <p class="hint" role="status">{{ referenceStatus }}</p>
                        <ul class="reference-results">
                            <li v-for="card in referenceCards" :key="card.id">
                                <img v-if="card.image" :src="card.image" :alt="card.name + ' 검색 이미지'" loading="lazy" />
                                <div><b>{{ card.name }}</b><span>{{ card.clue }}</span><a v-if="card.source" :href="card.source" target="_blank" rel="noopener noreferrer">자료 출처</a><span v-if="!card.image">기준 이미지 없음 · 카드 정보만 제공</span></div>
                                <button type="button" :disabled="catalogBusy" @click="useReferenceInfo(card)">이 카드 정보 사용</button>
                                <button type="button" :disabled="catalogBusy || !card.image" @click="findCatalogCard(card.id)">이 카드와 사진 비교</button>
                            </li>
                        </ul>
                        <button v-if="referenceHasMore" type="button" :disabled="referenceSearching || catalogBusy" @click="searchReferences(false)">{{ referencePending ? '검색 계속' : '다음 카드 더 보기' }}</button>
                    </details>
                    <div class="manual-toggle">
                        <button type="button" :aria-expanded="manualInfo" :class="{ primary: manualInfo }" @click="toggleManualInfo">카드 정보 수동 입력</button>
                        <span class="hint">{{ manualInfo ? '찾은 정보를 수정하거나 직접 입력하세요.' : '수정하지 않으면 선택한 카드 정보를 사용해요.' }}</span>
                    </div>
                    <CardInfoFields v-if="manualInfo" :form="form" :clue-label="clueLabel" />
                    <dl v-else-if="catalogMatch" class="catalog-info">
                        <div><dt>카드 이름</dt><dd>{{ catalogMatch.name }}</dd></div>
                        <div><dt>인물·그룹</dt><dd>{{ catalogMatch.person || '등록 정보 없음' }}</dd></div>
                        <div><dt>{{ clueLabel }}</dt><dd>{{ catalogMatch.clue || '등록 정보 없음' }}</dd></div>
                        <div><dt>메모</dt><dd>{{ catalogMatch.memo || '등록 정보 없음' }}</dd></div>
                    </dl>
                    <p v-if="catalogMatch?.badgeEvidence" class="hint">ex 배지 영역이 기준 이미지와 유사합니다. 카드명과 번호도 함께 확인하세요.</p>
                    <p v-if="catalogMatch" class="hint price-info" role="status" :aria-busy="catalogPriceBusy">
                        {{ catalogPriceMessage }}<br v-if="catalogPriceMessage && catalogMatch.prices?.length" />
                        <template v-if="catalogMatch.prices?.length || !catalogPriceMessage">{{ priceSummary(catalogMatch) }}</template>
                    </p>
                    <button v-else type="button" @click="usePhotoRegistration">이 사진으로 바로 등록</button>
                    <div v-if="catalogMatch && (catalogReferenceMessage || catalogApiReferenceQuotes.length)" class="hint price-info" aria-label="외부 API 시장 참고가">
                        <p role="status" :aria-busy="catalogReferenceBusy">{{ catalogReferenceMessage }}</p>
                        <p v-for="quote in catalogApiReferenceQuotes" :key="[quote.provider,quote.sourceProductId,quote.finish,quote.field,quote.currency].join(':')">
                            <strong>{{ quote.provider }} · {{ quote.finish }} · {{ formatReferencePrice(quote) }} {{ quote.currency }}</strong><br />
                            <small>{{ quote.languageNote }} · {{ formatReferenceTime(quote.observedAt) }} 가격 기준</small><br />
                            <a :href="quote.url" target="_blank" rel="noopener noreferrer">{{ quote.provider }} 상품 확인 ↗</a>
                        </p>
                        <template v-if="catalogApiReferenceQuotes.length">
                            <p>미등급 카드 참고가 · 배송비 미포함. 구매 가능한 매물 가격, 등급 10 가격 또는 완료 거래 가격이 아닙니다.</p>
                            <a href="https://pokewallet.io" target="_blank" rel="noopener noreferrer">Data by PokéWallet</a>
                        </template>
                    </div>
                    <p v-if="(catalogNoMatch || catalogStatus) && !catalogBusy && !catalogMatch" class="hint">자동 검색은 한국어·일본어·영어 실물 TCG 카드를 지원합니다. Pocket·커스텀·비공식 카드는 현재 자동 검색과 시세 조회를 지원하지 않지만 수동으로 등록할 수 있어요.</p>
                    </div>
                    </template>
                </section>
            </div>
            </div>
            <div class="step-navigation">
                <button v-if="step > 0" type="button" :disabled="visionBusy || imageBusy" @click="goStep(step - 1)">← 이전</button>
                <span>{{ step + 1 }} / 4</span>
                <button v-if="step === 2 && visionBusy" type="button" class="primary" @click="continueOriginal">원본으로 계속</button>
                <button v-else-if="step === 2" type="button" class="primary" :disabled="!photo" @click="goStep(3)">편집 완료 · 다음 →</button>
                <button v-if="step === 3" type="submit" class="primary" :disabled="catalogBusy || imageBusy || (registrationMode === 'pokemon' && !manualInfo && !catalogMatch)">{{ registrationMode === 'photo' ? '서랍에 등록' : '바인더에 등록' }}</button>
            </div>
        </form>
    </dialog>
</template>

<script>
import CardInfoFields from './CardInfoFields.vue'
import { markRaw } from 'vue'
import { fileImage, imageCanvas, loadImage, searchQuery } from '@/lib/pocketbook'
import { rankImages, straightenCard, correctCardCorners, prepareCardDetection, detectCameraCard } from '@/lib/cardVision'
import { createCaptureTracker } from '@/lib/cardCapture'
import { catalogIdFor } from '@/lib/cardDetail'
import { accountState } from '@/lib/account-session'
import { pocketbookTemplate, templatePresentation } from '@/lib/pocketbook-template'
import { refreshMarketReference, marketReferenceMessage } from '@/lib/market-reference-client'
import { matchCatalog, normalizeCatalog, registrationRecord, priceSummary, printingLabel, searchCatalogPage, recognitionSummary } from '@/lib/cardCatalog'
export default {
    components: { CardInfoFields },
    emits: ['register', 'notice'],
    data() {
        return {
            step: 0,
            registrationMode: '',
            photocardAutoSearch: true,
            photocardBusy: false,
            photocardStatus: '',
            photocardSources: [],
            photocardImages: [],
            photocardJob: 0,
            photocardAbort: null,
            cameraRequest: 0,
            autoTimer: null,
            autoProgress: 0,
            capturing: false,
            form: { name: '', person: '', clue: '', memo: '' },
            photo: null,
            sourcePhoto: null,
            original: null,
            box: null,
            point: null,
            cornerPoints: null,
            activeCorner: null,
            catalogMatch: null,
            catalogMatches: [],
            catalogBusy: false,
            catalogNoMatch: false,
            catalogElapsed: 0,
            catalogElapsedTimer: null,
            catalogStatus: '',
            catalogJob: 0,
            catalogAbort: null,
            catalogPriceJob: 0,
            catalogPriceAbort: null,
            catalogPriceBusy: false,
            catalogPriceMessage: '',
            catalogReferenceAbort: null,
            catalogReferenceBusy: false,
            catalogReferenceMessage: '',
            catalogApiReferenceQuotes: [],
            referenceQuery: '',
            referenceLanguage: 'all',
            referenceCards: [],
            referenceStatus: '',
            referenceSearching: false,
            referencePending: false,
            referenceHasMore: false,
            referenceOffset: 0,
            referenceParams: null,
            referenceJob: 0,
            referenceAbort: null,
            selectedImage: 'scan',
            scanPreview: '',
            manualInfo: false,
            cameraStream: null,
            cameraActive: false,
            cameraPending: false,
            cameraStatus: '',
            visionBusy: false,
            scanJob: 0,
            visionStatus: '',
            searchBusy: false,
            webStatus: '',
            query: '',
            candidates: [],
            chosen: null,
            imageBusy: false,
            run: 0,
            abort: null
        }
    },
    watch: {
        marketOwnerId() { this.cancelCatalogReference(); this.cancelPhotocard() },
        catalogBusy(busy) {
            clearInterval(this.catalogElapsedTimer)
            this.catalogElapsedTimer = null
            this.catalogElapsed = 0
            if (!busy) return

            const startedAt = Date.now()
            this.catalogElapsedTimer = setInterval(() => {
                this.catalogElapsed = Math.floor((Date.now() - startedAt) / 1000)
            }, 1000)
        }
    },
    mounted() {
        this.cropResizeObserver = new ResizeObserver(() => this.fitCrop())
        this.cropResizeObserver.observe(this.$refs.cropFrame)
    },
    beforeUnmount() {
        clearInterval(this.catalogElapsedTimer)
        this.cropResizeObserver?.disconnect()
        this.stopCamera()
        this.invalidate()
    },
    computed: {
        themeKey() { return pocketbookTemplate.value },
        presentation() { return templatePresentation(pocketbookTemplate.value) },
        scanner() { return this.presentation.scanner },
        marketOwnerId() { return accountState.user?.id || null },
        clueLabel() { return this.registrationMode === 'pokemon' ? '확장팩' : '앨범·특전·세트' }
    },
    methods: {
        open() {
            this.step = 0
            this.registrationMode = ''
            this.form = { name: '', person: '', clue: '', memo: '' }
            this.photocardStatus = ''; this.photocardSources = []; this.photocardImages = []
            this.photo = this.sourcePhoto = this.original = null
            this.box = this.point = this.cornerPoints = null
            this.catalogMatch = null
            this.catalogMatches = []
            this.manualInfo = false
            this.scanPreview = ''
            this.cameraStatus = ''
            this.$refs.file.value = ''
            this.invalidate()
            this.$refs.dialog.showModal()
        },
        chooseCardType(type) {
            if (type !== 'pokemon' && type !== 'photo') return
            this.registrationMode = type
            this.goStep(1)
        },
        goStep(step) {
            this.cancelPhotocard()
            if (step > 1 && !this.photo) return
            if (step !== 1) this.stopCamera()
            if (step <= 1) {
                this.invalidate()
                this.scanJob++
                this.visionBusy = false
                this.$refs.file.value = ''
                if (step === 0) {
                    this.registrationMode = ''
                    this.photo = this.sourcePhoto = this.original = null
                    this.box = this.point = this.cornerPoints = null
                    this.scanPreview = ''
                    this.draw()
                }
            }
            this.step = step
            if (step === 3) {
                if (this.registrationMode === 'pokemon') this.findCatalogCard()
                else {
                    this.cancelCatalog()
                    this.scanPreview = this.cropped(1800, 2400).toDataURL('image/jpeg', .94)
                    this.manualInfo = true
                    if (this.photocardAutoSearch) this.findPhotocard()
                    else this.photocardStatus = '외부 서비스에 사진을 전송하지 않았어요. 카드 정보를 직접 입력해주세요.'
                }
            }
            else {this.cancelCatalog();this.cancelReferenceSearch()}
            this.$refs.dialog.scrollTop = 0
            const request = this.cameraRequest
            this.$nextTick(() => {
                if (request !== this.cameraRequest || this.step !== step || !this.$refs.dialog?.open) return
                if (this.$refs.viewport) this.$refs.viewport.scrollTop = 0
                if (step === 1) this.draw()
                const heading = this.$refs.dialog.querySelector('.scan-step.current h3')
                heading?.setAttribute('tabindex', '-1')
                heading?.focus({ preventScroll: true })
                if (step === 1 && !this.photo) this.startCamera()
            })
        },
        finish() {
            this.cancelPhotocard()
            this.cancelCatalog()
            this.cancelReferenceSearch()
            this.$refs.dialog.close()
            this.step = 0
            this.form = { name: '', person: '', clue: '', memo: '' }
            this.photo = null
            this.sourcePhoto = null
            this.box = null
            this.cornerPoints = null
            this.original = null
            this.cameraStatus = ''
            this.visionStatus = ''
            this.catalogJob++
            this.catalogMatch = null
            this.catalogMatches = []
            this.catalogBusy = false
            this.manualInfo = false
            this.scanPreview = ''
            this.selectedImage = 'scan'
            this.registrationMode = ''
            this.$refs.file.value = ''
            this.draw()
        },
        invalidate() {
            this.cancelPhotocard()
            this.cancelCatalog()
            this.cancelReferenceSearch()
            this.run++
            this.abort?.abort()
            this.chosen = null
            this.candidates = []
            this.query = ''
            this.webStatus = ''
            this.searchBusy = false
            this.imageBusy = false
        },
        setPhoto(image, keepOriginal = false) {
            this.photo = markRaw(image)
            this.box = null
            this.cornerPoints = null
            this.catalogJob++
            this.catalogMatch = null
            this.catalogMatches = []
            this.selectedImage = 'scan'
            this.invalidate()
            if (!keepOriginal) {
                this.form = { name: '', person: '', clue: '', memo: '' }
                this.photocardStatus = ''
                this.photocardSources = []
                this.photocardImages = []
                this.scanPreview = ''
                this.sourcePhoto = markRaw(image)
                this.original = image.toDataURL('image/jpeg', 0.92)
            }
            this.draw()
        },
        async upload(e) {
            if (!e.target.files[0]) return
            this.stopCamera()
            const request = this.cameraRequest
            let accepted = false
            try {
                const image = await fileImage(e.target.files[0], 2400, 3300)
                if (request !== this.cameraRequest || !this.$refs.dialog.open) return
                accepted = true
                this.setPhoto(image)
                this.goStep(2)
                await this.straighten({ defer: true })
            } catch (error) {
                if (accepted || (request === this.cameraRequest && this.$refs.dialog?.open))
                    this.$emit('notice', error.message)
            }
        },
        restoreOriginal() {
            if (!this.sourcePhoto) return
            this.setPhoto(this.sourcePhoto, true)
            this.visionStatus = '업로드·촬영한 원본입니다. 다시 자동 추출하거나 카드 영역을 직접 선택할 수 있어요.'
        },
        continueOriginal() {
            if(this.step!==2 || !this.sourcePhoto)return
            this.scanJob++
            this.visionBusy=false
            this.restoreOriginal()
            this.goStep(3)
        },
        draw() {
            const canvas = this.$refs.crop
            if (!canvas) return
            const ctx = canvas.getContext('2d')
            if (!this.photo) {
                ctx.clearRect(0, 0, canvas.width, canvas.height)
                return
            }
            canvas.width = this.photo.width
            canvas.height = this.photo.height
            ctx.drawImage(this.photo, 0, 0)
            if (this.cornerPoints) {
                const points=this.cornerPoints.map(p=>({x:p.x*canvas.width,y:p.y*canvas.height}))
                const size=Math.max(canvas.width/60,8)
                ctx.strokeStyle='#f8ff8b';ctx.fillStyle='#f8ff8b';ctx.lineWidth=size/4
                ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.stroke()
                points.forEach((p,i)=>{ctx.beginPath();ctx.arc(p.x,p.y,size,0,Math.PI*2);ctx.fill();ctx.fillStyle='#24382b';ctx.font=`bold ${size*1.3}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(i+1),p.x,p.y);ctx.fillStyle='#f8ff8b'})
            }
            if (this.box) {
                const b = this.box
                ctx.fillStyle = '#23382c70'
                ctx.fillRect(0, 0, canvas.width, b.y)
                ctx.fillRect(0, b.y + b.h, canvas.width, canvas.height - b.y - b.h)
                ctx.fillRect(0, b.y, b.x, b.h)
                ctx.fillRect(b.x + b.w, b.y, canvas.width - b.x - b.w, b.h)
                ctx.strokeStyle = '#f8ffbb'
                ctx.lineWidth = 2
                ctx.strokeRect(b.x, b.y, b.w, b.h)
            }
            this.fitCrop()
        },
        fitCrop() {
            const canvas = this.$refs.crop, frame = this.$refs.cropFrame
            if (!canvas || !frame || !this.photo) return
            const bounds = frame.getBoundingClientRect()
            if (!bounds.width || !bounds.height) return
            const scale = Math.min(bounds.width / canvas.width, bounds.height / canvas.height)
            canvas.style.width = `${Math.floor(canvas.width * scale)}px`
            canvas.style.height = `${Math.floor(canvas.height * scale)}px`
        },
        coordinates(e) {
            const c = this.$refs.crop,
                r = c.getBoundingClientRect()
            return {
                x: Math.max(0, Math.min(c.width, ((e.clientX - r.left) * c.width) / r.width)),
                y: Math.max(0, Math.min(c.height, ((e.clientY - r.top) * c.height) / r.height))
            }
        },
        cropStart(e) {
            if (!this.photo) return
            if (this.visionBusy) return
            this.invalidate()
            if (this.cornerPoints) {
                const p=this.coordinates(e)
                this.activeCorner=this.cornerPoints.reduce((best,q,i)=>Math.hypot(q.x*this.photo.width-p.x,q.y*this.photo.height-p.y)<Math.hypot(this.cornerPoints[best].x*this.photo.width-p.x,this.cornerPoints[best].y*this.photo.height-p.y)?i:best,0)
                e.currentTarget.setPointerCapture(e.pointerId)
                this.cropMove(e)
                return
            }
            this.point = this.coordinates(e)
            e.currentTarget.setPointerCapture(e.pointerId)
        },
        cropMove(e) {
            if (this.cornerPoints && this.activeCorner !== null) {
                const p=this.coordinates(e)
                this.cornerPoints[this.activeCorner]={x:p.x/this.photo.width,y:p.y/this.photo.height}
                this.draw()
                return
            }
            if (!this.point) return
            const p = this.coordinates(e)
            this.box = {
                x: Math.min(this.point.x, p.x),
                y: Math.min(this.point.y, p.y),
                w: Math.abs(this.point.x - p.x),
                h: Math.abs(this.point.y - p.y)
            }
            this.draw()
        },
        cropEnd() {
            this.activeCorner=null
            this.point = null
            if (this.box && (this.box.w < 10 || this.box.h < 10)) this.box = null
            this.draw()
        },
        cropped(maxWidth = 450, maxHeight = 600) {
            if (!this.photo) throw Error('사진을 먼저 준비하세요.')
            const b = this.box || { x: 0, y: 0, w: this.photo.width, h: this.photo.height },
                out = document.createElement('canvas'),
                s = Math.min(1, maxWidth / b.w, maxHeight / b.h)
            out.width = Math.max(1, Math.round(b.w * s))
            out.height = Math.max(1, Math.round(b.h * s))
            out.getContext('2d').drawImage(
                this.photo,
                b.x,
                b.y,
                b.w,
                b.h,
                0,
                0,
                out.width,
                out.height
            )
            return out
        },
        async startCamera() {
            if (this.cameraPending || !this.$refs.dialog?.open || this.step !== 1) return
            this.stopCamera()
            const request = this.cameraRequest
            this.cameraPending = true
            this.cameraStatus = '카메라 권한을 허용해주세요.'
            try {
                if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(Error(), { name: 'NotSupportedError' })
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1080 }, height: { ideal: 1440 }, aspectRatio: { ideal: 0.75 } },
                    audio: false
                })
                if (request !== this.cameraRequest || !this.$refs.dialog?.open || this.step !== 1) {
                    stream.getTracks().forEach(t => t.stop())
                    return
                }
                this.cameraStream = markRaw(stream)
                this.cameraPending = false
                for (const track of stream.getTracks()) track.addEventListener?.('ended', () => {
                    if (request !== this.cameraRequest) return
                    this.stopCamera()
                    this.cameraStatus = '카메라 연결이 끊겼어요. 다시 시도하거나 사진 업로드를 이용하세요.'
                }, { once: true })
                this.cameraActive = true
                await this.$nextTick()
                if (request !== this.cameraRequest) return
                if (!this.$refs.dialog?.open || this.step !== 1) { this.stopCamera(); return }
                this.$refs.video.srcObject = stream
                await this.$refs.video.play()
                if (request !== this.cameraRequest) return
                this.startAutoCapture(request)
            } catch (error) {
                if (request !== this.cameraRequest) return
                this.stopCamera()
                const reason = {
                    NotAllowedError: '카메라 권한이 거부되었어요. 브라우저 권한을 확인해주세요.',
                    NotFoundError: '사용할 카메라를 찾지 못했어요.',
                    NotReadableError: '카메라를 열지 못했어요. 다른 앱에서 사용 중인지 확인해주세요.',
                    OverconstrainedError: '현재 카메라는 요청한 촬영 조건을 지원하지 않아요.',
                    NotSupportedError: '이 브라우저에서는 카메라를 사용할 수 없어요.'
                }[error?.name] || '카메라를 시작하지 못했어요.'
                this.cameraStatus = `${reason} 다시 시도하거나 사진 업로드를 이용하세요.`
            }
        },
        stopCamera() {
            this.cameraRequest++
            clearTimeout(this.autoTimer)
            this.autoTimer = null
            this.autoProgress = 0
            this.cameraStream?.getTracks().forEach(t => t.stop())
            this.cameraStream = null
            this.cameraActive = false
            this.cameraPending = false
            if (this.$refs.video) this.$refs.video.srcObject = null
        },
        async startAutoCapture(request) {
            this.cameraStatus = '자동 인식을 준비하고 있어요. 카드 한 장을 가이드 안에 맞춰주세요.'
            try {
                const { cv } = await prepareCardDetection()
                if (request !== this.cameraRequest || !this.cameraActive) return
                const frame = document.createElement('canvas')
                frame.width = 360
                frame.height = 480
                let tracker = createCaptureTracker()
                const reset = () => {
                    tracker = createCaptureTracker()
                    this.autoProgress = 0
                }
                const inspect = () => {
                    if (request !== this.cameraRequest || !this.cameraActive || this.step !== 1 || !this.$refs.dialog.open) return
                    try {
                        if (document.hidden || this.$refs.video.readyState < 2) {
                            reset()
                        } else {
                            this.drawCameraFrame(frame)
                            const points = detectCameraCard(cv, frame)
                            const now = performance.now()
                            const state = tracker.update(points, now)
                            this.autoProgress = state.progress
                            if (!points) {
                                if (!state.progress) {
                                    this.cameraStatus = '카드 테두리가 보이도록 가이드에 맞춰주세요. 반사나 손가락이 테두리를 가리면 인식이 어려워요.'
                                }
                            } else {
                                this.cameraStatus = '카드를 찾았어요. 잠시 그대로 유지해주세요…'
                                if (state.capture) {
                                    this.capture()
                                    return
                                }
                            }
                        }
                        this.autoTimer = setTimeout(inspect, 120)
                    } catch {
                        reset()
                        this.cameraStatus = '자동 인식을 사용할 수 없어요. 카메라를 다시 켜거나 사진을 업로드해주세요.'
                    }
                }
                inspect()
            } catch {
                if (request === this.cameraRequest)
                    this.cameraStatus = '자동 인식을 불러오지 못했어요. 카메라를 다시 켜거나 사진을 업로드해주세요.'
            }
        },
        drawCameraFrame(frame) {
            const video = this.$refs.video
            const width = Math.min(video.videoWidth, video.videoHeight * 3 / 4)
            const height = width * 4 / 3
            frame.getContext('2d').drawImage(video, (video.videoWidth - width) / 2, (video.videoHeight - height) / 2, width, height, 0, 0, frame.width, frame.height)
        },
        async capture() {
            if (this.capturing || !this.cameraActive || !this.$refs.video.videoWidth || this.step !== 1 || !this.$refs.dialog.open) return
            this.capturing = true
            try {
            const frame = document.createElement('canvas')
            frame.width = Math.max(1, Math.round(Math.min(1800, this.$refs.video.videoWidth, this.$refs.video.videoHeight * 3 / 4)))
            frame.height = Math.max(1, Math.round(frame.width * 4 / 3))
            this.drawCameraFrame(frame)
            this.setPhoto(frame)
            this.goStep(2)
            this.cameraStatus = ''
            await this.straighten()
            } finally {
                this.capturing = false
            }
        },
        async straighten({ defer = false } = {}) {
            this.cornerPoints = null
            this.activeCorner = null
            this.draw()
            let image
            try {
                image = this.box ? this.cropped(2400, 3300) : (this.sourcePhoto || this.photo)
                if (!image) throw Error('사진을 먼저 준비하세요.')
                this.box = null
                this.draw()
            } catch (error) {
                this.$emit('notice', error.message)
                return
            }
            const run = this.run
            const job = ++this.scanJob
            this.visionBusy = true
            this.visionStatus = '테두리 검출 도구를 준비하는 중…'
            try {
                const current = () => run === this.run && job === this.scanJob && this.$refs.dialog?.open
                // Let the original-photo action cancel before loading the vision runtime.
                if (defer) await new Promise(resolve => setTimeout(resolve, 1200))
                if (!current()) return
                const output = await straightenCard(image, current)
                if (run !== this.run || job !== this.scanJob || !this.$refs.dialog.open) return
                this.setPhoto(output, true)
                this.visionStatus =
                    '테두리를 추출해 기울기를 보정했습니다. 구김·반사는 남을 수 있어요.'
            } catch (error) {
                if (run === this.run && job === this.scanJob) this.visionStatus = error.message
            } finally {
                if (job === this.scanJob) this.visionBusy = false
            }
        },
        editCorners() {
            this.restoreOriginal()
            this.cornerPoints=[{x:.15,y:.1},{x:.85,y:.1},{x:.85,y:.9},{x:.15,y:.9}]
            this.visionStatus='사진을 자르는 기준은 인물의 얼굴이 아니라 카드 바깥쪽 네 꼭짓점이에요.'
            this.draw()
        },
        async applyCorners() {
            const run=this.run,job=++this.scanJob
            this.visionBusy=true
            try {
                const output=await correctCardCorners(this.photo,this.cornerPoints.map(p=>({...p})))
                if(run!==this.run||job!==this.scanJob||!this.$refs.dialog.open)return
                this.setPhoto(output,true)
                this.visionStatus='지정한 네 꼭짓점으로 배경 제거·기울기 보정을 적용했어요.'
            } catch(error) {if(job===this.scanJob)this.visionStatus=error.message}
            finally {if(job===this.scanJob)this.visionBusy=false}
        },
        priceSummary(card) { return priceSummary(card) },
        cancelCatalog() {
            this.cancelCatalogPrices()
            this.catalogNoMatch=false
            this.catalogJob++
            this.catalogAbort?.abort()
            this.catalogAbort=null
            this.catalogBusy=false
        },
        cancelReferenceSearch() {
            this.referenceJob++
            this.referenceAbort?.abort()
            this.referenceAbort=null
            this.referenceSearching=false
            this.referenceQuery=''
            this.referenceLanguage='all'
            this.referenceCards=[]
            this.referenceStatus=''
            this.referencePending=false
            this.referenceHasMore=false
            this.referenceOffset=0
            this.referenceParams=null
        },
        async searchReferences(reset) {
            if(this.step!==3||!this.$refs.dialog.open||this.catalogBusy)return
            if(!reset&&(this.referenceSearching||!this.referenceHasMore))return
            const job=++this.referenceJob
            this.referenceAbort?.abort()
            if(reset){
                this.referenceParams={q:this.referenceQuery.trim(),language:this.referenceLanguage}
                this.referenceCards=[];this.referenceOffset=0;this.referenceHasMore=false;this.referencePending=false
                if(!this.referenceParams.q){this.referenceSearching=false;this.referenceAbort=null;this.referenceStatus='카드 이름·번호·세트를 입력해주세요.';return}
            }
            const controller=new AbortController()
            this.referenceAbort=controller;this.referenceSearching=true;this.referenceStatus='API에서 기준 이미지를 찾는 중…'
            const current=()=>job===this.referenceJob&&this.step===3&&this.$refs.dialog.open
            try{
                const params={...this.referenceParams,limit:12,offset:this.referenceOffset}
                const data=await searchCatalogPage(this.$axios,params,controller.signal)
                if(!current())return
                this.referencePending=data.pending===true
                if(this.referencePending){this.referenceHasMore=true;this.referenceStatus='원본 검색이 진행 중입니다. 검색 계속으로 이어서 확인해주세요.';return}
                const cards=new Map(this.referenceCards.map(card=>[card.id,card]))
                for(const card of normalizeCatalog(data))cards.set(card.id,card)
                this.referenceCards=Array.from(cards.values())
                this.referenceHasMore=data.hasMore===true&&Number.isInteger(data.nextOffset)&&data.nextOffset>params.offset
                this.referenceOffset=data.nextOffset
                this.referenceStatus=this.referenceCards.length?`검색 결과 ${this.referenceCards.length}장. 같은 언어와 번호의 카드를 골라 사진과 비교하세요.`:'API 검색 결과가 없습니다. 원천에 없는 카드는 수동 입력해주세요.'
                if(data.partial)this.referenceStatus+=' 일부 원본 카드 API 조회에 실패했습니다.'
            }catch(error){if(current()&&!controller.signal.aborted)this.referenceStatus=error.response?.data?.error||'카드 API 검색에 실패했습니다. 다시 시도해주세요.'}
            finally{if(current()){this.referenceSearching=false;this.referenceAbort=null}}
        },
        cancelPhotocard() {
            this.photocardJob++
            this.photocardAbort?.abort()
            this.photocardAbort = null
            this.photocardBusy = false
        },
        async findPhotocard() {
            this.cancelPhotocard()
            if (!this.photocardAutoSearch || this.registrationMode !== 'photo' || this.step !== 3 || !this.$refs.dialog?.open) return
            const job = this.photocardJob, owner = this.marketOwnerId, controller = new AbortController()
            const initial = {...this.form}
            this.photocardAbort = controller
            this.photocardBusy = true
            this.photocardSources = []
            this.photocardImages = []
            this.photocardStatus = 'Google Lens로 카드의 이미지 출처를 찾는 중이에요. 직접 입력해도 괜찮아요.'
            const current = () => job === this.photocardJob && !controller.signal.aborted && this.marketOwnerId === owner && this.step === 3 && this.$refs.dialog?.open
            try {
                const image = this.cropped(1000, 1400).toDataURL('image/jpeg', .82)
                const {data} = await this.$axios.post('/auth/photocard-search', {image}, {
                    signal:controller.signal, timeout:100000,
                    headers:{'X-Pocketbook-Request':'1', 'X-Pocketbook-Account':owner}
                })
                if (!current()) return
                this.photocardImages = Array.isArray(data.images) ? data.images.slice(0,4) : []
                this.photocardSources = Array.isArray(data.sources) ? data.sources : []
                if (this.photocardSources.length) {
                    for (const field of ['name','person','clue','memo']) {
                        if (!initial[field] && this.form[field] === initial[field] && typeof data.fields?.[field] === 'string') this.form[field] = data.fields[field]
                    }
                }
                this.photocardStatus = data.message || (this.photocardSources.length ? '출처를 바탕으로 정보를 채웠어요. 같은 카드인지 확인하고 수정해주세요.' : '일치하는 출처를 찾지 못했어요. 직접 입력해서 등록할 수 있어요.')
            } catch (error) {
                if (current()) this.photocardStatus = (error.response?.data?.error || '사진 검색에 연결하지 못했어요.') + ' 직접 입력해서 등록할 수 있어요.'
            } finally {
                if (current()) { this.photocardBusy = false; this.photocardAbort = null }
            }
        },
        usePhotoRegistration() {
            this.cancelPhotocard()
            this.registrationMode = 'photo'
            this.photocardAutoSearch = false
            this.cancelCatalog()
            this.cancelReferenceSearch()
            this.catalogMatch = null
            this.catalogMatches = []
            this.selectedImage = 'scan'
            this.scanPreview = this.cropped().toDataURL('image/jpeg', .9)
            this.photocardStatus = '외부 서비스에 사진을 전송하지 않았어요. 카드 정보를 직접 입력해주세요.'
            this.$nextTick(() => this.$refs.dialog.querySelector('.info-step.current input')?.focus())
        },
        async findCatalogCard(referenceId=null) {
            this.cancelCatalog()
            const job=++this.catalogJob
            const controller=new AbortController()
            this.catalogAbort=controller
            const current=()=>job===this.catalogJob&&this.step===3&&this.$refs.dialog.open
            this.scanPreview=this.cropped(1800,2400).toDataURL('image/jpeg',.94)
            this.catalogBusy=true
            this.catalogStatus='카드 찾는 중…'
            this.catalogMatch=null;this.catalogMatches=[];this.selectedImage='scan'
            try {
                let matches
                let noMatch
                try {
                    matches=await matchCatalog(this.cropped(900,1260),this.$axios,rankImages,current,controller.signal,referenceId,true)
                } catch(error) {
                    if(error.code!=='NO_CATALOG_MATCH')throw error
                    noMatch=error
                }
                if(!current()||controller.signal.aborted)return
                if(!matches?.length&&this.sourcePhoto&&(this.sourcePhoto!==this.photo||this.box)){
                    this.catalogStatus='원본 사진으로 카드 찾는 중…'
                    matches=await matchCatalog(imageCanvas(this.sourcePhoto,900,1260),this.$axios,rankImages,current,controller.signal,referenceId,true)
                }
                if(!matches?.length&&noMatch)throw noMatch
                if(!current())return
                const candidates=referenceId?matches.filter(card=>card.id===referenceId):matches
                this.catalogMatches=candidates
                this.catalogNoMatch=!candidates.length
                if(candidates.length)this.selectCatalogCard(candidates[0])
                this.catalogStatus=candidates.length?`${candidates[0].name} · ${candidates[0].recognition?.method==='ocr+edges'?'OCR 글자 검색':candidates[0].recognition?.method==='visual+edges'?'서버 이미지·윤곽':'MobileNet 이미지'} 비교에서 가장 가까운 카드의 이미지와 정보를 불러왔어요. 같은 카드인지 확인해주세요.`:referenceId?'선택한 카드와 사진의 유사도가 충분하지 않습니다. 다른 판본이나 카드 번호를 확인해주세요.':'가까운 후보가 없습니다. API에서 이름·번호로 찾거나 수동으로 카드 정보를 입력해주세요.'
                if(candidates[0]?.warnings?.length)this.catalogStatus+=' '+candidates[0].warnings.join(' ')
            } catch(error) {if(current()&&!controller.signal.aborted){this.catalogStatus=error.message;this.catalogNoMatch=false}}
            finally {if(current()){this.catalogBusy=false;this.catalogAbort=null}}
        },
        useReferenceInfo(card) {
            if (this.catalogBusy || !this.referenceCards.includes(card)) return
            this.catalogMatches = []
            this.selectedImage = 'scan'
            this.manualInfo = false
            this.selectCatalogCard(card)
            this.catalogStatus = `${card.name} 정보를 선택했습니다. 등록 전에 언어와 번호를 확인해주세요.`
        },
        selectCatalogCard(card) {
            this.catalogMatch=card
            if(!this.manualInfo)this.form={name:card.name,person:card.person,clue:card.clue,memo:card.memo}
            this.loadCatalogPrices(card)
            this.loadCatalogReference(card)
        },
        cancelCatalogPrices() {
            this.cancelCatalogReference()
            this.catalogPriceJob++
            this.catalogPriceAbort?.abort()
            this.catalogPriceAbort=null
            this.catalogPriceBusy=false
            this.catalogPriceMessage=''
        },
        cancelCatalogReference() {
            this.catalogReferenceAbort?.abort()
            this.catalogReferenceAbort=null
            this.catalogReferenceBusy=false
            this.catalogReferenceMessage=''
            this.catalogApiReferenceQuotes=[]
        },
        async loadCatalogReference(card) {
            this.cancelCatalogReference()
            const ownerId=this.marketOwnerId,key=catalogIdFor({catalogId:card.id})
            if(!ownerId||!key)return
            const controller=new AbortController()
            this.catalogReferenceAbort=controller
            const current=()=>!controller.signal.aborted&&this.catalogReferenceAbort===controller&&this.marketOwnerId===ownerId&&this.catalogMatch?.id===card.id&&this.step===3&&this.$refs.dialog?.open
            this.catalogReferenceBusy=true
            this.catalogReferenceMessage=marketReferenceMessage({status:'pending'})
            await refreshMarketReference({key,ownerId,signal:controller.signal,isCurrent:current,onUpdate:result=>{
                if(!current())return
                if(result.quotes?.length)this.catalogApiReferenceQuotes=result.quotes
                this.catalogReferenceMessage=marketReferenceMessage(result)
            }})
            if(current()){this.catalogReferenceBusy=false;this.catalogReferenceAbort=null}
        },
        formatReferencePrice(quote) {
            const formatter=new Intl.NumberFormat('ko-KR',{style:'currency',currency:quote.currency})
            return formatter.format(quote.amountMinor/10**formatter.resolvedOptions().maximumFractionDigits)
        },
        formatReferenceTime(value) { const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleString('ko-KR'):'기준 시각 없음' },
        async loadCatalogPrices(card) {
            this.cancelCatalogPrices()
            if(String(card.id).startsWith('official-printing:ko:')){
                this.catalogPriceMessage='이 한국어판은 시세 원천이 연결되어 있지 않습니다. 국내 거래처에서 직접 확인해주세요.'
                return
            }
            const id=catalogIdFor({catalogId:card.id}),job=this.catalogPriceJob
            if(!id){this.catalogPriceMessage='카탈로그 카드가 연결되면 가격을 조회할 수 있어요.';return}
            const controller=new AbortController()
            this.catalogPriceAbort=controller
            this.catalogPriceBusy=true
            this.catalogPriceMessage=card.prices?.length?'저장된 가격을 표시하며 최신 정보를 확인 중입니다.':'최신 가격을 확인하고 있어요.'
            const current=()=>job===this.catalogPriceJob&&!controller.signal.aborted&&this.catalogMatch?.id===card.id&&this.step===3&&this.$refs.dialog?.open
            try {
                const segment=/^\d+$/.test(id)?id:'remote/'+encodeURIComponent(id)
                const {data}=await this.$axios.get(`/cards/catalog/${segment}/prices`,{params:{refresh:'0'},signal:controller.signal,timeout:90000})
                if(!current())return
                this.catalogMatch.prices=Array.isArray(data.prices)?data.prices:[]
                this.catalogPriceMessage=data.stale?'최신 조회에 실패해 마지막 저장 가격을 표시합니다.':data.status==='unsupported_source'?'한국 공식 카드 원천은 가격을 제공하지 않습니다. 국내 거래처에서 직접 확인해주세요.':this.catalogMatch.prices.length?(data.cached?'최근 조회한 캐시 가격입니다(최대 45초). 가격 기준 시각을 확인해주세요.':'제공처에서 조회했습니다. 가격 기준 시각을 확인해주세요.'):'제공처에 이 카드의 가격 정보가 없습니다.'
            } catch(error) {
                if(current())this.catalogPriceMessage=this.catalogMatch.prices?.length?'연결 오류로 저장된 가격을 표시합니다.':error.response?.data?.error||'가격을 불러오지 못했습니다.'
            } finally {
                if(current()){this.catalogPriceBusy=false;this.catalogPriceAbort=null}
            }
        },
        describePrinting(card) { return printingLabel(card) },
        describeRecognition(card) { return recognitionSummary(card) },
        chooseCandidate(card) {
            if(this.catalogBusy || !this.catalogMatches.includes(card))return
            this.selectCatalogCard(card)
            this.catalogStatus=`${card.name} 판본을 선택했습니다. 언어와 번호를 확인해주세요.`
            if(card.warnings?.length)this.catalogStatus+=' '+card.warnings.join(' ')
        },
        toggleManualInfo() {
            if(!this.manualInfo&&this.catalogMatch)this.form={name:this.catalogMatch.name,person:this.catalogMatch.person,clue:this.catalogMatch.clue,memo:this.catalogMatch.memo}
            this.manualInfo=!this.manualInfo
        },
        async webSearch() {
            let photo
            try {
                photo = this.cropped()
            } catch (error) {
                this.$emit('notice', error.message)
                return
            }
            if (!this.form.person.trim()) {
                this.$emit('notice', '인물·그룹 또는 카드 캐릭터 이름을 입력하세요.')
                return
            }
            this.invalidate()
            const run = this.run
            this.abort = markRaw(new AbortController())
            this.query =
                searchQuery({ name: this.form.person, person: this.form.person }) +
                ' ' +
                this.form.clue
            this.searchBusy = true
            this.webStatus = '웹 이미지 검색 중…'
            try {
                const response = await this.$axios.get('/cards/search', {
                    params: { q: this.query },
                    signal: this.abort.signal
                })
                if (run !== this.run) return
                const items = response.data.results || []
                this.candidates = items
                if (!items.length) {
                    this.webStatus = response.data.message
                    return
                }
                this.webStatus = items.length + '장 검색 · TensorFlow 이미지 비교 준비 중…'
                try {
                    const ranked = await rankImages(photo, items, () => run === this.run, this.abort.signal)
                    if (run === this.run) {
                        this.candidates = ranked
                        this.webStatus =
                            (ranked.comparisonIncomplete ? `비교 시간이 초과되어 ${ranked.length}/${items.length}장만 비교했습니다. ` : '') +
                            '시각적 특징이 가까운 순서입니다. 동일 카드 확률이 아니므로 직접 확인하세요.'
                    }
                } catch {
                    if (run === this.run)
                        this.webStatus = '비교 모델을 불러오지 못해 웹 검색 순서로 표시합니다.'
                }
            } catch (error) {
                if (run === this.run && !this.abort.signal.aborted)
                    this.webStatus = error.response?.data?.error || '검색 서버 연결을 확인하세요.'
            } finally {
                if (run === this.run) this.searchBusy = false
            }
        },
        async choose(item) {
            const run = this.run
            this.imageBusy = true
            try {
                const response = await this.$axios.get(item.thumb.replace(/^\/api/, ''), {
                        responseType: 'blob'
                    }),
                    url = URL.createObjectURL(response.data)
                let image
                try {
                    image = imageCanvas(await loadImage(url)).toDataURL('image/jpeg', 0.92)
                } finally {
                    URL.revokeObjectURL(url)
                }
                if (run !== this.run || !this.$refs.dialog.open) return
                this.chosen = { ...item, image }
                if (!this.form.name.trim())
                    this.form.name = [this.form.person, this.form.clue]
                        .filter(Boolean)
                        .join(' · ')
                        .slice(0, 100)
            } catch {
                if (run === this.run)
                    this.webStatus = '이 후보를 불러오지 못했습니다. 다른 이미지를 선택하세요.'
            } finally {
                if (run === this.run) this.imageBusy = false
            }
        },
        submit() {
            if (this.step !== 3 || this.visionBusy || this.imageBusy || this.catalogBusy) return
            try {
                const scan=this.cropped(1800,2400).toDataURL('image/jpeg',.94)
                this.$emit('register', registrationRecord({form:this.form,manual:this.registrationMode === 'photo' || this.manualInfo,match:this.catalogMatch,selectedImage:this.selectedImage,scan,original:this.original,id:crypto.randomUUID(),cardType:this.registrationMode}))
            } catch (error) {
                this.$emit('notice', error.message)
            }
        }
    }
}
</script>
<style scoped src="@/assets/pocketbook/style.css"></style>
<style scoped src="@/assets/pocketbook/registration.css"></style>
<style scoped src="@/assets/pocketbook/modal.css"></style>
<style scoped>
.candidate-comparison {
    display:flex;
    flex-wrap:wrap;
    gap:8px;
    padding:8px;
    min-width:0;
    border:1px solid var(--line);
    border-radius:8px;
}
.candidate-comparison button { display:flex; flex:1 1 120px; align-items:center; gap:8px; text-align:left; min-width:0; }
.candidate-comparison button[aria-pressed="true"] { border-color:var(--green); background:var(--paper); }
.candidate-comparison img { width:40px; height:56px; object-fit:contain; }
.candidate-comparison small { display:block; font-size:12px; overflow-wrap:anywhere; }
.candidate-pick {
    border: 0;
    padding: 0;
    width: 100%;
    text-align: left;
    background: transparent;
}
.candidate-pick span,
.candidate-pick b {
    display: block;
}
.reference-search { min-width:0; }
.reference-search summary { cursor:pointer; }
.reference-search-controls { display:flex; flex-wrap:wrap; align-items:end; gap:8px; margin:8px 0; }
.reference-search-controls label { flex:1; min-width:110px; margin:0; font-size:13px; }
.reference-search-controls input,.reference-search-controls select { width:100%; box-sizing:border-box; padding:8px; }
.reference-search button { padding:8px; font-size:13px; }
.reference-results { padding:0; margin:8px 0; list-style:none; max-height:240px; overflow:auto; }
.reference-results li { display:flex; align-items:center; gap:8px; margin:8px 0; }
.reference-results img { width:48px; height:68px; object-fit:contain; }
.reference-results li div { flex:1; min-width:0; font-size:13px; overflow-wrap:anywhere; }
.reference-results span,.reference-results a { display:block; }
</style>
<style scoped src="@/assets/pocketbook/card-scanner.css"></style>

<style scoped>
.photocard-search-status { margin:8px 0 12px; color:var(--trainer-muted); font-size:13px; line-height:1.6; }
.photocard-search-status[aria-busy="true"]::before { content:'◌ '; color:var(--trainer-navy); }
.photocard-sources { display:flex; flex-wrap:wrap; gap:6px 12px; list-style:none; padding:0; margin:0 0 12px; font-size:12px; }
.photocard-sources a { color:var(--trainer-navy); text-decoration:underline; text-underline-offset:3px; overflow-wrap:anywhere; }
.photocard-search-choice { margin:8px 0 12px; padding:12px; border:1px solid var(--line); border-radius:8px; }
.photocard-search-choice label { display:flex; align-items:center; gap:8px; }
.photocard-search-choice input { width:auto; flex:none; }
</style>

<style scoped>
/* Constrain the grid track as well as the image, so intrinsic photo size cannot expand it. */
.card-scanner .info-step .photo-registration-preview {
 height:clamp(200px,38dvh,360px); min-height:0; max-height:360px; margin:0;
 grid-template-rows:minmax(0,1fr); overflow:hidden; background:var(--surface,#fff);
}
.card-scanner .info-step .photo-registration-preview img {
 display:block; width:100%; height:100%; min-width:0; min-height:0;
 max-width:100%; max-height:100%; object-fit:contain;
}
@media(max-width:700px) { .card-scanner .info-step .photo-registration-preview { height:240px; } }
</style>

<style scoped>
.photocard-lens-candidates { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; margin:10px 0 16px; }
.photocard-lens-candidates a { min-width:0; text-decoration:none; color:var(--trainer-navy); font-size:11px; }
.photocard-lens-candidates img { display:block; width:100%; height:100px; object-fit:contain; background:var(--surface-muted); border-radius:8px; }
.photocard-lens-candidates span { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-top:4px; }
</style>
