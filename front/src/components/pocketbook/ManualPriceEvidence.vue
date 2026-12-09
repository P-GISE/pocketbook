<template>
 <section aria-labelledby="manual-price-title">
  <h3 id="manual-price-title">거래 근거와 자체 시세</h3><p class="grading-hint">완료된 판매 거래의 근거를 모아요. AI 참고 등급만으로 가격을 정하지 않으며, 실제 거래 검증 자료가 부족해 자체 시세는 아직 산정하지 않아요.</p>
  <p v-if="!analyzed.length" class="manual-empty">AI 분석을 완료한 카드 기록이 있어야 거래 근거를 연결할 수 있어요.</p>
  <form v-else @submit.prevent="lookup">
   <fieldset :disabled="busy"><legend>비교할 카드 조건</legend>
    <label class="manual-field">AI 분석 기록<select v-model="assessmentId" required @change="market=null"><option value="" disabled>판정 선택</option><option v-for="row in analyzed" :key="row.id" :value="row.id">{{ row.aiAnalysis?.referenceGrade || '판단 보류' }} · {{ date(row.createdAt) }}</option></select></label>
    <p class="grading-hint">거래 근거 연결에는 분석 당시 저장된 카드 식별 정보가 필요해요.</p>
    <p v-if="selectedAssessment && !selectedAssessment.catalogId" class="grading-feedback" role="status">이 판정에는 카드 식별 정보가 없어 거래 근거와 시세를 연결할 수 없어요. 카드 식별 정보를 등록한 뒤 새 판정을 제출해주세요.</p>
    <div class="manual-fields"><label>판본·발행 세트<input v-model.trim="printing" maxlength="100" required placeholder="세트와 카드 번호" @input="market=null" /></label><label>언어<input v-model.trim="language" maxlength="30" required placeholder="예: 한국어" @input="market=null" /></label><label>카드 변형<input v-model.trim="variant" maxlength="100" required placeholder="예: 일반 / 홀로" @input="market=null" /></label><label>통화<select v-model="currency" @change="market=null"><option v-for="value in currencies" :key="value" :value="value">{{ value }}</option></select></label></div>
    <button type="submit" :disabled="busy || !selectedAssessment?.catalogId">{{ busy?'처리 중…':'같은 조건의 자료 확인' }}</button>
   </fieldset>
  </form>
  <div v-if="market" class="grading-results" aria-live="polite"><h3>자체 시세 산정 보류</h3><p>저장된 거래 증빙은 실제 결제가 검증된 거래가 아니에요. AI가 가격이나 결제 사실을 확정하지 않습니다.</p><p v-if="Number.isInteger(market.recordedCount)">수집된 거래 근거 {{ market.recordedCount }}건</p></div>
  <h3>완료된 판매 거래의 근거 제출</h3><p class="grading-hint">대화에서 양측이 완료를 확인한 거래만 선택할 수 있어요. 완료 확인만으로 결제가 검증되지는 않으며, 거래 근거로 비공개 보관해요.</p>
  <p v-if="loading" role="status">완료된 판매 거래를 확인하고 있어요…</p><div v-if="tradeError" class="grading-feedback" role="alert">{{ tradeError }} <button type="button" :disabled="loading || busy" @click="loadTrades">거래 다시 확인</button></div>
  <p v-if="!loading && !tradeError && !trades.length" class="manual-empty">이 카드의 완료된 판매 거래가 없어요. 공유 바인더의 거래 대화에서 양측 완료 확인 후 제출할 수 있습니다.</p>
  <form v-if="analyzed.length && trades.length" @submit.prevent="submit">
   <fieldset :disabled="busy"><legend>거래 증빙</legend><label class="manual-field">판매 거래<select v-model="conversationId" required><option value="" disabled>완료된 거래 선택</option><option v-for="trade in trades" :key="trade.id" :value="trade.id">{{ trade.card.name }} · {{ money(trade.amountMinor,trade.currency) }}</option></select></label><p v-if="selectedTrade">확인된 합의 금액: <strong>{{ money(selectedTrade.amountMinor,selectedTrade.currency) }}</strong></p>
    <p class="grading-hint">위의 판정·판본·언어·변형 조건을 함께 저장해요. 금액과 통화는 선택한 거래 기록에서 가져옵니다.</p>
    <label class="manual-field">거래 증빙 사진<input type="file" accept="image/jpeg,image/png,image/webp" required @change="selectReceipt" /></label><p class="grading-hint">한 장 2 MB 이하. 거래 확인에 불필요한 계좌번호·주소·연락처는 먼저 가려주세요. 사진은 본인만 확인할 수 있어요.</p><img v-if="receipt" class="manual-receipt" :src="receipt.url" alt="제출할 거래 증빙 미리보기" />
    <label class="manual-field">거래 설명 (필수)<textarea v-model="notes" required maxlength="1000" rows="3" placeholder="거래일, 단일 카드 거래 여부 등 확인할 내용을 적어주세요."></textarea></label>
    <label class="manual-check"><input v-model="rightsConfirmed" type="checkbox" required /><span>제출·저장할 권한이 있는 증빙이며, 환불·묶음 거래가 아닌 이 카드의 실제 거래입니다. (필수)</span></label>
    <button class="grading-primary" type="submit" :disabled="busy || !selectedAssessment?.catalogId || !printing || !language || !variant || !receipt || !rightsConfirmed || !notes.trim()">{{ busy?'거래 근거를 제출하고 있어요…':'거래 근거 저장' }}</button>
   </fieldset>
  </form>
  <p v-if="error" class="grading-feedback" role="alert">{{ error }}</p><p v-if="message" class="grading-feedback" role="status">{{ message }}</p>
 </section>
