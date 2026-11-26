<template>
    <main class="catalog-page">
        <router-link to="/">← 바인더로 돌아가기</router-link>
        <div class="catalog-title-row"><span class="catalog-pokeball" aria-hidden="true">◉</span><div><span class="catalog-eyebrow">POKÉDEX · CARD ARCHIVE</span><h1>포켓몬 카드 검색 · 사진 비교</h1></div><span class="catalog-sparkle" aria-hidden="true">✦</span></div>
        <p>좋아하는 카드를 도감에서 찾고, 내 사진과 나란히 비교해 컬렉션에 기록해요.</p>
        <form @submit.prevent="load(true)">
            <input v-model="query" placeholder="카드 이름·번호·세트 검색" aria-label="카드 검색어" />
            <select v-model="language" aria-label="카드 언어" @change="load(true)">
                <option value="all">전체 언어</option><option value="ko">한국어</option><option value="ja">일본어</option><option value="en">영어</option>
            </select>
            <button>검색</button>
        </form>
        <p role="status">{{ searchStatus }}</p>
        <label class="upload">편집한 카드 사진으로 비교 <input type="file" accept="image/*" @change="upload" :disabled="busy" /></label>
        <p v-if="busy" role="status">후보 카드의 기준 이미지와 비교하는 중…</p>
        <p v-else-if="status" role="status">{{ status }}</p>
        <p v-if="matches[0]?.warnings?.length" role="status">{{ matches[0].warnings.join(' ') }}</p>
        <section v-if="preview" class="comparison">
            <figure><img :src="preview" alt="비교할 사진" /><figcaption>비교할 사진</figcaption></figure>
            <figure v-for="card in matches" :key="card.id"><img :src="card.image" :alt="card.name" /><figcaption>{{ card.name }}<br />{{ card.clue }}<br />{{ priceSummary(card) }}</figcaption></figure>
        </section>
        <details v-if="matches[0]?.recognition" open class="recognition-details">
            <summary>사진 비교 근거 (유사도 점수이며 일치 확률이 아닙니다)</summary>
            <p>검색 방식: {{ matches[0].recognition.method === 'ocr+edges' ? 'OCR 글자 검색 + 이미지 확인' : matches[0].recognition.method === 'visual+edges' ? '서버 이미지·윤곽 비교 · 직접 확인 필요' : 'TensorFlow.js MobileNet 이미지 비교' }} · 인식용 색인 {{ matches[0].recognition.indexedCards }}장</p>
            <p v-if="matches[0].recognition.method === 'mobilenet'">이미지 후보 {{ matches[0].recognition.candidateCount }}장을 MobileNet으로 비교했습니다. <span v-for="card in matches" :key="card.id">{{ card.name }}: {{ card.matchScore.toFixed(3) }} </span></p>
            <p>읽은 이름 영역: {{ matches[0].recognition.ocr?.title || '읽지 못함' }}<br />읽은 번호 영역: {{ matches[0].recognition.ocr?.footer || '읽지 못함' }}</p>
            <p v-for="card in matches" :key="card.id">{{ card.name }} · {{ recognitionSummary(card) }}</p>
            <div class="edge-proof"><figure><img :src="'data:image/png;base64,'+matches[0].recognition.queryEdge" alt="입력 사진 OpenCV 윤곽선" /><figcaption>입력 사진 윤곽선</figcaption></figure><figure v-for="card in matches" :key="card.id"><img :src="card.edgeImage" :alt="card.name+' 기준 이미지 윤곽선'" /><figcaption>{{ card.name }} · 윤곽 {{ card.edgeScore.toFixed(3) }} · OCR {{ card.ocrScore.toFixed(3) }}</figcaption></figure></div>
        </details>
        <div class="cards"><article v-for="card in cards" :key="card.id">
            <img v-if="card.image" :src="card.image" :alt="card.name" loading="lazy" />
            <span v-else class="image-unavailable">기준 이미지 없음 · 카드 정보만 제공</span>
            <b>{{ card.name }}</b><span>{{ card.clue }}</span><small>{{ priceSummary(card) }}</small>
            <button :disabled="busy || !card.image" @click="compareReference(card)">이 기준 이미지로 비교 테스트</button>
        </article></div>
        <button v-if="hasMore" :disabled="searching" @click="load(false)">{{ searchPending ? '검색 계속' : '다음 카드 더 보기' }}</button>
        <p>자료 출처: <a href="https://tcgdex.net" target="_blank" rel="noopener noreferrer">TCGdex</a> · <a href="https://pokemoncard.co.kr/cards" target="_blank" rel="noopener noreferrer">포켓몬코리아</a>. Pokémon 이미지의 권리는 각 권리자에게 있습니다. 해외 참고 가격이며 국내 한국어판 시세가 아닙니다.</p>
    </main>
