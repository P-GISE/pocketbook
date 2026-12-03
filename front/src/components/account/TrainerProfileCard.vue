<template>
    <section class="trainer-profile-card" aria-labelledby="trainer-card-title" :aria-busy="status === 'loading'">
        <div class="trainer-profile-heading">
            <div><span class="trainer-kicker">TRAINER CARD</span><h2 id="trainer-card-title">{{ user.nickname }}의 수집 기록</h2><p>가입일 {{ joinedDate }}</p></div>
            <span class="profile-ball" aria-hidden="true"></span>
        </div>
        <p v-if="status === 'loading'" role="status">모험의 기록을 불러오고 있어요…</p>
        <div v-else-if="status === 'error'" class="profile-load-error"><p role="status">수집 기록을 불러오지 못했어요. 계정 정보는 아래에서 관리할 수 있어요.</p><button type="button" class="trainer-button secondary" @click="load">다시 불러오기</button></div>
        <template v-else-if="summary && summary.owner === user.id">
            <dl class="trainer-records">
                <div><dt>수집 카드</dt><dd>{{ summary.cards }}<small>장</small></dd></div>
                <div><dt>나의 바인더</dt><dd>{{ summary.binders }}<small>개</small></dd></div>
                <div><dt>체육관 배지</dt><dd>{{ journey.unlockedGymCount }}<small> / 8</small></dd></div>
            </dl>
            <div class="profile-journey">
                <div><span class="trainer-kicker">{{ journey.isChampion ? 'CHAMPION’S RECORD' : 'CURRENT JOURNEY' }}</span><strong>{{ journey.label }}</strong><p>{{ journey.isChampion ? journey.championTarget + '장 이상의 카드를 모아 챔피언에 도달했어요.' : journey.nextGym ? '다음 배지까지 ' + journey.remaining + '장' : '챔피언까지 ' + journey.remaining + '장' }}</p></div>
                <span class="profile-journey-count">{{ summary.cards }} / {{ journey.target }}장</span>
            </div>
            <progress :value="Math.min(summary.cards, journey.target)" :max="journey.target" :aria-label="journey.label + ' 수집 진행도'" />
        </template>
    </section>
</template>

<script>
import {collectionApi} from '@/lib/collection-sync'
import {getJourney} from '@/lib/trainerJourney'

export default {
    name:'TrainerProfileCard',
    props:{user:{type:Object,required:true},joinedDate:{type:String,default:''}},
    data:()=>({status:'loading',summary:null,request:0,alive:true}),
    computed:{journey(){return getJourney(this.summary?.cards || 0)}},
    watch:{'user.id':{immediate:true,handler(){this.load()}}},
    beforeUnmount(){this.alive=false;this.request++;this.summary=null},
    methods:{
        async load(){
            const owner=this.user?.id,request=++this.request
            this.summary=null;this.status='loading'
            if(!owner)return
            try{
                const snapshot=await collectionApi(owner)()
                if(!this.alive || request!==this.request || owner!==this.user?.id)return
                const collection=snapshot.collection
                if(collection!==null && (!Array.isArray(collection?.cards) || !Array.isArray(collection?.binders)))throw Error('수집 기록 형식을 확인해주세요.')
                this.summary={owner,cards:collection?.cards.length || 0,binders:collection?.binders.length || 0}
                this.status='ready'
            }catch{
                if(this.alive && request===this.request && owner===this.user?.id)this.status='error'
            }
        }
    }
}
</script>

<style scoped>
.trainer-profile-card { padding:24px 28px; border:1px solid var(--trainer-line,#dce5f4); border-radius:18px; background:var(--trainer-pastel,linear-gradient(115deg,#e4f8ff,#f2edff 52%,#fff0dc)); color:var(--trainer-navy,#263c5d); }
.trainer-profile-heading { display:flex; justify-content:space-between; align-items:center; gap:16px; }
.trainer-profile-heading h2 { margin:4px 0; font-size:21px; letter-spacing:-.04em; overflow-wrap:anywhere; }
.trainer-profile-heading p,.profile-journey p,.profile-load-error p { margin:3px 0 0; font-size:12px; color:#59647d; line-height:1.6; }
.profile-ball { flex:none; width:34px; height:34px; border:2px solid #263c5d; border-radius:50%; background:linear-gradient(#ffb45d 0 44%,#263c5d 44% 55%,#fff 55%); position:relative; }
.profile-ball::after { content:''; position:absolute; inset:10px; border:2px solid #263c5d; border-radius:50%; background:#fff; }
.trainer-records { display:flex; flex-wrap:wrap; gap:18px 32px; margin:20px 0; padding:16px 0; border-block:1px solid #ffffffaa; }
.trainer-records > div { flex:1; min-width:90px; }
.trainer-records dt { font-size:12px; color:#59647d; }
.trainer-records dd { margin:4px 0 0; font-size:27px; font-weight:800; line-height:1.2; font-variant-numeric:tabular-nums; }
.trainer-records dd small { font-size:12px; font-weight:500; }
.profile-journey { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.profile-journey strong { display:block; margin-top:3px; font-size:15px; }
.profile-journey-count { flex:none; font-size:12px; font-variant-numeric:tabular-nums; }
progress { display:block; width:100%; height:6px; margin-top:12px; border:0; border-radius:9px; overflow:hidden; background:#fff9; accent-color:#263c5d; }
progress::-webkit-progress-bar { background:#fff9; } progress::-webkit-progress-value { background:#263c5d; border-radius:9px; }
.profile-load-error .trainer-button { margin-top:10px; }
@media(max-width:600px) { .trainer-profile-card { padding:20px; }.trainer-profile-heading h2 { font-size:19px; }.trainer-records { gap:12px; }.trainer-records > div { min-width:70px; }.trainer-records dd { font-size:24px; }.profile-journey { align-items:flex-start; flex-direction:column; gap:7px; } }
</style>
