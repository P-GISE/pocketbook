<template>
  <div>
    <div class="collection-status" role="status" aria-live="polite">
      <span>{{ message }}</span>
      <button v-if="status==='error'" @click="retry">다시 저장</button>
      <button v-if="adapter && adapter.dirty" @click="backup">변경 내용 백업</button>
      <button v-if="status==='conflict' || (!adapter && status==='error')" @click="reload">최신 자료 불러오기</button>
    </div>
    <PocketbookView v-if="adapter" :key="generation" :inert="status==='conflict' || undefined" :collection-adapter="adapter" />
  </div>
</template>
<script>
import {markRaw} from 'vue'
import PocketbookView from './PocketbookView.vue'
import {accountState} from '@/lib/account-session'
import {STORAGE_KEY,parseCollectionBackup} from '@/lib/pocketbook'
import {collectionApi,createCollectionAdapter,readDraft,pendingCollections} from '@/lib/collection-sync'

// Warn even after navigating away from a failed save; drafts are retained per account.
if(typeof window!=='undefined') window.addEventListener('beforeunload',event=>{
  if(pendingCollections.size){event.preventDefault();event.returnValue=''}
})
export default {
  name:'CollectionWorkspace', components:{PocketbookView},
  data:()=>({owner:null,adapter:null,status:'loading',detail:'',generation:0,stopped:false,loading:false}),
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
        api:collectionApi(this.owner),currentOwner:()=>accountState.user?.id,storage:this.sessionStorage(),
        onStatus:(status,detail)=>{if(this.active()){this.status=status;this.detail=detail||''}}}))
      this.status='saved'
    },
    async load(){
      if(this.loading||!this.active())return
      this.loading=true;this.status='loading';this.detail=''
      try{
        const snapshot=await collectionApi(this.owner)();if(!this.active())return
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
    async retry(){try{await this.adapter?.flush()}catch{}},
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
        const snapshot=await collectionApi(this.owner)()
        if(this.active()&&!this.adapter.dirty&&snapshot.revision!==this.adapter.revision)await this.load()
      }catch{}
    },
  }
}
</script>
<style scoped>
.collection-status{display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;padding:8px var(--page-gutter,16px);font-size:13px;overflow-wrap:anywhere;text-align:center;color:#496154;background:#f7f7f1}
button{min-height:var(--touch-size,44px);padding:7px 12px;border:1px solid #8d9c8c;border-radius:8px;background:white;color:#294537;cursor:pointer}
</style>
