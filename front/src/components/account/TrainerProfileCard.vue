<template>
    <section class="trainer-profile-card" aria-labelledby="trainer-card-title" :aria-busy="status === 'loading'">
        <div class="trainer-profile-heading">
            <div><span class="trainer-kicker">{{ presentation.profileKicker }}</span><h2 id="trainer-card-title">나의 수집 여정</h2><p>{{ user.nickname }} · 가입일 {{ joinedDate }}</p></div>
            <span v-if="pocketbookTemplate === 'pokemon'" class="profile-ball" aria-hidden="true"></span>
            <span v-else class="profile-theme-mark" aria-hidden="true">{{ presentation.navMark }}</span>
        </div>
        <p v-if="status === 'loading'" role="status">수집 기록을 불러오고 있어요…</p>
        <div v-else-if="status === 'error'" class="profile-load-error"><p role="status">수집 기록을 불러오지 못했어요. 계정 정보는 아래에서 관리할 수 있어요.</p><button type="button" class="trainer-button secondary" @click="load">다시 불러오기</button></div>
        <template v-else-if="summary && summary.owner === user.id">
            <dl class="trainer-records">
                <div><dt>수집 카드</dt><dd>{{ summary.cards }}<small>장</small></dd></div>
                <div><dt>나의 바인더</dt><dd>{{ summary.binders }}<small>개</small></dd></div>
                <div><dt>{{ presentation.stageLabel }}</dt><dd>{{ journey.unlockedGymCount }}<small> / 8</small></dd></div>
            </dl>
            <div class="profile-journey">
                <div><span class="trainer-kicker">CURRENT JOURNEY · {{ presentation.progressLabel }}</span><strong>{{ journeyLabel }}</strong><p>{{ journey.isChampion ? journey.championTarget + '장 수집 목표를 달성했어요.' : '다음 목표까지 ' + journey.remaining + '장' }}</p></div>
                <span class="profile-journey-count">{{ summary.cards }} / {{ journey.target }}장</span>
            </div>
            <progress :value="Math.min(summary.cards, journey.target)" :max="journey.target" :aria-label="journeyLabel + ' 수집 진행도'" />
            <GymBadgePanel class="profile-badges" :collection-template="pocketbookTemplate" :gyms="gymRoad" :card-count="summary.cards" :next-gym="journey.nextGym" :unlocked-gym-count="journey.unlockedGymCount" />
        </template>
    </section>
</template>

<script>
import {collectionApi} from '@/lib/collection-sync'
import {getJourney,GYM_ROAD} from '@/lib/trainerJourney'
import GymBadgePanel from '@/components/pocketbook/GymBadgePanel.vue'
import {pocketbookTemplate,templatePresentation,templateRoute,setBinderColor} from '@/lib/pocketbook-template'

export default {
    name:'TrainerProfileCard',
    components:{GymBadgePanel},
    props:{user:{type:Object,required:true},joinedDate:{type:String,default:''}},
    data:()=>({status:'loading',summary:null,request:0,alive:true}),
    computed:{
        journey(){return getJourney(this.summary?.cards || 0)},
        pocketbookTemplate(){return pocketbookTemplate.value},
        presentation(){return templatePresentation(this.pocketbookTemplate)},
        gymRoad(){return GYM_ROAD},
        journeyLabel(){const next=templateRoute(this.pocketbookTemplate,GYM_ROAD).find(stop=>(this.summary?.cards || 0)<stop.threshold);return next ? '다음 목표 · '+next.leader : this.presentation.finaleTitle+(this.journey.isChampion?' 달성':' 도전')}
    },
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
                setBinderColor(collection?.binders.find(binder=>binder?.id===collection.activeBinderId)?.theme?.cover)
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
