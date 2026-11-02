<template>
    <main class="catalog-page">
        <router-link to="/">← 바인더로 돌아가기</router-link>
        <h1>포켓몬 카드 DB · 비교 테스트</h1>
        <p>TCGdex 카드 정보와 TCGdex·포켓몬코리아 기준 이미지를 사용합니다. 카드 그림·세트·번호·언어를 함께 확인하세요. 기준 이미지가 없는 카드도 검색할 수 있지만 사진 비교는 지원하지 않습니다.</p>
        <p role="status">{{ status }}</p>
        <section v-if="fullImport" class="import-progress" aria-label="전체 카드 수집 진행 상황">
            <h2>전체 카드 수집</h2>
            <p>{{ importStatus }} · 현재 {{ fullImport.worker?.language }} {{ fullImport.worker?.setCode }}</p>
            <p v-if="fullImport.worker?.message">{{ fullImport.worker.message }}</p>
            <p>현재 기준 이미지 {{ catalogImages }}장 · 카드 정보는 검색할 수 있고, 기준 이미지가 있는 카드만 사진 비교할 수 있습니다. 10초마다 진행 상황을 갱신합니다.</p>
            <table><thead><tr><th>언어</th><th>완료 세트</th><th>수집 대상 카드</th><th>저장·색인 완료</th><th>재시도</th><th>정보만 제공</th></tr></thead><tbody><tr v-for="row in fullImport.languages" :key="row.language"><td>{{ row.language }}</td><td>{{ row.completeSets }} / {{ row.sets }}</td><td>{{ row.expectedCards }}</td><td>{{ row.savedCards }}</td><td>{{ row.failedCards }}</td><td>{{ row.missingImages }}</td></tr></tbody></table>
        </section>
        <form @submit.prevent="load(true)"><input v-model="query" placeholder="카드 이름·번호·세트 검색" aria-label="DB 카드 검색" /><button>DB 검색</button></form>
        <label class="upload">편집한 카드 사진으로 비교 <input type="file" accept="image/*" @change="upload" :disabled="busy" /></label>
        <p v-if="busy" role="status">DB 이미지 후보와 AI 특징을 비교하는 중…</p>
        <section v-if="preview" class="comparison">
            <figure><img :src="preview" alt="비교할 사진" /><figcaption>비교할 사진</figcaption></figure>
            <figure v-for="card in matches" :key="card.id"><img :src="card.image" :alt="card.name" /><figcaption>{{ card.name }}<br />{{ card.clue }}<br />{{ priceSummary(card) }}</figcaption></figure>
        </section>
        <details v-if="matches[0]?.recognition" open class="recognition-details">
            <summary>OCR·MobileNet 비교 근거 (유사도 점수이며 일치 확률이 아닙니다)</summary>
            <p>검색 방식: {{ matches[0].recognition.method === 'ocr+edges' ? 'OCR 글자 검색 + 이미지 확인' : 'TensorFlow.js MobileNet 이미지 비교' }} · DB 특징 {{ matches[0].recognition.indexedCards }}장</p>
            <p v-if="matches[0].recognition.method === 'mobilenet'">이미지 후보 {{ matches[0].recognition.candidateCount }}장을 MobileNet으로 비교했습니다. <span v-for="card in matches" :key="card.id">{{ card.name }}: {{ card.matchScore.toFixed(3) }} </span></p>
            <p>읽은 이름 영역: {{ matches[0].recognition.ocr.title || '읽지 못함' }}<br />읽은 번호 영역: {{ matches[0].recognition.ocr.footer || '읽지 못함' }}</p>
            <div class="edge-proof"><figure><img :src="'data:image/png;base64,'+matches[0].recognition.queryEdge" alt="입력 사진 OpenCV 윤곽선" /><figcaption>입력 사진 윤곽선</figcaption></figure><figure v-for="card in matches" :key="card.id"><img :src="card.edgeImage" :alt="card.name+' DB 윤곽선'" /><figcaption>{{ card.name }} · 윤곽 {{ card.edgeScore.toFixed(3) }} · OCR {{ card.ocrScore.toFixed(3) }}</figcaption></figure></div>
        </details>
        <div class="cards"><article v-for="card in cards" :key="card.id">
            <img v-if="card.image" :src="card.image" :alt="card.name" loading="lazy" />
            <span v-else class="image-unavailable">기준 이미지 없음 · 카드 정보만 제공</span>
            <b>{{ card.name }}</b><span>{{ card.clue }}</span><small>{{ priceSummary(card) }}</small>
            <button :disabled="busy || !card.image" @click="compareReference(card)">이 기준 이미지로 비교 테스트</button>
        </article></div>
        <button v-if="cards.length && hasMore" @click="load(false)">다음 카드 더 보기</button>
        <p>자료 출처: <a href="https://tcgdex.net" target="_blank" rel="noopener noreferrer">TCGdex</a> · <a href="https://pokemoncard.co.kr/cards" target="_blank" rel="noopener noreferrer">포켓몬코리아</a>. Pokémon 이미지의 권리는 각 권리자에게 있습니다. 해외 참고 가격이며 국내 한국어판 시세가 아닙니다.</p>
    </main>
