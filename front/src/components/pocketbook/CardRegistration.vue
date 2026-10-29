<template>
    <dialog
        ref="dialog"
        id="modal"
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
                    <p class="eyebrow">SCAN · FIND · COLLECT</p>
                    <h2>사진에서 나의 카드로</h2>
                </div>
                <button
                    type="button"
                    aria-label="닫기"
                    @click="$refs.dialog.close()"
                >
                    ✕
                </button>
            </div>
            <div class="scan-grid">
                <section>
                    <h3>
                        <em>01</em>
                        사진 준비
                    </h3>
                    <div class="capturebar">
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
                        <button
                            id="cameraStart"
                            type="button"
                            @click="startCamera"
                        >
                            ◎ 카메라 촬영
                        </button>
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
                            <div class="cameraGuide"></div>
                        </div>
                        <p class="hint">가이드 안에 카드 한 장을 놓고 촬영하세요.</p>
                        <button
                            type="button"
                            class="primary"
                            @click="capture"
                        >
                            촬영하기
                        </button>
                        <button
                            id="cameraStop"
                            type="button"
                            @click="stopCamera"
                        >
                            카메라 끄기
                        </button>
                    </div>
                    <p
                        class="hint"
                        role="status"
                    >
                        {{ cameraStatus }}
                    </p>
                    <canvas
                        ref="crop"
                        id="crop"
                        @pointerdown="cropStart"
                        @pointermove="cropMove"
                        @pointerup="cropEnd"
                        @pointercancel="cropEnd"
                    ></canvas>
                    <p class="hint">
                        드래그로 카드 영역을 선택할 수 있어요. OpenCV 보정은 기울기를 펼치는
                        기능이며, AI 이미지 복원은 미연동입니다.
                    </p>
                    <div class="cropactions">
                        <button
                            id="straighten"
                            type="button"
                            :disabled="visionBusy"
                            @click="straighten"
                        >
                            자동 카드 추출 · 기울기 보정
                        </button>
                        <button
                            type="button"
                            @click="
                                box = null;
                                invalidate();
                                draw();
                            "
                        >
                            전체 이미지
                        </button>
                    </div>
                    <p
                        class="hint"
                        role="status"
                    >
                        {{ visionStatus }}
                    </p>
                    <button
                        type="button"
                        class="sampleRecognition"
                        :disabled="sampleBusy"
                        @click="recognizeSample"
                    >
                        첨부 샘플 카드에서 이름 찾기
                    </button>
                    <p class="hint">
                        {{ recognition || '첨부 포켓몬 18장에 한정된 간단한 비교입니다.' }}
                    </p>
                </section>
                <section>
                    <h3>
                        <em>02</em>
                        아는 정보를 알려주세요
                    </h3>
                    <label>
                        인물·그룹 또는 카드 캐릭터
                        <input
                            id="person"
                            v-model="form.person"
                            maxlength="80"
                            placeholder="예: 아이브 장원영 / 피카츄"
                            @input="invalidate"
                        />
                    </label>
                    <label>
                        앨범·특전·세트 등 추가 단서
                        <small>선택</small>
                        <input
                            id="clue"
                            v-model="form.clue"
                            maxlength="80"
                            @input="invalidate"
                        />
                    </label>
                    <button
                        id="webSearch"
                        type="button"
                        class="primary wide"
                        :disabled="searchBusy"
                        @click="webSearch"
                    >
                        {{ searchBusy ? '검색·비교 중…' : '✦ 웹에서 깨끗한 이미지 찾기' }}
                    </button>
                    <p class="hint">
                        입력한 이름으로 검색하고 TensorFlow로 시각적 특징을 비교합니다. 동일 카드
                        여부는 직접 확인하세요.
                    </p>
                    <p
                        v-if="webStatus"
                        id="webStatus"
                        class="searchStatus"
                        role="status"
                    >
                        {{ webStatus }}
                    </p>
                    <div
                        v-if="query"
                        id="externalSearch"
                    >
                        <a
                            :href="
                                'https://www.google.com/search?tbm=isch&q=' +
                                encodeURIComponent(query)
                            "
                            target="_blank"
                            rel="noopener"
                        >
                            Google 이미지 ↗
                        </a>
                        <a
                            :href="
                                'https://www.bing.com/images/search?q=' + encodeURIComponent(query)
                            "
                            target="_blank"
                            rel="noopener"
                        >
                            Bing 이미지 ↗
                        </a>
                    </div>
                    <div id="candidates">
                        <article
                            v-for="item in candidates"
                            :key="item.original"
                            class="candidate"
                            :class="{ active: chosen?.original === item.original }"
                        >
                            <button
                                type="button"
                                class="candidate-pick"
                                :disabled="imageBusy"
                                @click="choose(item)"
                            >
                                <img
                                    :src="item.thumb"
                                    :alt="item.title"
                                />
                                <span>{{ item.title }}</span>
                                <b>
                                    {{
                                        Number.isFinite(item.score)
                                            ? '시각적 유사도 ' +
                                              Math.round(item.score * 100) +
                                              ' · 참고용'
                                            : '웹 검색 후보'
                                    }}
                                </b>
                            </button>
                            <a
                                :href="item.source"
                                target="_blank"
                                rel="noopener"
                            >
                                출처 ↗
                            </a>
                        </article>
                    </div>
                    <div
                        v-if="chosen"
                        id="selectedImage"
                        class="chosen"
                    >
                        <img
                            :src="chosen.image"
                            alt="등록할 검색 이미지"
                        />
                        <div>
                            선택한 이미지로 등록합니다. 검색 미리보기 해상도이며 동일 카드인지
                            확인하세요.
                        </div>
                        <button
                            type="button"
                            @click="chosen = null"
                        >
                            선택 해제
                        </button>
                    </div>
                </section>
            </div>
            <div class="register-bottom">
                <h3>
                    <em>03</em>
                    확인하고 등록
                </h3>
                <label>
                    저장할 카드 이름
                    <input
                        id="cardname"
                        v-model="form.name"
                        required
                        maxlength="100"
                    />
                </label>
                <label>
                    메모
                    <input
                        id="memo"
                        v-model="form.memo"
                        maxlength="200"
                    />
                </label>
                <p class="hint">
                    {{
                        chosen
                            ? '선택한 웹 이미지와 촬영 원본·출처를 함께 저장해요.'
                            : '웹 후보를 선택하지 않으면 촬영·업로드한 사진으로 등록됩니다.'
                    }}
                </p>
                <button
                    type="submit"
                    class="primary wide"
                    :disabled="imageBusy || visionBusy"
                >
                    내 카드 서랍에 등록
                </button>
            </div>
        </form>
    </dialog>
