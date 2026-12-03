<template>
    <dialog ref="dialog" class="collection-tracker" aria-labelledby="tracker-title" @close="onClosed">
        <header class="dialog-heading">
            <div><p class="eyebrow">MY COLLECTION · TRAINER LOG</p><h2 id="tracker-title">수집 관리</h2></div>
            <button type="button" @click="finish">닫기</button>
        </header>
        <div class="tracker-body">
            <div class="switcher" role="group" aria-label="관리할 목록">
                <button type="button" :aria-pressed="panel==='wishes'" @click="panel='wishes'">위시리스트 {{ wishlist.length }}</button>
                <button type="button" :aria-pressed="panel==='sets'" @click="panel='sets'">세트 수집률</button>
            </div>
            <p v-if="feedback" role="alert">{{ feedback }}</p>

            <section v-if="panel==='wishes'" aria-label="위시리스트">
                <h3>갖고 싶은 카드</h3>
                <p v-if="!wishlist.length" class="hint">카드를 검색해 위시리스트에 담아보세요.</p>
                <ul v-else class="card-list" aria-label="저장한 카드">
                    <li v-for="card in wishlist" :key="card.id">
                        <img v-if="card.image" :src="card.image" :alt="card.name" loading="lazy" />
                        <div><b>{{ card.name }}</b><small>{{ printing(card) }} · 보유 {{ copies(card) }}장</small></div>
                        <button type="button" :disabled="disabled" :aria-label="card.name+' 위시리스트에서 빼기'" @click="toggleWish(card)">빼기</button>
                    </li>
                </ul>
                <h3>카드 찾기</h3>
                <form @submit.prevent="searchCards(true)">
                    <label>카드 이름·번호·세트<input v-model="query" maxlength="100" required /></label>
                    <label>검색 언어<select v-model="searchLanguage"><option value="all">전체</option><option v-for="(label,code) in languages" :key="code" :value="code">{{ label }}</option></select></label>
                    <button class="primary" type="submit">카드 검색</button>
                </form>
                <p role="status">{{ searchPage.message }}</p>
                <ul v-if="searchPage.rows.length" class="card-list" aria-label="검색된 카드">
                    <li v-for="card in searchPage.rows" :key="card.id">
                        <img v-if="card.image" :src="card.image" :alt="card.name" loading="lazy" />
                        <div><b>{{ card.name }}</b><small>{{ printing(card) }} · 보유 {{ copies(card) }}장</small></div>
                        <button type="button" :aria-pressed="hasWish(card)" :disabled="disabled" @click="toggleWish(card)">{{ hasWish(card)?'담은 카드':'위시에 담기' }}</button>
                    </li>
                </ul>
                <button v-if="searchPage.hasMore" type="button" :disabled="searchPage.busy" @click="searchCards(false)">{{ searchPage.pending?'검색 계속':'검색 결과 더 보기' }}</button>
            </section>

            <section v-else aria-label="세트 수집률">
                <h3>관심 세트 <small>{{ trackedSets.length }}개</small></h3>
                <p v-if="!trackedSets.length" class="hint">세트를 조회하고 관심 세트에 추가하면 다시 찾아볼 수 있어요.</p>
                <ul v-else class="saved-sets">
                    <li v-for="set in trackedSets" :key="set.language+':'+set.setCode">
                        <button type="button" @click="openSet(set)">{{ set.setName || set.setCode }} · {{ set.setCode }} · {{ languages[set.language] }}</button>
                        <button type="button" :disabled="disabled" :aria-label="set.setCode+' 관심 세트 해제'" @click="removeTracked(set)">해제</button>
                    </li>
                </ul>
                <form @submit.prevent="loadSet(true)">
                    <label>세트 코드<input v-model="setCode" placeholder="예: SV5K" maxlength="40" required /></label>
                    <label>세트 언어<select v-model="setLanguage"><option v-for="(label,code) in languages" :key="code" :value="code">{{ label }}</option></select></label>
                    <button class="primary" type="submit">세트 조회</button>
                </form>
                <p role="status">{{ setPage.message }}</p>
                <template v-if="setPage.set">
                    <div class="set-heading">
                        <h3>{{ setPage.set.name || setPage.set.id }} <small>{{ setPage.set.id }} · {{ languages[setPage.set.language] }}</small></h3>
                        <button type="button" :aria-pressed="isTracked" :disabled="disabled" @click="toggleTracked">{{ isTracked?'관심 세트 해제':'관심 세트 추가' }}</button>
                    </div>
                    <div class="set-summary" aria-live="polite">
                        <template v-if="setExact">
                            <b>수집률 {{ percent }}%</b> · API 목록 {{ progress.total }}종 중 {{ progress.owned }}종 보유
                            <progress :value="progress.owned" :max="progress.total" aria-label="세트 수집률"></progress>
                        </template>
                        <template v-else>
                            <b>{{ setPage.partial?'일부 카드만 확인됨':'확인한 카드' }}</b> · {{ progress.total }}종 중 {{ progress.owned }}종 보유
                            <small>전체 목록을 확인하면 수집률을 표시해요.</small>
                        </template>
                    </div>
                    <h4>확인한 미보유 카드 {{ progress.missing.length }}종</h4>
                    <ul v-if="progress.missing.length" class="card-list" aria-label="미보유 카드">
                        <li v-for="card in progress.missing" :key="card.id">
                            <img v-if="card.image" :src="card.image" :alt="card.name" loading="lazy" />
                            <div><b>{{ card.name }}</b><small>{{ printing(card) }}</small></div>
                            <button type="button" :aria-pressed="hasWish(card)" :disabled="disabled" @click="toggleWish(card)">{{ hasWish(card)?'담은 카드':'위시에 담기' }}</button>
                        </li>
                    </ul>
                    <p v-else-if="setExact" class="hint">조회한 세트의 모든 판본을 보유하고 있어요.</p>
                </template>
                <button v-if="setPage.hasMore" type="button" :disabled="setPage.busy" @click="loadSet(false)">{{ setPage.pending?'세트 조회 계속':'다음 카드 확인' }}</button>
            </section>
        </div>
    </dialog>
