<template>
  <span class="community-share-entry">
    <button type="button" :disabled="disabled || !binder" @click="open"><i class="mdi mdi-share-variant-outline" aria-hidden="true"></i> 바인더 공유</button>
    <dialog ref="dialog" class="community community-share-dialog" aria-labelledby="community-share-title" @close="close" @cancel="close">
      <div class="community-heading"><div class="community-title-group"><i class="mdi mdi-share-variant-outline community-heading-icon" aria-hidden="true"></i><div><p class="community-eyebrow">내 컬렉션</p><h2 id="community-share-title">바인더 공유</h2></div></div><button type="button" class="community-close" @click="$refs.dialog.close()">닫기</button></div>
      <div class="share-binder-preview"><span class="share-binder-icon" :style="{backgroundColor:binder?.theme?.cover}" aria-hidden="true">▦</span><div><strong>{{ binder?.name }}</strong><p class="community-hint">카드와 포켓 배치를 함께 공유해요.</p></div><span v-if="shareReady" class="community-status" :data-state="share?'shared':'available'">{{ share?'공유 중':'비공개' }}</span><span v-else-if="!loading" class="community-status">상태 확인 필요</span></div>
      <p class="community-hint share-disclosure">링크를 아는 사람은 로그인 없이 볼 수 있어요. 개인 메모·매입 비용·다른 바인더는 공개하지 않습니다.</p>
      <p v-if="error" class="community-feedback community-feedback-error" role="alert">{{ error }} <button v-if="!shareReady" type="button" :disabled="loading" @click="open">공유 상태 다시 확인</button></p><p v-if="notice" class="community-feedback" role="status">{{ notice }}</p>
      <p v-if="loading" role="status">공유 상태를 확인하고 있어요…</p>
      <template v-else>
        <label v-if="link" class="share-link-field">공유 링크<input :value="link" readonly @focus="$event.target.select()" /></label>
        <p v-else-if="share" class="community-hint">기존 링크는 다시 표시하지 않습니다. 새 링크를 만들면 이전 링크는 사용할 수 없어요.</p>
        <div class="community-actions share-actions">
          <button v-if="link" type="button" :disabled="busy" @click="copy">링크 복사</button>
          <a v-if="link" class="community-back" :href="link" target="_blank" rel="noopener noreferrer">공유 화면 미리보기 <span aria-hidden="true">↗</span></a>
          <button type="button" class="primary" :disabled="busy || !shareReady" @click="generate">{{ busy ? '처리 중…' : share ? '새 링크 발급' : '공유 링크 만들기' }}</button>
          <button v-if="share" type="button" class="community-text-action" :disabled="busy" @click="revoke">공유 중지</button>
        </div>
        <p class="community-hint share-footer">공유를 중지해도 이미 시작한 대화는 유지됩니다.</p>
      </template>
    </dialog>
  </span>
</template>
<script>
import {markRaw} from 'vue'
import {accountState} from '@/lib/account-session'
import {createCommunityClient} from '@/lib/community-api'
import '@/assets/community.css'
export default {
  name:'BinderShare',props:{binder:Object,adapter:Object,disabled:Boolean},
  data:()=>({state:accountState,api:null,share:null,shareReady:false,link:'',busy:false,loading:false,error:'',notice:'',origin:typeof window==='undefined'?'':window.location.origin}),
  watch:{'binder.id'(){this.$refs.dialog?.close();this.close()},'state.user.id'(){this.$refs.dialog?.close();this.close()}},
  beforeUnmount(){this.close()},
  methods:{
    close(){this.api?.dispose();this.api=null;this.busy=false;this.loading=false;this.shareReady=false;this.link=''},
    async open(){
      this.close();this.error='';this.notice='';this.share=null
      const api=markRaw(createCommunityClient({ownerId:this.state.user?.id,currentOwner:()=>this.state.user?.id}));this.api=api
      this.$refs.dialog.showModal();this.loading=true
      try{const data=await api.shares();if(this.api===api){this.share=data.shares.find(share=>String(share.binderId)===String(this.binder.id)&&!share.revokedAt)||null;this.shareReady=true}}
      catch(error){if(this.api===api)this.error=error.message}
      finally{if(this.api===api)this.loading=false}
    },
    async generate(){
      if(this.busy||!this.shareReady)return;this.busy=true;this.error='';this.notice=''
      const api=this.api
      try{await this.adapter?.flush();if(this.api!==api)return;const data=await api.createShare(this.binder.id);if(this.api!==api)return;this.share=data.share;this.link=this.origin+'/shared/'+encodeURIComponent(data.token);this.notice='공유 링크를 만들었어요.'}
      catch(error){if(this.api===api)this.error=error.message}
      finally{if(this.api===api)this.busy=false}
    },
    async copy(){try{await navigator.clipboard.writeText(this.link);this.notice='링크를 복사했어요.'}catch{this.notice='링크 입력란을 선택해 직접 복사해주세요.'}},
    async revoke(){
      if(this.busy)return;this.busy=true;this.error='';const api=this.api
      try{await api.revokeShare(this.share.id);if(this.api!==api)return;this.share=null;this.link='';this.notice='공유를 중지했어요.'}
      catch(error){if(this.api===api)this.error=error.message}
      finally{if(this.api===api)this.busy=false}
    },
  },
}
</script>
