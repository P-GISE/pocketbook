<template>
  <div class="grading-entry">
    <button ref="trigger" type="button" class="grading-trigger" @click="open"><i class="mdi mdi-card-search-outline" aria-hidden="true"></i> 카드 상태 점검</button>
    <dialog ref="dialog" class="grading-dialog" aria-labelledby="grading-title" @cancel.prevent="dismiss" @close="cleanup">
      <header class="grading-heading"><div><p class="grading-eyebrow">내 카드 · 사진 준비</p><h2 id="grading-title">카드 상태 점검</h2></div><button type="button" autofocus @click="dismiss">닫기</button></header>
      <p class="grading-card-name">{{ card?.name }}</p>
      <div class="grading-notice"><strong>AI 분석 전에 사진 파일을 점검해요</strong><p>자체 서버에서 사진의 해상도·중복·누락을 점검해요. 이 점검은 스크래치나 손상 상태를 판정하지 않습니다.</p><div class="grading-withheld"><span>자동 등급 <b>산정 보류</b></span><span>자동 시세 <b>산정 보류</b></span></div><p>사진 속 상태와 참고 등급은 ‘AI 카드 상태 분석’에서 확인할 수 있어요.</p></div>
      <p v-if="!state.user" class="grading-feedback" role="status">사진 점검은 로그인 후 이용할 수 있어요.</p>
      <template v-else>
        <p v-if="loading" role="status">점검 서비스를 확인하고 있어요…</p>
        <div v-if="statusError" class="grading-feedback" role="alert">{{ statusError }} <button type="button" :disabled="loading" @click="loadStatus">다시 확인</button></div>
        <h3>직접 촬영한 원본 사진</h3>
        <p class="grading-hint">등록된 카드 이미지는 자동으로 사용하지 않아요. 앞·뒷면과 기울인 사진을 각각 선택해주세요. JPEG·PNG·WebP, 한 장 15 MB·2,000만 화소 이하.</p>
        <div class="grading-photos">
          <section v-for="view in views" :key="view.id" class="grading-photo">
            <h4>{{ view.label }}</h4><p class="grading-hint">{{ view.hint }}</p>
            <img v-if="photos[view.id]" :src="photos[view.id].url" :alt="view.label+' 선택한 원본 미리보기'" />
            <div v-else class="grading-photo-empty" aria-hidden="true"><i class="mdi mdi-image-plus"></i></div>
            <label class="grading-file-label">{{ photos[view.id]?'사진 교체':'사진 선택' }}<input type="file" accept="image/jpeg,image/png,image/webp" :aria-label="view.label+' 원본 사진 선택'" :disabled="busy" @change="selectPhoto(view.id,$event)" /></label>
            <button v-if="photos[view.id]" type="button" :disabled="busy" :aria-label="view.label+' 사진 제거'" @click="removePhoto(view.id)">제거</button>
            <p v-if="photos[view.id]" class="grading-filename">{{ photos[view.id].file.name }}</p>
          </section>
        </div>
        <p class="grading-hint grading-privacy">점검 버튼을 누르면 선택한 사진만 자체 서버로 전송해요. 사진은 자동 저장하거나 학습에 사용하지 않으며 외부 AI로 보내지 않아요. 닫으면 선택한 사진이 초기화됩니다.</p>
        <p v-if="error" class="grading-feedback" role="alert">{{ error }}</p>
        <button type="button" class="grading-primary" :disabled="busy || !Object.keys(photos).length" @click="checkPhotos">{{ busy?'사진을 점검하고 있어요…':'사진 품질 점검' }}</button>
        <section v-if="result" class="grading-results" aria-live="polite" aria-labelledby="grading-result-title">
          <h3 id="grading-result-title">사진 점검 결과</h3>
          <p>사진 파일의 기술적 품질만 확인했어요. 카드 등급이나 시세 결과가 아닙니다.</p>
          <p v-if="result.missingViews?.length" class="grading-feedback">추가할 사진: {{ result.missingViews.map(viewLabel).join(', ') }}</p>
          <ul><li v-for="check in result.checks" :key="check.view"><strong>{{ viewLabel(check.view) }}</strong> · {{ check.width }} × {{ check.height }} px<p v-if="!check.issues.length">사진 파일 점검 완료</p><p v-for="issue in check.issues" :key="issue">{{ issueLabel(issue) }}</p></li></ul>
        </section>
      </template>
    </dialog>
  </div>
</template>
<script>
import {markRaw} from 'vue'
import {accountState} from '@/lib/account-session'
import {createGradingClient,PHOTO_VIEWS,validatePhoto,readPhoto} from '@/lib/grading-api'
import '@/assets/grading.css'
export default {
  name:'GradingReadiness',props:{card:Object},
  data:()=>({state:accountState,views:PHOTO_VIEWS,photos:{},api:null,reading:null,busy:false,loading:false,error:'',statusError:'',result:null,generation:0}),
  watch:{'card.id'(){this.dismiss()},'state.user.id'(){this.dismiss()}},
  beforeUnmount(){this.cleanup()},
  methods:{
    cleanup(){this.generation++;this.api?.dispose();this.api=null;this.reading?.abort();this.reading=null;for(const photo of Object.values(this.photos))URL.revokeObjectURL(photo.url);this.photos={};this.result=null;this.busy=false;this.loading=false;this.error='';this.statusError='';for(const input of this.$refs.dialog?.querySelectorAll('input[type=file]')||[])input.value=''},
    dismiss(){this.cleanup();this.$refs.dialog?.close();this.$refs.trigger?.focus()},
    open(){this.cleanup();this.$refs.dialog.showModal();if(this.state.user){this.api=markRaw(createGradingClient({ownerId:this.state.user.id,currentOwner:()=>this.state.user?.id}));this.loadStatus()}},
    async loadStatus(){const api=this.api;if(!api||this.loading)return;this.loading=true;this.statusError='';try{await api.status()}catch(error){if(this.api===api)this.statusError=error.message}finally{if(this.api===api)this.loading=false}},
    removePhoto(view){if(this.busy)return;if(this.photos[view])URL.revokeObjectURL(this.photos[view].url);delete this.photos[view];this.result=null;this.error=''},
    selectPhoto(view,event){const file=event.target.files?.[0];event.target.value='';if(!file||this.busy)return;try{validatePhoto(file);this.removePhoto(view);this.photos[view]={file:markRaw(file),url:URL.createObjectURL(file)}}catch(error){this.error=error.message}},
    viewLabel(view){return this.views.find(item=>item.id===view)?.label||'사진'},
    issueLabel(issue){return {low_resolution:'짧은 변이 600 px 미만이에요. 더 선명한 원본 사진을 준비해주세요.',duplicate_photo:'다른 면과 같은 사진이에요. 해당 면을 새로 촬영해주세요.'}[issue]||'사진을 다시 확인해주세요.'},
    async checkPhotos(){
      if(this.busy||!this.api||!Object.keys(this.photos).length)return
      const api=this.api,generation=this.generation,reading=markRaw(new AbortController());this.reading=reading;this.busy=true;this.error='';this.result=null
      try{const photos=await Promise.all(Object.entries(this.photos).map(async([view,photo])=>({view,dataUrl:await readPhoto(photo.file,reading.signal)})));if(this.api!==api||generation!==this.generation)return;const result=await api.photoCheck(photos);if(this.api===api&&generation===this.generation)this.result=result}
      catch(error){if(this.api===api&&generation===this.generation&&error.name!=='AbortError')this.error=error.message}
      finally{if(this.api===api&&generation===this.generation){this.busy=false;this.reading=null}}
    },
  },
}
</script>