</template>

<script>
import {normalizeCatalog,printingLabel,searchCatalogPage} from '@/lib/cardCatalog'
import {catalogKey,ownedSetProgress} from '@/lib/collectionTools'
import {catalogIdFor} from '@/lib/cardDetail'

const languages={ko:'한국어',ja:'일본어',en:'영어'}
function validRemoteCard(card){
    return typeof card?.id==='string'&&Object.hasOwn(languages,card.language)&&
        catalogIdFor({catalogId:card.id})===card.id&&card.id.split(':')[1]===card.language
}
function emptyPage(params=null){
    return {params,rows:[],offset:0,hasMore:false,pending:false,partial:false,busy:false,done:false,controller:null,set:null,total:null,message:''}
}
function sameCode(a,b){return typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase()}
function sameSet(a,b){return a.language===b.language&&sameCode(a.setCode,b.setCode)}

export default {
    props:{
        cards:{type:Array,required:true},wishlist:{type:Array,required:true},trackedSets:{type:Array,required:true},disabled:Boolean
    },
    emits:['update:wishlist','update:trackedSets'],
    data(){
        return {languages,panel:'wishes',query:'',searchLanguage:'all',setCode:'',setLanguage:'ko',searchPage:emptyPage(),setPage:emptyPage(),feedback:''}
    },
    computed:{
        copyCounts(){
            const counts=new Map()
            for(const card of this.cards){
                const id=catalogKey(card)
                if(id)counts.set(id,(counts.get(id)||0)+1)
            }
            return counts
        },
        wishKeys(){return new Set(this.wishlist.map(catalogKey).filter(Boolean))},
        progress(){return ownedSetProgress(this.cards,this.setPage.rows)},
        setExact(){return this.setPage.done&&!this.setPage.partial&&this.progress.total>0},
        percent(){return this.setExact?Math.floor(100*this.progress.owned/this.progress.total):null},
        activeSet(){
            const set=this.setPage.set
            return set?{language:set.language,setCode:set.id,setName:set.name||set.id}:null
        },
        isTracked(){return Boolean(this.activeSet&&this.trackedSets.some(set=>sameSet(set,this.activeSet)))}
    },
    beforeUnmount(){this.cancelPages()},
    methods:{
        open(){if(!this.$refs.dialog.open)this.$refs.dialog.showModal()},
        cancelPages(){
            for(const field of ['searchPage','setPage']){
                this[field].controller?.abort()
                this[field]=emptyPage()
            }
        },
        finish(){this.cancelPages();if(this.$refs.dialog.open)this.$refs.dialog.close()},
        onClosed(){if(!this.$refs.dialog.open){this.cancelPages();this.feedback=''}},
        printing:printingLabel,
        copies(card){return this.copyCounts.get(catalogKey(card))||0},
        hasWish(card){return this.wishKeys.has(catalogKey(card))},
        toggleWish(card){
            if(this.disabled||!validRemoteCard(card))return
            this.feedback=''
            const key=catalogKey(card)
            if(this.wishKeys.has(key)){this.$emit('update:wishlist',this.wishlist.filter(item=>catalogKey(item)!==key));return}
            if(this.wishlist.length>=200){this.feedback='위시리스트에는 카드 200종까지 담을 수 있어요.';return}
            const {id,name,language,setCode,setName,number,source}=card
            const proxy='/api/cards/catalog/remote/'+encodeURIComponent(id)+'/image'
            this.$emit('update:wishlist',[...this.wishlist,{id,name,language,setCode:setCode||'',setName:setName||'',number:number||'',image:card.image===proxy?proxy:null,source:source||null}])
        },
        removeTracked(set){
            if(!this.disabled)this.$emit('update:trackedSets',this.trackedSets.filter(item=>!sameSet(item,set)))
        },
        toggleTracked(){
            if(this.disabled||!this.activeSet)return
            this.feedback=''
            if(this.isTracked){this.removeTracked(this.activeSet);return}
            if(this.trackedSets.length>=20){this.feedback='관심 세트는 20개까지 저장할 수 있어요.';return}
            this.$emit('update:trackedSets',[...this.trackedSets,this.activeSet])
        },
        openSet(set){this.setCode=set.setCode;this.setLanguage=set.language;return this.loadSet(true)},
        searchCards(reset){return this.loadPage('searchPage',reset?{q:this.query.trim(),language:this.searchLanguage}:null)},
        loadSet(reset){return this.loadPage('setPage',reset?{setCode:this.setCode.trim(),language:this.setLanguage}:null)},
        async loadPage(field,params){
            if(!this.$refs.dialog.open)return
            const forSet=field==='setPage'
            if(params){
                this[field].controller?.abort()
                this[field]=emptyPage(params)
                this.feedback=''
            }
            const state=this[field]
            if(state.busy||(!params&&!state.hasMore))return
            if(!(forSet?state.params.setCode:state.params.q)){
                state.message=forSet?'조회할 세트 코드를 입력해주세요.':'카드 검색어를 입력해주세요.'
                return
            }
            const controller=new AbortController()
            const request={...state.params,limit:forSet?24:12,offset:state.offset}
            state.controller=controller
            state.busy=true
            state.message='원본 카드 목록을 조회하고 있어요…'
            try{
                const data=forSet
                    ? (await this.$axios.get('/cards/catalog/set',{params:request,signal:controller.signal})).data
                    : await searchCatalogPage(this.$axios,request,controller.signal)
                if(controller.signal.aborted)return
                if(forSet&&(!sameCode(data.set?.id,request.setCode)||data.set.language!==request.language))throw Error('세트가 일치하지 않습니다.')
                if(forSet)state.set=data.set
                if(data.pending===true){
                    state.pending=true
                    state.hasMore=true
                    state.message=data.errors?.some(error=>error.reason==='upstream-unavailable')
                        ?'원천 조회가 일시적으로 실패했습니다. 계속을 누르면 같은 위치에서 다시 조회해요.'
                        :'원본 목록을 확인 중입니다. 계속을 누르면 같은 위치에서 이어서 조회해요.'
                    return
                }
                state.partial=state.partial||data.partial===true||Boolean(data.errors?.length)
                if(forSet && request.offset>0){
                    const prefix=data.prefixIds
                    if(!Array.isArray(prefix)||prefix.length!==state.rows.length||state.rows.some((row,index)=>row.id!==prefix[index])){
                        Object.assign(state,emptyPage(state.params))
                        state.partial=true
                        state.message='앞서 확인한 카드 목록이 달라졌습니다. 세트를 처음부터 다시 조회해주세요.'
                        return
                    }
                }
                if(typeof data.hasMore!=='boolean'||(data.hasMore&&(!Number.isSafeInteger(data.nextOffset)||data.nextOffset<=state.offset)))throw Error('다음 페이지를 확인할 수 없습니다.')
                const rows=new Map(state.rows.map(card=>[card.id,card]))
                const normalized=normalizeCatalog(data)
                if(normalized.length!==data.cards.length)state.partial=true
                for(const card of normalized){
                    if(!validRemoteCard(card)||
                       (request.language!=='all'&&card.language!==request.language)||(forSet&&!sameCode(card.setCode,request.setCode))){
                        state.partial=true
                        continue
                    }
                    rows.set(card.id,card)
                }
                state.rows=[...rows.values()]
                state.pending=false
                state.hasMore=data.hasMore
                state.offset=data.nextOffset
                state.done=!state.hasMore
                if(forSet&&data.total!=null){
                    if(!Number.isSafeInteger(data.total)||data.total<0||(state.total!=null&&state.total!==data.total))state.partial=true
                    state.total=data.total
                }
                if(forSet&&state.done&&data.total!==rows.size)state.partial=true
                state.message=state.partial?'원천 일부를 확인하지 못했습니다. 처음부터 다시 조회할 수 있어요.':
                    rows.size?(state.hasMore?'다음 페이지에 카드가 더 있어요.':'목록 조회를 마쳤어요.'):'원본에 조회된 카드가 없습니다.'
            }catch(error){
                if(!controller.signal.aborted){
                    state.done=false
                    state.message='목록 조회에 실패했습니다. '+(error.response?.data?.error||'다시 조회해주세요.')
                }
            }finally{
                if(!controller.signal.aborted){state.busy=false;state.controller=null}
            }
        }
    }
}
</script>

