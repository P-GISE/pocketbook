<template>
  <main class="community community-page">
    <div class="community-heading community-page-heading"><div class="community-title-group"><i class="mdi mdi-message-text-outline community-heading-icon" aria-hidden="true"></i><div><p class="community-eyebrow">내 컬렉션 · 거래 문의</p><h1>카드 대화</h1><p class="community-hint">관심 있는 카드를 이야기하고 거래를 이어가세요.</p></div></div><router-link class="community-back" to="/">내 바인더 <span aria-hidden="true">↗</span></router-link></div>
    <p v-if="loading" role="status">대화를 불러오고 있어요…</p>
    <div v-if="error" class="community-feedback community-feedback-error" role="alert"><p>{{ error }}</p><button type="button" :disabled="busy" @click="poller?.refresh()">다시 확인</button></div>
    <p v-if="notice" class="community-feedback" role="status">{{ notice }}</p>
    <div class="conversation-layout">
      <aside class="community-panel conversation-sidebar" aria-label="내 대화 목록">
        <div class="conversation-list-heading"><h2>내 대화 <span class="community-count">{{ conversations.length }}</span></h2><button type="button" class="community-text-action" :disabled="refreshing" :aria-busy="refreshing" @click="poller?.refresh()">새로고침</button></div>
        <p v-if="!loading&&!conversations.length" class="community-hint community-empty-copy">아직 대화가 없어요.<br />공유 바인더에서 관심 있는 카드를 문의해보세요.</p>
        <ul class="conversation-list"><li v-for="item in conversations" :key="item.id"><router-link :to="'/conversations/'+encodeURIComponent(item.id)" :aria-current="item.id===$route.params.id?'page':undefined"><img v-if="item.card.image" :src="item.card.image" alt="" referrerpolicy="no-referrer" /><span v-else class="conversation-thumbnail-empty" aria-hidden="true">▦</span><span class="conversation-list-copy"><strong>{{ item.card.name }}</strong><span class="community-hint">{{ item.ownerId===state.user?.id?'판매 문의':'구매 문의' }}</span><span class="community-status" :data-state="item.state">{{ labels[item.state] || item.state }}</span></span><i v-if="item.id===$route.params.id" class="mdi mdi-check-circle-outline conversation-selected" aria-hidden="true"></i></router-link></li></ul>
      </aside>
      <section v-if="conversation" class="conversation-detail" aria-label="선택한 대화">
        <div class="community-panel conversation-card"><img v-if="conversation.card.image" :src="conversation.card.image" :alt="conversation.card.name" referrerpolicy="no-referrer" /><div><p class="community-eyebrow">{{ isSeller?'판매 문의':'구매 문의' }}</p><h2>{{ conversation.card.name }}</h2><p v-if="conversation.card.catalogId" class="community-hint">{{ conversation.card.catalogId }}</p></div><span class="community-status" :data-state="conversation.state">{{ labels[conversation.state] || conversation.state }}</span></div>
        <aside class="community-panel conversation-trade" aria-label="거래 정보">
        <h2>거래 정보</h2>
        <div class="trade-price"><span class="community-hint">합의 금액</span><strong>{{ formatAmount(conversation.amountMinor,conversation.currency) }}</strong></div>
        <form v-if="isSeller&&['inquiry','reserved'].includes(conversation.state)" class="trade-form" @submit.prevent="reserve">
          <label>합의 금액<input v-model="amount" inputmode="decimal" autocomplete="off" required :disabled="busy" @input="priceDirty=true" /></label>
          <label>통화<select v-model="currency" :disabled="busy" @change="priceDirty=true"><option v-for="code in currencies" :key="code">{{ code }}</option></select></label>
          <button type="submit" :disabled="busy" class="primary">{{ conversation.state==='reserved'?'합의 조건 변경':'이 카드 예약' }}</button>
          <p v-if="conversation.state==='reserved'" class="community-hint">금액이나 통화를 바꾸면 양측 완료 확인이 초기화됩니다.</p>
        </form>
        <p v-else-if="conversation.state==='inquiry'" class="community-hint">판매자가 합의 금액과 통화를 입력하면 예약할 수 있어요.</p>
        <template v-if="conversation.state==='reserved'||conversation.state==='completed'">
          <ul class="trade-confirmations"><li :class="{confirmed:conversation.ownerConfirmedAt}"><span>판매자</span><strong>{{ conversation.ownerConfirmedAt?'완료 확인함':'확인 대기' }}</strong></li><li :class="{confirmed:conversation.buyerConfirmedAt}"><span>구매자</span><strong>{{ conversation.buyerConfirmedAt?'완료 확인함':'확인 대기' }}</strong></li></ul>
          <button v-if="conversation.state==='reserved'" type="button" class="primary" :disabled="busy||myConfirmed" @click="changeTrade('confirm')">{{ myConfirmed?'내 완료 확인을 보냈어요':'거래 완료 확인' }}</button>
        </template>
        <button v-if="['inquiry','reserved'].includes(conversation.state)" type="button" class="community-text-action" :disabled="busy" @click="changeTrade('cancel')">{{ conversation.state==='reserved'?'예약 취소':'문의 취소' }}</button>
        <p class="community-hint trade-disclosure">완료는 양측이 직접 확인한 거래 기록이며 결제·배송 검증을 의미하지 않습니다.</p>
        </aside>
        <section aria-label="메시지" class="community-panel conversation-messages">
          <div class="conversation-list-heading"><h2>메시지</h2><span class="community-hint">{{ isSeller?'구매자와의 대화':'판매자와의 대화' }}</span></div>
          <p v-if="!messages.length" class="community-hint community-empty-copy">카드 상태와 거래 조건을 이야기해보세요.</p>
          <ol class="message-list" aria-live="polite" aria-relevant="additions"><li v-for="message in messages" :key="message.id" class="message-item" :class="{mine:message.senderId===state.user?.id}"><strong>{{ message.senderId===state.user?.id?'나':message.senderId===conversation.ownerId?'판매자':'구매자' }}</strong><p>{{ message.text }}</p><time :datetime="new Date(message.createdAt).toISOString()">{{ messageTime(message.createdAt) }}</time></li></ol>
          <form class="message-compose" :aria-busy="sending" @submit.prevent="send"><label>메시지<textarea v-model="draft" maxlength="2000" required :disabled="sending" aria-describedby="message-shortcut" placeholder="거래 상대에게 메시지를 남겨보세요." @keydown="composeKeydown" /></label><div class="message-compose-actions"><span class="community-hint">{{ draft.length }} / 2,000자</span><button type="submit" class="primary" :disabled="sending||!draft.trim()">{{ sending?'전송 중…':'메시지 보내기' }}</button></div><span id="message-shortcut" class="community-hint">Enter는 줄바꿈 · Ctrl 또는 ⌘ + Enter는 보내기</span></form>
        </section>
      </section>
      <section v-else-if="!loading" class="community-panel community-empty-state"><i class="mdi mdi-message-text-outline community-empty-icon" aria-hidden="true"></i><h2>대화를 선택해주세요</h2><p class="community-hint">카드 문의와 예약 상태를 여기서 확인할 수 있어요.</p></section>
    </div>
  </main>