</template>
<script>
import {fileImage,loadImage,imageCanvas} from '@/lib/pocketbook'
import {matchCatalog,normalizeCatalog,priceSummary} from '@/lib/cardCatalog'
import {rankImages} from '@/lib/cardVision'
export default {
    data:()=>({cards:[],query:'',status:'DB 확인 중…',busy:false,matches:[],preview:'',hasMore:false,job:0,matchAbort:null,fullImport:null,catalogImages:0,progressTimer:null}),
    computed:{importStatus(){const worker=this.fullImport?.worker;if(worker&&['running','discovering'].includes(worker.status)&&Date.now()-new Date(worker.updatedAt).getTime()>120000)return '작업 연결 확인 필요';return ({discovering:'세트 목록 확인 중',running:'수집 중',complete:'수집 완료',partial:'일부 누락 · 재시도 필요',paused:'일시 정지',failed:'작업 중단'})[worker?.status]||'대기 중'}},
    mounted(){this.load(true);this.progressTimer=setInterval(()=>this.refreshProgress(),10000)},beforeUnmount(){this.job++;this.matchAbort?.abort();clearInterval(this.progressTimer)},
    methods:{
        priceSummary,
        async refreshProgress(){try{const {data}=await this.$axios.get('/cards/catalog/status');this.fullImport=data.fullImport;this.catalogImages=data.cards}catch{/* Keep the last successful progress snapshot. */}},
        async load(reset){
            try {
                const {data:health}=await this.$axios.get('/cards/catalog/status')
                this.fullImport=health.fullImport
                this.catalogImages=health.cards
                const {data}=await this.$axios.get('/cards/catalog',{params:{q:this.query,limit:24,offset:reset?0:this.cards.length}})
                const next=normalizeCatalog(data);this.cards=reset?next:this.cards.concat(next);this.hasMore=next.length===24
                this.status=`MySQL 기준 이미지 ${health.cards}장 · 최근 동기화: ${health.lastSync?.status||'없음'}`
            }catch(error){this.status=error.response?.data?.error||'DB 연결을 확인해주세요.'}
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
            try{const image=await loadImage(card.image);if(job===this.job)await this.compare(imageCanvas(image,900,1260),job)}
            catch(error){if(job===this.job)this.status=error.message}
        },
        async compare(canvas,job=this.beginComparison()){
            if(job!==this.job)return
            this.matchAbort?.abort()
            const controller=new AbortController();this.matchAbort=controller
            const current=()=>job===this.job
            this.preview=canvas.toDataURL('image/jpeg',.94);this.busy=true;this.matches=[]
            try{const matches=await matchCatalog(canvas,this.$axios,rankImages,current,controller.signal);if(current()){this.matches=matches;this.status=matches.length?(matches[0].recognition?.method==='ocr+edges'?'OCR 글자를 기반으로 찾은 후보입니다. 아래 비교 근거를 확인해주세요.':'글자를 확정하지 못해 TensorFlow.js MobileNet 이미지 비교로 찾은 후보입니다. 직접 확인해주세요.'):'일치 후보가 없습니다. 위에서 카드 수집 진행 상황을 확인해주세요.'}}
            catch(error){if(current())this.status=error.message}
            finally{if(current()){this.busy=false;this.matchAbort=null}}
        }
    }
}
</script>
<style scoped>
.image-unavailable{display:flex;align-items:center;justify-content:center;aspect-ratio:5/7;background:#f1f4ed;padding:16px;text-align:center;color:#52644f}
.import-progress{padding:16px;background:#edf2e9;border-radius:12px;overflow-x:auto}.import-progress table{width:100%;border-collapse:collapse;text-align:left}.import-progress th,.import-progress td{padding:6px;border-bottom:1px solid #ccd5c8}
.edge-proof{display:flex;gap:16px;flex-wrap:wrap}.edge-proof figure{margin:0;max-width:180px}.edge-proof img{width:128px;height:180px;background:#000;object-fit:contain}.edge-proof figcaption{font-size:12px}.recognition-details{padding:16px;background:#f0f3ed;margin:16px 0}
.catalog-page{max-width:1100px;margin:auto;padding:24px;color:#304439;background:#fff}
.catalog-page form{display:flex;gap:8px;margin:16px 0}.catalog-page input,.catalog-page button{border:1px solid #b7c2b3;padding:10px;border-radius:8px}.catalog-page button{background:#edf2e9;cursor:pointer}.upload{display:block;margin:16px 0}.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:16px}.cards article{display:flex;flex-direction:column;gap:7px}.cards img{width:100%;aspect-ratio:5/7;object-fit:contain}.cards small{font-size:11px}.comparison{display:flex;gap:16px;flex-wrap:wrap;background:#f1f4ed;padding:16px;margin:16px 0}.comparison figure{margin:0;flex:1;min-width:150px;max-width:240px}.comparison img{width:100%;height:240px;object-fit:contain}.comparison figcaption{font-size:12px}
</style>