<style scoped>
.collection-tracker{position:fixed;inset:0;margin:auto;width:min(42rem,calc(100vw - 24px));max-height:calc(100dvh - 32px);padding:0;border:1px solid var(--line,#e5e6dd);border-radius:16px;background:var(--paper,#faf9f5);color:var(--ink,#293d36);overflow:auto}
.collection-tracker::backdrop{background:rgb(41 61 54 / 36%)}
.dialog-heading,.set-heading,.switcher,.saved-sets li,.card-list li,form{display:flex;align-items:center;gap:8px}
.dialog-heading{position:sticky;top:0;z-index:1;justify-content:space-between;background:var(--paper,#faf9f5);border-bottom:1px solid var(--line,#e5e6dd);padding:12px 16px}
.tracker-body{padding:16px}.eyebrow,h2,h3,h4,p{margin:0}.eyebrow{font-size:12px;letter-spacing:.12em}
.switcher,form,.set-heading{flex-wrap:wrap}.switcher{margin-bottom:16px}.set-heading{justify-content:space-between}
section{display:grid;gap:12px;min-width:0}section h3{font-size:18px}.hint,small{font-size:13px}
form{align-items:flex-end}label{display:grid;gap:4px;font-size:13px;min-width:0}label:first-child{flex:1 1 12rem}
input,select,button{font:inherit;min-width:0;min-height:var(--touch-size,44px);border:1px solid var(--line,#e5e6dd);border-radius:8px;background:white;color:inherit;padding:8px}
input,select{width:100%;min-width:0;box-sizing:border-box}button{cursor:pointer}button:disabled{opacity:.45;cursor:default}
button:enabled:hover{border-color:var(--green,#315b47)}button.primary,button[aria-pressed=true]{background:var(--green,#315b47);color:white}
:focus-visible{outline:2px solid var(--green,#315b47);outline-offset:2px}
.card-list,.saved-sets{list-style:none;margin:0;padding:0}.card-list li,.saved-sets li{padding:8px 0;border-bottom:1px solid var(--line,#e5e6dd)}
.card-list li div,.saved-sets li button:first-child{min-width:0;flex:1;overflow-wrap:anywhere}.card-list img{width:36px;height:50px;object-fit:contain}.card-list small,.set-summary small{display:block}.card-list li button{flex:none}
.set-summary{padding:12px;border:1px solid var(--line,#e5e6dd);border-radius:8px;background:white}
progress{display:block;width:100%;margin-top:8px;accent-color:var(--green,#315b47)}[role=status]:empty{display:none}
.dialog-heading>div,.tracker-body,.set-summary{min-width:0;overflow-wrap:anywhere}
.dialog-heading>button{flex-shrink:0;min-width:var(--touch-size,44px)}
.saved-sets li,.card-list li{flex-wrap:wrap}
.card-list img{flex-shrink:0}
@media(max-width:480px){input,select{font-size:16px}.card-list li>button{margin-left:auto}form>label{flex:1 1 100%}}
</style>