</template>
<script>
import {accountState} from '@/lib/account-session'
import {createCommunityClient,createCommunityPoller,TRADE_LABELS,CURRENCIES,amountToMinor,amountFromMinor,formatAmount} from '@/lib/community-api'
import '@/assets/community.css'
export default {
  name:'ConversationsView',
  data:()=>({state:accountState,labels:TRADE_LABELS,currencies:CURRENCIES,api:null,poller:null,conversation:null,conversations:[],messages:[],cursor:null,draft:'',pendingMessage:null,amount:'',currency:'KRW',priceDirty:false,busy:false,sending:false,loading:true,refreshing:false,error:'',notice:''}),
  computed:{isSeller(){return this.conversation?.ownerId===this.state.user?.id},myConfirmed(){return Boolean(this.isSeller?this.conversation?.ownerConfirmedAt:this.conversation?.buyerConfirmedAt)}},
  watch:{'$route.params.id'(){this.start()},'state.user.id'(){this.start()}},
  mounted(){this.start()},beforeUnmount(){this.stop()},
  methods:{
    formatAmount,messageTime(value){return new Date(value).toLocaleString('ko-KR')},
    stop(){this.poller?.stop();this.api?.dispose();this.poller=null;this.api=null},
    start(){
      this.stop();this.conversation=null;this.conversations=[];this.messages=[];this.cursor=null;this.draft='';this.pendingMessage=null;this.priceDirty=false;this.busy=false;this.sending=false;this.error='';this.notice='';this.loading=true;this.refreshing=false
      if(!this.state.user){this.loading=false;this.$router.replace({name:'login',query:{redirect:this.$route.fullPath}});return}
      this.api=createCommunityClient({ownerId:this.state.user.id,currentOwner:()=>this.state.user?.id})
      this.poller=createCommunityPoller({load:signal=>this.refresh(signal),onError:error=>{this.error=error.message;this.loading=false}});this.poller.start()
    },
    adopt(conversation){
      if(this.conversation&&conversation.revision<this.conversation.revision)return
      this.conversation=conversation
      if(!this.priceDirty){this.currency=conversation.currency||'KRW';this.amount=conversation.amountMinor==null?'':amountFromMinor(conversation.amountMinor,this.currency)}
    },
    async refresh(signal){
      const api=this.api,id=this.$route.params.id
      if(!api)return
      this.refreshing=true
      try{
        const list=await api.conversations(signal);if(this.api!==api||signal.aborted)return;this.conversations=list.conversations
        if(id){
          const result=await api.conversation(id,signal);if(this.api!==api||signal.aborted)return;this.adopt(result.conversation)
          for(let page=0;page<10;page++){
            const resultMessages=await api.messages(id,this.cursor,signal);if(this.api!==api||signal.aborted)return
            const known=new Set(this.messages.map(message=>message.id));this.messages.push(...resultMessages.messages.filter(message=>!known.has(message.id)))
            this.messages.sort((left,right)=>Number(left.sequence)-Number(right.sequence))
            const previous=this.cursor;this.cursor=resultMessages.nextCursor||this.cursor
            if(resultMessages.messages.length<50||previous===this.cursor)break
          }
        }
        this.error=''
      }finally{if(this.api===api&&!signal.aborted){this.loading=false;this.refreshing=false}}
    },
    composeKeydown(event){if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.isComposing){event.preventDefault();return this.send()}},
    async send(){
      const body=this.draft.trim();if(!body||this.sending||!this.conversation)return
      this.sending=true;this.error='';this.notice='';const api=this.api,id=this.conversation.id
      if(this.pendingMessage?.body!==body)this.pendingMessage={body,id:crypto.randomUUID()}
      try{const result=await api.send(id,body,this.pendingMessage.id);if(this.api!==api)return;if(result.message&&!this.messages.some(message=>message.id===result.message.id)){this.messages.push(result.message);this.messages.sort((left,right)=>Number(left.sequence)-Number(right.sequence))}this.draft='';this.pendingMessage=null;this.notice='메시지를 보냈어요.';await this.poller?.refresh()}
      catch(error){if(this.api===api&&error.name!=='AbortError')this.error=error.message+' 같은 내용으로 다시 보내면 중복 전송되지 않아요.'}
      finally{if(this.api===api)this.sending=false}
    },
    reserve(){try{return this.changeTrade('reserve',{amountMinor:amountToMinor(this.amount,this.currency),currency:this.currency})}catch(error){this.error=error.message}},
    async changeTrade(action,values={}){
      if(this.busy||!this.conversation)return;this.busy=true;this.error='';this.notice='';const api=this.api,id=this.conversation.id
      try{const result=await api.trade(id,action,{revision:this.conversation.revision,...values});if(this.api!==api)return;this.priceDirty=false;this.adopt(result.conversation);this.notice=action==='confirm'?'내 완료 확인을 기록했어요.':action==='cancel'?'거래를 취소했어요.':'합의 조건을 저장했어요.';await this.poller?.refresh()}
      catch(error){
        if(this.api===api&&error.name!=='AbortError'){
          this.error=error.status===409?'거래 상태가 변경되었어요. 최신 조건을 확인한 뒤 다시 진행해주세요.':error.message
          if(error.status===409){
            this.priceDirty=false
            try{const latest=await api.conversation(id);if(this.api===api)this.adopt(latest.conversation)}
            catch(refreshError){if(this.api===api&&refreshError.name!=='AbortError')this.error+=' '+refreshError.message}
          }
        }
      }
      finally{if(this.api===api)this.busy=false}
    },
  },
}
</script>