</template>

<script>
import { markRaw } from 'vue'
import { fileImage, imageCanvas, loadImage, searchQuery, sampleCards } from '@/lib/pocketbook'
import { rankImages, straightenCard } from '@/lib/cardVision'
export default {
    emits: ['register', 'notice'],
    data() {
        return {
            form: { name: '', person: '', clue: '', memo: '' },
            photo: null,
            original: null,
            box: null,
            point: null,
            cameraStream: null,
            cameraActive: false,
            cameraStatus: '',
            visionBusy: false,
            visionStatus: '',
            sampleBusy: false,
            recognition: '',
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
    beforeUnmount() {
        this.stopCamera()
        this.invalidate()
    },
    methods: {
        open() {
            this.$refs.dialog.showModal()
        },
        finish() {
            this.$refs.dialog.close()
            this.form = { name: '', person: '', clue: '', memo: '' }
            this.photo = null
            this.box = null
            this.original = null
            this.cameraStatus = ''
            this.visionStatus = ''
            this.recognition = ''
            this.$refs.file.value = ''
            this.draw()
        },
        invalidate() {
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
            this.invalidate()
            if (!keepOriginal) this.original = image.toDataURL('image/jpeg', 0.82)
            this.draw()
        },
        async upload(e) {
            try {
                const image = await fileImage(e.target.files[0])
                if (!this.$refs.dialog.open) return
                this.stopCamera()
                this.setPhoto(image)
            } catch (error) {
                this.$emit('notice', error.message)
            }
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
            this.invalidate()
            this.point = this.coordinates(e)
            e.currentTarget.setPointerCapture(e.pointerId)
        },
        cropMove(e) {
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
            this.point = null
            if (this.box && (this.box.w < 10 || this.box.h < 10)) this.box = null
            this.draw()
        },
        cropped() {
            if (!this.photo) throw Error('사진을 먼저 준비하세요.')
            const b = this.box || { x: 0, y: 0, w: this.photo.width, h: this.photo.height },
                out = document.createElement('canvas'),
                s = Math.min(1, 450 / b.w, 600 / b.h)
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
            this.stopCamera()
            this.cameraStatus = '카메라 권한을 허용해주세요.'
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
                    audio: false
                })
                if (!this.$refs.dialog.open) {
                    stream.getTracks().forEach(t => t.stop())
                    return
                }
                this.cameraStream = markRaw(stream)
                this.cameraActive = true
                await this.$nextTick()
                this.$refs.video.srcObject = stream
                await this.$refs.video.play()
                this.cameraStatus = '카드 한 장을 가이드 안에 놓아주세요.'
            } catch {
                this.stopCamera()
                this.cameraStatus = '카메라 권한을 확인하거나 사진 업로드를 이용하세요.'
            }
        },
        stopCamera() {
            this.cameraStream?.getTracks().forEach(t => t.stop())
            this.cameraStream = null
            this.cameraActive = false
            if (this.$refs.video) this.$refs.video.srcObject = null
        },
        async capture() {
            if (!this.$refs.video.videoWidth) return
            this.setPhoto(imageCanvas(this.$refs.video, 900, 600))
            this.stopCamera()
            await this.straighten()
        },
        async straighten() {
            let image
            try {
                image = this.cropped()
            } catch (error) {
                this.$emit('notice', error.message)
                return
            }
            const run = this.run
            this.visionBusy = true
            this.visionStatus = '테두리 검출 도구를 준비하는 중…'
            try {
                const output = await straightenCard(image)
                if (run !== this.run || !this.$refs.dialog.open) return
                this.setPhoto(output, true)
                this.visionStatus =
                    '테두리를 추출해 기울기를 보정했습니다. 구김·반사는 남을 수 있어요.'
            } catch (error) {
                this.visionStatus = error.message
            } finally {
                this.visionBusy = false
            }
        },
        async recognizeSample() {
            this.sampleBusy = true
            try {
                const photo = this.cropped(),
                    tf = await import('@tensorflow/tfjs'),
                    samples = await sampleCards()
                await tf.ready()
                const input = tf.tidy(() =>
                    tf.image
                        .resizeBilinear(tf.browser.fromPixels(photo), [32, 24])
                        .toFloat()
                        .div(255)
                )
                const scores = []
                try {
                    for (const card of samples) {
                        const im = await loadImage(card.image)
                        const score = tf.tidy(() => {
                            const v = tf.image
                                .resizeBilinear(tf.browser.fromPixels(im), [32, 24])
                                .toFloat()
                                .div(255)
                            return tf.mean(tf.square(tf.sub(input, v))).dataSync()[0]
                        })
                        scores.push({ name: card.name, score })
                    }
                } finally {
                    input.dispose()
                }
                scores.sort((a, b) => a.score - b.score)
                if (!this.$refs.dialog.open) return
                if (scores[0].score > 0.1)
                    this.recognition = '가까운 샘플을 찾지 못했습니다. 이름을 직접 입력하세요.'
                else {
                    this.form.name = scores[0].name
                    this.recognition =
                        '샘플 후보: ' +
                        scores
                            .slice(0, 3)
                            .map(c => c.name)
                            .join(' · ') +
                        ' · 공식 식별 결과는 아닙니다.'
                }
            } catch (error) {
                this.recognition = error.message
            } finally {
                this.sampleBusy = false
            }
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
                    const ranked = await rankImages(photo, items, () => run === this.run)
                    if (run === this.run) {
                        this.candidates = ranked
                        this.webStatus =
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
            try {
                const image = this.cropped().toDataURL('image/jpeg', 0.86)
                this.$emit('register', {
                    id: crypto.randomUUID(),
                    name: this.form.name.trim(),
                    memo: this.form.memo.trim(),
                    person: this.form.person.trim(),
                    clue: this.form.clue.trim(),
                    image: this.chosen?.image || image,
                    originalImage: this.chosen ? this.original : null,
                    source: this.chosen?.source || null,
                    sourceImage: this.chosen?.original || null,
                    sample: false
                })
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
</style>
