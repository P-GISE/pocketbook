<template>
    <main class="account-page" :class="{ 'account-adventure': mode !== 'mypage', 'account-page-mypage':mode==='mypage' }">
        <AdventureLoading v-if="enteringCollection" />
        <div v-if="mode !== 'mypage' && pocketbookTemplate === 'pokemon'" class="account-landscape" aria-hidden="true"><span></span><img :src="ambientCompanions[2].src" alt="" /></div>
        <router-link v-if="state.user" class="account-back" to="/">← 카드북으로 돌아가기</router-link>
        <span v-else class="account-back">▦ pocketbook</span>
        <div class="account-shell" :class="{'account-shell-wide':mode==='mypage'}">
            <section v-if="mode!=='mypage'" class="account-story">
                <span class="account-eyebrow">{{ presentation.profileKicker }}</span>
                <h1>{{ heading }}</h1>
                <p>{{ description }}</p>
                <ThemeArtwork v-if="pocketbookTemplate!=='pokemon'" :theme="pocketbookTemplate" class="account-theme-art" />
                <div class="account-art" aria-hidden="true">
                    <div class="art-orbit"></div>
                    <div class="mini-card card-one"><span>COLLECT</span><b>little<br>joys.</b></div>
                    <div class="mini-card card-two"><span>MY BINDER</span><i></i><b>나만의<br>컬렉션</b></div>
                    <img v-if="pocketbookTemplate === 'pokemon'" class="story-pikachu" :src="ambientCompanions[0].src" alt="" />
                    <img v-if="pocketbookTemplate === 'pokemon'" class="story-eevee" :src="ambientCompanions[1].src" alt="" />
                    <span class="story-spark spark-one">✦</span><span class="story-spark spark-two">✧</span>
                </div>
                <span v-if="mode !== 'mypage'" class="account-story-footnote">{{ presentation.navKicker }} · {{ presentation.navTitle }}</span>
            </section>
            <header v-else class="account-mypage-heading">
                <h1>마이페이지</h1>
                <ThemePicker v-if="state.user" picker-id="profile-theme-picker" />
            </header>
            <TrainerProfileCard v-if="mode === 'mypage' && state.ready && state.user" :key="state.user.id" :user="state.user" :joined-date="joinedDate" />
            <section class="account-content" :aria-busy="busy">
                <p v-if="error" class="account-message account-error" role="alert">{{ error }}</p>
                <p v-if="notice" class="account-message account-success" role="status">{{ notice }}</p>
                <p v-if="!state.ready" role="status">계정을 확인하고 있어요…</p>
                <template v-else-if="mode==='mypage' && state.user">
                    <div class="account-settings-grid">
                    <section>
                    <div class="account-section-title"><div><span class="account-section-kicker">MY ACCOUNT</span><h2>나의 계정 정보</h2></div><span class="account-pill">로그인됨</span></div>
                    <form @submit.prevent="saveProfile">
                        <fieldset :disabled="busy">
                            <label for="profileNickname">닉네임</label>
                            <input id="profileNickname" v-model="nickname" autocomplete="nickname" required maxlength="40" />
                            <label for="profileEmail">이메일</label>
                            <input id="profileEmail" v-model="email" type="email" autocomplete="email" required maxlength="254" />
                            <template v-if="email.trim().toLowerCase()!==state.user.email">
                                <label for="profilePassword">현재 비밀번호</label>
                                <input id="profilePassword" v-model="profilePassword" type="password" autocomplete="current-password" required maxlength="128" />
                                <p class="account-hint">이메일 변경 시 다른 기기의 로그인은 해제됩니다.</p>
                            </template>
                            <button class="account-primary" type="submit">{{ busy?'처리 중…':'내 정보 저장' }}</button>
                        </fieldset>
                    </form>
                    </section>
                    <section class="account-security-section">
                    <div class="account-section-title account-separated"><div><span class="account-section-kicker">ACCOUNT SECURITY</span><h2>계정 보안</h2></div></div>
                    <form @submit.prevent="savePassword">
                        <fieldset :disabled="busy">
                            <label for="currentPassword">현재 비밀번호</label>
                            <input id="currentPassword" v-model="currentPassword" type="password" autocomplete="current-password" required maxlength="128" />
                            <label for="newPassword">새 비밀번호</label>
                            <input id="newPassword" v-model="newPassword" type="password" autocomplete="new-password" required minlength="12" maxlength="128" aria-describedby="passwordHint" />
                            <p id="passwordHint" class="account-hint">12~128자로 입력해주세요. 변경 후 다른 기기의 로그인은 해제됩니다.</p>
                            <label for="newPasswordConfirm">새 비밀번호 확인</label>
                            <input id="newPasswordConfirm" v-model="newPasswordConfirm" type="password" autocomplete="new-password" required minlength="12" maxlength="128" />
                            <button class="account-secondary" type="submit">비밀번호 변경</button>
                        </fieldset>
                    </form>
                    <div class="account-session-actions"><button type="button" :disabled="busy" @click="logout">로그아웃</button><button type="button" class="account-text-danger" :disabled="busy" :aria-expanded="showDelete" @click="showDelete=!showDelete;deletePassword='';deleteConfirmation=''">회원 탈퇴</button></div>
                    <form v-if="showDelete" class="account-delete" @submit.prevent="deleteAccount">
                        <h2>정말 탈퇴하시겠어요?</h2>
                        <p>계정과 저장된 카드·사진·바인더가 영구 삭제되며 되돌릴 수 없습니다. 필요한 자료는 카드북에서 먼저 백업해주세요.</p>
                        <fieldset :disabled="busy">
                            <label for="deletePassword">현재 비밀번호</label>
                            <input id="deletePassword" v-model="deletePassword" type="password" autocomplete="current-password" required maxlength="128" />
                            <label for="deleteConfirmation">확인을 위해 {{ state.user.email }} 입력</label>
                            <input id="deleteConfirmation" v-model="deleteConfirmation" type="email" autocomplete="off" required maxlength="254" />
                            <button class="account-danger" type="submit" :disabled="deleteConfirmation!==state.user.email">계정 영구 삭제</button>
                        </fieldset>
                    </form>
                    </section>
                    </div>
                </template>
                <template v-else-if="mode==='mypage'">
                    <h2>로그인이 필요해요</h2><p class="account-hint">로그인 후 내 정보를 확인하고 수정할 수 있습니다.</p>
                    <router-link class="account-link-button" to="/login">로그인하기</router-link>
                    <button v-if="state.error" type="button" :disabled="busy" @click="retry">연결 다시 확인</button>
                </template>
                <template v-else-if="state.user">
                    <h2>{{ state.user.nickname }}님, 반가워요.</h2><p class="account-hint">이미 로그인되어 있습니다.</p><router-link class="account-link-button" to="/mypage">마이페이지로 이동</router-link>
                </template>
                <template v-else>
                    <div class="account-tabs" aria-label="로그인 또는 회원가입">
                        <router-link :to="{path:'/login',query:$route.query}" :class="{active:mode==='login'}" :aria-current="mode==='login'?'page':undefined">로그인</router-link><router-link :to="{path:'/signup',query:$route.query}" :class="{active:mode==='signup'}" :aria-current="mode==='signup'?'page':undefined">회원가입</router-link>
                    </div>
                    <form @submit.prevent="submitAuth">
                        <fieldset :disabled="busy">
                            <template v-if="mode==='signup'"><label for="accountNickname">닉네임</label><input id="accountNickname" v-model="nickname" placeholder="어떻게 불러드릴까요?" autocomplete="nickname" required maxlength="40" /></template>
                            <label for="accountEmail">이메일</label><input id="accountEmail" v-model="email" type="email" placeholder="you@example.com" autocomplete="email" required maxlength="254" />
                            <label for="accountPassword">비밀번호</label><input id="accountPassword" v-model="password" type="password" :autocomplete="mode==='signup'?'new-password':'current-password'" :minlength="mode==='signup'?12:undefined" required maxlength="128" :aria-describedby="mode==='signup'?'signupPasswordHint':undefined" />
                            <template v-if="mode==='signup'"><p id="signupPasswordHint" class="account-hint">비밀번호는 12~128자로 입력해주세요.</p><label for="accountPasswordConfirm">비밀번호 확인</label><input id="accountPasswordConfirm" v-model="passwordConfirm" type="password" autocomplete="new-password" required minlength="12" maxlength="128" /></template>
                            <button class="account-primary" type="submit">{{ busy?'처리 중…':mode==='signup'?'회원가입 · 컬렉션 시작하기':presentation.loginAction }}</button>
                        </fieldset>
                    </form>
                </template>
            </section>
        </div>
    </main>
