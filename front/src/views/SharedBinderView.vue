<template>
  <main class="community community-page">
    <div class="community-heading community-page-heading"><div class="community-title-group"><i class="mdi mdi-book-open-page-variant-outline community-heading-icon" aria-hidden="true"></i><div><p class="community-eyebrow">공유 바인더 · 읽기 전용</p><h1>{{ payload?.binder.name || '공유 바인더' }}</h1></div></div><router-link class="community-back" to="/conversations">내 대화 <span aria-hidden="true">↗</span></router-link></div>
    <p v-if="loading" role="status">바인더를 불러오고 있어요…</p>
    <div v-if="error" class="community-feedback community-feedback-error" role="alert"><p>{{ error }}</p><button type="button" :disabled="loading" @click="load">다시 불러오기</button></div>
    <template v-if="payload">
      <div class="shared-summary"><div class="shared-cover" :style="{backgroundColor:payload.binder.theme?.cover}"><img v-if="payload.binder.theme?.image" :src="payload.binder.theme.image" alt="바인더 표지" referrerpolicy="no-referrer" /><span v-else aria-hidden="true">▦</span></div><div><p class="shared-owner">{{ payload.owner.nickname }}님의 바인더 <span class="community-count">{{ payload.cards.length }}장</span></p><p class="community-hint">{{ payload.binder.cols }} × {{ payload.binder.rows }} 포켓 · {{ payload.binder.pages.length }}쪽</p></div><p class="community-hint shared-note">마음에 드는 카드가 있다면<br />소유자에게 문의해보세요.</p></div>
      <p v-if="notice" class="community-feedback" role="status">{{ notice }}</p>
      <p v-if="!payload.cards.length" class="community-panel">아직 등록된 카드가 없어요.</p>
      <section v-for="(page,index) in payload.binder.pages" :key="index" class="community-panel shared-page" :aria-label="`${index+1}쪽`">
        <div class="shared-page-heading"><h2>{{ index+1 }}쪽</h2><span class="community-hint">{{ page.filter(id=>id!==null).length }} / {{ page.length }} 포켓</span></div>
        <div class="shared-scroll" tabindex="0" :aria-label="`${index+1}쪽 카드 목록, 좁은 화면에서 좌우 스크롤`">
          <div class="shared-pockets" :style="{'--pocket-columns':payload.binder.cols,backgroundColor:payload.binder.theme?.page}">
            <article v-for="(cardId,slot) in page" :key="slot" class="shared-pocket">
              <template v-if="cardById(cardId)">
                <img v-if="cardById(cardId).image" :src="cardById(cardId).image" :alt="cardById(cardId).name" loading="lazy" referrerpolicy="no-referrer" />
                <div v-else class="shared-no-image">사진 없음</div>
                <div class="shared-card-caption"><h3>{{ cardById(cardId).name }}</h3><p v-if="cardById(cardId).catalogId" class="community-hint">{{ cardById(cardId).catalogId }}</p>
                <span v-if="cardById(cardId).tradeState==='reserved'" class="community-status" data-state="reserved">예약 중</span><span v-if="cardById(cardId).tradeState==='completed'" class="community-status" data-state="completed">거래 완료</span></div>
                <button v-if="state.user?.id!==payload.owner.id" type="button" :disabled="busy || cardById(cardId).tradeState==='completed'" :aria-label="`${cardById(cardId).name} 문의하기`" @click="inquire(cardById(cardId))">{{ state.user ? '카드 문의' : '로그인하고 문의' }}</button>
                <span v-else class="community-hint">내 카드</span>
              </template><span v-else class="shared-empty-pocket"><span aria-hidden="true">＋</span><span>빈 포켓</span></span>
            </article>
          </div>
        </div>
      </section>
    </template>
  </main>
</template>
<script>
import {markRaw} from 'vue'
import {accountState} from '@/lib/account-session'
import {createCommunityClient,communityReturnPath} from '@/lib/community-api'
import '@/assets/community.css'
export default {
  name:'SharedBinderView',
  data:()=>({state:accountState,api:null,payload:null,loading:false,busy:false,error:'',notice:''}),
  watch:{'$route.params.token'(){this.load()},'state.user.id'(){this.load()}},
  mounted(){this.load()},beforeUnmount(){this.api?.dispose()},
  methods:{
    cardById(id){if(id===null||id===undefined||id==='')return;return this.payload?.cards.find(card=>String(card.id)===String(id))},
    async load(){
      this.api?.dispose();const api=markRaw(createCommunityClient({ownerId:this.state.user?.id,currentOwner:()=>this.state.user?.id}));this.api=api
      this.loading=true;this.error='';this.notice='';this.payload=null;this.busy=false
      try{
        const data=await api.shared(this.$route.params.token);if(this.api!==api)return;this.payload=data
        const card=this.cardById(this.$route.query.card)
        if(card&&this.state.user&&this.state.user.id!==data.owner.id){await this.$router.replace({path:this.$route.path,query:{}});await this.inquire(card)}
      }catch(error){if(this.api===api&&error.name!=='AbortError')this.error=error.status===404?'공유가 중지되었거나 바인더를 찾을 수 없어요.':error.message}
      finally{if(this.api===api)this.loading=false}
    },
    async inquire(card){
      if(!this.state.user){await this.$router.push({name:'login',query:{redirect:communityReturnPath('/shared/'+encodeURIComponent(this.$route.params.token)+'?card='+encodeURIComponent(card.id))}});return}
      if(this.busy||this.state.user.id===this.payload?.owner.id)return
      this.busy=true;this.error='';const api=this.api
      try{const data=await api.inquire(this.$route.params.token,card.id);if(this.api===api)await this.$router.push('/conversations/'+encodeURIComponent(data.conversation.id))}
      catch(error){if(this.api===api&&error.name!=='AbortError')this.error=error.message}
      finally{if(this.api===api)this.busy=false}
    },
  },
}
</script>
