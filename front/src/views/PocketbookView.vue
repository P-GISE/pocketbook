<template>
    <div class="pocketbook" :data-pocketbook-template="pocketbookTemplate">
        <Teleport to="body">
                <span v-if="activeBinderLabel" class="binder-name-preview" :style="{ left: activeBinderLabel.left + 'px', top: activeBinderLabel.top + 'px' }" aria-hidden="true">{{ activeBinderLabel.name }}</span>
        </Teleport>
        <main>
            <p v-if="storageError" role="alert">{{ storageError }}</p>
            <p
                v-if="loading"
                role="status"
            >
                카드 서랍을 준비하는 중…
            </p>
            <section class="champion-road" aria-labelledby="champion-road-title">
                <div class="champion-road-hero">
                    <div class="champion-road-intro">
                        <span class="champion-road-kicker">{{ themePresentation.kicker }}</span>
                        <div class="champion-road-heading">
                            <h1 id="champion-road-title">{{ themePresentation.title }}</h1>
                            <p>{{ themePresentation.subtitle }}</p>
                        </div>
                        <div class="champion-road-cta-row">
                            <BinderShare :binder="activeBinder" :adapter="collectionAdapter" :disabled="Boolean(storageError)" />
                            <router-link class="community-conversations-link" to="/conversations">카드 대화</router-link>
                            <button id="upload" type="button" class="champion-road-cta" :disabled="registrationPending || Boolean(storageError)" @click="$refs.registration.open()">{{ themePresentation.action }} <span aria-hidden="true">↗</span></button>
                            <button id="addBinder" type="button" class="champion-road-cta" :disabled="Boolean(storageError)" @click="$refs.editor.open()"><span aria-hidden="true">＋</span> 새 바인더</button>
                            <button type="button" class="champion-road-cta" :disabled="loading || Boolean(storageError)" @click="$refs.tracker.open()">수집 관리 <span aria-hidden="true">↗</span></button>
                        </div>
                    </div>
                    <section class="champion-binders" :style="{'--binder-shelf-count':Math.max(1,Math.min(8,binders.length))}" aria-labelledby="champion-binders-title">
                        <div class="binder-shelf-heading">
                            <h2 id="champion-binders-title" class="champion-road-kicker">MY BINDERS <span>{{ binders.length }}개</span></h2>
                            <nav v-if="binders.length >= 8" class="binder-shelf-pagination" aria-label="바인더 목록 페이지">
                                <button type="button" aria-label="바인더 이전 목록" :disabled="binderPage === 1" @click="changeBinderPage(-1)">‹</button>
                                <span role="status">{{ binderPage }} / {{ binderPageCount }}</span>
                                <button type="button" aria-label="바인더 다음 목록" :disabled="binderPage === binderPageCount" @click="changeBinderPage(1)">›</button>
                            </nav>
                        </div>
                        <div ref="binderTabs" class="champion-binders-scroll" @scroll="hoveredBinder = focusedBinder = null">
                            <div id="binderTabs" :key="binderPage" class="binder-page-content" role="group" aria-label="바인더 선택">
                                <button v-for="b in visibleBinders" :key="b.id" type="button"
                                    class="mini-binder" :data-binder-id="b.id" :data-closure="b.theme.closure" :data-shape="b.theme.shape"
                                    :style="{'--binder-cover':b.theme.cover}" :aria-label="b.name" :aria-pressed="b.id === activeBinderId"
                                    @mouseenter="hoveredBinder = binderLabel($event, b)" @mouseleave="hoveredBinder = null"
                                    @focus="focusedBinder = binderLabel($event, b)" @blur="focusedBinder = null"
                                    @keydown.esc="hoveredBinder = focusedBinder = null" @click="openBinderReader(b.id)">
                                    <BinderCover :binder="b" miniature :style="coverStyle(b.theme)" />
                                </button>
                            </div>
                        </div>
                    </section>
                    <div class="champion-road-artwork">
                        <span class="champion-road-count" :class="{'is-long-count':activeBinderCardCount>=10000}" :aria-label="'현재 바인더 카드 '+activeBinderCardCount+'장'"><strong>{{ activeBinderCardCount }}</strong><small>COLLECTED</small></span>
                        <div class="champion-art" aria-hidden="true">
                            <template v-if="pocketbookTemplate === 'pokemon'">
                            <img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png" alt="" />
                            <img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/133.png" alt="" />
                            <img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/6.png" alt="" />
                            </template>
                            <ThemeArtwork v-else :theme="pocketbookTemplate" class="hero-theme-art" />
                        </div>
                    </div>
                    <span class="hero-orbit hero-orbit-one" aria-hidden="true">✦</span>
                    <span class="hero-orbit hero-orbit-two" aria-hidden="true">✧</span>
                </div>
            </section>
            <template v-if="activeBinder">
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
                            <div>
                                <span class="collection-kicker">{{ themePresentation.collectionKicker }}</span>
                                <h2><span class="trainer-mark" aria-hidden="true"></span>{{ themePresentation.drawerTitle }}</h2>
                            </div>
                            <button id="count" type="button" class="drawer-scope-toggle" :aria-pressed="drawerScope === 'all'" :aria-label="drawerScope === 'all' ? '현재 바인더 카드만 보기' : '전체 등록 카드 보기'" @click="drawerScope = drawerScope === 'all' ? 'binder' : 'all'">
                                <span>{{ drawerCards.length }}장</span><span>{{ drawerScope === 'all' ? '바인더별' : '전체 보기' }}</span>
                            </button>
                        </div>
                        <p class="drawer-scope-caption">{{ drawerScope === 'all' ? '전체 등록 카드' : (activeBinder?.name || '선택한 바인더') + '의 카드' }}</p>
                        <div class="drawer-search">
                        <input
                            id="search"
                            v-model="search"
                            placeholder="⌕  카드 이름 검색"
                            aria-label="카드 이름 검색"
                        />
                        <details class="drawer-help">
                        <summary aria-label="카드 서랍 사용 방법">?</summary>
                        <p class="hint">
                            카드를 북으로 끌어 넣어보세요.
                            <br />
                            북에서 이 서랍으로 끌어오면 꺼낼 수 있어요.
                            <br />
                            or 터치하고 카드 선택 → 빈 포켓 선택
                        </p>
                        </details>
                        </div>
                        <div id="library" ref="drawerLibrary" :style="{ '--drawer-rows': drawerPageSize / 2 }">
                            <button
                                v-for="c in drawerPageCards"
                                :key="c.id"
                                class="librarycard"
                                :aria-pressed="selectedId === c.id"
                                :title="c.name + ' · ' + drawerPlacementLabel(c.id)"
                                :class="{ active: selectedId === c.id, registered: placedCardIds.has(c.id), dragging: drag?.id === c.id }"
                                draggable="true"
                                @click="selectedId = c.id"
                                @dblclick="placeFromDrawer(c.id)"
                                @dragstart="startDrag($event, { id: c.id })"
                                @dragend="endDrag"
                            >
                                <span class="drawer-artwork"><img
                                    :src="c.image"
                                    :alt="c.name"
                                    draggable="false"
                                />
                                <span class="drawer-card-sheen" aria-hidden="true"></span></span>
                                <strong :title="c.name">{{ c.name }}</strong>
                                <span v-if="drawerPlacementNames.has(c.id)" class="drawer-card-status" :aria-label="drawerPlacementLabel(c.id)">
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18H5zM9 3v18M12 7h4M12 11h4" /></svg>
                                </span>
                                <span v-if="drawerPlacementNames.has(c.id)" class="drawer-status-label">{{ drawerPlacementLabel(c.id) }}</span>
                            </button>
                        </div>
                        <nav class="drawer-pagination" aria-label="카드 서랍 페이지">
                            <button type="button" :disabled="drawerPage === 1" @click="drawerPage--">‹ 이전</button>
                            <span role="status">{{ String(drawerPage).padStart(2, '0') }} / {{ String(drawerPageCount).padStart(2, '0') }}</span>
                            <button type="button" :disabled="drawerPage === drawerPageCount" @click="drawerPage++">다음 ›</button>
                        </nav>
                        <p
                            v-if="!filteredCards.length"
                            class="hint"
                        >
                            {{
                                cards.length
                                    ? (search.trim() ? '검색 결과가 없습니다.' : '서랍에 카드가 없습니다.')
                                    : '사진을 등록해 컬렉션을 시작하세요.'
                            }}
                        </p>
                    </aside>
                    <section class="binderarea" :class="{ 'placing-card': drag || selectedId && drawerCards.some(card => card.id === selectedId) && !placedCardIds.has(selectedId) }">
                        <div class="toolbar">
                            <div class="toolbar-title">
                                <span class="collection-kicker">{{ themePresentation.collectionKicker }}</span>
                                <b>{{ activeBinder.name }}</b>
                                <span>나만의 아카이브 · 바인더별 자동 저장</span>
                            </div>
                            <div class="toolbar-actions" role="group" aria-label="바인더 도구">
                                <button v-if="selectedPocket || drawerCards.some(c => c.id === selectedId)" type="button" class="toolbar-button card-move" :disabled="Boolean(storageError)" @click="moveSelectedCard">
                                    <span>{{ selectedPocket ? '서랍으로' : '포켓에 넣기' }}</span>
                                </button>
                                <label class="layout-control" for="layout">
                                    <span>포켓</span>
                                    <select
                                        id="layout"
                                        :value="activeBinder.cols + ',' + activeBinder.rows"
                                        aria-label="포켓 레이아웃"
                                        @change="changeLayout"
                                    >
                                        <option value="2,2">2 × 2</option>
                                        <option value="3,2">3 × 2</option>
                                        <option value="3,3">3 × 3</option>
                                    </select>
                                </label>
                                <button
                                    id="renameBinder"
                                    class="toolbar-button"
                                    @click="$refs.editor.open(activeBinder)"
                                >
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l11-11-4-4L4 16v4Zm10-14 4 4" /></svg>
                                    <span>바인더 수정</span>
                                </button>
                                <button type="button" class="toolbar-button bookmark-manage" :disabled="Boolean(storageError)" @click="openBookmark()">
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4V4.5Z" /></svg>
                                    <span>페이지 북마크</span>
                                </button>
                            </div>
                        </div>
                        <div class="book-stage" role="region" aria-label="바인더 페이지 · 좁은 화면에서는 좌우로 이동할 수 있습니다" tabindex="0" :class="{'has-bookmarks':activeBinder.bookmarks.length}" :style="{'--book-depth':Math.min(42,5+activeBinder.pages.length*.65)+'px'}">
                        <JourneyBackdrop :collection-template="pocketbookTemplate" :card-count="activeBinderCardCount" :closed="bookPosition === -1 || bookPosition === spreadCount" />
                        <ThemeArtwork v-if="pocketbookTemplate !== 'pokemon'" :theme="pocketbookTemplate" variant="backdrop" />
                        <CollectionSprite v-if="pocketbookTemplate === 'pokemon'" class="stage-companion" />
                        <button type="button" class="book-side-arrow book-side-prev" :disabled="bookPosition === -1 || !!pageTurn" aria-label="이전 페이지" @click="turnPage(-1)">‹</button>
                        <button type="button" class="book-side-arrow book-side-next" :disabled="bookPosition === spreadCount || !!pageTurn" aria-label="다음 페이지" @click="turnPage(1)">›</button>
                        <div
                            class="book custom-book"
                            :class="{ 'is-turning': !!pageTurn, 'closed-front': bookPosition === -1 && !pageTurn, 'closed-back': bookPosition === spreadCount && !pageTurn }"
                            :style="bookStyle"
                            :data-shape="activeBinder.theme.shape"
                            :data-closure="activeBinder.theme.closure"
                            :aria-busy="!!pageTurn"
                        >
                            <div class="book-board" aria-hidden="true"></div>
                            <div v-if="showPaperStacks" class="paper-stack paper-stack-left" aria-hidden="true"></div>
                            <div v-if="showPaperStacks" class="paper-stack paper-stack-right" aria-hidden="true"></div>
                            <div v-if="bookPosition >= 0 && bookPosition < spreadCount || pageTurn" class="binder-rings" aria-hidden="true"><i></i><i></i><i></i></div>
                            <div
                                v-for="(page, j) in visiblePages"
                                :key="j"
                                class="page"
                                :class="{ 'cover-page': visibleSheets[j].kind === 'cover', 'blank-page': visibleSheets[j].kind === 'blank', 'page-left':j===0, 'page-right':j===1, 'bookmark-target':visibleSheets[j].kind==='page' && bookmarkTargetPage===displayPageNumbers[j] }"
                                :style="visibleSheets[j].kind === 'cover' ? coverStyle(activeBinder.theme) : null"
                                :data-page-number="visibleSheets[j].kind==='page' ? displayPageNumbers[j] : null"
                                :aria-current="visibleSheets[j].kind==='page' && bookmarkTargetPage===displayPageNumbers[j] ? 'page' : null"
                                :tabindex="visibleSheets[j].kind==='page' ? -1 : null"
                            >
                                <BinderCover v-if="visibleSheets[j].kind === 'cover'" :binder="activeBinder"
                                    :back="visibleSheets[j].back" interactive :disabled="!!pageTurn"
                                    @click="turnPage(bookPosition === -1 ? 1 : -1)" />
                                <div v-if="visibleSheets[j].kind === 'page'" class="pagetop">
                                    page
                                    {{ String(displayPageNumbers[j]).padStart(2, '0') }}
                                    <button type="button" class="page-bookmark-add" :disabled="Boolean(storageError) || !!pageTurn" :aria-label="displayPageNumbers[j]+'쪽 북마크 편집'" @click="openBookmark(displayPageNumbers[j])">북마크 +</button>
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
                                    v-if="visibleSheets[j].kind === 'page'"
                                    :style="{
                                        gridTemplateColumns: 'repeat(' + activeBinder.cols + ',1fr)'
                                    }"
                                >
                                    <button
                                        v-for="(id, i) in page.slice(0, pocketCount)"
                                        :key="i + ':' + (id ?? 'empty')"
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
                                        @dblclick="id && removeFromVisiblePocket(id, activeBinder.spread * 2 + j, i)"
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
                                <div v-if="visibleSheets[j].kind === 'page'" class="pagebottom">
                                    <span>
                                        {{ page.slice(0, pocketCount).filter(Boolean).length }} of
                                        {{ pocketCount }}
                                    </span>
                                    <span>✧</span>
                                </div>
                            </div>
                            <div v-if="pageTurn" class="turn-leaf" :class="[pageTurn.direction > 0 ? 'turn-forward' : 'turn-backward',{'turn-preparing':!pageTurn.started}]" aria-hidden="true" @animationend.self="finishPageTurn">
                                <div v-for="(face,k) in turnFaces" :key="k" class="turn-face page" :class="{ 'turn-face-back': k===1, 'cover-page': face.kind==='cover', 'blank-page':face.kind==='blank' }" :style="face.kind==='cover'?coverStyle(activeBinder.theme):null">
                                    <BinderCover v-if="face.kind === 'cover'" :binder="activeBinder" :back="face.back" />
                                    <div v-if="face.kind==='page'" class="pagetop">page {{ String(face.number).padStart(2,'0') }}</div>
                                    <div v-if="face.kind==='page'" class="pockets" :style="{gridTemplateColumns:'repeat('+activeBinder.cols+',1fr)'}">
                                        <div v-for="(id,i) in face.cards.slice(0,pocketCount)" :key="i" class="pocket" :class="{empty:!cardById[id]}"><img v-if="cardById[id]" :src="cardById[id].image" alt="" /></div>
                                    </div>
                                    <div v-if="face.kind==='page'" class="pagebottom"><span>{{ face.cards.slice(0,pocketCount).filter(Boolean).length }} of {{ pocketCount }}</span><span>✧</span></div>
                                </div>
                            </div>
                            <nav v-if="activeBinder.bookmarks.length" class="bookmark-tabs" aria-label="바인더 페이지 북마크">
                                <button v-for="mark in activeBinder.bookmarks" :key="mark.page" type="button" class="bookmark-tab" :style="bookmarkStyle(mark.color)" :aria-label="mark.page+'쪽 북마크 '+mark.label+'로 이동'" :aria-current="bookmarkTargetPage===mark.page && bookPosition===Math.floor((mark.page-1)/2) ? 'page' : null" :title="mark.page+'쪽 · '+mark.label" :disabled="Boolean(storageError)" @click="goToBookmark(mark.page)"><b>{{ mark.page }}쪽</b><span>{{ mark.label }}</span></button>
                            </nav>
                        </div>
                        </div>
                        <p class="book-scroll-hint">바인더를 좌우로 움직이면 양쪽 페이지를 볼 수 있어요.</p>
                    </section>
                    <aside class="collection-sidebar" :aria-label="'카드 정보와 '+themePresentation.stageLabel">
                        <CardDetailPanel :selected-card="selectedCard" @open-detail="openImageZoom" />
                        <GymBadgePanel :collection-template="pocketbookTemplate" :gyms="gymRoad" :card-count="activeBinderCardCount"
                            :next-gym="nextGym" :unlocked-gym-count="unlockedGymCount" />
                    </aside>
                </div>
            </template>
            <footer>
                POCKETBOOK
                <span>작은 수집이 만드는 큰 즐거움.</span>
                <span>좋아하는 카드를 한 장씩 모아보세요.</span>
            </footer>
        </main>
        <BinderEditor
            ref="editor"
            @save="saveBinder"
            @notice="notify"
        />
        <CardReferenceEditor ref="referenceEditor" @save="applyCorrection" @notice="notify" />
        <CollectionTracker ref="tracker" :cards="cards" :wishlist="wishlist" :tracked-sets="trackedSets"
            :disabled="Boolean(storageError)" @update:wishlist="updateWishlist" @update:tracked-sets="updateTrackedSets" />
        <CardRegistration
            ref="registration"
            @register="registerCard"
            @notice="notify"
        />
        <dialog ref="imageZoom" class="image-zoom" aria-labelledby="zoom-title" @click="onZoomBackdrop" @close="onImageZoomClose">
            <div class="zoom-heading">
                <div><span class="trainer-kicker">{{ themePresentation.collectionKicker }}</span><h2 id="zoom-title"><span class="trainer-mark" aria-hidden="true"></span> 나의 소중한 카드</h2><p>한 장 한 장 모아온 나만의 컬렉션</p></div>
                <button type="button" aria-label="카드 상세보기 닫기" @click="$refs.imageZoom.close()">✕</button>
            </div>
            <div v-if="zoomOpen && selectedCard" class="card-detail-grid">
                <div class="card-detail-photo"><CardShowcase :key="selectedCard.id" :image="selectedCard.image" :name="selectedCard.name" /></div>
                <div class="card-detail-info" tabindex="0" role="region" aria-label="카드 기록과 마켓 정보">
                    <div class="gallery-info-heading"><div><span class="trainer-kicker">COLLECTION FILE</span><h3>{{ selectedCard.name }}</h3><div class="gallery-binder-location"><span class="gallery-binder-label">배치 바인더</span><ul class="gallery-binder-tabs" aria-label="카드가 배치된 바인더"><li v-for="binder in selectedPlacementBinders" :key="binder.id" class="gallery-binder-tab" :style="{ '--placement-cover': /^#[0-9a-f]{6}$/i.test(binder.theme?.cover || '') ? binder.theme.cover : '#bc8f94' }">{{ binder.name }}</li><li v-if="!drawerPlacementNames.get(selectedCard.id)?.length" class="gallery-binder-tab is-unplaced">미배치</li></ul></div></div><button v-if="!detailDraft" type="button" class="trainer-button secondary" :disabled="Boolean(storageError)" @click="startDetailEdit">정보 수정</button></div>
                    <form v-if="detailDraft" class="detail-edit" @submit.prevent="saveDetailEdit">
                        <CardInfoFields :form="detailDraft" id-prefix="detail-" />
                        <div class="detail-edit-actions">
                            <button type="button" class="trainer-button secondary" @click="detailDraft = null">취소</button>
                            <button type="submit" class="primary trainer-button">저장</button>
                        </div>
                    </form>
                    <template v-else>
                        <dl class="detail-fields detail-summary">
                            <div><dt>인물·그룹·캐릭터</dt><dd :class="{ unfilled: !selectedCard.person }">{{ selectedCard.person || '등록 정보 없음' }}</dd></div>
                            <div><dt>{{ selectedCard.cardType === 'pokemon' ? '확장팩' : '앨범·세트' }}</dt><dd :class="{ unfilled: !selectedCard.clue }">{{ selectedCard.clue || '등록 정보 없음' }}</dd></div>
                            <div><dt>메모</dt><dd :class="{ unfilled: !selectedCard.memo }">{{ selectedCard.memo || '등록 정보 없음' }}</dd></div>
                        </dl>

                    </template>
                <section v-if="selectedCard.cardType === 'photo'" class="gallery-research" aria-labelledby="gallery-research-title">
                    <div class="market-heading"><span class="trainer-kicker">CARD DISCOVERY</span><h3 id="gallery-research-title">검색한 카드 정보</h3></div>
                    <template v-if="selectedCard.photocardResearch?.sources.length">
                        <p class="hint">등록할 때 찾은 카드 후보입니다.</p>
                        <div class="saved-research-images">
                            <a v-for="candidate in selectedCard.photocardResearch.images" :key="candidate.url" :href="candidate.sourceUrl" target="_blank" rel="noopener noreferrer">
                                <img :src="candidate.url" :alt="candidate.title" loading="lazy" referrerpolicy="no-referrer" />
                                <span>{{ candidate.title }}</span>
                            </a>
                        </div>
                        <details class="saved-research-sources"><summary>출처 링크 {{ selectedCard.photocardResearch.sources.length }}개</summary><ul><li v-for="source in selectedCard.photocardResearch.sources" :key="source.url"><a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title }} ↗</a></li></ul></details>
                    </template>
                    <p v-else class="hint">등록 당시 저장된 검색 결과가 없어요.</p>
                </section>
                <section class="gallery-market" v-if="selectedCard?.cardType !== 'photo'" aria-labelledby="gallery-market-title">
                    <div class="market-heading"><span class="trainer-kicker">CARD MARKET</span><h3 id="gallery-market-title">카드 마켓</h3></div>
                <section v-if="auctionSales.length" class="pricebox auction-sales" aria-labelledby="auction-sales-title">
                    <h3 id="auction-sales-title" class="price-heading">확인된 경매 거래</h3>
                    <p>과거 낙찰 기록 · 구매자 수수료 포함</p>
                    <ul>
                        <li v-for="sale in auctionSales" :key="sale.url">
                            <b>{{ sale.grade }}</b> · {{ formatOffer(sale) }}
                            <small>{{ sale.printing }}</small>
                            <small>{{ sale.date }} · {{ sale.venue }}</small>
                            <a :href="sale.url" target="_blank" rel="noopener noreferrer">경매 원문 보기 ↗</a>
                        </li>
                    </ul>
                    <small v-if="auctionSales.some(sale => sale.fromCardTrack)">출처 <a :href="auctionRegister" target="_blank" rel="noopener noreferrer">CardTrack</a> ·
                        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></small>
                </section>
                <div v-if="selectedCatalogId" class="pricebox market-offers">
                    <div class="price-heading">구매 가능 최저가</div>
                    <div class="market-settings"><label class="price-selector">배송 국가 코드
                        <input v-model.trim="offerCountry" maxlength="2" placeholder="KR, JP, US" @change="loadOffers">
                    </label>
                    <label class="price-selector">등급
                        <select v-model="offerGrade" @change="loadOffers">
                            <option v-for="[value,label] in offerGrades" :key="value" :value="value">{{ label }}</option>
                        </select>
                    </label>
                    </div>
                    <p role="status" v-if="offerBusy">매물을 확인하고 있어요.</p>
                    <p role="status" v-else-if="!offers.totals.length && !offers.shippingUnknown.length">{{ offerMessage }}</p>
                    <template v-for="offer in offers.totals" :key="offer.currency">
                        <strong>{{ formatOffer(offer) }} · 배송비 포함</strong>
                        <small v-if="offer.previousDay">{{ formatPriceChange(offer) }}</small>
                        <a class="purchase-link" :href="offer.url" target="_blank" rel="noopener noreferrer">{{ offer.seller }}에서 구매하기 ↗</a>
                    </template>
                    <template v-for="offer in offers.shippingUnknown" :key="'unknown-'+offer.currency">
                        <small>{{ formatOffer(offer) }} · 카드값만 · 배송비 미확인</small>
                        <a :href="offer.url" target="_blank" rel="noopener noreferrer">{{ offer.seller }} 매물 확인 ↗</a>
                    </template>
                    <small v-if="offers.totals.length>1">통화별 최저가 · 세금·추가비용은 판매처에서 확인</small>
                    <small v-else-if="offers.totals.length">세금·추가비용은 판매처에서 확인</small>
                    <template v-for="product in offers.productLinks" :key="product.url">
                        <a class="purchase-link" :href="product.url" target="_blank" rel="noopener noreferrer">{{ product.seller }}에서 상품 보기 ↗</a>
                        <small>구매가와 배송 가능 여부는 상품 페이지에서 확인해주세요.</small>
                    </template>
                </div>
                <section v-if="offers.cashReferences?.length" class="pricebox" aria-label="검수 전 현금 매입 기준가">
                    <h3 class="price-heading">검수 전 현금 매입 기준가</h3>
                    <div v-for="quote in offers.cashReferences" :key="quote.source + quote.url">
                        <strong>{{ formatOffer(quote) }}</strong>
                        <small>{{ quote.conditionNote }}</small>
                        <small>{{ formatPriceTime(quote.observedAt) }} 확인 · 일일 갱신</small>
                        <a class="purchase-link" :href="quote.url" target="_blank" rel="noopener noreferrer">{{ quote.seller }} 매입 조건 보기 ↗</a>
                    </div>
                </section>
                <section v-if="offers.referenceQuotes?.length" class="pricebox" aria-label="Cardmarket 시장 참고가">
                    <h3 class="price-heading">Cardmarket 시장 참고가</h3>
                    <p>거래 언어 혼합 · 배송비·등급 미포함</p>
                    <ul>
                        <li v-for="quote in offers.referenceQuotes" :key="quote.productId + quote.finish">
                            <strong>{{ quote.finish }} · {{ formatOffer(quote) }}</strong>
                            <small>{{ formatPriceTime(quote.observedAt) }} 가격 기준</small>
                            <a :href="quote.url" target="_blank" rel="noopener noreferrer">Cardmarket 상품 확인 ↗</a>
                        </li>
                    </ul>
                    <small>상품별 시장 참고가이며 구매 가능한 매물 가격은 판매처에서 확인해주세요.</small>
                </section>
                <p v-if="offerGrade==='raw' && marketReferenceStatus" class="hint price-info" role="status" :aria-busy="marketReferenceBusy">{{ marketReferenceStatus }}</p>
                <section v-if="offerGrade==='raw' && offers.apiReferenceQuotes?.length" class="pricebox" aria-label="외부 API 시장 참고가">
                    <h3 class="price-heading">외부 API 시장 참고가</h3>
                    <p>미등급 카드 참고가 · 배송비 미포함</p>
                    <ul>
                        <li v-for="quote in offers.apiReferenceQuotes" :key="[quote.provider,quote.sourceProductId,quote.finish,quote.field,quote.currency].join(':')">
                            <strong>{{ quote.provider }} · {{ quote.finish }} · {{ formatOffer(quote) }}</strong>
                            <small>{{ formatPriceTime(quote.observedAt) }} 가격 기준</small>
                            <small>{{ quote.languageNote }}</small>
                            <a :href="quote.url" target="_blank" rel="noopener noreferrer">{{ quote.provider }} 상품 확인 ↗</a>
                        </li>
                    </ul>
                    <small>구매 가능한 매물 가격, 등급 10 가격 또는 완료 거래 가격이 아닙니다.</small>
                    <a href="https://pokewallet.io" target="_blank" rel="noopener noreferrer">Data by PokéWallet</a>
                </section>
                <div v-if="offers.buyback" class="pricebox">
                    <div class="price-heading">판매가 · 매입처 공시 가격</div>
                    <strong>{{ formatOffer(offers.buyback) }}</strong>
                    <small v-if="offers.buyback.previousDay">{{ formatPriceChange(offers.buyback) }}</small>
                    <a class="purchase-link" :href="offers.buyback.url" target="_blank" rel="noopener noreferrer">{{ offers.buyback.seller }} 매입 조건 보기 ↗</a>
                    <small>매입처 기준이며 카드 상태에 따라 감액될 수 있어요.</small>
                </div>
                <div v-else-if="offers.buybackLink" class="pricebox">
                    <div class="price-heading">판매가</div>
                    <a class="purchase-link" :href="offers.buybackLink.url" target="_blank" rel="noopener noreferrer">{{ offers.buybackLink.seller }}에서 현금 매입가 확인 ↗</a>
                </div>
                <div class="market-quotes"><div class="pricebox">
                    <div class="price-heading"><span>해외 시세</span><span>{{ providerLabel(currentQuote?.provider) }}</span></div>
                    <strong :class="{ 'market-empty': !currentQuote }">{{ currentQuote ? formatQuote(currentQuote) : priceBusy ? '가격 조회 중…' : '가격 정보 없음' }}</strong>
                    <template v-if="currentQuote">
                        <div class="quote-controls">
                            <label v-if="quoteProviders.length>1" class="price-selector provider-selector">거래처<select :value="currentQuote.provider" aria-label="시세 거래처" @change="selectQuote('provider',$event.target.value)"><option v-for="provider in quoteProviders" :key="provider" :value="provider">{{ providerLabel(provider) }}</option></select></label>
                            <label class="price-selector">카드 버전<select :value="currentQuote.variant" aria-label="카드 버전" @change="selectQuote('variant',$event.target.value)"><option v-for="variant in quoteVariants" :key="variant" :value="variant">{{ variantLabel(variant) }}</option></select></label>
                            <label class="price-selector">가격 기준<select :value="currentQuote.type" aria-label="가격 기준" @change="selectQuote('type',$event.target.value)"><option v-for="type in quoteTypes" :key="type" :value="type">{{ priceTypeLabel(type) }}</option></select></label>
                        </div>
                        <a v-if="currentQuote.purchaseUrl" class="purchase-link" :href="currentQuote.purchaseUrl" target="_blank" rel="noopener noreferrer">해외에서 구매하기 ↗</a>
                        <small class="price-note">해외 시장 참고가 · 같은 언어·상태의 카드 가격을 보장하지 않으며, 원화·일본 내수 시세가 아닙니다. 인쇄판·언어·상태·판매가·배송비는 구매처에서 확인해주세요.</small>
                    </template>
                    <p v-if="!currentQuote || priceStale || priceCached" class="price-status" role="status">{{ priceMessage }}</p>
                    <small v-if="currentQuote?.observedAt" class="price-updated" :title="formatPriceTime(currentQuote.observedAt)">{{ compactPriceTime(currentQuote.observedAt) }} 가격 기준</small>
                    <small v-if="priceCheckedAt" class="price-updated" :title="formatPriceTime(priceCheckedAt)">최근 확인 {{ compactPriceTime(priceCheckedAt) }} · {{ priceStatus==='unsupported_source' ? '자동 갱신 안 함' : '1분 자동 갱신' }}</small>
                </div>
                <div class="pricebox">
                    <div class="price-heading">국내 시세</div>
                    <p class="price-status">아직 제공되는 시세 정보가 없어요.</p>
                </div></div>
                </section>
                <div class="gallery-danger"><button type="button" :disabled="Boolean(storageError)" @click="deleteCard">카드 삭제</button><span>모든 바인더에서도 제거됩니다.</span></div>
                </div>
            </div>
        </dialog>
        <dialog ref="bookmarkDialog" class="bookmark-dialog" aria-labelledby="bookmark-title" aria-describedby="bookmark-description">
            <form @submit.prevent="saveBookmark">
                <div class="bookmark-dialog-heading">
                    <div>
                        <span class="eyebrow">BINDER INDEX</span>
                        <h2 id="bookmark-title">페이지 북마크</h2>
                    </div>
                    <button type="button" class="dialog-close" aria-label="북마크 편집 닫기" @click="$refs.bookmarkDialog.close()">✕</button>
                </div>
                <div class="bookmark-dialog-body">
                    <p id="bookmark-description" class="hint">페이지에 이름을 붙여 원하는 컬렉션을 빠르게 다시 열 수 있어요.</p>
                    <div class="bookmark-live-preview" :style="bookmarkStyle(bookmarkForm.color)" aria-label="북마크 미리보기"><span class="trainer-kicker">LIVE PREVIEW</span><strong>{{ bookmarkForm.label.trim() || bookmarkForm.page + '쪽 컬렉션' }}</strong><span>{{ bookmarkForm.page }}쪽 · {{ bookmarkColors.find(color => color.key === bookmarkForm.color)?.label }}</span></div>
                    <div class="bookmark-fields">
                        <label><span>페이지</span><select :value="bookmarkForm.page" @change="openBookmark(Number($event.target.value))"><option v-for="page in activeBinder?.pages.length || 0" :key="page" :value="page">{{ page }}쪽</option></select></label>
                        <label><span>북마크 이름</span><input ref="bookmarkLabel" v-model="bookmarkForm.label" maxlength="32" :placeholder="bookmarkForm.page+'쪽 컬렉션'" /></label>
                    </div>
                    <fieldset class="bookmark-color-fieldset">
                        <legend>북마크 색상</legend>
                        <label v-for="color in bookmarkColors" :key="color.key" :title="color.label">
                            <input v-model="bookmarkForm.color" type="radio" name="bookmark-color" :value="color.key" />
                            <span class="bookmark-color-swatch" :style="bookmarkStyle(color.key)" aria-hidden="true"></span>
                            <span>{{ color.label }}</span>
                        </label>
                    </fieldset>
                    <p class="bookmark-page-context">현재 선택: <strong>{{ bookmarkForm.page }}쪽</strong><span v-if="editingBookmark"> · 저장된 북마크를 수정 중입니다.</span></p>
                </div>
                <div class="bookmark-actions">
                    <button v-if="editingBookmark" type="button" class="bookmark-delete" @click="removeBookmark(bookmarkForm.page)">삭제</button>
                    <span class="bookmark-action-spacer"></span>
                    <button type="button" @click="$refs.bookmarkDialog.close()">취소</button>
                    <button type="submit" class="primary" :disabled="Boolean(storageError)">{{ editingBookmark ? '수정 저장' : '북마크 저장' }}</button>
                </div>
            </form>
        </dialog>
        <div
            id="toast"
            role="status"
            :style="{ opacity: toast ? 1 : 0 }"
            :class="{ 'collection-celebration': toast && celebrating }"
        >
            {{ toast }}
        </div>
    </div>
