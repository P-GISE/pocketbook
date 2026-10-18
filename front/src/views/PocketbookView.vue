<template>
    <div class="pocketbook">
        <header>
            <router-link
                class="logo"
                to="/"
            >
                ▦ pocketbook
                <span>COLLECT LITTLE JOYS</span>
            </router-link>
            <nav>나의 바인더 / {{ activeBinder?.name }}</nav>
            <button
                id="upload"
                class="primary"
                @click="$refs.registration.open()"
            >
                ＋ 카드 등록
            </button>
        </header>
        <main>
            <section class="heading">
                <div>
                    <p class="eyebrow">YOUR PERSONAL CARD ARCHIVE</p>
                    <h1>좋아하는 순간을, 한 장씩.</h1>
                    <p>모으고, 배치하고, 오래 들여다보는 나만의 카드북.</p>
                </div>
                <span class="pill">✦ LOCAL DEMO</span>
            </section>
            <p
                v-if="loading"
                role="status"
            >
                카드 서랍을 준비하는 중…
            </p>
            <template v-if="activeBinder">
                <section class="binder-shelf">
                    <div class="shelf-heading">
                        <div>
                            <span class="eyebrow">MY BINDERS</span>
                            <h2>
                                나의 바인더
                                <small>{{ binders.length }}개</small>
                            </h2>
                        </div>
                        <button
                            id="addBinder"
                            @click="$refs.editor.open()"
                        >
                            ＋ 새 바인더
                        </button>
                    </div>
                    <div
                        id="binderTabs"
                        role="group"
                        aria-label="바인더 선택"
                    >
                        <button
                            v-for="b in binders"
                            :key="b.id"
                            class="binder-tab"
                            :class="{ active: b.id === activeBinderId }"
                            :aria-pressed="b.id === activeBinderId"
                            @click="switchBinder(b.id)"
                        >
                            <span
                                class="binder-icon custom-cover"
                                :style="coverStyle(b.theme)"
                            >
                                <span v-if="!b.theme.image">✧</span>
                                <span
                                    v-for="(s, i) in b.theme.stickers"
                                    :key="i"
                                    class="cover-sticker"
                                    :style="{ left: s.x + '%', top: s.y + '%' }"
                                >
                                    {{ s.symbol }}
                                </span>
                            </span>
                            <span>
                                <strong>{{ b.name }}</strong>
                                <small>
                                    {{ b.cols }} × {{ b.rows }} ·
                                    {{ b.pages.flat().filter(Boolean).length }}장
                                </small>
                            </span>
                        </button>
                    </div>
                </section>
                <div class="workspace">
                    <aside
                        class="collection"
                        :class="{
                            'drag-receive': drag?.p !== undefined,
                            'drop-hover': drawerHover
                        }"
                        @dragover="drawerOver"
                        @dragleave="drawerLeave"
                        @drop.prevent="drawerDrop"
                    >
                        <div
                            v-if="drag?.p !== undefined"
                            class="drawer-drop-cue"
                        >
                            ↙ 여기에 놓으면 서랍으로 꺼내집니다
                        </div>
                        <div class="sectiontitle">
                            <h2>내 카드 서랍</h2>
                            <span id="count">{{ cards.length }}장</span>
                        </div>
                        <input
                            id="search"
                            v-model="search"
                            placeholder="⌕  카드 이름 검색"
                            aria-label="카드 이름 검색"
                        />
                        <p class="hint">
                            카드를 북으로 끌어 넣어보세요.
                            <br />
                            북에서 이 서랍으로 끌어오면 꺼낼 수 있어요.
                            <br />
                            터치에서는 카드 선택 → 빈 포켓 선택
                        </p>
                        <div id="library">
                            <button
                                v-for="c in filteredCards"
                                :key="c.id"
                                class="librarycard"
                                :class="{ active: selectedId === c.id }"
                                draggable="true"
                                @click="selectedId = c.id"
                                @dragstart="startDrag($event, { id: c.id })"
                                @dragend="endDrag"
                            >
                                <img
                                    :src="c.image"
                                    :alt="c.name"
                                    draggable="false"
                                />
                                <strong>{{ c.name }}</strong>
                                <small>
                                    {{ c.sample ? '참고 이미지 · 샘플' : '나의 등록 카드' }}
                                </small>
                            </button>
                        </div>
                        <p
                            v-if="!filteredCards.length"
                            class="hint"
                        >
                            {{
                                cards.length
                                    ? '검색 결과가 없습니다.'
                                    : '사진을 등록해 컬렉션을 시작하세요.'
                            }}
                        </p>
                        <div class="note">
                            내 사진으로 시작하기
                            <br />
                            <small>사진 업로드 → 이름 확인 → 등록</small>
                            <button
                                id="upload2"
                                @click="$refs.registration.open()"
                            >
                                사진 올리기 ↗
                            </button>
                        </div>
                    </aside>
                    <section class="binderarea">
                        <div class="toolbar">
                            <div>
                                <b>{{ activeBinder.name }}</b>
                                <span>나만의 아카이브 · 바인더별 자동 저장</span>
                            </div>
                            <select
                                id="layout"
                                :value="activeBinder.cols + ',' + activeBinder.rows"
                                aria-label="포켓 레이아웃"
                                @change="changeLayout"
                            >
                                <option value="2,2">2 × 2 포켓</option>
                                <option value="3,2">3 × 2 포켓</option>
                                <option value="3,3">3 × 3 포켓</option>
                            </select>
                            <button
                                id="renameBinder"
                                @click="$refs.editor.open(activeBinder)"
                            >
                                바인더 꾸미기
                            </button>
                        </div>
                        <div
                            class="book custom-book"
                            :style="bookStyle"
                        >
                            <div
                                v-for="(page, j) in visiblePages"
                                :key="j"
                                class="page"
                            >
                                <div class="pagetop">
                                    page
                                    {{ String(activeBinder.spread * 2 + j + 1).padStart(2, '0') }}
                                    <span class="completion">
                                        {{
                                            page.slice(0, pocketCount).filter(Boolean).length ===
                                            pocketCount
                                                ? '✦ complete!'
                                                : ''
                                        }}
                                    </span>
                                </div>
                                <div
                                    class="pockets"
                                    :style="{
                                        gridTemplateColumns: 'repeat(' + activeBinder.cols + ',1fr)'
                                    }"
                                >
                                    <button
                                        v-for="(id, i) in page.slice(0, pocketCount)"
                                        :key="i"
                                        class="pocket"
                                        :class="{
                                            empty: !cardById[id],
                                            selected: !!id && id === selectedId,
                                            over: hoverPocket === j + ',' + i
                                        }"
                                        :draggable="!!cardById[id]"
                                        :aria-label="cardById[id]?.name || '빈 포켓 ' + (i + 1)"
                                        @click="
                                            id
                                                ? (selectedId = id)
                                                : place(
                                                      { id: selectedId },
                                                      activeBinder.spread * 2 + j,
                                                      i
                                                  )
                                        "
                                        @dragstart="
                                            id &&
                                                startDrag($event, {
                                                    id,
                                                    p: activeBinder.spread * 2 + j,
                                                    i,
                                                    binderId: activeBinderId
                                                })
                                        "
                                        @dragend="endDrag"
                                        @dragover.prevent="hoverPocket = j + ',' + i"
                                        @dragleave="hoverPocket = null"
                                        @drop.prevent.stop="
                                            place(drag, activeBinder.spread * 2 + j, i);
                                            endDrag();
                                        "
                                    >
                                        <img
                                            v-if="cardById[id]"
                                            :src="cardById[id].image"
                                            :alt="cardById[id].name"
                                            draggable="false"
                                        />
                                    </button>
                                </div>
                                <div class="pagebottom">
                                    <span>
                                        {{ page.slice(0, pocketCount).filter(Boolean).length }} of
                                        {{ pocketCount }}
                                    </span>
                                    <span>✧</span>
                                </div>
                            </div>
                        </div>
                        <div class="bookfooter">
                            <button
                                id="prev"
                                :disabled="activeBinder.spread === 0"
                                aria-label="이전 페이지"
                                @click="turnPage(-1)"
                            >
                                ←
                            </button>
                            <span>{{ activeBinder.spread + 1 }} / 3 펼침</span>
                            <button
                                id="next"
                                :disabled="activeBinder.spread === 2"
                                aria-label="다음 페이지"
                                @click="turnPage(1)"
                            >
                                →
                            </button>
                        </div>
                        <p class="hint center">
                            포켓의 카드를 누르면 상세 정보를 볼 수 있어요. · 드래그로 위치를 바꿀 수
                            있어요.
                        </p>
                    </section>
                    <aside
                        id="detail"
                        class="detail"
                    >
                        <template v-if="selectedCard">
                            <div class="sectiontitle">
                                <h2>카드 들여다보기</h2>
                                <span>↗</span>
                            </div>
                            <img
                                class="preview"
                                :src="selectedCard.image"
                                :alt="selectedCard.name"
                            />
                            <span class="tag">
                                {{ selectedCard.sample ? 'REFERENCE SAMPLE' : 'MY COLLECTION' }}
                            </span>
                            <h3>{{ selectedCard.name }}</h3>
                            <p>{{ selectedCard.memo || '카드 번호와 세트를 기록해 보세요.' }}</p>
                            <div class="pricebox">
                                <small>시세 화면 예시 · 실시간 데이터 아님</small>
                                <strong>
                                    {{
                                        selectedCard.sample
                                            ? currency(selectedCard.price)
                                            : '시세 미연동'
                                    }}
                                </strong>
                                <small>예시 가격입니다. 거래처에서 직접 확인하세요.</small>
                            </div>
                            <h2>거래처에서 찾아보기</h2>
                            <p>
                                매물·판매완료 가격은 미수집 상태입니다. 세트·언어·상태를 확인하세요.
                            </p>
                            <div
                                v-for="market in marketLinks"
                                :key="market.name"
                                class="market"
                            >
                                <span>{{ market.name }}</span>
                                <a
                                    :href="market.url"
                                    target="_blank"
                                    rel="noopener"
                                >
                                    검색 ↗
                                </a>
                            </div>
                            <p v-if="selectedCard.sample">
                                TCGplayer는 거래 플랫폼이며 공식 발행사 가격이 아닙니다.
                            </p>
                            <p v-if="selectedCard.source">
                                <a
                                    :href="selectedCard.source"
                                    target="_blank"
                                    rel="noopener"
                                >
                                    이미지 출처 ↗
                                </a>
                            </p>
                            <button
                                id="rename"
                                @click="renameCard"
                            >
                                이름 수정
                            </button>
                            <button
                                id="remove"
                                @click="removeFromBinder(selectedCard.id)"
                            >
                                북에서 꺼내기
                            </button>
                            <button
                                id="deleteCard"
                                class="danger"
                                @click="deleteCard"
                            >
                                카드 삭제
                            </button>
                        </template>
                        <template v-else>
                            <h2>나의 카드</h2>
                            <p>카드를 등록하거나 서랍에서 선택해보세요.</p>
                        </template>
                    </aside>
                </div>
            </template>
            <footer>
                POCKETBOOK
                <span>작은 수집이 만드는 큰 즐거움.</span>
                <span>이 브라우저에 저장되는 로컬 데모 · 시세는 예시 데이터</span>
            </footer>
        </main>
        <BinderEditor
            ref="editor"
            @save="saveBinder"
            @notice="notify"
        />
        <CardRegistration
            ref="registration"
            @register="registerCard"
            @notice="notify"
        />
        <div
            id="toast"
            role="status"
            :style="{ opacity: toast ? 1 : 0 }"
        >
            {{ toast }}
        </div>
    </div>
