<template>
 <section class="manual-detail grading-results" aria-labelledby="manual-detail-title" tabindex="-1">
  <div class="manual-section-heading"><h3 id="manual-detail-title">{{ type==='assessments'?'AI 분석 상세':'거래 근거 상세' }}</h3><button type="button" @click="$emit('close')">상세 닫기</button></div>
  <p><strong>{{ row.cardName || '내 거래 기록' }}</strong> · {{ row.legacy?'이전 기록':reviewLabel(row.status) }}</p>
  <p class="grading-hint manual-prewrap">카드 식별 정보: {{ row.catalogId || linkedAssessment?.catalogId || '식별 정보 없음' }}</p>
  <template v-if="type==='assessments'">
   <p v-if="row.legacy" class="grading-hint">이전 방식으로 저장한 기록이에요. AI 분석은 새 사진 제출로 시작해주세요.</p>
   <div v-else-if="row.aiAnalysis" class="ai-analysis" aria-live="polite">
    <p class="ai-reference"><strong>{{ row.aiAnalysis.referenceGrade || '판단 보류' }}</strong><span>AI 참고 등급 · 미검증</span></p>
    <p class="grading-hint">네 항목 중 가장 큰 손상 수준을 PB-A~D로 대응한 실험적 기준이에요. 전문 감정·진품 확인 결과가 아닙니다.</p>
    <dl class="manual-dimensions"><div v-for="(label,key) in {centering:'중앙 정렬',corners:'모서리',edges:'가장자리',surface:'표면'}" :key="key"><dt>{{ label }}</dt><dd>{{ severity(row.aiAnalysis.dimensions?.[key]) }}</dd></div></dl>
    <h4>사진에서 관찰한 내용 (AI 원문)</h4><ul><li v-for="view in row.aiAnalysis.views" :key="view.view"><strong>{{ viewLabel(view.view) }}</strong><p class="manual-prewrap" lang="en">{{ view.facts }}</p></li></ul>
    <h4>불확실한 부분 (AI 원문)</h4><p class="manual-prewrap" lang="en">{{ row.aiAnalysis.uncertainty || '모델이 별도 설명을 제공하지 않았어요.' }}</p>
    <p v-if="!row.aiAnalysis.referenceGrade" class="grading-feedback">{{ row.aiAnalysis.withheldReason==='insufficient_physical_evidence'?'모델 설명에서 정렬·모서리·가장자리·표면 상태의 구체적인 근거가 충분하지 않아 등급을 보류했어요. 카드 이름이나 게임 수치는 손상 근거가 아닙니다.':'카드 상태를 충분히 판단하지 못했어요.' }} 밝은 간접광에서 반사를 줄여 네 면을 다시 촬영해주세요.</p>
    <p class="grading-hint manual-prewrap">모델: {{ row.aiAnalysis.model?.id }} · {{ row.aiAnalysis.model?.version }}<br />분석일: {{ date(row.aiAnalysis.analyzedAt) }} · 기록 버전 {{ row.revision }}</p>
   </div>
   <p v-else-if="row.status==='analysis_running' || analyzing" role="status">자체 서버에서 분석 중이에요. 수 분 걸릴 수 있어요. 창을 닫아도 저장된 기록에서 결과를 확인할 수 있습니다.</p>
   <p v-else class="grading-feedback">{{ row.analysisError==='low_information'?'단색에 가까운 사진이어서 분석하지 않았어요. 카드 전체가 보이도록 다시 촬영해주세요.':row.status==='analysis_failed'?'AI 분석을 완료하지 못했어요. 사진은 저장되어 있습니다.':'사진이 저장되어 있어요. 자체 서버 AI 분석을 요청해주세요.' }}</p>
   <button v-if="!row.legacy && ['awaiting_model','analysis_failed'].includes(row.status)" type="button" :disabled="busy || analyzing" @click="$emit('analyze')">{{ analyzing?'분석 요청 중…':'AI 분석 다시 요청' }}</button>
   <div class="grading-photos"><figure v-for="photo in row.photos" :key="photo.view" class="grading-photo"><img :src="photo.dataUrl" :alt="viewLabel(photo.view)+' 분석 사진'" /><figcaption>{{ viewLabel(photo.view) }}</figcaption></figure></div>
   <p class="grading-hint">자체 모델 학습 활용 동의: {{ row.trainingConsent?'동의함':'동의하지 않음' }} · 동의만으로 학습에 사용되지는 않아요.</p>
  </template>
  <template v-else><p><strong>{{ money(row.amountMinor,row.currency) }}</strong> · {{ row.printing }} · {{ row.language }} · {{ row.variant }}</p><img v-if="row.receiptDataUrl" class="manual-receipt" :src="row.receiptDataUrl" alt="비공개 거래 증빙" /><p class="grading-hint">저장된 거래 근거이며 실제 결제·환불 여부가 검증된 기록은 아닙니다. 자체 시세 산정에 반영하지 않아요.</p>
   <h4>연결된 카드 사진</h4><p v-if="loadingLinked" role="status">사진을 불러오고 있어요…</p><div v-if="linkedError" class="grading-feedback" role="alert">{{ linkedError }} <button type="button" :disabled="loadingLinked" @click="loadLinked">다시 확인</button></div>
   <template v-if="linkedAssessment"><p>{{ linkedAssessment.cardName }} · {{ date(linkedAssessment.createdAt) }}</p><div class="grading-photos"><figure v-for="photo in linkedAssessment.photos" :key="photo.view" class="grading-photo"><img :src="photo.dataUrl" :alt="viewLabel(photo.view)+' 연결된 카드 사진'" /><figcaption>{{ viewLabel(photo.view) }}</figcaption></figure></div></template>
  </template>
  <p v-if="row.notes" class="manual-prewrap">제출 메모: {{ row.notes }}</p>
  <div v-if="row.ownerId===ownerId" class="manual-delete"><button v-if="!deleting" type="button" :disabled="busy" @click="deleting=true">기록과 비공개 증빙 삭제</button><template v-else><p>{{ type==='assessments'?'이 분석의 사진과 연결된 거래 근거도 함께 삭제됩니다.':'거래 증빙을 삭제합니다.' }} 되돌릴 수 없어요.</p><div class="manual-actions"><button type="button" :disabled="busy" @click="remove">삭제 확인</button><button type="button" :disabled="busy" @click="deleting=false">취소</button></div></template></div>
  <p v-if="error" class="grading-feedback" role="alert">{{ error }}</p>
 </section>