</template>

<script>
import BinderEditor from '@/components/pocketbook/BinderEditor.vue'
import BinderShare from '@/components/pocketbook/BinderShare.vue'
import CardInfoFields from '@/components/pocketbook/CardInfoFields.vue'
import CardRegistration from '@/components/pocketbook/CardRegistration.vue'
import CardReferenceEditor from '@/components/pocketbook/CardReferenceEditor.vue'
import CardDetailPanel from '@/components/pocketbook/CardDetailPanel.vue'
import GymBadgePanel from '@/components/pocketbook/GymBadgePanel.vue'
import CardShowcase from '@/components/pocketbook/CardShowcase.vue'
import JourneyBackdrop from '@/components/pocketbook/JourneyBackdrop.vue'
import ThemeArtwork from '@/components/pocketbook/ThemeArtwork.vue'
import { GYM_ROAD, getJourney } from '@/lib/trainerJourney'
import BinderCover from '@/components/pocketbook/BinderCover.vue'
import CollectionTracker from '@/components/pocketbook/CollectionTracker.vue'
import CollectionSprite from '@/components/CollectionSprite.vue'
import {pocketbookTemplate,templatePresentation,setBinderColor} from '@/lib/pocketbook-template'
import {correctCardReference} from '@/lib/cardCatalog'
import {catalogKey,copiesFor,locationsByCard} from '@/lib/collectionTools'
import { auctionRegister, verifiedAuctions } from '@/lib/verifiedAuctions'
import { catalogIdFor, priceKey, preferredPrice } from '@/lib/cardDetail'
import { accountState } from '@/lib/account-session'
import { materializeCollectionImages, collectionBackupMetadata, restoreCollectionImages } from '@/lib/collection-sync'
import { refreshMarketReference, marketReferenceMessage } from '@/lib/market-reference-client'
import {
    STORAGE_KEY,
    BOOKMARK_COLORS,
    newBinder,
    readCollection,
    validateTrackerFields,
    validCopyGroupId,
    parseCollectionBackup,
    MAX_BACKUP_BYTES,
    coverStyle,
    contrastColor,
    patternBackground
    ,binderStacks
} from '@/lib/pocketbook'
const BOOKMARK_COLOR_LABELS={rose:'로즈',sage:'세이지',sky:'스카이',lavender:'라벤더',yellow:'옐로'}
export default {
    name: 'PocketbookView',
    props: { collectionAdapter: { type: Object, default: null } },
    components: { CollectionSprite, BinderEditor, BinderShare, CardRegistration, CardInfoFields, CardReferenceEditor, CollectionTracker, BinderCover, CardDetailPanel, GymBadgePanel, CardShowcase, JourneyBackdrop, ThemeArtwork },
    data() {
        return {
            cards: [],
            wishlist: [], trackedSets: [],
            drawerScope: 'binder', binderPage: 1, hoveredBinder: null, focusedBinder: null, drawerPage: 1, drawerPageSize: 4,
            pageTurn:null, pageTurnTimer:null, pageTurnFrame:null, bookPosition:-1,
            bookmarkForm:{binderId:null,page:1,label:'',color:'rose'},
            bookmarkColors:Object.entries(BOOKMARK_COLORS).map(([key,value])=>({key,value,label:BOOKMARK_COLOR_LABELS[key]})),
            bookmarkTargetPage:null,
            binders: [],
            activeBinderId: null,
            selectedId: null,
            search: '',
            drag: null,
            dragScrollCleanup:null,
            drawerHover: false,
            hoverPocket: null,
            toast: '', celebrating: false, registrationPending: false, registrationToken: 0, registrationAlive: true,
            toastTimer: null,
            loading: true,
            storageError: '',
            backupBusy: false,
            detailDraft: null,
            offerCountry:'KR',offerGrade:'raw',offerJob:0,offerBusy:false,offerMessage:'',
            marketReferenceAbort:null,marketReferenceBusy:false,marketReferenceStatus:'',
            offers:{totals:[],shippingUnknown:[],cashReferences:[],apiReferenceQuotes:[]},
            offerGrades:[['raw','미등급'],['psa-10','PSA 10'],['bgs-10','BGS 10'],
                ['bgs-black-label-10','BGS Black Label 10'],['cgc-10','CGC 10'],['cgc-pristine-10','CGC Pristine 10'],
                ['sgc-10','SGC 10'],['tag-10','TAG 10'],['ace-10','ACE 10']],
            livePrices: [], selectedPriceKey: '', priceBusy: false, priceMessage: '', priceStale:false,
            priceCheckedAt: null, priceJob: 0, priceTimer: null, zoomOpen: false,
            priceStatus: '', priceCached: false, unsupportedPriceId: null, priceLoadingId: null, priceLoadingSelection: null
        }
    },
    computed: {
        binderPageCount() { return Math.max(1, Math.ceil(this.binders.length / 8)) },
        visibleBinders() { return this.binders.slice((this.binderPage - 1) * 8, this.binderPage * 8) },
        pocketbookTemplate() { return pocketbookTemplate.value },
        themePresentation() { return templatePresentation(this.pocketbookTemplate) },
        marketOwnerId() { return accountState.user?.id || null },
        activeBinderLabel() { return this.hoveredBinder || this.focusedBinder },
        gymRoad() { return GYM_ROAD },
        nextGym() { return this.gymRoad.find(gym => this.activeBinderCardCount < gym.threshold) },
        unlockedGymCount() { return this.gymRoad.filter(gym => this.activeBinderCardCount >= gym.threshold).length },
        activeBinder() {
            return this.binders.find(b => b.id === this.activeBinderId)
        },
        selectedCard() {
            return this.cards.find(c => c.id === this.selectedId)
        },
        auctionRegister() { return auctionRegister },
        auctionSales() { return Object.hasOwn(verifiedAuctions,this.selectedCatalogId) ? verifiedAuctions[this.selectedCatalogId] : [] },
        selectedCatalogId() { return catalogIdFor(this.selectedCard) },
        selectedCopies() {
            const copies=copiesFor(this.cards,this.selectedCard)
            const locations=locationsByCard(this.binders,new Set(copies.map(card=>card.id)))
            return copies.map(card=>{
                const places=locations.get(card.id) || []
                return {id:card.id,location:places.map(p=>p.binderName+' · '+p.page+'쪽 '+p.pocket+'번 포켓').join(' / ') || '서랍'}
            })
        },
        currentQuote() { return this.livePrices.find(p=>priceKey(p)===this.selectedPriceKey)||preferredPrice(this.livePrices) },
        quoteProviders(){return [...new Set(this.livePrices.map(p=>p.provider))]},
        quoteVariants(){return [...new Set(this.livePrices.filter(p=>p.provider===this.currentQuote?.provider).map(p=>p.variant))]},
        quoteTypes(){return [...new Set(this.livePrices.filter(p=>p.provider===this.currentQuote?.provider&&p.variant===this.currentQuote?.variant).map(p=>p.type))]},
        activeBinderCardCount() { return this.cards.filter(card => this.placedCardIds.has(card.id)).length },
        placedCardIds() {
            return new Set((this.activeBinder?.pages.flat() || []).filter(Boolean))
        },
        selectedPlacementBinders() { return this.binders.filter(binder => this.selectedCard && binder.pages.some(page => page.includes(this.selectedCard.id))) },
        drawerPlacementNames() {
            const names = new Map()
            for (const binder of this.binders) for (const id of new Set(binder.pages.flat().filter(id => id !== null))) {
                if (!names.has(id)) names.set(id, [])
                if (!names.get(id).includes(binder.name)) names.get(id).push(binder.name)
            }
            return names
        },
        drawerCards() {
            if (this.drawerScope === 'all') return this.cards
            return this.cards.filter(card => card.registeredBinderId != null
                ? card.registeredBinderId === this.activeBinderId
                : this.placedCardIds.has(card.id))
        },
        filteredCards() {
            return this.drawerCards.filter(c => c.name.includes(this.search.trim()))
        },
        drawerPageCount() {
            return Math.max(1, Math.ceil(this.filteredCards.length / this.drawerPageSize))
        },
        drawerPageCards() {
            const start = (this.drawerPage - 1) * this.drawerPageSize
            return this.filteredCards.slice(start, start + this.drawerPageSize)
        },
        selectedPocket() {
            if (this.pageTurn || this.bookPosition < 0 || this.bookPosition >= this.spreadCount) return null
            for (let p = this.bookPosition * 2; p < this.bookPosition * 2 + 2; p++) {
                const i = this.activeBinder.pages[p].slice(0, this.pocketCount).indexOf(this.selectedId)
                if (this.selectedId != null && i >= 0) return { p, i }
            }
            return null
        },
        cardById() {
            return Object.fromEntries(this.cards.map(c => [c.id, c]))
        },
        pocketCount() {
            return this.activeBinder ? this.activeBinder.cols * this.activeBinder.rows : 9
        },
        spreadCount(){return Math.ceil((this.activeBinder?.pages.length||0)/2)},
        editingBookmark(){return this.activeBinder?.bookmarks?.find(mark=>mark.page===this.bookmarkForm.page)},
        showPaperStacks(){return this.pageTurn?((this.pageTurn.from>=0&&this.pageTurn.from<this.spreadCount)||(this.pageTurn.to>=0&&this.pageTurn.to<this.spreadCount)):(this.bookPosition>=0&&this.bookPosition<this.spreadCount)},
        visibleSheets(){const t=this.pageTurn;if(!t)return this.sheetsAt(this.bookPosition);const from=this.sheetsAt(t.from),to=this.sheetsAt(t.to);return t.direction>0?[from[0],to[1]]:[to[0],from[1]]},
        visiblePages(){return this.visibleSheets.map(sheet=>sheet.cards||[])},
        displayPageNumbers(){return this.visibleSheets.map(sheet=>sheet.number||0)},
        turnFaces(){const t=this.pageTurn;if(!t)return [];const from=this.sheetsAt(t.from),to=this.sheetsAt(t.to);return t.direction>0?[from[1],to[0]]:[from[0],to[1]]},
        bookStyle() {
            const t = this.activeBinder.theme
            const stack=binderStacks(this.activeBinder.pages.length,this.pageTurn?this.pageTurn.from+this.pageTurn.direction*.5:this.bookPosition)
            const visualPosition=this.pageTurn?(this.pageTurn.started?this.pageTurn.to:this.pageTurn.from):this.bookPosition
            const ratio=2*this.activeBinder.cols/(this.activeBinder.rows/0.715+.22)
            return {
                '--binder-page': t.page,
                '--binder-cover': t.cover,
                '--book-depth': Math.min(42,5+this.activeBinder.pages.length*.65)+'px',
                '--book-ratio':ratio,
                '--book-fit-width':ratio*100+'cqh',
                '--book-rows':this.activeBinder.rows,
                '--left-depth':stack.left+'px',
                '--right-depth':stack.right+'px',
                '--stack-space':binderStacks(this.activeBinder.pages.length,0).right+'px',
                '--book-offset':visualPosition<0?'-25%':visualPosition>=Math.ceil(this.activeBinder.pages.length/2)?'25%':'0%',
                '--book-open':visualPosition>=0&&visualPosition<Math.ceil(this.activeBinder.pages.length/2)?1:0,
                '--binder-page-ink': contrastColor(t.page),
                backgroundColor: t.cover,
                backgroundImage: patternBackground(t.pattern),
                backgroundSize:
                    t.pattern === 'dots' ? '12px 12px' : t.pattern === 'grid' ? '14px 14px' : 'auto'
            }
        },
    },
    watch: {
        binderPageCount(count) { this.binderPage = Math.min(this.binderPage, count) },
        'activeBinder.theme.cover': {immediate:true,handler(color){setBinderColor(color)}},
        marketOwnerId(){this.resetOffers()},
        offerGrade(){this.cancelMarketReference();this.offers.apiReferenceQuotes=[]},
        offerCountry(){this.cancelMarketReference();this.offers.apiReferenceQuotes=[]},
        search() { this.drawerPage = 1 },
        drawerScope() { this.drawerPage = 1 },
        drawerPageCount(count) { this.drawerPage = Math.min(this.drawerPage, count) },
        activeBinderId(){this.drawerScope='binder';this.drawerPage=1;this.cancelPageTurn();this.bookPosition=-1;this.bookmarkTargetPage=null;this.$refs?.bookmarkDialog?.close()},
        collectionAdapter(){this.resetOffers()},
        selectedCatalogId(){this.resetOffers()},
        selectedId() {
            this.resetOffers()
            this.$refs.imageZoom?.close()
            this.zoomOpen=false
            this.priceJob++
            this.priceCheckedAt=null
            this.priceStale=false
            this.priceBusy=false
            this.priceStatus='';this.priceCached=false;this.unsupportedPriceId=null
            this.livePrices=this.selectedCard?.prices||[]
            this.selectedPriceKey=''
        }
    },
    async mounted() {
        if (typeof ResizeObserver !== 'undefined') this.accountNavObserver = new ResizeObserver(entries => {
            document.documentElement.style.setProperty('--account-nav-height', entries[0].target.getBoundingClientRect().height + 'px')
        })
        const accountNav = typeof document !== 'undefined' ? document.querySelector?.('.account-nav') : null
        if (accountNav) this.accountNavObserver?.observe(accountNav)

        document.title = 'Pocketbook · 나의 카드 바인더'
        let saved
        try { saved = this.collectionAdapter ? readCollection(this.collectionAdapter) : readCollection() } catch (error) { this.storageError = error.message }
        if (saved) {
            Object.assign(this, saved)
        } else {
            const binder = newBinder()
            this.binders = [binder]
            this.activeBinderId = binder.id
        }
        this.selectedId = this.cards[10]?.id || this.cards[0]?.id || null
        this.loading = false
        await this.$nextTick()
        if (typeof ResizeObserver !== 'undefined' && this.$refs.drawerLibrary) {
            this.drawerSizeObserver = new ResizeObserver(entries => {
                const height = entries[0].contentRect.height
                const size = 2 * Math.max(2, Math.min(4, Math.floor((height + 10) / 158)))
                if (size !== this.drawerPageSize) {
                    const first = (this.drawerPage - 1) * this.drawerPageSize
                    this.drawerPageSize = size
                    this.drawerPage = Math.floor(first / size) + 1
                }
            })
            this.drawerSizeObserver.observe(this.$refs.drawerLibrary)
        }
        if (!this.storageError) this.save()
        this.priceTimer=setInterval(()=>{if(this.zoomOpen && !document.hidden)this.loadSelectedPrices()},60000)
    },
    beforeUnmount() {
        this.registrationAlive = false
        this.registrationToken++
        this.accountNavObserver?.disconnect()
        this.drawerSizeObserver?.disconnect()
        this.cancelPageTurn()
        clearTimeout(this.toastTimer)
        clearInterval(this.priceTimer)
        this.priceJob++
        this.resetOffers()
        this.endDrag()
    },
    methods: {
        drawerPlacementLabel(id) {
            const names = this.drawerPlacementNames.get(id)
            return names?.length ? names.join(' · ') + '에 배치됨' : '미배치'
        },
        changeBinderPage(direction) {
            this.binderPage = Math.max(1, Math.min(this.binderPageCount, this.binderPage + direction))
            this.hoveredBinder = this.focusedBinder = null
        },
        sheetsAt(position){const blank={kind:'blank',cards:[]};if(position<0)return [blank,{kind:'cover',back:false,cards:[]}];if(position>=Math.ceil(this.activeBinder.pages.length/2))return [{kind:'cover',back:true,cards:[]},blank];return [0,1].map(side=>({kind:'page',cards:this.activeBinder.pages[position*2+side]||[],number:position*2+side+1}))},
        providerLabel(value){return ({cardmarket:'Cardmarket',tcgplayer:'TCGplayer'})[value]||''},
        compactPriceTime(value){return new Date(value).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})},
        selectQuote(field,value){
            const current=this.currentQuote||{}
            const candidates=this.livePrices.filter(p=>p[field]===value&&(field==='provider'||p.provider===current.provider)&&(field!=='type'||p.variant===current.variant))
            const quote=candidates.find(p=>(field==='variant'||p.variant===current.variant)&&(field==='type'||p.type===current.type))||preferredPrice(candidates,current.variant)
            if(quote)this.selectedPriceKey=priceKey(quote)
        },
        quoteKey(price) { return priceKey(price) },
        variantLabel(value) { return ({unspecified:'미지정',holo:'홀로',holofoil:'홀로',normal:'일반','reverse-holofoil':'리버스 홀로',reverse:'리버스 홀로'})[value]||value },
        priceTypeLabel(value) { return ({trend:'추세가',marketPrice:'시장가',low:'최저가',lowPrice:'최저가',midPrice:'중간가',highPrice:'최고가',directLowPrice:'Direct 최저가',avg:'평균가',avg1:'1일 평균',avg7:'7일 평균',avg30:'30일 평균'})[value]||value },
        formatQuote(quote) { return new Intl.NumberFormat('ko-KR',{style:'currency',currency:quote.currency}).format(quote.amount) },
        formatPriceChange(offer) {
            const previous=this.formatOffer({...offer,amountMinor:offer.previousAmountMinor})
            if(!offer.changeMinor)return `${offer.previousDay} 대비 변동 없음`
            const change=this.formatOffer({...offer,amountMinor:Math.abs(offer.changeMinor)})
            return `${offer.previousDay} ${previous} 대비 ${change} ${offer.changeMinor>0?'상승':'하락'}`
        },
        formatOffer(offer) {
            const formatter=new Intl.NumberFormat('ko-KR',{style:'currency',currency:offer.currency})
            return formatter.format(offer.amountMinor/10**formatter.resolvedOptions().maximumFractionDigits)
        },
        resetOffers(){
            this.cancelMarketReference()
            this.offerJob++
            this.offers={totals:[],shippingUnknown:[],cashReferences:[],apiReferenceQuotes:[]}
            this.offerBusy=false
        },
        async loadOffers(){
            const key=this.selectedCatalogId,country=this.offerCountry.toUpperCase(),grade=this.offerGrade
            const selected=this.selectedId,adapter=this.collectionAdapter,ownerId=this.marketOwnerId
            this.resetOffers()
            const job=this.offerJob
            if(!key||!(/^[A-Z]{2}$/).test(country)){
                this.offerMessage='배송 국가 코드 두 글자를 입력해주세요.'
                return
            }
            this.offerBusy=true
            const current=()=>job===this.offerJob&&key===this.selectedCatalogId&&selected===this.selectedId&&adapter===this.collectionAdapter&&ownerId===this.marketOwnerId&&grade===this.offerGrade&&country===this.offerCountry.toUpperCase()
            try{
                const {data}=await this.$axios.get('/cards/catalog/offers/'+encodeURIComponent(key),
                    {params:{country,grade},timeout:10000})
                if(!current())return
                this.offers={...data,apiReferenceQuotes:grade==='raw'&&Array.isArray(data.apiReferenceQuotes)?data.apiReferenceQuotes:[]}
                this.offerMessage=data.status==='available'?'이 조건으로 구매 가능한 매물이 없습니다.':'매물 정보를 확인할 수 없습니다.'
                if(grade==='raw'&&!this.offers.apiReferenceQuotes.length)this.loadMarketReference(key,current)
            }catch{if(current())this.offerMessage='매물 정보를 불러오지 못했습니다.'}
            finally{if(current())this.offerBusy=false}
        },
        cancelMarketReference(){
            this.marketReferenceAbort?.abort()
            this.marketReferenceAbort=null
            this.marketReferenceBusy=false
            this.marketReferenceStatus=''
        },
        async loadMarketReference(key,offersCurrent){
            const ownerId=this.marketOwnerId
            if(!ownerId||!this.zoomOpen)return
            const controller=new AbortController()
            this.marketReferenceAbort=controller
            const current=()=>!controller.signal.aborted&&this.marketReferenceAbort===controller&&ownerId===this.marketOwnerId&&this.zoomOpen&&this.offerGrade==='raw'&&offersCurrent()
            this.marketReferenceBusy=true
            this.marketReferenceStatus=marketReferenceMessage({status:'pending'})
            await refreshMarketReference({key,ownerId,signal:controller.signal,isCurrent:current,onUpdate:result=>{
                if(!current())return
                if(result.quotes?.length)this.offers.apiReferenceQuotes=result.quotes
                this.marketReferenceStatus=marketReferenceMessage(result)
            }})
            if(current()){this.marketReferenceBusy=false;this.marketReferenceAbort=null}
        },
        formatPriceTime(value) { const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleString('ko-KR'):'기준 시각 없음' },
        async loadSelectedPrices(force=false) {
            const id=this.selectedCatalogId,selected=this.selectedId
            if(!force && id && (this.unsupportedPriceId===id || (this.priceBusy && this.priceLoadingId===id && this.priceLoadingSelection===selected)))return
            const job=++this.priceJob
            if(!id){this.priceBusy=false;this.priceMessage='카탈로그 카드가 연결되면 가격을 조회할 수 있어요.';return}
            this.priceBusy=true
            this.priceLoadingId=id;this.priceLoadingSelection=selected
            this.priceMessage=this.livePrices.length?'저장된 가격을 표시하며 최신 정보를 확인 중입니다.':'최신 가격을 확인하고 있어요.'
            try {
                const segment=/^\d+$/.test(id)?id:'remote/'+encodeURIComponent(id)
                const {data}=await this.$axios.get(`/cards/catalog/${segment}/prices`,{params:{refresh:force?'1':'0'},timeout:90000})
                if(job!==this.priceJob||selected!==this.selectedId||id!==this.selectedCatalogId)return
                this.livePrices=data.prices||[]
                this.priceCheckedAt=data.checkedAt
                this.priceStale=!!data.stale
                this.priceStatus=data.status||'';this.priceCached=!!data.cached
                this.unsupportedPriceId=data.status==='unsupported_source'?id:null
                if(!this.livePrices.some(p=>priceKey(p)===this.selectedPriceKey)){
                    const quote=preferredPrice(this.livePrices,data.preferredVariant)
                    this.selectedPriceKey=quote?priceKey(quote):''
                }
                this.priceMessage=data.stale?'최신 조회에 실패해 마지막 저장 가격을 표시합니다.':data.status==='unsupported_source'?'한국 공식 카드 원천은 가격을 제공하지 않습니다. 국내 거래처에서 직접 확인해주세요.':this.livePrices.length?(data.cached?'최근 조회한 캐시 가격입니다(최대 45초). 가격 기준 시각을 확인해주세요.':'제공처에서 조회했습니다. 가격 기준 시각을 확인해주세요.'):'제공처에 이 카드의 가격 정보가 없습니다.'
            }catch(error){if(job===this.priceJob&&selected===this.selectedId&&id===this.selectedCatalogId){this.priceStale=true;this.priceMessage=this.livePrices.length?'연결 오류로 저장된 가격을 표시합니다.':error.response?.data?.error||'가격을 불러오지 못했습니다.'}}
            finally{if(job===this.priceJob)this.priceBusy=false}
        },
        startDetailEdit() {
            const { id, name, person, clue, memo } = this.selectedCard
            this.detailDraft = { id, name, person: person ?? '', clue: clue ?? '', memo: memo ?? '' }
        },
        saveDetailEdit() {
            const { id, name, person, clue, memo } = this.detailDraft
            if (!name.trim()) {
                this.notify('카드 이름을 입력해주세요.')
                return
            }
            const card = this.cardById[id]
            if (!card || id !== this.selectedId) return
            if (this.transaction(() => Object.assign(card, {
                name: name.trim(), person: person.trim(), clue: clue.trim(), memo: memo.trim()
            }))) {
                this.detailDraft = null
                this.notify('카드 정보를 수정했어요.')
            }
        },
        onImageZoomClose() {
            // A queued close event can arrive after the dialog has reopened.
            if(this.$refs.imageZoom?.open)return
            this.resetOffers()
            this.zoomOpen=false
            this.detailDraft=null
        },
        openImageZoom() { this.detailDraft=null;this.$refs.imageZoom.showModal();this.zoomOpen=true;this.loadSelectedPrices();this.loadOffers() },
        onZoomBackdrop(event) { if(event.target===this.$refs.imageZoom){const r=event.target.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)event.target.close()} },
        coverStyle,
        bookmarkStyle(color){return {'--bookmark-color':BOOKMARK_COLORS[color] || BOOKMARK_COLORS.rose}},
        contrastColor(hex) { return contrastColor(hex) },
        currency(n) {
            return '₩' + Number(n || 0).toLocaleString('ko-KR')
        },
        notify(text, celebrating = false) {
            this.celebrating = celebrating
            this.toast = text
            clearTimeout(this.toastTimer)
            this.toastTimer = setTimeout(() => (this.toast = ''), 2800)
        },
        async exportCollection() {
            if(this.backupBusy)return
            this.backupBusy=true
            try {
                let raw = (this.collectionAdapter || localStorage).getItem(STORAGE_KEY)
                if (raw === null) throw Error('저장된 컬렉션이 없어요.')
                if(!this.storageError){
                    const ownerId=accountState.user?.id
                    raw=await materializeCollectionImages(raw,{ownerId,currentOwner:()=>accountState.user?.id})
                }
                const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
                const link = document.createElement('a')
                link.href = url
                link.download = `pocketbook-backup-${new Date().toISOString().slice(0, 10)}.json`
                link.click()
                setTimeout(() => URL.revokeObjectURL(url), 1000)
                this.notify(this.storageError ? '손상된 저장 원문을 파일로 보존했어요. 정상 백업으로 복원해 주세요.' : '사진을 포함한 컬렉션 백업 파일을 저장했어요.')
            } catch (error) { this.notify(error.message || '백업 파일을 저장하지 못했어요.') }
            finally{this.backupBusy=false}
        },
        async restoreCollection(event) {
            const input = event.target, file = input.files?.[0]
            input.value = ''
            if (!file || this.backupBusy) return
            this.backupBusy = true
            try {
                const previous = (this.collectionAdapter || localStorage).getItem(STORAGE_KEY)
                if (file.size > MAX_BACKUP_BYTES) throw Error('150MB 이하의 백업 파일을 선택해 주세요.')
                let raw = await file.text()
                const saved = parseCollectionBackup(collectionBackupMetadata(raw))
                if (!confirm(`바인더 ${saved.binders.length}개 · 카드 ${saved.cards.length}장을 복원할까요?\n현재 계정의 컬렉션 전체가 교체됩니다. 먼저 백업 파일을 저장해 주세요. 취소하면 변경하지 않습니다.`)) return
                if ((this.collectionAdapter || localStorage).getItem(STORAGE_KEY) !== previous) throw Error('다른 창에서 컬렉션이 변경됐어요. 최신 백업을 저장한 뒤 다시 시도해 주세요.')
                const ownerId=accountState.user?.id
                raw=await restoreCollectionImages(raw,{ownerId,currentOwner:()=>accountState.user?.id})
                if ((this.collectionAdapter || localStorage).getItem(STORAGE_KEY) !== previous) throw Error('다른 창에서 컬렉션이 변경됐어요. 최신 백업을 저장한 뒤 다시 시도해 주세요.')
                ;(this.collectionAdapter || localStorage).setItem(STORAGE_KEY, raw)
                if (this.collectionAdapter) await this.collectionAdapter.flush()
                const selectedId = saved.cards[0]?.id || null
                const sameSelection = selectedId === this.selectedId
                this.priceJob++
                this.priceCheckedAt = null
                this.priceStale = false
                this.priceBusy = false
                this.priceStatus='';this.priceCached=false;this.unsupportedPriceId=null
                this.priceMessage = ''
                this.selectedPriceKey = ''
                this.livePrices = saved.cards[0]?.prices || []
                this.$refs?.imageZoom?.close()
                this.$refs?.tracker?.finish()
                this.$refs?.referenceEditor?.finish()
                this.$refs?.bookmarkDialog?.close()
                this.zoomOpen = false
                this.endDrag()
                this.cancelPageTurn()
                this.bookPosition = -1
                this.bookmarkTargetPage = null
                Object.assign(this, saved)
                this.selectedId = selectedId
                this.storageError = ''
                if (sameSelection) this.loadSelectedPrices()
                this.notify('컬렉션을 복원했어요.')
            } catch (error) { this.notify(error.name === 'QuotaExceededError' ? '저장 공간이 부족해 복원하지 못했어요. 기존 데이터는 유지됩니다.' : error.message || '복원하지 못했어요. 기존 데이터는 유지됩니다.') }
            finally { this.backupBusy = false }
        },
        save() {
            if (this.storageError) {
                this.notify(this.storageError)
                return false
            }
            try {
                const b = this.activeBinder
                ;(this.collectionAdapter || localStorage).setItem(
                    STORAGE_KEY,
                    JSON.stringify({
                        version: 2,
                        cards: this.cards,
                        wishlist: this.wishlist,
                        trackedSets: this.trackedSets,
                        binders: this.binders,
                        activeBinderId: this.activeBinderId,
                        pages: b.pages,
                        cols: b.cols,
                        rows: b.rows,
                        spread: b.spread,
                        bookmarks: b.bookmarks
                    })
                )
                return true
            } catch {
                this.notify('저장 공간이 부족해 변경 사항을 저장하지 못했어요.')
                return false
            }
        },
        transaction(change) {
            if (this.backupBusy) return false
            const snapshot = JSON.stringify({
                cards: this.cards,
                wishlist: this.wishlist,
                trackedSets: this.trackedSets,
                binders: this.binders,
                activeBinderId: this.activeBinderId,
                selectedId: this.selectedId
            })
            change()
            if (this.save()) return true
            Object.assign(this, JSON.parse(snapshot))
            return false
        },
        binderLabel(event, binder) {
            const rect = event.currentTarget.getBoundingClientRect()
            const inset = Math.min(145, window.innerWidth * .45)
            return {
                name: binder.name,
                left: Math.max(inset, Math.min(window.innerWidth - inset, rect.left + rect.width / 2)),
                top: rect.bottom + 8
            }
        },
        openBinderReader(id) {
            this.switchBinder(id)
            this.$nextTick(() => {
                requestAnimationFrame(() => {
                    if (this.bookPosition === -1) this.turnPage(1)
                })
            })
        },
        switchBinder(id) {
            this.endDrag()
            this.transaction(() => (this.activeBinderId = id))
        },
        openBookmark(page) {
            const b=this.activeBinder
            if(!b || this.storageError)return
            page=page ?? this.bookmarkTargetPage ?? (this.bookPosition>=0 && this.bookPosition<this.spreadCount ? this.bookPosition*2+1 : 1)
            if(!Number.isInteger(page) || page<1 || page>b.pages.length)return
            const mark=b.bookmarks.find(mark=>mark.page===page)
            this.bookmarkForm={binderId:b.id,page,label:mark?.label || '',color:mark?.color || 'rose'}
            if(!this.$refs.bookmarkDialog.open)this.$refs.bookmarkDialog.showModal()
            this.$nextTick(()=>{if(this.activeBinderId===b.id && this.$refs.bookmarkDialog?.open)this.$refs.bookmarkLabel?.focus()})
        },
        saveBookmark() {
            const b=this.activeBinder,{binderId,page,color}=this.bookmarkForm,label=this.bookmarkForm.label.trim() || page+'쪽'
            if(!b || binderId!==b.id || !Number.isInteger(page) || page<1 || page>b.pages.length || label.length>32 || /[\u0000-\u001f\u007f-\u009f]/.test(label) || !Object.hasOwn(BOOKMARK_COLORS,color)){this.notify('현재 바인더의 페이지, 이름과 북마크 색상을 확인해주세요.');return false}
            if(!this.transaction(()=>{b.bookmarks=[...b.bookmarks.filter(mark=>mark.page!==page),{page,label,color}].sort((a,b)=>a.page-b.page)}))return false
            this.$refs.bookmarkDialog.close();this.notify(page+'쪽 북마크를 저장했어요.');return true
        },
        removeBookmark(page) {
            const b=this.activeBinder
            if(!b || this.bookmarkForm.binderId!==b.id || !b.bookmarks.some(mark=>mark.page===page))return false
            if(!this.transaction(()=>{b.bookmarks=b.bookmarks.filter(mark=>mark.page!==page)}))return false
            if(this.bookmarkTargetPage===page)this.bookmarkTargetPage=null
            this.$refs.bookmarkDialog.close();this.notify(page+'쪽 북마크를 삭제했어요.');return true
        },
        goToBookmark(page) {
            const b=this.activeBinder
            if(!b?.bookmarks.some(mark=>mark.page===page))return false
            const spread=Math.floor((page-1)/2)
            this.cancelPageTurn();this.endDrag()
            if(!this.transaction(()=>{b.spread=spread}))return false
            this.bookPosition=spread;this.bookmarkTargetPage=page
            this.$refs?.bookmarkDialog?.close()
            this.$nextTick?.(()=>{
                if(this.activeBinderId!==b.id || this.bookPosition!==spread || this.bookmarkTargetPage!==page)return
                const target=this.$el?.querySelector?.('[data-page-number="'+page+'"]')
                target?.focus({preventScroll:true})
                const stage=target?.closest('.book-stage')
                if(!stage || stage.scrollWidth<=stage.clientWidth)return
                let left=target.offsetLeft,ancestor=target.offsetParent
                while(ancestor && ancestor!==stage){left+=ancestor.offsetLeft+ancestor.clientLeft;ancestor=ancestor.offsetParent}
                if(ancestor!==stage)return
                const right=left+target.offsetWidth
                if(left<stage.scrollLeft)stage.scrollLeft=left
                else if(right>stage.scrollLeft+stage.clientWidth)stage.scrollLeft=right-stage.clientWidth
            })
            return true
        },
        saveBinder(value) {
            const pageCount=Math.max(2,Math.min(60,Math.ceil(Number(value.pageCount||6)/2)*2))
            const existing=this.binders.find(b=>b.id===value.id)
            if(existing?.pages.slice(pageCount).some(page=>page.some(Boolean))){this.notify('줄일 페이지에 카드가 있어요. 카드를 먼저 서랍으로 옮겨주세요.');return}
            const removed=existing?.bookmarks.filter(mark=>mark.page>pageCount).length || 0
            if(removed && !confirm(`줄일 페이지의 북마크 ${removed}개가 삭제됩니다. 계속할까요?`))return
            this.cancelPageTurn();this.bookPosition=-1
            const success = this.transaction(() => {
                if (value.id) {
                    const b = this.binders.find(b => b.id === value.id)
                    b.name = value.name
                    b.theme = value.theme
                    b.pages=Array.from({length:pageCount},(_,i)=>b.pages[i]||Array(9).fill(null))
                    b.bookmarks=b.bookmarks.filter(mark=>mark.page<=pageCount)
                    b.spread=0
                } else {
                    const b = newBinder(value.name, value.layout, value.theme)
                    b.pages=Array.from({length:pageCount},()=>Array(9).fill(null))
                    this.binders.push(b)
                    this.activeBinderId = b.id
                }
            })
            if (success) {
                this.bookmarkTargetPage = null
                this.$refs.editor.close()
                this.binderPage = Math.max(1, Math.floor(this.binders.findIndex(b => b.id === this.activeBinderId) / 8) + 1)
                this.hoveredBinder = this.focusedBinder = null
                this.notify('바인더를 저장했어요.')
            }
        },
        async registerCard(card) {
            if (!card.name.trim() || this.registrationPending) return
            if (!this.transaction(() => { if (this.activeBinderId != null) card.registeredBinderId = this.activeBinderId; this.cards.push(card); this.selectedId = card.id })) return
            const adapter = this.collectionAdapter, token = ++this.registrationToken
            this.registrationPending = true
            this.$refs.registration.finish()
            try {
                if (typeof adapter?.flush === 'function') await adapter.flush()
                if (!this.registrationAlive || token !== this.registrationToken || adapter !== this.collectionAdapter) return
                this.notify('소중한 한 장이 추가되었어요.', true)
            } catch {
                if (this.registrationAlive && token === this.registrationToken && adapter === this.collectionAdapter) this.notify('서버 저장을 완료하지 못했어요. 저장 상태를 확인해주세요.')
            } finally {
                if (token === this.registrationToken) this.registrationPending = false
            }
        },
        addCopy() {
            const card=this.selectedCard
            if(this.storageError || !card) return
            const copy={...JSON.parse(JSON.stringify(card)),id:crypto.randomUUID()}
            const saved = this.transaction(()=>{
                if (!catalogKey(card)) {
                    const group = card.copyGroupId || String(card.id)
                    if (validCopyGroupId(group)) copy.copyGroupId=group
                    else {
                        // Older backups allowed control characters in physical IDs. Keep the pocket ID intact.
                        card.copyGroupId=crypto.randomUUID()
                        copy.copyGroupId=card.copyGroupId
                    }
                }
                if (this.activeBinderId != null) copy.registeredBinderId = this.activeBinderId
                this.cards.push(copy)
                this.selectedId=copy.id
            })
            if (saved) this.notify('같은 판본의 카드 한 장을 서랍에 추가했어요.')
        },
        applyCorrection({id,match}) {
            if(this.storageError) return
            const index=this.cards.findIndex(card=>card.id===id)
            if(index<0){this.notify('정정할 카드를 찾지 못했어요.');return}
            let updated
            try { updated=correctCardReference(this.cards[index],match) }
            catch(error){this.notify(error.message);return}
            if(!this.transaction(()=>{this.cards[index]=updated})) return
            this.$refs.referenceEditor.finish()
            if(this.selectedId===id){
                this.priceJob++
                this.livePrices=updated.prices || []
                this.selectedPriceKey='';this.priceCheckedAt=null;this.priceStale=false
                this.priceBusy=false;this.priceStatus='';this.priceCached=false;this.unsupportedPriceId=null
                this.loadSelectedPrices()
            }
            this.notify('기준 카드를 정정했어요.')
        },
        updateWishlist(value) { return this.updateTrackerField('wishlist',value) },
        updateTrackedSets(value) { return this.updateTrackerField('trackedSets',value) },
        updateTrackerField(key,value) {
            if(this.storageError || !['wishlist','trackedSets'].includes(key)) return false
            try { validateTrackerFields({[key]:value}) }
            catch(error){this.notify(error.message);return false}
            return this.transaction(()=>{this[key]=value})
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
                this.$refs?.imageZoom?.close()
                this.notify('카드를 삭제했어요.')
            }
        },
        moveSelectedCard() {
            if (this.selectedPocket) {
                const { p, i } = this.selectedPocket
                this.removeFromVisiblePocket(this.selectedId, p, i)
            } else {
                this.placeFromDrawer(this.selectedId)
            }
        },
        placeFromDrawer(id) {
            if (this.storageError || this.pageTurn || !this.drawerCards.some(card => card.id === id)) return
            if (this.bookPosition < 0 || this.bookPosition >= this.spreadCount) {
                this.notify('카드를 넣을 바인더 페이지를 먼저 펼쳐주세요.')
                return
            }
            const { pages } = this.activeBinder
            for (let p = this.bookPosition * 2; p < this.bookPosition * 2 + 2; p++) {
                const i = pages[p].slice(0, this.pocketCount).indexOf(null)
                if (i >= 0) return this.place({ id }, p, i)
            }
            this.notify('이 페이지에 빈 포켓이 없습니다.')
        },
        removeFromVisiblePocket(id, p, i) {
            if (this.storageError || this.pageTurn || this.activeBinder?.pages[p]?.[i] !== id) return
            this.removeFromBinder(id, this.activeBinderId, { p, i })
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
                this.notify('포켓에 정리했어요.', true)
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
            const b=this.activeBinder,to=this.bookPosition+n
            if(this.pageTurn||![-1,1].includes(n)||to< -1||to>Math.ceil(b.pages.length/2))return
            this.bookmarkTargetPage=null
            this.endDrag()
            if(typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){this.bookPosition=to;if(to>=0&&to<Math.ceil(b.pages.length/2))this.transaction(()=>{b.spread=to});return}
            const turn={binderId:b.id,from:this.bookPosition,to,direction:n,started:false,token:Symbol('page-turn')}
            this.pageTurn=turn
            const start=()=>{if(this.pageTurn?.token!==turn.token)return;this.pageTurn.started=true;this.pageTurnTimer=setTimeout(()=>this.finishPageTurn(),1000)}
            // Mount both faces at the current position before starting the turn.
            if(typeof requestAnimationFrame==='function'&&this.$nextTick)this.$nextTick(()=>{if(this.pageTurn?.token!==turn.token)return;this.pageTurnFrame=requestAnimationFrame(()=>{this.pageTurnFrame=requestAnimationFrame(start)})})
            else start()
        },
        cancelPageTurn(){clearTimeout(this.pageTurnTimer);if(typeof cancelAnimationFrame==='function')cancelAnimationFrame(this.pageTurnFrame);this.pageTurnFrame=null;this.pageTurnTimer=null;this.pageTurn=null},
        finishPageTurn(){const turn=this.pageTurn;if(turn&&this.activeBinder?.id===turn.binderId){this.bookPosition=turn.to;if(turn.to>=0&&turn.to<Math.ceil(this.activeBinder.pages.length/2))this.transaction(()=>{this.activeBinder.spread=turn.to})}this.cancelPageTurn()},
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
            e.stopPropagation()
            this.endDrag()
            this.drag = data
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', data.id)
            const image=e.currentTarget.querySelector('img')
            if(image){const rect=image.getBoundingClientRect();e.dataTransfer.setDragImage(image,Math.max(0,Math.min(rect.width,e.clientX-rect.left)),Math.max(0,Math.min(rect.height,e.clientY-rect.top)))}
            // Native drag auto-scroll and an in-flow drop hint must not move the book.
            const x=window.scrollX,y=window.scrollY
            const hold=()=>{if(window.scrollX!==x||window.scrollY!==y)window.scrollTo({left:x,top:y,behavior:'instant'})}
            const block=event=>event.preventDefault()
            window.addEventListener('scroll',hold,{passive:true})
            window.addEventListener('wheel',block,{passive:false})
            window.addEventListener('touchmove',block,{passive:false})
            const cleanup=()=>{window.removeEventListener('scroll',hold);window.removeEventListener('wheel',block);window.removeEventListener('touchmove',block);window.removeEventListener('drop',cleanup);window.removeEventListener('dragend',cleanup);window.removeEventListener('blur',cleanup)}
            this.dragScrollCleanup=cleanup
            window.addEventListener('drop',cleanup)
            window.addEventListener('dragend',cleanup)
            window.addEventListener('blur',cleanup)
        },
        endDrag() {
            this.dragScrollCleanup?.()
            this.dragScrollCleanup=null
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
<style scoped>
.binder-name-preview { position:absolute; top:100%; left:50%; transform:translateX(-50%); z-index:5; width:max-content; max-width:min(17rem, 80vw); padding:6px 10px; border:1px solid var(--line); border-radius:6px; background:#fff; color:#303530; overflow-wrap:anywhere; pointer-events:none; }
.toolbar-title b { min-width:0; overflow-wrap:anywhere; }
.drawer-pagination { display:flex; justify-content:center; align-items:center; gap:8px; }
.drawer-pagination button, .toolbar-actions .card-move { min-height:44px; }
</style>
<style scoped src="@/assets/pocketbook/style.css"></style>
<style scoped src="@/assets/pocketbook/binders.css"></style>
<style scoped src="@/assets/pocketbook/binder-customize.css"></style>
<style scoped src="@/assets/pocketbook/book-motion.css"></style>
<style scoped>
.collection-overview { display:grid; grid-template-columns:minmax(0,1fr) auto minmax(0,1fr); align-items:center; gap:12px; margin-bottom:10px; min-height:48px; }
.collection-backup { display:flex; align-items:center; gap:5px; min-width:0; }
.collection-backup button { display:inline-flex; align-items:center; gap:4px; min-height:24px; padding:3px 8px; border:1px solid #e8e8e8; border-radius:6px; background:#fff; color:#171a18; font-size:11px; line-height:1; box-shadow:none; white-space:nowrap; }
.collection-backup button:hover { background:#f7f8f7; }
.collection-backup button:focus-visible { outline:2px solid #555b57; outline-offset:2px; }
.collection-backup svg { width:12px; height:12px; flex:0 0 12px; fill:none; stroke:currentColor; stroke-width:1.7; stroke-linecap:round; stroke-linejoin:round; }
.edition-copies { display:grid; gap:8px; margin:14px 0; }
.edition-copies ul { display:grid; gap:4px; max-height:12rem; overflow:auto; padding:0; margin:0; list-style:none; }
.edition-copies li button { width:100%; text-align:left; overflow-wrap:anywhere; }
.edition-copies [aria-current="true"] { border-color:var(--line); background:var(--surface-muted); font-weight:700; }
.edition-copies small { color:#536951; }
.detail-fields { margin:16px 0; display:grid; gap:14px; }
.detail-fields dt { font-size:13px; color:#64725f; margin-bottom:4px; }
.detail-fields dd { margin:0; font-size:15px; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere; }
.price-heading { display:flex; justify-content:space-between; gap:8px; font-size:13px; color:#657464; }
.quote-controls { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:10px; margin:14px 0; }
.provider-selector { grid-column:1/-1; }
.price-selector { display:block; min-width:0; margin:0; font-size:12px; color:#657464; }
.price-selector select { box-sizing:border-box; display:block; width:100%; min-width:0; height:42px; padding:6px 8px; margin-top:5px; border:1px solid var(--line); border-radius:8px; background:white; font-size:14px; color:#293d36; }
.detail .price-status { color:#435b43; font-size:13px; }
.pricebox small { display:block; line-height:1.6; }
.pricebox .purchase-link { box-sizing:border-box; display:flex; align-items:center; justify-content:center; width:100%; min-height:44px; padding:10px 12px; margin:14px 0 10px; border:0; border-radius:10px; background:#3e5a49; color:#fff; font-size:14px; line-height:1.5; font-weight:700; text-align:center; text-decoration:none; }
.pricebox .price-note,.pricebox .price-updated { font-size:11px; line-height:1.6; color:#71806f; }
.pricebox .price-updated { margin-top:8px; }
.purchase-link:hover { background:#2c4435; }
.purchase-link:focus-visible { outline:3px solid #8b9f72; outline-offset:3px; }
dialog.image-zoom { position:fixed; inset:0; margin:auto; width:min(1120px, calc(100vw - 32px)); max-height:calc(100dvh - 32px); padding:clamp(16px, 3vw, 28px); background:#fff; color:#293d36; overflow:auto; }
.zoom-heading { display:flex; align-items:center; justify-content:space-between; gap:16px; margin-bottom:20px; }
.zoom-heading h2 { margin:0; }
.image-zoom .zoom-heading button { color:#293d36; background:#fff; border:1px solid #dce1d7; }
.image-zoom::backdrop { background:#253d3266; }
.card-detail-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:clamp(16px, 3vw, 32px); }
.card-detail-photo { display:grid; place-items:center; min-width:0; padding:16px; border:1px solid #e0e4db; border-radius:12px; background:#f5f6f2; }
.card-detail-photo img { display:block; width:100%; max-height:68dvh; object-fit:contain; }
.card-detail-info { min-width:0; overflow-wrap:anywhere; }
.detail-edit :deep(.manual-fields) { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px 12px; }
.detail-edit :deep(label) { display:block; margin:0; min-width:0; color:#191e1b; font-size:14px; font-weight:400; }
.detail-edit :deep(input) { display:block; box-sizing:border-box; width:100%; height:44px; margin-top:4px; padding:8px 10px; border:1px solid #e2e4e2; border-radius:8px; background:#fff; color:#191e1b; font-size:16px; }
.detail-edit :deep(input:focus-visible) { outline:2px solid #829682; outline-offset:1px; }
.detail-edit-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:16px; }
.detail-edit-actions .primary { background:#405847; color:#fff; }
.detail-summary { grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px 12px; margin:0 0 16px; }
.detail-summary dt { color:#657464; font-size:14px; margin-bottom:6px; }
.detail-summary dd { color:#191e1b; font-size:16px; font-weight:700; line-height:1.5; }
@media (max-width: 680px) {
    .card-detail-grid { grid-template-columns:1fr; }
    .card-detail-photo img { max-height:45dvh; }
}
:global(html:has(dialog.image-zoom[open])), :global(body:has(dialog.image-zoom[open])) { overflow:hidden !important; }
@keyframes card-enlarge { from { opacity:0; transform:scale(.95); } to { opacity:1; transform:scale(1); } }
@media(prefers-reduced-motion:reduce) { .image-zoom > img { animation:none; } }
.pocketbook {
    --ink: #171a18;
    --muted: #707572;
    --paper: #fcfdfb;
    --surface: #ffffff;
    --surface-muted: #f8f9f8;
    --green: #171a18;
    --green-hover: #2c302d;
    --line: #e8e8e8;
    --panel-line: #d8d8d8;
    --focus: #555b57;
    min-height: calc(100dvh - 33px);
    background: var(--paper);
    color: var(--ink);
    font: var(--ui-text)/1.5 var(--ui-font);
}
.drawer-drop-cue {
    display: block;
    position:absolute;
    top:0;
    left:0;
    right:0;
    z-index:15;
    margin:0;
    pointer-events:none;
}
.pocket,.librarycard { user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none; }
header a.logo {
    text-decoration: none;
}
.toolbar select {
    flex-shrink: 0;
}
.pocketbook { --bookmark-paper:#f3f5f4;--bookmark-adhesive:#e1e6e3;--bookmark-edge:#e8e8e8; }
.bookmark-manage { flex-shrink:0; }
.book-stage.has-bookmarks { padding-right:64px; }
.book-stage { position:relative; }
.book-scroll-hint { display:none; margin:8px 0; color:var(--muted); font-size:12px; text-align:center; }
.book-stage:focus-visible { outline:2px solid var(--green);outline-offset:3px; }
.book-stage { width:100%;max-width:1240px;margin:0 auto; }
.bookmark-tabs { position:absolute;left:calc(100% - 6px);top:6px;width:60px;max-height:calc(100% - 12px);padding:3px;display:flex;flex-direction:column;gap:5px;overflow-y:auto;scrollbar-width:thin;z-index:12;box-sizing:border-box; }
.book.closed-back .bookmark-tabs { left:calc(50% - 8px); }
.bookmark-tab { flex-shrink:0;min-height:36px;min-width:36px;padding:6px 5px 6px 10px;display:flex;flex-direction:column;align-items:flex-start;gap:1px;border:1px solid color-mix(in srgb,var(--bookmark-color,#e7a0a0),#171a18 20%);border-radius:2px 6px 6px 2px;color:var(--ink);background:linear-gradient(90deg,color-mix(in srgb,var(--bookmark-color,#e7a0a0),#171a18 12%) 0 7px,var(--bookmark-color,#e7a0a0) 7px);box-shadow:1px 2px 4px #303a3617;text-align:left;transition:transform 120ms ease,filter 120ms ease; }
.bookmark-tab b,.bookmark-tab span { max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;color:inherit;padding:0; }
.bookmark-tab:hover,.bookmark-tab[aria-current='page'] { filter:saturate(1.08);transform:translateX(3px);border-color:var(--green); }
.bookmark-tab:focus-visible,.page-bookmark-add:focus-visible { outline:2px solid var(--green);outline-offset:2px; }
.page.bookmark-target { outline:2px solid var(--green);outline-offset:-3px; }
.custom-book .pagetop { flex-wrap:wrap;align-items:center; }
.page-bookmark-add { position:relative;min-width:40px;min-height:28px;padding:2px 6px;font-size:9px;white-space:nowrap;background:#f4f5f1;border-color:var(--line);border-radius:6px; }
.page-bookmark-add::before { content:'';position:absolute;inset:-8px -4px; }
.bookmark-dialog { position:fixed;inset:0;margin:auto;width:min(480px,calc(100vw - 32px));max-width:calc(100vw - 32px);max-height:calc(100dvh - 32px);padding:0;box-sizing:border-box;border:1px solid var(--line);border-radius:18px;background:var(--surface);overflow:auto; }
.bookmark-dialog form { display:flex;flex-direction:column;min-height:100%; }
.bookmark-dialog-heading { display:flex;align-items:flex-start;justify-content:space-between;gap:20px;padding:24px 24px 18px;border-bottom:1px solid var(--line); }
.bookmark-dialog-heading .eyebrow { display:block;margin-bottom:6px;color:#708178; }
.bookmark-dialog h2 { margin:0;font-size:22px;letter-spacing:-.4px; }
.dialog-close,.bookmark-actions button { min-width:44px;min-height:44px; }
.dialog-close { flex:0 0 44px;padding:0;font-size:15px; }
.bookmark-dialog-body { padding:20px 24px 10px; }
.bookmark-dialog-body > .hint { margin:0 0 18px;font-size:13px;line-height:1.65; }
.bookmark-fields { display:grid;grid-template-columns:128px minmax(0,1fr);gap:12px;align-items:end; }
.bookmark-dialog label { display:block;margin:0;color:#5f6964;font-size:12px;font-weight:600; }
.bookmark-dialog label > span { display:block;margin-bottom:7px; }
.bookmark-dialog input,.bookmark-dialog select { width:100%;box-sizing:border-box;margin:0;min-height:46px;background:white; }
.bookmark-color-fieldset { display:flex;align-items:center;gap:8px;margin:16px 0 0;padding:12px;border:1px solid var(--line);border-radius:10px;background:#fff; }
.bookmark-color-fieldset legend { padding:0 5px;color:#5f6964;font-size:12px;font-weight:600; }
.bookmark-color-fieldset label { display:flex;flex-direction:column;align-items:center;gap:5px;min-width:44px;color:var(--muted);font-size:9px;cursor:pointer; }
.bookmark-color-fieldset input { position:absolute;width:1px;height:1px;min-height:0;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0; }
.bookmark-color-swatch { display:block;width:26px;height:26px;border:1px solid color-mix(in srgb,var(--bookmark-color),#171a18 18%);border-radius:50%;background:var(--bookmark-color);box-shadow:0 0 0 2px #fff; }
.bookmark-color-fieldset input:checked + .bookmark-color-swatch { outline:2px solid var(--ink);outline-offset:2px; }
.bookmark-color-fieldset input:focus-visible + .bookmark-color-swatch { outline:3px solid var(--focus);outline-offset:2px; }
.bookmark-page-context { margin:14px 0 0;padding:10px 12px;border-radius:8px;background:var(--surface-muted);color:#66716c;font-size:12px; }
.bookmark-page-context strong { color:var(--ink); }
.bookmark-actions { display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:14px;padding:16px 24px 22px;border-top:1px solid var(--line); }
.bookmark-action-spacer { flex:1; }
.bookmark-delete { color:#934f4b;background:#fff8f6;border-color:#ead9d4; }
@media(max-width:700px) {
    .collection-overview { display:flex; flex-direction:column; align-items:stretch; min-height:0; margin-bottom:8px; }
    .collection-backup { order:1; }
    .collection-backup button { min-height:30px; }
    .pocket { touch-action:auto; }
    .toolbar { flex-wrap:wrap;gap:6px; }
    .toolbar > div { flex-basis:100%;padding-right:0; }
    .book-stage:has(.custom-book:not(.closed-front):not(.closed-back)) { overflow-x:auto; overscroll-behavior-x:contain; }
    .book.custom-book:not(.closed-front):not(.closed-back) { min-width:520px; }
    .binderarea:has(.custom-book:not(.closed-front):not(.closed-back)) .book-scroll-hint { display:block; }
    .book-stage.has-bookmarks { padding-right:6px;padding-bottom:calc(var(--book-depth,12px) + 68px); }
    .bookmark-tabs { top:auto;bottom:-52px;left:8px;width:calc(100% - 16px);max-height:none;flex-direction:row;overflow-x:auto;overflow-y:hidden; }
    .bookmark-tab { flex:0 0 64px; }
    .book.closed-front .bookmark-tabs { left:calc(50% + 8px);width:calc(50% - 16px); }
    .book.closed-back .bookmark-tabs { left:8px;width:calc(50% - 16px); }
    .bookmark-tab:hover,.bookmark-tab[aria-current='page'] { transform:translateY(-2px); }
    .bookmark-dialog-heading { padding:20px 18px 16px; }
    .bookmark-dialog-body { padding:18px 18px 8px; }
    .bookmark-fields { grid-template-columns:1fr; }
    .bookmark-color-fieldset { flex-wrap:wrap;justify-content:center; }
    .bookmark-actions { flex-direction:column;align-items:stretch;padding:14px 18px 18px; }
    .bookmark-action-spacer { display:none; }
    .bookmark-actions button { width:100%;flex:none; }
    .bookmark-delete { flex-basis:auto !important; }
}
@media(prefers-reduced-motion:reduce) { .bookmark-tab { transition:none; } }
.binderarea .toolbar-actions { display:flex; align-items:center; gap:8px; padding:0; border:0; border-radius:0; background:transparent; box-shadow:none; }
.binderarea .layout-control { display:flex; align-items:center; gap:8px; margin:0 4px 0 0; padding:0; border:0; }
.binderarea .layout-control > span { color:#858a85; font-size:11px; font-weight:400; }
.binderarea .layout-control select { appearance:none; box-sizing:border-box; min-height:34px; height:34px; width:78px; margin:0; padding:0 23px 0 10px; border:1px solid #e5e5e5; border-radius:7px; background-color:#fff; color:#303530; font-size:12px; font-weight:400; cursor:pointer; background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 12 12'%3E%3Cpath d='m3 4.5 3 3 3-3' fill='none' stroke='%23858a85' stroke-width='1.4' stroke-linecap='round'/%3E%3C/svg%3E"); background-repeat:no-repeat; background-position:right 8px center; }
.binderarea .toolbar-button { display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:34px; margin:0; padding:7px 10px; border:1px solid #e5e5e5; border-radius:7px; background:#fff; color:#454a45; font-size:11px; font-weight:400; line-height:1.3; box-shadow:none; transition:background .15s,border-color .15s; }
.binderarea .toolbar-button svg { width:14px; height:14px; stroke:currentColor; }
.binderarea .toolbar-button:hover { background:#f7f8f6; border-color:#bdc4ba; }
.binderarea .toolbar-button:focus-visible,.binderarea .layout-control select:focus-visible { outline:2px solid #82977b; outline-offset:2px; }
.binderarea .toolbar-button:disabled { opacity:.45; }
@media(max-width:680px) {
    .binderarea .toolbar-actions { flex-wrap:wrap; gap:6px; }
    .binderarea .toolbar-button { padding:7px 8px; }
}



.binder-shelf #binderTabs .binder-tab { flex-shrink:0; }
.binder-shelf #binderTabs::-webkit-scrollbar { height:5px; }
.binder-shelf #binderTabs::-webkit-scrollbar-thumb { border-radius:5px; background:#b4bba9; }

@media (min-width:1180px) {
    .pocketbook { height:calc(100dvh - var(--account-nav-height, 150px)); min-height:0; display:flex; flex-direction:column; overflow:hidden; }
    .pocketbook > main { flex:1; min-height:0; display:flex; flex-direction:column; padding-top:10px; padding-bottom:12px; }
    .pocketbook > main > .workspace { flex:1; min-height:0; height:auto; margin:0; }
    .workspace > .collection,.workspace > .binderarea { height:100%; min-height:0; padding:14px; }
    .workspace > .binderarea .book-stage { box-sizing:border-box; padding-top:18px; padding-bottom:26px; }
    .workspace > .binderarea .book { width:min(100%,calc((100cqh - 44px) * var(--book-ratio))); }
    .workspace > .binderarea .toolbar { margin-bottom:6px; padding-bottom:8px; }
    .workspace > .binderarea > .hint { margin:6px 0 0; font-size:10px; }
    .pocketbook > main > footer { display:none; }
}
@media(min-width:1180px) {
    .pocketbook > main { padding-top:12px; padding-bottom:12px; }
}
@media(min-width:1180px) {
    .pocketbook > main { padding-top:0; margin-top:0; }
}

@media(min-width:1180px) {
    .workspace > .binderarea { padding:10px; }
    .workspace > .binderarea .toolbar { min-height:0; padding:0 0 6px; margin-bottom:0; }
    .workspace > .binderarea .book-stage { padding:8px 0 14px; max-width:none; }
    .workspace > .binderarea .book { width:min(100%,calc((100cqh - 18px) * var(--book-ratio))); }
    .workspace > .binderarea .pager { margin:4px 0 0; padding:0; }
}
.workspace > .binderarea { border:0; border-radius:0; background:transparent; box-shadow:none; }
.binderarea .toolbar { border-bottom:0; }
.binderarea .book-stage { position:relative; }
.book-side-arrow { position:absolute; top:50%; transform:translateY(-50%); z-index:25; display:grid; place-items:center; width:36px; height:54px; padding:0; border:0; border-radius:8px; background:#fcfdfbcc; color:#34473c; font-size:36px; line-height:1; box-shadow:none; }
.book-side-prev { left:0; }
.book-side-next { right:0; }
.book-side-arrow:hover { background:#e9ede5; }
.book-side-arrow:disabled { opacity:.2; cursor:default; }
@media(min-width:1180px) { .workspace > .binderarea .book-stage { padding-left:44px; padding-right:44px; } }
.pocketbook > main { padding-top:14px; }


@media(min-width:1180px) {
    .workspace { grid-template-columns:minmax(170px,190px) minmax(0,1fr) minmax(170px,190px); gap:16px; }
    .workspace > .binderarea { padding:0; min-width:0; }
    .workspace > .binderarea .book-stage { padding:8px 38px 14px; width:100%; max-width:none; }
    .workspace > .binderarea .book { width:min(100%,calc((100cqh - 12px) * var(--book-ratio))); max-width:100%; }
    .workspace > .binderarea .toolbar { padding:0 8px 6px; }
}

@media(min-width:1180px) {
    .workspace > .binderarea .book-stage { padding:10px 40px 18px; }
    .workspace > .binderarea .book.custom-book { width:min(100%,calc((100cqh - 24px) * var(--book-ratio))); height:auto; max-width:none; aspect-ratio:var(--book-ratio); box-sizing:border-box; }
    .workspace > .binderarea .book .page { min-height:0; }
    .workspace > .binderarea .book .pockets { min-height:0; }
}
@media(min-width:1180px) {
    .workspace > .binderarea .pocket img { object-fit:contain; }
}

/* Kanto Champion Road: a colorful event banner that keeps collection controls intact. */
.pocketbook > main { display:flex; flex-direction:column; gap:12px; }
.champion-road-hero,.champion-road-route { position:relative; min-width:0; min-height:100px; overflow:hidden; border-radius:18px; }
.champion-road-hero { isolation:isolate; padding:11px 16px; color:#202b38; background:radial-gradient(circle at 91% 19%,#fff18c 0 8%,transparent 8.5%),radial-gradient(circle at 78% 112%,#ffed9b 0 17%,transparent 17.5%),linear-gradient(118deg,#ffd354 0%,#ffb45d 48%,#ff887d 100%); box-shadow:0 8px 18px #f29b5140; }
.champion-road-hero::before { content:""; position:absolute; z-index:-1; width:190px; height:190px; right:20px; top:-85px; border:1px solid #ffffff80; border-radius:50%; box-shadow:0 0 0 15px #ffffff24,0 0 0 31px #ffffff1c; }
.champion-road-kicker,.road-kicker { display:block; color:#684e45; font-size:9px; font-weight:800; letter-spacing:1.8px; }
.champion-road-heading { position:relative; z-index:2; display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-top:4px; }
.champion-road-heading h1 { margin:0; font-size:clamp(21px,2vw,28px); line-height:1.1; letter-spacing:-.8px; }
.champion-road-heading p { margin:6px 0 0; font-size:11px; color:#554b45; }
.champion-road-count { display:grid; place-items:center; width:48px; height:48px; flex:0 0 48px; border:2px solid #fff9; border-radius:50%; background:#fff9; box-shadow:0 3px 8px #8c50202b; }
.champion-road-count strong { font-size:19px; line-height:1; }
.champion-road-count small { margin-top:-8px; font-size:6px; font-weight:800; letter-spacing:.6px; }
.champion-road-cta-row { position:relative; z-index:2; display:flex; align-items:center; gap:10px; margin-top:7px; }
.champion-road-cta { min-height:29px; padding:5px 11px; border:0; border-radius:999px; background:#263c5d; color:#fff; font-size:10px; font-weight:700; box-shadow:0 3px 8px #52341f25; }
.champion-road-cta:hover { background:#172b49; }
.champion-road-cta span { margin-left:5px; }
.champion-art { position:absolute; right:8px; bottom:-3px; z-index:1; display:flex; align-items:flex-end; height:78px; pointer-events:none; }
.champion-art img { width:62px; height:62px; object-fit:contain; filter:drop-shadow(0 5px 3px #65442532); }
.champion-art img:nth-child(2) { width:52px; height:52px; margin:0 -14px 1px -12px; z-index:1; }
.champion-art img:nth-child(3) { width:76px; height:76px; }
.hero-orbit { position:absolute; z-index:0; color:#fff9c9; text-shadow:0 1px 4px #b95d4460; }
.hero-orbit-one { top:24px; right:42%; font-size:22px; }.hero-orbit-two { bottom:27px; right:27%; font-size:15px; }
@media(min-width:1180px) {
    .pocketbook > main { min-height:0; overflow:hidden; }
    .workspace { flex:1 1 auto; height:auto !important; min-height:0; }
    .workspace > .collection,.workspace > .binderarea { height:100%; min-height:0; }
}
@media(max-width:640px) {
    .pocketbook > main { gap:9px; padding:8px 10px 12px; }
    .champion-road-heading h1 { font-size:22px; }.champion-road-heading p { max-width:210px; font-size:10px; }
    .champion-art { right:-8px; transform:scale(.82); transform-origin:bottom right; }
}

/* Keep drawer card artwork readable across image sources with inconsistent intrinsic sizes. */
.workspace > .collection #library { grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:max-content; align-items:start; }
.workspace > .collection .librarycard { align-self:start; height:auto; min-height:0; }
.workspace > .collection .librarycard img { display:block; width:100%; height:clamp(112px,7.5vw,126px); aspect-ratio:auto; object-fit:contain; }
@media(min-width:1180px) {
    /* Give the binder a little more of the available center stage. */
    .workspace > .binderarea .book { width:min(100%,calc((100cqh - 24px) * var(--book-ratio) * 1.06)); }
}

</style>

<style scoped src="@/assets/pocketbook/workspace-layout.css"></style>
<style scoped>
.librarycard { position:relative; }
.drawer-card-status { display:block; color:#52614e; font-size:10px; line-height:1.5; margin-top:4px; }
.binder-name-preview { position:fixed; z-index:2000; box-sizing:border-box; max-width:min(270px,calc(100vw - 16px)); border-color:#e3e5e1; white-space:normal; line-height:1.5; }
@media(min-width:1180px) {
    .workspace > .collection #library { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); grid-template-rows:repeat(4,minmax(0,1fr)); grid-auto-rows:auto; gap:10px; overflow:hidden; }
    .workspace > .collection #library .librarycard { display:flex; min-height:0; height:100%; width:100%; min-width:0; }
    .workspace > .collection #library .librarycard img { flex:1 1 0; min-height:0; height:0; width:100%; aspect-ratio:auto; object-fit:contain; }
    .workspace > .collection #library .librarycard strong,.workspace > .collection #library .librarycard small { flex-shrink:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .drawer-card-status { flex-shrink:0; font-size:9px; }
}
.workspace > .collection { overflow:hidden; }
@media(max-width:1179px) {
    .workspace > .collection #library { max-height:none; overflow:visible; }
}
@media(max-width:700px) {
    .workspace > .collection #library { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; }
    .workspace > .collection #library .librarycard { width:100%; min-width:0; }
}
.drawer-pagination { flex-shrink:0; }
.collection .drawer-pagination { display:flex; align-items:center; justify-content:center; gap:8px; padding-top:10px; min-height:40px; flex-shrink:0; }
.collection .drawer-pagination button { flex:0 0 auto; min-width:42px; min-height:44px; width:auto; padding:5px 8px; font-size:11px; line-height:1.2; white-space:nowrap; margin:0; }
.collection .drawer-pagination > span { flex:0 0 auto; min-width:34px; font-size:11px; line-height:1.2; white-space:nowrap; text-align:center; }

.workspace { gap:var(--ui-gap); }
.workspace > :is(.collection,.binderarea,.detail) { min-width:0; }
.workspace > :is(.collection,.detail) { padding:clamp(12px,1.1vw,20px); }
.workspace h2,.zoom-heading h2 { font-size:var(--ui-heading); line-height:1.3; letter-spacing:-.025em; }
.detail-fields :is(dt,dd) { overflow-wrap:anywhere; }
.detail-fields dt,.pricebox small,.drawer-card-status { font-size:var(--ui-label); }
.pricebox { padding:clamp(12px,1.5vw,20px); min-width:0; overflow-wrap:anywhere; }
.auction-sales h3 { margin:0; }
.auction-sales ul { list-style:none; padding:0; margin:8px 0; }
.auction-sales li { padding:8px 0; border-block:1px solid var(--line); }
.auction-sales li small { display:block; }
.pricebox strong { font-variant-numeric:tabular-nums; }
.collection .drawer-pagination :is(button,span) { font-size:var(--ui-label); }
@media(min-width:1180px) {
    .workspace { grid-template-columns:minmax(180px,clamp(185px,15vw,244px)) minmax(0,1fr) minmax(180px,clamp(185px,15vw,244px)); }
}
@media(max-width:700px) {
    .workspace > .collection #library { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
    .workspace > .collection #library .librarycard img { height:clamp(118px,35vw,176px); }
    dialog.image-zoom { width:calc(100% - 20px); max-height:calc(100dvh - 20px); padding:14px; }
}
@media(min-width:520px) and (max-width:700px) {
    .workspace > .collection #library { grid-template-columns:repeat(4,minmax(0,1fr)); }
}
</style>

<style scoped src="@/assets/pocketbook/card-gallery.css"></style>
<style scoped>
.book-stage > .stage-companion { position:absolute;right:18px;bottom:18px;z-index:5;width:clamp(66px,7vw,112px);height:clamp(72px,8vw,124px); }
@media(max-width:900px){.book-stage > .stage-companion{right:2px;bottom:4px;width:56px;height:62px;}}
</style>

<style scoped>
.gallery-research { padding:16px;border:1px solid var(--line,#dce5f4);border-radius:16px;background:var(--surface,#fff); }
.saved-research-images { display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px; }
.saved-research-images a { display:flex;flex-direction:column;gap:6px;min-width:0;color:var(--ink,#263c5d);text-decoration:none; }
.saved-research-images img { display:block;width:100%;height:120px;object-fit:contain;background:var(--surface-muted,#f4f4f2);border-radius:10px; }
.saved-research-images span { font-size:11px;line-height:1.5;overflow-wrap:anywhere; }
.saved-research-sources { margin-top:12px;font-size:12px; }
.saved-research-sources summary { cursor:pointer;min-height:32px; }
.saved-research-sources ul { margin:0;padding-left:18px; }
.saved-research-sources li { margin:6px 0;overflow-wrap:anywhere; }
@media(max-width:700px) { .saved-research-images { grid-template-columns:repeat(2,minmax(0,1fr)); } }
</style>