</template>

<script>
import BinderEditor from '@/components/pocketbook/BinderEditor.vue'
import CardRegistration from '@/components/pocketbook/CardRegistration.vue'
import {
    STORAGE_KEY,
    newBinder,
    readCollection,
    sampleCards,
    searchQuery,
    coverStyle,
    contrastColor,
    patternBackground
} from '@/lib/pocketbook'
export default {
    name: 'PocketbookView',
    components: { BinderEditor, CardRegistration },
    data() {
        return {
            cards: [],
            binders: [],
            activeBinderId: null,
            selectedId: null,
            search: '',
            drag: null,
            drawerHover: false,
            hoverPocket: null,
            toast: '',
            toastTimer: null,
            loading: true
        }
    },
    computed: {
        activeBinder() {
            return this.binders.find(b => b.id === this.activeBinderId)
        },
        selectedCard() {
            return this.cards.find(c => c.id === this.selectedId)
        },
        filteredCards() {
            return this.cards.filter(c => c.name.includes(this.search.trim()))
        },
        cardById() {
            return Object.fromEntries(this.cards.map(c => [c.id, c]))
        },
        pocketCount() {
            return this.activeBinder ? this.activeBinder.cols * this.activeBinder.rows : 9
        },
        visiblePages() {
            return (
                this.activeBinder?.pages.slice(
                    this.activeBinder.spread * 2,
                    this.activeBinder.spread * 2 + 2
                ) || []
            )
        },
        bookStyle() {
            const t = this.activeBinder.theme
            return {
                '--binder-page': t.page,
                '--binder-page-ink': contrastColor(t.page),
                backgroundColor: t.cover,
                backgroundImage: patternBackground(t.pattern),
                backgroundSize:
                    t.pattern === 'dots' ? '12px 12px' : t.pattern === 'grid' ? '14px 14px' : 'auto'
            }
        },
        marketLinks() {
            if (!this.selectedCard) return []
            const c = this.selectedCard,
                q = encodeURIComponent(searchQuery(c)),
                links = [
                    { name: '🥕 당근', url: 'https://www.daangn.com/search/' + q + '/' },
                    { name: '⚡ 번개장터', url: 'https://m.bunjang.co.kr/search/products?q=' + q },
                    { name: '𝕏 X', url: 'https://x.com/search?q=' + q + '&f=live' }
                ]
            if (c.sample || /포켓몬|pok[eé]mon/i.test(searchQuery(c)))
                links.push({
                    name: 'TCGplayer',
                    url:
                        'https://www.tcgplayer.com/search/pokemon/product?productLineName=pokemon&q=' +
                        encodeURIComponent(c.english || c.name) +
                        '&view=grid'
                })
            return links
        }
    },
    async mounted() {
        document.title = 'Pocketbook · 나의 카드 바인더'
        const saved = readCollection()
        if (saved) {
            Object.assign(this, saved)
        } else {
            try {
                this.cards = await sampleCards()
            } catch {
                this.notify('샘플을 읽지 못했습니다. 사진을 등록해 시작하세요.')
            }
            if (!this.$el?.isConnected) return
            const binder = newBinder()
            binder.pages[0] = this.cards
                .slice(0, 9)
                .map(c => c.id)
                .concat(Array(9).fill(null))
                .slice(0, 9)
            binder.pages[1] = this.cards
                .slice(9, 15)
                .map(c => c.id)
                .concat(Array(9).fill(null))
                .slice(0, 9)
            this.binders = [binder]
            this.activeBinderId = binder.id
        }
        this.selectedId = this.cards[10]?.id || this.cards[0]?.id || null
        this.loading = false
    },
    beforeUnmount() {
        clearTimeout(this.toastTimer)
        this.endDrag()
    },
    methods: {
        coverStyle,
        currency(n) {
            return '₩' + Number(n || 0).toLocaleString('ko-KR')
        },
        notify(text) {
            this.toast = text
            clearTimeout(this.toastTimer)
            this.toastTimer = setTimeout(() => (this.toast = ''), 2800)
        },
        save() {
            try {
                const b = this.activeBinder
                localStorage.setItem(
                    STORAGE_KEY,
                    JSON.stringify({
                        version: 2,
                        cards: this.cards,
                        binders: this.binders,
                        activeBinderId: this.activeBinderId,
                        pages: b.pages,
                        cols: b.cols,
                        rows: b.rows,
                        spread: b.spread
                    })
                )
                return true
            } catch {
                this.notify('저장 공간이 부족해 변경 사항을 저장하지 못했어요.')
                return false
            }
        },
        transaction(change) {
            const snapshot = JSON.stringify({
                cards: this.cards,
                binders: this.binders,
                activeBinderId: this.activeBinderId,
                selectedId: this.selectedId
            })
            change()
            if (this.save()) return true
            Object.assign(this, JSON.parse(snapshot))
            return false
        },
        switchBinder(id) {
            this.endDrag()
            this.transaction(() => (this.activeBinderId = id))
        },
        saveBinder(value) {
            const success = this.transaction(() => {
                if (value.id) {
                    const b = this.binders.find(b => b.id === value.id)
                    b.name = value.name
                    b.theme = value.theme
                } else {
                    const b = newBinder(value.name, value.layout, value.theme)
                    this.binders.push(b)
                    this.activeBinderId = b.id
                }
            })
            if (success) {
                this.$refs.editor.close()
                this.notify('바인더를 저장했어요.')
            }
        },
        registerCard(card) {
            if (!card.name.trim()) return
            if (
                this.transaction(() => {
                    this.cards.push(card)
                    this.selectedId = card.id
                })
            ) {
                this.$refs.registration.finish()
                this.notify('새 카드를 등록했어요.')
            }
        },
        renameCard() {
            const name = prompt('카드 이름', this.selectedCard.name)
            if (name?.trim())
                this.transaction(() => (this.selectedCard.name = name.trim().slice(0, 100)))
        },
        deleteCard() {
            const card = this.selectedCard
            if (
                !card ||
                !confirm('“' + card.name + '” 카드를 삭제할까요?\n모든 바인더에서도 제거됩니다.')
            )
                return
            if (
                this.transaction(() => {
                    this.cards = this.cards.filter(c => c.id !== card.id)
                    this.binders.forEach(
                        b => (b.pages = b.pages.map(a => a.map(id => (id === card.id ? null : id))))
                    )
                    this.selectedId = this.cards[0]?.id || null
                })
            ) {
                this.endDrag()
                this.notify('카드를 삭제했어요.')
            }
        },
        place(data, p, i) {
            if (!data || !this.cardById[data.id]) {
                this.notify('서랍에서 카드를 먼저 선택하세요.')
                return
            }
            const b = this.activeBinder
            if (data.p !== undefined) {
                if (data.binderId !== b.id || b.pages[data.p]?.[data.i] !== data.id) return
            } else if (b.pages.flat().includes(data.id)) {
                this.notify('이미 북에 있는 카드입니다. 북에서 끌어 이동하세요.')
                return
            } else if (b.pages[p][i]) {
                this.notify('빈 포켓에 넣어주세요.')
                return
            }
            if (
                this.transaction(() => {
                    if (data.p !== undefined) b.pages[data.p][data.i] = b.pages[p][i]
                    b.pages[p][i] = data.id
                    this.selectedId = data.id
                })
            )
                this.notify('포켓에 정리했어요.')
        },
        removeFromBinder(id, binderId = this.activeBinderId, slot) {
            const b = this.binders.find(b => b.id === binderId)
            if (!b) return
            if (
                this.transaction(() => {
                    if (slot) {
                        if (b.pages[slot.p]?.[slot.i] === id) b.pages[slot.p][slot.i] = null
                    } else b.pages = b.pages.map(a => a.map(v => (v === id ? null : v)))
                })
            )
                this.notify('카드를 서랍으로 꺼냈어요.')
        },
        turnPage(n) {
            this.transaction(() => (this.activeBinder.spread += n))
        },
        changeLayout(e) {
            const [c, r] = e.target.value.split(',').map(Number),
                b = this.activeBinder
            if (
                b.pages.some(a => a.slice(c * r).some(Boolean)) &&
                !confirm('새 레이아웃 밖의 카드는 서랍으로 돌아갑니다. 변경할까요?')
            ) {
                e.target.value = b.cols + ',' + b.rows
                return
            }
            this.transaction(() => {
                b.cols = c
                b.rows = r
                b.pages = b.pages.map(a => a.map((id, i) => (i < c * r ? id : null)))
            })
        },
        startDrag(e, data) {
            this.drag = data
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', data.id)
        },
        endDrag() {
            this.drag = null
            this.drawerHover = false
            this.hoverPocket = null
        },
        drawerOver(e) {
            if (this.drag?.p === undefined) return
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            this.drawerHover = true
        },
        drawerLeave(e) {
            if (!e.currentTarget.contains(e.relatedTarget)) this.drawerHover = false
        },
        drawerDrop() {
            if (this.drag?.p !== undefined) {
                const d = this.drag
                this.removeFromBinder(d.id, d.binderId, { p: d.p, i: d.i })
            }
            this.endDrag()
        }
    }
}
</script>
<style scoped src="@/assets/pocketbook/style.css"></style>
<style scoped src="@/assets/pocketbook/binders.css"></style>
<style scoped src="@/assets/pocketbook/binder-customize.css"></style>
<style scoped>
.pocketbook {
    --ink: #293d36;
    --muted: #89928a;
    --paper: #faf9f5;
    --green: #315b47;
    --line: #e5e6dd;
    min-height: 100vh;
    background: var(--paper);
    color: var(--ink);
    font: 14px 'DM Sans', 'Noto Sans KR', sans-serif;
}
.drawer-drop-cue {
    display: block;
}
header a.logo {
    text-decoration: none;
}
.toolbar select {
    flex-shrink: 0;
}
</style>