</template>
<script>
import {reviewLabel} from '@/lib/grading-review-api'
import {formatAmount} from '@/lib/community-api'
import {PHOTO_VIEWS} from '@/lib/grading-api'
export default {
 name:'ManualReviewDetail',props:{api:Object,type:String,row:Object,rules:Object,ownerId:String,analyzing:Boolean},emits:['close','reviewed','analyze'],data:()=>({notes:'',busy:false,error:'',alive:true,deleting:false,linkedAssessment:null,loadingLinked:false,linkedError:''}),
 mounted(){if(this.type==='observations')this.loadLinked()},beforeUnmount(){this.alive=false;this.linkedAssessment=null},
 methods:{reviewLabel,severity:value=>Number.isInteger(value)&&value>=0&&value<=3?['뚜렷한 손상 관찰 없음','경미한 손상 가능','중간 손상 가능','큰 손상 가능'][value]:'판단 보류 · 재촬영 권장',money:formatAmount,date:value=>new Date(value).toLocaleDateString('ko-KR'),viewLabel:value=>PHOTO_VIEWS.find(view=>view.id===value)?.label||'사진',
  async loadLinked(){if(this.loadingLinked)return;this.loadingLinked=true;this.linkedError='';try{const result=await this.api.detail('assessments',this.row.assessmentId);if(this.alive)this.linkedAssessment=result.assessment}catch(error){if(this.alive)this.linkedError=error.message}finally{if(this.alive)this.loadingLinked=false}},
  async remove(){if(this.busy)return;this.busy=true;this.error='';try{await this.api.remove(this.type,this.row.id);if(this.alive)this.$emit('reviewed')}catch(error){if(this.alive)this.error=error.message}finally{if(this.alive)this.busy=false}},
 },
}
</script>
