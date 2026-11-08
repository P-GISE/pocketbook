<template>
    <dialog ref="dialog" class="reference-editor" aria-labelledby="reference-editor-title" @close="onClose">
        <div v-if="card" class="editor-content">
            <div class="editor-heading">
                <div><p>내 카드 · {{ card.name }}</p><h2 id="reference-editor-title">연결된 판본 수정</h2></div>
                <button type="button" aria-label="판본 수정 닫기" @click="finish">닫기</button>
            </div>
            <form class="editor-search" @submit.prevent="search(true)">
                <label>카드 이름·번호·세트<input v-model="query" maxlength="100" /></label>
                <label>언어<select v-model="language" @change="search(true)">
                    <option value="all">전체 언어</option><option value="ko">한국어</option>
                    <option value="ja">일본어</option><option value="en">영어</option>
                </select></label>
                <button type="submit">판본 검색</button>
            </form>
            <p v-if="status" role="status">{{ status }}</p>
            <ul v-if="results.length" class="editor-results" aria-label="정정할 판본">
                <li v-for="item in results" :key="item.id">
                    <button type="button" :aria-pressed="choice?.id === item.id" @click="select(item)">
                        <img v-if="item.image" :src="item.image" :alt="item.name + ' 기준 이미지'" loading="lazy" />
                        <span><strong>{{ item.name }}</strong><small>{{ describePrinting(item) }}</small>
                            <small v-if="!item.image">카드 정보만 제공</small>
                            <small v-if="choice?.id === item.id">선택됨</small></span>
                    </button>
                </li>
            </ul>
            <button v-if="hasMore" type="button" :disabled="Boolean(busy)" @click="search(false)">
                {{ pending ? '검색 계속' : '다음 판본 더 보기' }}
            </button>
            <section v-if="choice" class="editor-selection" aria-label="내 사진과 선택한 판본">
                <h3>{{ choice.name }}</h3>
                <p>{{ describePrinting(choice) }}</p>
                <div class="editor-photos">
                    <figure><img v-if="photo" :src="photo" alt="보관한 촬영 사진" /><span v-else>촬영 사진 없음</span><figcaption>내 촬영 사진</figcaption></figure>
                    <figure><img v-if="choice.image" :src="choice.image" :alt="choice.name + ' 선택 이미지'" /><span v-else>기준 이미지 없음</span><figcaption>선택한 판본</figcaption></figure>
                </div>
                <button v-if="photo && choice.image" type="button" :disabled="Boolean(busy)" @click="compare">내 사진과 비교</button>
                <p v-if="comparison" role="status">{{ comparison }}</p>
                <p v-if="!canApply">이 판본에는 표시할 사진이 없습니다. 이미지가 있는 판본을 선택해주세요.</p>
                <p v-else>언어와 번호를 확인한 뒤 선택한 판본으로 수정하세요. 내 사진과 메모는 보존됩니다.</p>
            </section>
            <div class="editor-actions">
                <button type="button" @click="finish">취소</button>
                <button type="button" class="primary" :disabled="!canApply || Boolean(busy)" @click="apply">선택한 판본으로 수정</button>
            </div>
        </div>
    </dialog>
</template>

<script>
import { imageCanvas, loadImage } from '@/lib/pocketbook'
import { capturedPhoto, matchCatalog, normalizeCatalog, printingLabel, searchCatalogPage } from '@/lib/cardCatalog'
import { rankImages } from '@/lib/cardVision'

function state() {
    return {card:null,query:'',language:'all',params:null,results:[],choice:null,status:'',comparison:'',
        pending:false,hasMore:false,offset:0,job:0,controller:null,busy:''}
}