</template>
<script>
import {fileImage,loadImage,imageCanvas} from '@/lib/pocketbook'
import {matchCatalog,normalizeCatalog,priceSummary,recognitionSummary} from '@/lib/cardCatalog'
import {rankImages} from '@/lib/cardVision'
export default {
    data:()=>({cards:[],query:'',language:'all',searchParams:null,searchStatus:'',searching:false,searchPending:false,searchJob:0,searchAbort:null,nextOffset:0,hasMore:false,
        status:'',busy:false,matches:[],preview:'',job:0,matchAbort:null}),
    mounted(){this.load(true)},
    beforeUnmount(){this.searchJob++;this.searchAbort?.abort();this.job++;this.matchAbort?.abort()},
    methods:{
        priceSummary,
        recognitionSummary,
        async load(reset){
            if(!reset&&(this.searching||!this.hasMore))return
            const job=++this.searchJob
            if(reset){
                this.searchAbort?.abort()
                this.searchParams={q:this.query.trim(),language:this.language}
                this.cards=[]
                this.nextOffset=0
                this.hasMore=false
                this.searchPending=false
                if(!this.searchParams.q){
                    this.searching=false
                    this.searchAbort=null
                    this.searchStatus='카드 이름·번호·세트를 입력해 검색해주세요.'
                    return
                }
            }
            const controller=new AbortController()
            this.searchAbort=controller
            this.searching=true
            this.searchStatus='카드를 검색하고 있습니다…'
            try {
                const params={...this.searchParams,limit:24,offset:this.nextOffset}
                let data
                for(let attempt=0;attempt<3;attempt++){
                    ({data}=await this.$axios.get('/cards/catalog',{params,signal:controller.signal}))
                    if(job!==this.searchJob)return
                    if(!data.pending)break
                    this.searchStatus='검색 범위를 확인하고 있습니다… 기존 결과는 유지됩니다.'
                }
                if(job!==this.searchJob)return
                this.searchPending=data.pending===true
                if(this.searchPending){
                    this.hasMore=true
                    this.nextOffset=params.offset
                    this.searchStatus='검색 범위를 확인 중입니다. 검색 계속을 누르면 이어서 확인합니다.'
                    return
                }
                const cardsById=new Map(this.cards.map(card=>[card.id,card]))
                for(const card of normalizeCatalog(data))cardsById.set(card.id,card)
                this.cards=Array.from(cardsById.values())
                this.hasMore=data.hasMore===true&&Number.isInteger(data.nextOffset)&&data.nextOffset>params.offset
                this.nextOffset=data.nextOffset
                if(data.partial){
                    const labels={ko:'한국어',ja:'일본어',en:'영어'}
                    const missing=[...new Set((data.errors||[]).map(error=>labels[error.language]).filter(Boolean))]
                    this.searchStatus='일부 카드 API 조회에 실패했습니다.'+(missing.length?' ('+missing.join(', ')+')':'')
                }else{
                    this.searchStatus=this.cards.length?`검색 결과 ${this.cards.length}장 표시 중`:'검색 결과가 없습니다.'
                }
            }catch(error){
                if(job===this.searchJob)this.searchStatus=error.response?.data?.error||'카드 API 조회에 실패했습니다. 다시 검색해주세요.'
            }finally{
                if(job===this.searchJob){this.searching=false;this.searchAbort=null}
            }
        },
        beginComparison(){this.matchAbort?.abort();this.matchAbort=null;this.busy=false;return ++this.job},
        async upload(event){
            if(!event.target.files[0])return
            const job=this.beginComparison()
            try{const canvas=await fileImage(event.target.files[0],900,1260);if(job===this.job)await this.compare(canvas,job)}
            catch(error){if(job===this.job)this.status=error.message}finally{event.target.value=''}
        },
        async compareReference(card){
            if(!card.image){this.status='기준 이미지가 없어 사진 비교를 할 수 없습니다.';return}
            const job=this.beginComparison()
            try{const image=await loadImage(card.image);if(job===this.job)await this.compare(imageCanvas(image,900,1260),job,card.id)}
            catch(error){if(job===this.job)this.status=error.message}
        },
        async compare(canvas,job=this.beginComparison(),referenceId=null){
            if(job!==this.job)return
            this.matchAbort?.abort()
            const controller=new AbortController();this.matchAbort=controller
            const current=()=>job===this.job
            this.preview=canvas.toDataURL('image/jpeg',.94);this.busy=true;this.matches=[]
            try{const matches=await matchCatalog(canvas,this.$axios,rankImages,current,controller.signal,referenceId);if(current()){this.matches=matches;this.status=matches.length?(matches[0].recognition?.method==='ocr+edges'?'OCR 글자를 기반으로 찾은 후보입니다. 아래 비교 근거를 확인해주세요.':matches[0].recognition?.method==='visual+edges'?'서버 이미지·윤곽 비교로 찾은 후보입니다. 이름·번호와 사진을 직접 확인해주세요.':'글자를 확정하지 못해 TensorFlow.js MobileNet 이미지 비교로 찾은 후보입니다. 직접 확인해주세요.'):'비교할 후보를 찾지 못했습니다. 카드 이름이나 번호로 검색해보세요.'}}
            catch(error){if(current())this.status=error.message}
            finally{if(current()){this.busy=false;this.matchAbort=null}}
        }
    }
}
</script>
<style scoped>
.image-unavailable{display:flex;align-items:center;justify-content:center;aspect-ratio:5/7;background:#f1f4ed;padding:16px;text-align:center;color:#52644f}
.edge-proof{display:flex;gap:16px;flex-wrap:wrap}.edge-proof figure{margin:0;max-width:180px}.edge-proof img{width:128px;height:180px;background:#000;object-fit:contain}.edge-proof figcaption{font-size:12px}.recognition-details{padding:16px;background:#f0f3ed;margin:16px 0}
.catalog-page{max-width:1100px;margin:auto;padding:24px;color:#304439;background:#fff}
.catalog-page form{display:flex;gap:8px;margin:16px 0}.catalog-page input,.catalog-page button{border:1px solid #b7c2b3;padding:10px;border-radius:8px}.catalog-page button{background:#edf2e9;cursor:pointer}.upload{display:block;margin:16px 0}.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:16px}.cards article{display:flex;flex-direction:column;gap:7px}.cards img{width:100%;aspect-ratio:5/7;object-fit:contain}.cards small{font-size:11px}.comparison{display:flex;gap:16px;flex-wrap:wrap;background:#f1f4ed;padding:16px;margin:16px 0}.comparison figure{margin:0;flex:1;min-width:150px;max-width:240px}.comparison img{width:100%;height:240px;object-fit:contain}.comparison figcaption{font-size:12px}

.catalog-page{width:100%;max-width:var(--page-max,1440px);padding:32px var(--page-gutter,16px) 40px;background:var(--paper,#faf9f5);overflow-wrap:anywhere}
.catalog-page a{color:var(--green,#315b47);text-underline-offset:3px}
.catalog-page>a{display:inline-flex;align-items:center;min-height:var(--touch-size,44px)}
.catalog-page>h1{font-size:clamp(24px,3vw,32px);line-height:1.4;margin:16px 0 12px;text-wrap:balance}
.catalog-page>p{line-height:1.7;margin-block:12px}
.catalog-page form{display:grid;grid-template-columns:minmax(0,1fr) minmax(120px,180px) auto;gap:12px;align-items:stretch}
.catalog-page input,.catalog-page select,.catalog-page button{min-width:0;min-height:var(--touch-size,44px);font:inherit}
.catalog-page select{border:1px solid #b7c2b3;padding:10px;border-radius:8px;background:#fff}
.catalog-page input{width:100%;background:#fff}
.catalog-page button:focus-visible,.catalog-page input:focus-visible,.catalog-page select:focus-visible{outline:2px solid #315b47;outline-offset:3px}
.catalog-page .upload input{display:block;margin-top:8px;max-width:100%}
.catalog-title-row{display:flex;align-items:center;gap:14px;margin:14px 0}.catalog-title-row h1{margin:0}.catalog-eyebrow{display:block;margin-bottom:4px;color:#788b68;font-size:9px;font-weight:700;letter-spacing:.2em}.catalog-pokeball{display:grid;place-items:center;flex:0 0 46px;width:46px;height:46px;border:2px solid #28332d;border-radius:50%;background:linear-gradient(#e66c65 0 46%,#28332d 46% 54%,#fff 54%);color:#28332d;font-size:17px;box-shadow:0 3px 8px #26352b19}.catalog-sparkle{margin-left:auto;color:#c99c40;font-size:22px;animation:catalog-glimmer 2.6s ease-in-out infinite}@keyframes catalog-glimmer{50%{transform:rotate(18deg) scale(1.2);opacity:.62}}
.cards{grid-template-columns:repeat(auto-fill,minmax(min(100%,160px),1fr));gap:var(--layout-gap,16px)}
.cards article{min-width:0;padding:12px;border:1px solid #e5e6dd;border-radius:12px;background:#fff}
.cards article>button{margin-top:auto}
.comparison{justify-content:center;gap:16px}
.comparison figure{min-width:min(100%,150px);overflow-wrap:anywhere}
.edge-proof{justify-content:center}
.catalog-page { padding-block:clamp(20px,3vw,40px); }
.catalog-title-row h1 { font-size:clamp(1.5rem,1.2rem + 1vw,2rem); line-height:1.25; letter-spacing:-.03em; }
.cards { gap:var(--ui-gap); }
.cards small,.comparison figcaption,.edge-proof figcaption { font-size:var(--ui-label); }
@media(max-width:600px){
    .catalog-page form{grid-template-columns:minmax(0,1fr) auto}
    .catalog-page form>input{grid-column:1/-1}
    .catalog-page select{width:100%}
    .catalog-page input,.catalog-page select{font-size:16px}
    .cards { grid-template-columns:repeat(2,minmax(0,1fr)); }
    .cards article { padding:10px; }
}
</style>
