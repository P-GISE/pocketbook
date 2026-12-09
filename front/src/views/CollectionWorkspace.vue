<template>
  <div>
    <AdventureLoading v-if="loading && !adapter && status === 'loading'" />

    <details v-if="status==='error' || status==='conflict'" class="collection-save-notice" :open="status==='conflict' || !adapter || undefined">
      <summary>저장 확인 <span aria-hidden="true">!</span></summary>
      <div class="collection-status-actions" role="status" aria-live="polite">
      <span v-if="status==='error' || status==='conflict'">{{ message }}</span>
      <button v-if="status==='error'" @click="retry">{{ adapter ? '다시 저장' : '다시 불러오기' }}</button>
      <button v-if="adapter && adapter.dirty" @click="backup">변경 내용 백업</button>
      <button v-if="status==='conflict' || (!adapter && status==='error')" @click="reload">최신 자료 불러오기</button>
      </div>
    </details>
    <PocketbookView v-if="adapter" :key="generation" :inert="status==='conflict' || undefined" :collection-adapter="adapter" />
  </div>
</template>
<script>
import {markRaw} from 'vue'
import PocketbookView from './PocketbookView.vue'
import AdventureLoading from '@/components/account/AdventureLoading.vue'
import {getJourney} from '@/lib/trainerJourney'
import {accountState} from '@/lib/account-session'
import {STORAGE_KEY,parseCollectionBackup} from '@/lib/pocketbook'
import {collectionApi,createCollectionAdapter,readDraft,pendingCollections} from '@/lib/collection-sync'

// Warn even after navigating away from a failed save; drafts are retained per account.
if(typeof window!=='undefined') window.addEventListener('beforeunload',event=>{
  if(pendingCollections.size){event.preventDefault();event.returnValue=''}
})
export default {
  name:'CollectionWorkspace', components:{PocketbookView,AdventureLoading},
  data:()=>({owner:null,api:null,adapter:null,status:'loading',detail:'',generation:0,stopped:false,loading:false}),
  computed:{message(){return ({loading:'컬렉션을 불러오는 중…',saving:'저장 중…',saved:'저장됨',error:this.detail||'저장하지 못했어요. 다시 시도해주세요.',conflict:'다른 곳에서 변경된 내용이 있어요. 변경 내용을 백업한 뒤 최신 자료를 불러와주세요.'})[this.status]}},
  mounted(){this.owner=accountState.user?.id;this.load();window.addEventListener('focus',this.focus)},
  beforeUnmount(){this.stopped=true;this.adapter?.dispose();window.removeEventListener('focus',this.focus)},
  async beforeRouteLeave(){
    if(!this.adapter?.dirty)return true
    try{await this.adapter.flush();return true}catch{return confirm('아직 저장하지 못한 변경 내용이 있어요. 이동할까요? 변경 내용은 이 계정의 임시 자료로 보관됩니다.')}
  },
  methods:{
    active(){return !this.stopped&&accountState.user?.id===this.owner},
    sessionStorage(){try{return window.sessionStorage}catch{return null}},
    install(snapshot,raw,savedRaw){
      this.adapter?.dispose();this.generation++
      this.adapter=markRaw(createCollectionAdapter({ownerId:this.owner,revision:snapshot.revision,raw,savedRaw,
        api:this.api || collectionApi(this.owner),currentOwner:()=>accountState.user?.id,storage:this.sessionStorage(),
        onStatus:(status,detail)=>{if(this.active()){this.status=status;this.detail=detail||''}}}))
      this.status='saved'
      if(typeof window!=='undefined' && typeof window.dispatchEvent==='function' && typeof CustomEvent!=='undefined') {
        const collection=raw ? JSON.parse(raw) : null
        window.dispatchEvent(new CustomEvent('pocketbook:journey-theme',{detail:getJourney(collection?.cards?.length || 0).theme}))
      }
    },
    async load(){
      if(this.loading||!this.active())return
      this.loading=true;this.status='loading';this.detail=''
      try{
        const snapshot=await (this.api ||= markRaw(collectionApi(this.owner)))();if(!this.active())return
        const serverRaw=snapshot.collection===null?null:JSON.stringify(snapshot.collection)
        if(serverRaw!==null)parseCollectionBackup(serverRaw)
        const draft=readDraft(this.owner,this.sessionStorage())
        if(draft){
          parseCollectionBackup(draft.raw)
          this.install({...snapshot,revision:draft.revision},draft.raw,serverRaw)
          if(draft.revision!==snapshot.revision){this.status='conflict';this.adapter.dispose()}
          else this.adapter.flush().catch(()=>{})
          return
        }
        this.install(snapshot,serverRaw,serverRaw)
      }catch(error){if(this.active()){this.status='error';this.detail=error.message}}
      finally{this.loading=false}
    },
    async retry(){if(!this.adapter)return this.load();try{await this.adapter.flush()}catch{}},
    backup(){
      const raw=this.adapter?.getItem(STORAGE_KEY);if(!raw)return
      const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})),link=document.createElement('a')
      link.href=url;link.download='pocketbook-unsaved-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
    },
    async reload(){
      if(this.adapter?.dirty&&!confirm('저장하지 못한 변경 내용을 버리고 최신 자료를 불러올까요? 필요한 경우 먼저 백업해주세요.'))return
      this.adapter?.dispose();this.adapter=null
      pendingCollections.delete(this.owner)
      try{this.sessionStorage()?.removeItem('pocketbook-draft:'+this.owner)}catch{}
      await this.load()
    },
    async focus(){
      if(!this.active()||!this.adapter||this.loading||this.status==='conflict')return
      try{
        await this.adapter.flush()
        const snapshot=await (this.api ||= markRaw(collectionApi(this.owner)))()
        if(this.active()&&!this.adapter.dirty&&snapshot.revision!==this.adapter.revision)await this.load()
      }catch{}
    },
  }
}
</script>
<style scoped>
.collection-status-badge{display:inline-flex;align-items:center;min-width:54px;justify-content:center;max-width:170px;min-height:18px;padding:1px 6px;border:1px solid #e8e8e8;border-radius:999px;background:#fff;color:#555b57;font-size:10px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.collection-status-badge[data-status='error'],.collection-status-badge[data-status='conflict']{color:#8a3f3c;background:#fff9f8}
.collection-save-notice{position:fixed;right:16px;bottom:16px;z-index:30;max-width:calc(100vw - 32px);border:1px solid #e5d6bb;border-radius:12px;background:#fffdf5;color:#624b3f;box-shadow:0 3px 14px #263c5d14;font-size:12px}
.collection-save-notice>summary{display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:pointer;list-style:none}
.collection-save-notice>summary span{display:grid;place-items:center;width:16px;height:16px;border-radius:50%;background:#f2db99;font-weight:700}
.collection-save-notice>summary:focus-visible{outline:2px solid #263c5d;border-radius:12px}
.collection-save-notice[open]{width:340px}
.collection-status-actions{display:flex;justify-content:center;align-items:center;gap:8px;flex-wrap:wrap;padding:12px;border-top:1px solid #e5d6bb;background:transparent;color:#343936;font-size:12px;overflow-wrap:anywhere;text-align:center}
button{min-height:34px;padding:5px 10px;border:1px solid #e8e8e8;border-radius:7px;background:#fff;color:#171a18;cursor:pointer}
</style>