</template>
<script>
import {markRaw} from 'vue'
import {createCommunityClient,formatAmount,CURRENCIES} from '@/lib/community-api'
import {accountState} from '@/lib/account-session'
import {eligibleTrades} from '@/lib/grading-review-api'
import {validatePhoto,readPhoto} from '@/lib/grading-api'
export default {
 name:'ManualPriceEvidence',props:{api:Object,card:Object,assessments:Array,ownerId:String},emits:['saved'],
 data:()=>({community:null,alive:true,loading:false,busy:false,tradeError:'',error:'',message:'',trades:[],assessmentId:'',conversationId:'',printing:'',language:'',variant:'',currency:'KRW',currencies:CURRENCIES,notes:'',receipt:null,rightsConfirmed:false,reading:null,market:null}),
 computed:{analyzed(){return this.assessments.filter(row=>row.status==='analyzed'&&!row.legacy)},selectedAssessment(){return this.analyzed.find(row=>row.id===this.assessmentId)},selectedTrade(){return this.trades.find(row=>row.id===this.conversationId)}},
 mounted(){this.community=markRaw(createCommunityClient({ownerId:this.ownerId,currentOwner:()=>accountState.user?.id}));this.loadTrades()},
 beforeUnmount(){this.alive=false;this.community?.dispose();this.reading?.abort();if(this.receipt)URL.revokeObjectURL(this.receipt.url)},
 methods:{money:formatAmount,date:value=>new Date(value).toLocaleDateString('ko-KR'),
  async loadTrades(){if(this.loading)return;this.loading=true;this.tradeError='';try{const result=await this.community.conversations();if(this.alive)this.trades=eligibleTrades(result.conversations,this.ownerId,this.card.id)}catch(error){if(this.alive)this.tradeError=error.message}finally{if(this.alive)this.loading=false}},
  selectReceipt(event){const file=event.target.files?.[0];if(!file||this.busy)return;try{validatePhoto(file,2*1024*1024);if(this.receipt)URL.revokeObjectURL(this.receipt.url);this.receipt={file:markRaw(file),url:URL.createObjectURL(file)};this.error=''}catch(error){event.target.value='';if(this.receipt)URL.revokeObjectURL(this.receipt.url);this.receipt=null;this.error=error.message}},
  async lookup(){if(this.busy||!this.selectedAssessment?.catalogId)return;this.busy=true;this.error='';this.market=null;try{const result=await this.api.market({assessmentId:this.assessmentId,printing:this.printing,language:this.language,variant:this.variant,currency:this.currency});if(this.alive)this.market=result}catch(error){if(this.alive)this.error=error.message}finally{if(this.alive)this.busy=false}},
  async submit(){if(this.busy||!this.receipt||!this.selectedTrade||!this.rightsConfirmed||!this.notes.trim()||!this.selectedAssessment?.catalogId||!this.printing||!this.language||!this.variant)return;this.busy=true;this.error='';this.message='';this.reading=markRaw(new AbortController());try{const receiptDataUrl=await readPhoto(this.receipt.file,this.reading.signal);if(!this.alive)return;await this.api.submitObservation({conversationId:this.conversationId,assessmentId:this.assessmentId,printing:this.printing,language:this.language,variant:this.variant,receiptDataUrl,rightsConfirmed:this.rightsConfirmed,notes:this.notes.trim()});if(!this.alive)return;this.message='거래 근거를 저장했어요. 실제 결제가 검증된 기록은 아니며 시세 집계에는 반영하지 않아요.';URL.revokeObjectURL(this.receipt.url);this.receipt=null;this.rightsConfirmed=false;this.notes='';for(const input of this.$el.querySelectorAll('input[type=file]'))input.value='';this.$emit('saved')}catch(error){if(this.alive&&error.name!=='AbortError')this.error=error.message}finally{if(this.alive){this.busy=false;this.reading=null}}},
 },
}
</script>