export default {
    emits:['save'],
    data:state,
    computed:{
        photo() {
            return capturedPhoto(this.card,this.choice?.image)
        },
        canApply() {
            return Boolean(this.choice && (this.card?.imageChoice!=='reference' || this.choice.image || this.photo))
        }
    },
    beforeUnmount(){ this.reset() },
    methods:{
        describePrinting(item){ return printingLabel(item) },
        reset() {
            this.controller?.abort()
            Object.assign(this,state(),{job:this.job+1})
        },
        open(card) {
            if(!card)return
            this.reset()
            this.card=card
            this.query=card.name || ''
            this.language=['ko','ja','en'].includes(card.language) ? card.language : 'all'
            if(!this.$refs.dialog.open)this.$refs.dialog.showModal()
        },
        onClose(){ if(!this.$refs.dialog.open)this.reset() },
        finish() {
            this.reset()
            if(this.$refs.dialog?.open)this.$refs.dialog.close()
        },
        begin(kind) {
            this.controller?.abort()
            const controller=new AbortController(),job=++this.job
            this.controller=controller
            this.busy=kind
            return {signal:controller.signal,current:()=>job===this.job && this.$refs.dialog?.open}
        },
        async search(reset) {
            if(!this.card || (!reset && (!this.hasMore || this.busy)))return
            const {signal,current}=this.begin('search')
            if(reset){
                this.params={q:this.query.trim(),language:this.language}
                this.results=[];this.choice=null;this.comparison=''
                this.pending=false;this.hasMore=false;this.offset=0
            }
            try{
                if(!this.params?.q){this.status='검색어를 입력해주세요.';return}
                this.status='판본을 검색하고 있습니다…'
                const params={...this.params,limit:12,offset:this.offset}
                const data=await searchCatalogPage(this.$axios,params,signal)
                if(!current())return
                this.pending=data.pending===true
                if(this.pending){this.hasMore=true;this.status='검색 계속을 누르면 같은 위치에서 이어집니다.';return}
                const byId=new Map(this.results.map(item=>[item.id,item]))
                for(const item of normalizeCatalog(data))byId.set(item.id,item)
                this.results=[...byId.values()]
                this.hasMore=data.hasMore===true && Number.isInteger(data.nextOffset) && data.nextOffset>params.offset
                this.offset=data.nextOffset
                this.status=this.results.length ? `검색한 판본 ${this.results.length}종. 연결할 판본을 선택하세요.` : '검색 결과가 없습니다.'
                if(data.partial)this.status+=' 일부 원본을 조회하지 못했습니다.'
            }catch(error){if(current() && !signal.aborted)this.status=error.response?.data?.error || '판본 검색에 실패했습니다. 다시 시도해주세요.'}
            finally{if(current()){this.busy='';this.controller=null}}
        },
        select(item) {
            const choice=this.results.find(result=>result.id===item.id)
            if(!choice)return
            this.controller?.abort()
            this.job++;this.controller=null;this.busy=''
            this.choice=choice
            this.comparison=''
        },
        async compare() {
            if(!this.photo || !this.choice?.image || this.busy)return
            const choice=this.choice,{signal,current}=this.begin('compare')
            this.comparison='촬영 사진을 선택한 판본과 비교하고 있습니다…'
            try{
                const image=await loadImage(this.photo)
                if(!current())return
                const matches=await matchCatalog(imageCanvas(image,900,1260),this.$axios,rankImages,current,signal,choice.id)
                if(!current())return
                const match=matches.find(result=>result.id===choice.id)
                this.comparison=match ? '사진 비교 기준을 통과했습니다. 언어와 번호를 확인해주세요.' : '사진 유사도가 충분하지 않습니다. 언어와 번호를 직접 확인해주세요.'
                if(match?.warnings?.length)this.comparison+=' '+match.warnings.join(' ')
            }catch(error){if(current() && !signal.aborted)this.comparison=error.message || '사진 비교에 실패했습니다.'}
            finally{if(current()){this.busy='';this.controller=null}}
        },
        apply() {
            if(this.canApply && !this.busy)this.$emit('save',{id:this.card.id,match:this.choice})
        }
    }
}
</script>

<style scoped>
.reference-editor { position:fixed; inset:0; margin:auto; width:min(760px,calc(100vw - 24px)); max-height:calc(100dvh - 24px); overflow:auto; border:1px solid var(--line); border-radius:16px; padding:0; color:var(--ink); }
.reference-editor::backdrop { background:color-mix(in srgb,var(--ink) 48%,transparent); }
.editor-content { display:grid; gap:12px; padding:24px; min-width:0; overflow-wrap:anywhere; }
.editor-heading,.editor-actions,.editor-search { display:flex; flex-wrap:wrap; align-items:end; gap:8px; }
.editor-heading { justify-content:space-between; align-items:center; }
.editor-heading p,.editor-content small { font-size:12px; }
.editor-content h2 { font-size:22px; }
.editor-content button,.editor-content select,.editor-content input { min-width:0;min-height:var(--touch-size,44px);max-width:100%;border:1px solid var(--line); border-radius:8px; padding:9px 13px; color:var(--ink); font:inherit; }
.editor-content button { background:white; cursor:pointer; }
.editor-content button:hover,.editor-content button[aria-pressed="true"] { background:var(--paper); border-color:var(--green); }
.editor-content button:disabled { opacity:.45; cursor:default; }
.editor-content :focus-visible { outline:2px solid var(--green); outline-offset:2px; }
.editor-content .primary { background:var(--green); color:white; }
.editor-content .primary:hover { background:var(--green); }
.editor-search label { display:grid; gap:4px; font-size:13px; min-width:0; }
.editor-search label:first-child { flex:1 1 180px; }
.editor-results { display:grid; gap:4px; padding:0; list-style:none; max-height:230px; overflow:auto; }
.editor-results button { display:flex; align-items:center; gap:12px; width:100%; text-align:left; }
.editor-results img { width:36px; height:50px; object-fit:contain; }
.editor-results img { flex-shrink:0; }
.editor-results span,.editor-heading>div { min-width:0; }
.editor-heading>button { min-width:var(--touch-size,44px);flex-shrink:0; }
.editor-results small { display:block; overflow-wrap:anywhere; }
.editor-selection { display:grid; justify-items:start; gap:8px; }
.editor-photos { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; width:100%; }
.editor-photos figure { display:grid; place-items:center; align-content:center; gap:4px; min-height:80px; margin:0; padding:8px; border:1px solid var(--line); border-radius:8px; }
.editor-photos img { max-width:100%; height:120px; object-fit:contain; }
.editor-actions { justify-content:end; }
@media(max-width:480px){.editor-content{padding:16px}.editor-search input{width:100%}.editor-search label{flex:1 1 100%}.editor-content input,.editor-content select{font-size:16px}}
</style>
