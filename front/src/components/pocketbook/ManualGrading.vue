<template>
 <div class="grading-entry">
  <button ref="trigger" type="button" class="grading-trigger" @click="open"><i class="mdi mdi-clipboard-check-outline" aria-hidden="true"></i> AI 카드 상태 분석</button>
  <dialog ref="dialog" class="grading-dialog manual-grading" aria-labelledby="manual-grading-title" @cancel.prevent="dismiss" @close="cleanup">
   <header class="grading-heading"><div><p class="grading-eyebrow">내 카드 · 자체 서버 AI</p><h2 id="manual-grading-title">AI 카드 상태 분석</h2></div><button type="button" autofocus @click="dismiss">닫기</button></header>
   <p class="grading-card-name">{{ card?.name }}</p>
   <div class="grading-notice"><strong>자체 서버 AI가 사진 속 상태를 살펴봐요</strong><p>AI 참고 등급은 정확도가 검증되지 않은 실험 결과예요. 작은 스크래치·빛 반사 등을 놓칠 수 있으며 공인 감정이나 진품 확인을 대신하지 않습니다.</p></div>
   <p v-if="!state.user" class="grading-feedback">로그인 후 판정과 거래 근거를 제출할 수 있어요.</p>
   <template v-else-if="opened">
    <nav class="manual-tabs" aria-label="등급과 거래 기록 메뉴"><button v-for="item in tabs" :key="item.id" type="button" :aria-pressed="tab===item.id" :disabled="busy || loading || !rules" @click="changeTab(item.id)">{{ item.label }}</button></nav>
    <p v-if="loading" role="status">기록을 불러오고 있어요…</p>
    <p v-if="rules && rules.model?.status!=='ready'" class="grading-feedback" role="status">AI 분석 서버를 사용할 수 없어요. 사진은 저장할 수 있으며, 서버 연결 후 기록에서 분석을 다시 요청할 수 있어요.</p>
    <div v-if="error" class="grading-feedback" role="alert">{{ error }} <button v-if="!busy" type="button" @click="refresh">다시 확인</button></div>
    <p v-if="message" class="grading-feedback" role="status">{{ message }}</p>
    <section v-if="tab==='records' && !loading && rules" aria-labelledby="manual-records-title">
     <div class="manual-section-heading"><h3 id="manual-records-title">이 카드의 AI 분석 기록</h3><button type="button" :disabled="busy" @click="refresh">새로고침</button></div>
     <p v-if="!assessments.length" class="manual-empty">아직 분석 기록이 없어요. 앞·뒤와 기울인 사진을 제출해보세요.</p>
     <ul v-else class="manual-records"><li v-for="row in assessments" :key="row.id"><div><strong>{{ row.legacy ? '이전 기록' : row.aiAnalysis?.referenceGrade ? 'AI 참고 등급 '+row.aiAnalysis.referenceGrade+' · 미검증' : '카드 상태 분석' }}</strong><span class="manual-status">{{ reviewLabel(row.status) }}</span><p class="grading-hint">{{ date(row.createdAt) }} · {{ row.aiAnalysis?.model?.id || '자체 서버' }}</p></div><button type="button" :disabled="busy" @click="showDetail('assessments',row.id)">상세 보기</button></li></ul>
     <h3>거래 근거 기록</h3><p v-if="!observations.length" class="manual-empty">제출된 거래 근거가 없어요.</p>
     <ul v-else class="manual-records"><li v-for="row in observations" :key="row.id"><div><strong>{{ money(row.amountMinor,row.currency) }}</strong><span class="manual-status">{{ reviewLabel(row.status) }}</span></div><button type="button" :disabled="busy" @click="showDetail('observations',row.id)">근거 보기</button></li></ul>
    </section>
    <form v-if="tab==='submit' && rules" @submit.prevent="submit">
     <fieldset :disabled="busy || loading"><legend>사진으로 AI 분석하기</legend><p class="grading-hint">카드의 네 면을 AI가 함께 확인해요. 분석은 수 분 걸릴 수 있어요.</p>
      <label class="manual-field">관찰 메모 (선택)<textarea v-model="notes" maxlength="1000" rows="3" placeholder="손상 위치나 손상이 없다고 판단한 근거를 적어주세요."></textarea></label>
      <h3>네 면의 원본 사진</h3><p class="grading-hint">앞·뒤와 기울인 사진을 각각 준비해주세요. 한 장 15 MB 이하, 짧은 변 600 px 이상. 같은 사진은 제출할 수 없어요.</p>
      <div class="grading-photos"><section v-for="view in views" :key="view.id" class="grading-photo"><h4>{{ view.label }}</h4><p class="grading-hint">{{ view.hint }}</p><img v-if="photos[view.id]" :src="photos[view.id].url" :alt="view.label+' 분석용 사진 미리보기'" /><div v-else class="grading-photo-empty" aria-hidden="true"><i class="mdi mdi-image-plus"></i></div><label class="grading-file-label">{{ photos[view.id]?'교체':'사진 선택' }}<input type="file" accept="image/jpeg,image/png,image/webp" :aria-label="view.label+' 분석용 사진'" @change="selectPhoto(view.id,$event)" /></label><button v-if="photos[view.id]" type="button" :aria-label="view.label+' 사진 제거'" @click="removePhoto(view.id)">제거</button><p v-if="photos[view.id]" class="grading-filename">{{ photos[view.id].file.name }}</p></section></div>
      <p class="grading-hint">제출한 사진은 자체 서버에서 크기와 형식을 정리한 뒤 비공개 저장하고 자체 서버 AI로 분석해요. 사진은 본인만 확인할 수 있습니다.</p>
      <label class="manual-check"><input v-model="rightsConfirmed" type="checkbox" required /><span>직접 촬영했거나 제출·저장할 권한이 있는 사진입니다. <b>(필수)</b></span></label>
      <label class="manual-check"><input v-model="trainingConsent" type="checkbox" /><span>이 사진과 분석 기록을 자체 모델 학습 자료로 사용하는 데 동의합니다. (선택)</span></label><p class="grading-hint">동의만으로 학습이 시작되지는 않아요. 외부 AI에는 전송하지 않습니다.</p>
      <button class="grading-primary" type="submit" :disabled="busy || !readyToSubmit">{{ busy?'사진을 저장하고 있어요…':'저장하고 AI 분석' }}</button>
     </fieldset>
    </form>
    <ManualPriceEvidence v-if="tab==='price' && api" :api="api" :card="card" :assessments="assessments" :owner-id="state.user.id" @saved="savedObservation" />
    <ManualReviewDetail v-if="detail" :key="detail.type+detail.row.id" :api="api" :type="detail.type" :row="detail.row" :rules="rules" :owner-id="state.user.id" :analyzing="analysisId===detail.row.id" @analyze="analyze(detail.row)" @close="detail=null" @reviewed="reviewed" />
   </template>
  </dialog>
 </div>