</template>
<script>
import {accountClient,accountState,refreshAccount,setAccount} from '@/lib/account-session'
import {communityReturnPath} from '@/lib/community-api'
import TrainerProfileCard from '@/components/account/TrainerProfileCard.vue'
import AdventureLoading from '@/components/account/AdventureLoading.vue'
import ThemePicker from '@/components/account/ThemePicker.vue'
import ThemeArtwork from '@/components/pocketbook/ThemeArtwork.vue'
import {selectCompanions} from '@/lib/decorPokemon'
import {pocketbookTemplate,templatePresentation} from '@/lib/pocketbook-template'
export default {
    name:'AccountView',
    components:{TrainerProfileCard,AdventureLoading,ThemePicker,ThemeArtwork},
    data:()=>({state:accountState,ambientCompanions:selectCompanions('grass',3),enteringCollection:false,email:'',nickname:'',password:'',passwordConfirm:'',profilePassword:'',currentPassword:'',newPassword:'',newPasswordConfirm:'',deletePassword:'',deleteConfirmation:'',showDelete:false,busy:false,error:'',notice:'',alive:true}),
    computed:{
        pocketbookTemplate(){return pocketbookTemplate.value},
        presentation(){return templatePresentation(this.pocketbookTemplate)},
        mode(){return this.$route.name||'login'},
        heading(){return this.mode==='signup'?this.presentation.signupTitle:this.mode==='mypage'?this.presentation.profileTitle:this.presentation.loginTitle},
        description(){return this.presentation.profileDescription},
        joinedDate(){return this.state.user?new Date(this.state.user.createdAt).toLocaleDateString('ko-KR'):''}
    },
    watch:{'$route.name'(){this.resetForm()},'state.user'(){this.fillProfile()}},
    async mounted(){await refreshAccount();if(this.alive){this.fillProfile();if(this.state.error)this.error=this.state.error}},
    beforeUnmount(){this.alive=false;this.clearPasswords()},
    methods:{
        fillProfile(){if(this.state.user){this.email=this.state.user.email;this.nickname=this.state.user.nickname}},
        clearPasswords(){for(const field of ['password','passwordConfirm','profilePassword','currentPassword','newPassword','newPasswordConfirm','deletePassword'])this[field]=''},
        resetForm(){this.clearPasswords();this.error='';this.notice='';this.showDelete=false;this.deleteConfirmation='';this.email='';this.nickname='';this.fillProfile()},
        async run(operation){
            if(this.busy)return
            this.busy=true;this.error='';this.notice=''
            try{await operation()}catch(error){if(this.alive)this.error=error.message}
            finally{this.clearPasswords();if(this.alive){this.busy=false;this.enteringCollection=false}}
        },
        submitAuth(){
            if(this.mode==='signup'&&this.password!==this.passwordConfirm){this.error='비밀번호가 일치하지 않습니다.';return}
            const signup=this.mode==='signup',body={email:this.email,password:this.password,nickname:this.nickname},returnPath=communityReturnPath(this.$route.query.redirect)
            this.run(async()=>{
                const data=await accountClient[signup?'register':'login'](body)
                if(signup){
                    setAccount(null)
                    if(this.alive){await this.$router.replace(returnPath==='/'?'/login':{path:'/login',query:{redirect:returnPath}});this.email=body.email;this.notice='회원가입이 완료됐어요. 로그인해주세요.'}
                }else{
                    this.enteringCollection=true
                    setAccount(data.user)
                    if(this.alive)await this.$router.replace(returnPath)
                }
            })
        },
        saveProfile(){const body={email:this.email,nickname:this.nickname,currentPassword:this.profilePassword};this.run(async()=>{const data=await accountClient.profile(body);setAccount(data.user);this.notice='내 정보를 저장했어요.'})},
        savePassword(){
            if(this.newPassword!==this.newPasswordConfirm){this.error='새 비밀번호가 일치하지 않습니다.';return}
            const body={currentPassword:this.currentPassword,newPassword:this.newPassword}
            this.run(async()=>{const data=await accountClient.password(body);setAccount(data.user);this.notice='비밀번호를 변경했어요. 다른 기기의 로그인은 해제되었습니다.'})
        },
        logout(){this.run(async()=>{await accountClient.logout();setAccount(null);if(this.alive){await this.$router.push('/login');this.notice='로그아웃했어요.'}})},
        deleteAccount(){const body={currentPassword:this.deletePassword,confirmation:this.deleteConfirmation};this.run(async()=>{await accountClient.remove(body);setAccount(null);if(this.alive){await this.$router.push('/signup');this.notice='계정을 삭제했어요.'}})},
        retry(){this.run(async()=>{await refreshAccount();if(this.state.error)throw Error(this.state.error);this.fillProfile()})}
    }
}
</script>
<style scoped>
.account-page{width:100%;max-width:1160px;margin:0 auto;padding:24px var(--page-gutter,24px) 64px;color:var(--trainer-navy,#263c5d);overflow-wrap:anywhere}
.account-back{display:inline-flex;align-items:center;min-height:44px;margin-bottom:12px;color:#59647d;text-decoration:none;font-size:13px}.account-back:hover{text-decoration:underline}
.account-shell{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));overflow:hidden;border:1px solid var(--trainer-line,#dce5f4);border-radius:24px;background:#fff;box-shadow:0 14px 45px #263c5d0b}
.account-story,.account-content{min-width:0;padding:32px}.account-story{position:relative;isolation:isolate;display:flex;flex-direction:column;min-height:620px;overflow:hidden;background:var(--trainer-warm,linear-gradient(118deg,#ffd354,#ffb45d 48%,#ff887d));color:#263c5d}
.account-story::before{content:'';position:absolute;z-index:-1;right:-75px;top:-75px;width:245px;height:245px;border:1px solid #fff8;border-radius:50%;box-shadow:0 0 0 22px #ffffff24,0 0 0 48px #ffffff18}
.account-eyebrow,.account-section-kicker{font-size:10px;font-weight:800;letter-spacing:.16em;line-height:1.5}.account-eyebrow{color:#624b3f}.account-story h1{margin:20px 0 12px;font-size:31px;line-height:1.35;letter-spacing:-.05em;font-weight:800;word-break:keep-all}.account-story>p{font-size:14px;line-height:1.8;color:#554b45;word-break:keep-all;margin:0;max-width:290px}
.account-art{position:relative;height:280px;width:100%;max-width:340px;margin:auto;isolation:isolate}.art-orbit{position:absolute;inset:35px 20px 0;border:1px solid #ffffff8a;border-radius:50%;box-shadow:0 0 0 17px #ffffff18}.mini-card{position:absolute;border-radius:10px;border:5px solid #fff9;box-shadow:0 12px 18px #714c3324;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden}.mini-card>span{font-size:8px;letter-spacing:.12em;font-weight:800}.card-one{left:16px;top:34px;width:122px;height:175px;padding:15px;transform:rotate(-13deg);background:#f2edff;color:#59647d}.card-one b{font:29px/1.05 Georgia,serif;margin-bottom:14px}.card-two{left:130px;top:40px;width:140px;height:192px;padding:17px 14px 18px 20px;transform:rotate(8deg);background:#fff8d2;color:#263c5d;box-shadow:3px 5px #d7bd85,5px 7px 12px #714c3324}.card-two::before{content:'';position:absolute;left:7px;top:0;bottom:0;width:2px;background:#d7bd85}.card-two b{font-size:21px;line-height:1.5;letter-spacing:-.04em;margin-top:15px}.card-two i{position:absolute;top:78px;right:0;width:19px;height:28px;border-radius:7px 0 0 7px;background:#ffd354;border:1px solid #d7bd85}.account-art img{position:absolute;object-fit:contain;filter:drop-shadow(0 5px 3px #714c3326)}.story-pikachu{right:-8px;bottom:0;width:117px;height:117px}.story-eevee{left:0;bottom:-6px;width:100px;height:100px}.story-spark{position:absolute;color:#fff8d2;font-size:23px}.spark-one{right:12px;top:10px}.spark-two{left:55px;top:1px;font-size:16px}.account-story-footnote{font-size:9px;letter-spacing:.08em;color:#624b3f;text-align:center;margin-top:18px}
.account-content{align-self:center}.account-tabs{display:flex;gap:4px;padding:4px;margin-bottom:22px;border-radius:999px;background:#f2f4fa}.account-tabs a{display:flex;align-items:center;justify-content:center;flex:1;min-height:40px;padding:8px 12px;border-radius:999px;text-decoration:none;color:#59647d;font-size:14px;font-weight:600;transition:background-color 180ms}.account-tabs a.active{color:#fff;background:#263c5d;box-shadow:0 3px 8px #263c5d1f}.account-tabs a:not(.active):hover{background:#e4eaf6}
.account-content fieldset{min-width:0;border:0;padding:0;margin:0}.account-content label{display:block;margin:16px 0 7px;font-size:13px;font-weight:600}.account-content input{display:block;width:100%;min-width:0;min-height:44px;border:1px solid #dce5f4;border-radius:10px;padding:10px 12px;color:#263c5d;background:#fcfdff;font:inherit;font-size:14px}.account-content input:focus{outline:2px solid #263c5d;outline-offset:2px}.account-content button:focus-visible,.account-content a:focus-visible,.account-back:focus-visible{outline:2px solid #263c5d;outline-offset:3px}.account-content button{font:inherit;font-size:13px;min-height:44px;border-radius:999px;cursor:pointer;padding:10px 16px;transition:transform 180ms}.account-content button:active:not(:disabled){transform:translateY(1px)}.account-content button:disabled{cursor:default;opacity:.55}.account-primary,.account-secondary,.account-danger{width:100%;margin-top:22px}.account-content .account-primary,.account-content .account-secondary{color:#fff;background:#263c5d;border:1px solid transparent;box-shadow:0 3px 8px #263c5d1f}.account-content .account-primary:hover:not(:disabled),.account-content .account-secondary:hover:not(:disabled){background:#172b49}.account-hint,.account-footer-note,.account-joined{color:#687898;font-size:12px;line-height:1.7;margin-top:8px}.account-section-title{display:flex;align-items:center;justify-content:space-between;gap:12px}.account-content h2{font-size:19px;line-height:1.5;margin:2px 0 0;font-weight:750;letter-spacing:-.03em}.account-section-kicker{font-size:9px;color:#687898}.account-pill{padding:4px 9px;border-radius:999px;background:#fff8d2;color:#624b3f;font-size:10px}.account-message{border-radius:10px;padding:12px 14px;margin:0 0 18px;font-size:13px;line-height:1.7;overflow-wrap:anywhere}.account-error{background:#fbefeb;color:#9d4e3c;border:1px solid #efd4cb}.account-success{background:#edf4ff;color:#263c5d;border:1px solid #dce5f4}.account-session-actions{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;margin-top:24px;border-top:1px solid #dce5f4;padding-top:18px}.account-session-actions>button{color:#263c5d;background:#fff;border:1px solid #dce5f4}.account-content .account-text-danger{color:#9d4e3c;border-color:transparent;background:transparent}.account-delete{margin-top:18px;background:#fcf5f1;border:1px solid #efd9d1;padding:20px;border-radius:14px}.account-delete>p{font-size:12px;line-height:1.8;color:#906c61}.account-content .account-danger{color:#fff;background:#a25445;border:0}.account-link-button{display:flex;align-items:center;justify-content:center;min-height:44px;padding:10px 16px;margin-top:22px;border-radius:999px;background:#263c5d;color:#fff;text-decoration:none;font-size:14px}
.account-shell-wide{grid-template-columns:minmax(0,1fr)}.account-shell-wide .account-story{min-height:0;padding:24px 32px}.account-shell-wide .account-art{display:none}.account-shell-wide .account-story h1{margin:8px 0 5px;font-size:27px}.account-shell-wide .account-story>p{max-width:none}.account-shell-wide .trainer-profile-card{margin:24px 28px 0}.account-shell-wide .account-content{padding-top:24px}.account-settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:30px}.account-settings-grid>section{min-width:0}.account-settings-grid>section+section{padding-left:30px;border-left:1px solid #dce5f4}
@media(max-width:900px){.account-shell{grid-template-columns:minmax(0,1fr);border-radius:18px}.account-story{min-height:0;padding:26px}.account-story h1{font-size:27px;margin:12px 0 8px}.account-art{height:180px;max-width:280px;margin:14px auto 0}.card-one{width:90px;height:128px;padding:10px;top:10px;left:35px}.card-one b{font-size:24px;margin-bottom:0}.card-two{width:104px;height:144px;top:12px;left:130px;padding:12px 12px 12px 15px}.card-two b{font-size:16px;margin-top:6px}.card-two i{top:60px}.story-pikachu{width:84px!important;height:84px!important;right:2px}.story-eevee{width:74px!important;height:74px!important;left:22px}.account-story-footnote{display:none}.account-content{padding:26px}.account-settings-grid{gap:24px}.account-settings-grid>section+section{padding-left:24px}.account-shell-wide .account-story{padding:24px}.account-shell-wide .trainer-profile-card{margin:20px 24px 0}}
@media(max-width:700px){.account-page{padding-top:12px;padding-bottom:40px}.account-settings-grid{grid-template-columns:minmax(0,1fr)}.account-settings-grid>section+section{padding-left:0;padding-top:22px;border-left:0;border-top:1px solid #dce5f4}.account-content input{font-size:16px}.account-story,.account-content{padding:22px}.account-shell-wide .trainer-profile-card{margin:18px 18px 0}.account-shell-wide .account-content{padding:22px}.account-shell-wide .account-story h1{font-size:24px}.account-delete{padding:16px}}
@media(prefers-reduced-motion:reduce){.account-tabs a,.account-content button{transition:none}}
</style>

<style scoped>
.account-adventure { position:relative; isolation:isolate; min-height:calc(100dvh - 48px); }
.account-adventure::before { content:''; position:fixed; z-index:-2; inset:48px 0 0; pointer-events:none; background:radial-gradient(ellipse at 12% 75%,#ffe1762b,transparent 40%),radial-gradient(ellipse at 92% 20%,#c8a3ee24,transparent 40%),linear-gradient(#fcfdfb,#fff8d21a); }
.account-landscape { position:fixed; z-index:-1; inset:48px 0 0; pointer-events:none; overflow:hidden; }
.account-landscape::before { content:''; position:absolute; left:-80px; bottom:-120px; width:330px; height:330px; border:2px solid #dce5f466; border-radius:50%; box-shadow:0 0 0 24px #fff8d233; }
.account-landscape span { position:absolute; right:2%; top:22%; width:13%; height:50%; border:2px dashed #dce5f4; border-left:0; border-bottom:0; border-radius:0 100% 0 0; opacity:.65; }
.account-landscape img { position:absolute; right:3%; bottom:5%; width:110px; height:110px; object-fit:contain; filter:drop-shadow(0 5px 2px #263c5d16); }
@media(max-width:1350px) { .account-landscape img { right:0; bottom:0; width:75px; height:75px; opacity:.45; } }
@media(max-width:900px) { .account-landscape img,.account-landscape span { display:none; } }

</style>