</template>
<script>
import {markRaw} from 'vue'
import {accountState} from '@/lib/account-session'
import {PHOTO_VIEWS,validatePhoto,readPhoto} from '@/lib/grading-api'
import {createGradingReviewClient,reviewLabel} from '@/lib/grading-review-api'
import {formatAmount} from '@/lib/community-api'
import ManualPriceEvidence from './ManualPriceEvidence.vue'
import ManualReviewDetail from './ManualReviewDetail.vue'
import '@/assets/grading.css'
import '@/assets/manual-grading.css'
export default {
 name:'ManualGrading',components:{ManualPriceEvidence,ManualReviewDetail},props:{card:Object},
 data:()=>({state:accountState,opened:false,api:null,rules:null,tab:'records',assessments:[],observations:[],detail:null,loading:false,busy:false,error:'',message:'',photos:{},notes:'',rightsConfirmed:false,trainingConsent:false,reading:null,views:PHOTO_VIEWS,generation:0,analysisId:null,pollTimer:null}),
 computed:{tabs(){return [{id:'records',label:'내 기록'},{id:'submit',label:'AI 분석'},{id:'price',label:'거래 근거·시세'}]},readyToSubmit(){return this.rightsConfirmed&&this.views.every(v=>this.photos[v.id])}},
 watch:{'card.id'(){this.dismiss()},'state.user.id'(){this.dismiss()}},beforeUnmount(){this.cleanup()},
 methods:{
  reviewLabel,money:formatAmount,date:value=>new Date(value).toLocaleDateString('ko-KR'),
  clearPhotos(){for(const photo of Object.values(this.photos))URL.revokeObjectURL(photo.url);this.photos={}},
  cleanup(){this.generation++;clearTimeout(this.pollTimer);this.pollTimer=null;this.analysisId=null;this.opened=false;this.api?.dispose();this.api=null;this.reading?.abort();this.reading=null;this.clearPhotos();this.detail=null;this.rules=null;this.assessments=[];this.observations=[];this.notes='';this.rightsConfirmed=false;this.trainingConsent=false;this.busy=false;this.loading=false;this.error='';this.message=''},
  dismiss(){this.cleanup();this.$refs.dialog?.close();this.$refs.trigger?.focus()},
  open(){this.cleanup();this.opened=true;this.tab='records';this.$refs.dialog.showModal();if(this.state.user){this.api=markRaw(createGradingReviewClient({ownerId:this.state.user.id,currentOwner:()=>this.state.user?.id}));this.refresh()}},
  async refresh(){const api=this.api;if(!api||this.loading)return;this.loading=true;this.error='';try{const [rules,mine]=await Promise.all([api.rules(),api.mine(this.card.id)]);if(this.api!==api)return;this.rules=rules;this.assessments=mine.assessments;this.observations=mine.observations}catch(error){if(this.api===api)this.error=error.message}finally{if(this.api===api)this.loading=false}},
  changeTab(tab){this.tab=tab;this.detail=null;this.message=''},
  removePhoto(view){if(this.photos[view])URL.revokeObjectURL(this.photos[view].url);delete this.photos[view]},
  selectPhoto(view,event){const file=event.target.files?.[0];event.target.value='';if(!file||this.busy)return;try{validatePhoto(file);this.removePhoto(view);this.photos[view]={file:markRaw(file),url:URL.createObjectURL(file)};this.error=''}catch(error){this.error=error.message}},
  async submit(){if(this.busy||!this.api||!this.readyToSubmit)return;const api=this.api,reading=markRaw(new AbortController());this.reading=reading;this.busy=true;this.error='';this.message='';try{const photos=await Promise.all(this.views.map(async view=>({view:view.id,dataUrl:await readPhoto(this.photos[view.id].file,reading.signal)})));if(this.api!==api)return;const result=await api.submitAssessment({cardId:String(this.card.id),notes:this.notes,photos,rightsConfirmed:this.rightsConfirmed,trainingConsent:this.trainingConsent});if(this.api!==api)return;this.clearPhotos();this.notes='';this.rightsConfirmed=false;this.trainingConsent=false;this.tab='records';this.message='사진을 비공개로 저장했어요.';await this.refresh();if(this.api!==api)return;this.detail={type:'assessments',row:result.assessment};if(this.rules?.model?.status==='ready')await this.analyze(result.assessment)}catch(error){if(this.api===api&&error.name!=='AbortError')this.error=error.message}finally{if(this.api===api){this.busy=false;this.reading=null}}},
  async showDetail(type,id){const api=this.api;if(!api||this.busy)return;this.busy=true;this.error='';this.detail=null;try{const result=await api.detail(type,id);if(this.api===api){this.detail={type,row:type==='assessments'?result.assessment:result.observation};this.$nextTick(()=>this.$refs.dialog?.querySelector('.manual-detail')?.scrollIntoView({block:'start'}));if(type==='assessments'&&result.assessment.status==='analysis_running'&&!this.analysisId){this.analysisId=id;this.pollAnalysis(id,api,this.generation,Date.now()+240000)}}}catch(error){if(this.api===api)this.error=error.message}finally{if(this.api===api)this.busy=false}},
  async reviewed(){this.detail=null;this.message='기록을 갱신했어요.';await this.refresh()},
  applyAnalysis(row){this.assessments=this.assessments.map(item=>item.id===row.id?row:item);if(this.detail?.type==='assessments'&&this.detail.row.id===row.id)this.detail={type:'assessments',row}},
  async analyze(row){const api=this.api;if(!api||this.analysisId||row.legacy)return;this.analysisId=row.id;this.error='';this.message='자체 서버 AI가 사진을 분석하고 있어요…';const generation=this.generation;try{const result=await api.analyze(row.id,{revision:row.revision});if(this.api!==api||this.generation!==generation)return;this.applyAnalysis(result.assessment);await this.pollAnalysis(row.id,api,generation,Date.now()+240000)}catch(error){if(this.api===api&&this.generation===generation){this.analysisId=null;this.error=error.message;this.message='사진은 저장되어 있어요. 기록에서 분석을 다시 요청해주세요.'}}},
  async pollAnalysis(id,api,generation,deadline){if(this.api!==api||this.generation!==generation)return;try{const result=await api.detail('assessments',id);if(this.api!==api||this.generation!==generation)return;this.applyAnalysis(result.assessment);if(['analyzed','analysis_failed','awaiting_model'].includes(result.assessment.status)){this.analysisId=null;this.message=result.assessment.status==='analyzed'?'AI 분석 결과를 확인해주세요. 참고 등급은 아직 검증되지 않았어요.':'분석을 완료하지 못했어요. 저장된 사진으로 다시 요청할 수 있어요.';return}if(Date.now()>=deadline){this.analysisId=null;this.message='분석이 오래 걸리고 있어요. 잠시 후 상세 보기를 눌러 결과를 확인해주세요.';return}this.pollTimer=setTimeout(()=>this.pollAnalysis(id,api,generation,deadline),3000)}catch(error){if(this.api===api&&this.generation===generation){this.analysisId=null;this.error=error.message;this.message='분석 상태를 다시 확인해주세요. 저장된 사진은 유지됩니다.'}}},
  async savedObservation(){await this.refresh()},
 },
}
</script>
