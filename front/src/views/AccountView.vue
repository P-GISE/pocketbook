<template>
    <main class="account-page">
        <router-link v-if="state.user" class="account-back" to="/">← 카드북으로 돌아가기</router-link>
        <span v-else class="account-back">▦ pocketbook</span>
        <div class="account-shell" :class="{'account-shell-wide':mode==='mypage'}">
            <section class="account-story">
                <span class="account-eyebrow">POCKETBOOK · MY ACCOUNT</span>
                <h1>{{ heading }}</h1>
                <p>{{ description }}</p>
                <div class="account-art" aria-hidden="true"><div class="mini-card card-one">little<br><b>joys.</b></div><div class="mini-card card-two">▦<br><span>YOUR COLLECTION</span></div></div>
            </section>
            <section class="account-content" :aria-busy="busy">
                <p v-if="error" class="account-message account-error" role="alert">{{ error }}</p>
                <p v-if="notice" class="account-message account-success" role="status">{{ notice }}</p>
                <p v-if="!state.ready" role="status">계정을 확인하고 있어요…</p>
                <template v-else-if="mode==='mypage' && state.user">
                    <div class="account-settings-grid">
                    <section>
                    <div class="account-section-title"><h2>내 정보</h2><span class="account-pill">로그인됨</span></div>
                    <p class="account-joined">가입일 {{ joinedDate }}</p>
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
                    <section>
                    <div class="account-section-title account-separated"><h2>비밀번호 변경</h2></div>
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
                    </section>
                    </div>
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
                        <router-link :to="{path:'/login',query:$route.query}" :class="{active:mode==='login'}">로그인</router-link><router-link :to="{path:'/signup',query:$route.query}" :class="{active:mode==='signup'}">회원가입</router-link>
                    </div>
                    <form @submit.prevent="submitAuth">
                        <fieldset :disabled="busy">
                            <template v-if="mode==='signup'"><label for="accountNickname">닉네임</label><input id="accountNickname" v-model="nickname" placeholder="어떻게 불러드릴까요?" autocomplete="nickname" required maxlength="40" /></template>
                            <label for="accountEmail">이메일</label><input id="accountEmail" v-model="email" type="email" placeholder="you@example.com" autocomplete="email" required maxlength="254" />
                            <label for="accountPassword">비밀번호</label><input id="accountPassword" v-model="password" type="password" :autocomplete="mode==='signup'?'new-password':'current-password'" :minlength="mode==='signup'?12:undefined" required maxlength="128" :aria-describedby="mode==='signup'?'signupPasswordHint':undefined" />
                            <template v-if="mode==='signup'"><p id="signupPasswordHint" class="account-hint">비밀번호는 12~128자로 입력해주세요.</p><label for="accountPasswordConfirm">비밀번호 확인</label><input id="accountPasswordConfirm" v-model="passwordConfirm" type="password" autocomplete="new-password" required minlength="12" maxlength="128" /></template>
                            <button class="account-primary" type="submit">{{ busy?'처리 중…':mode==='signup'?'가입하고 시작하기':'로그인' }}</button>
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
export default {
    name:'AccountView',
    data:()=>({state:accountState,email:'',nickname:'',password:'',passwordConfirm:'',profilePassword:'',currentPassword:'',newPassword:'',newPasswordConfirm:'',deletePassword:'',deleteConfirmation:'',showDelete:false,busy:false,error:'',notice:'',alive:true}),
    computed:{
        mode(){return this.$route.name||'login'},
        heading(){return this.mode==='signup'?'작은 기쁨을 모으는 시작.':this.mode==='mypage'?'나를 위한 작은 공간.':'다시 만나 반가워요.'},
        description(){return this.mode==='signup'?'나만의 계정을 만들고 Pocketbook을 시작하세요.':this.mode==='mypage'?'계정 정보를 확인하고 나답게 관리해보세요.':'좋아하는 것들을 모으는 나만의 시간으로 돌아오세요.'},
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
            finally{this.clearPasswords();if(this.alive)this.busy=false}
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
.account-page{max-width:1040px;margin:0 auto;padding:34px 24px 72px;color:#293d36}.account-back{display:inline-block;margin-bottom:26px;color:#64736a;text-decoration:none;font-size:13px}.account-back:hover{text-decoration:underline}.account-shell{display:grid;grid-template-columns:1fr 1fr;overflow:hidden;border:1px solid #e2e5db;border-radius:22px;background:#fff;box-shadow:0 18px 65px #293d3609}.account-story{position:relative;padding:46px 36px;background:#edf1e8}.account-eyebrow{font-size:10px;font-weight:700;letter-spacing:.18em;color:#65806a}.account-story h1{margin:24px 0 16px;font-size:32px;line-height:1.5;letter-spacing:-.055em;font-weight:600;word-break:keep-all}.account-story>p{font-size:14px;line-height:1.9;color:#64746a;word-break:keep-all}.account-story .account-local-note{font-size:12px;line-height:1.8;max-width:310px;margin-top:24px}.account-art{position:relative;height:225px;margin-top:40px}.mini-card{position:absolute;width:138px;height:184px;padding:24px;border-radius:10px;box-shadow:0 10px 25px #293d3617;border:6px solid #fff}.card-one{left:16px;top:12px;transform:rotate(-13deg);background:#d8dcbc;font:26px/1.25 Georgia,serif;color:#55714e}.card-two{left:140px;top:32px;transform:rotate(11deg);background:#c58c86;color:#fff;text-align:center;font-size:70px;line-height:1.3}.card-two span{display:block;margin-top:20px;font-size:8px;letter-spacing:.13em}.account-content{padding:36px}.account-tabs{display:flex;gap:24px;border-bottom:1px solid #e5e6dd;margin-bottom:28px}.account-tabs a{padding:4px 0 14px;text-decoration:none;color:#89928a;font-size:15px}.account-tabs a.active{color:#315b47;font-weight:700;border-bottom:2px solid #315b47}.account-content fieldset{min-width:0;border:0;padding:0;margin:0}.account-content label{display:block;margin:18px 0 8px;font-size:13px;font-weight:500}.account-content input{display:block;width:100%;min-height:44px;border:1px solid #dfe3da;border-radius:9px;padding:11px 12px;color:#293d36;background:#fcfcf9;font:inherit;font-size:14px}.account-content input:focus{outline:2px solid #7a9c80;outline-offset:2px}.account-content button:focus-visible,.account-content a:focus-visible,.account-back:focus-visible{outline:2px solid #315b47;outline-offset:3px}.account-content button{font:inherit;font-size:13px;min-height:42px;border-radius:9px;cursor:pointer;padding:11px 16px}.account-content button:disabled{cursor:wait;opacity:.5}.account-primary,.account-secondary,.account-danger{width:100%;margin-top:24px}.account-content .account-primary{color:#fff;background:#315b47;border:1px solid #315b47}.account-content .account-primary:hover{background:#224332}.account-content .account-secondary{color:#315b47;background:#fff;border:1px solid #c5d2c4}.account-hint,.account-footer-note,.account-joined{color:#7c877e;font-size:12px;line-height:1.8;margin-top:8px}.account-footer-note{margin-top:22px;text-align:center}.account-section-title{display:flex;align-items:center;justify-content:space-between;gap:12px}.account-content h2{font-size:18px;line-height:1.5;margin:0;font-weight:600;letter-spacing:-.03em}.account-pill{padding:4px 9px;border-radius:20px;background:#edf3e9;color:#4d7352;font-size:10px}.account-separated{padding-top:28px;margin-top:28px;border-top:1px solid #e5e6dd}.account-message{border-radius:9px;padding:12px 14px;margin:0 0 20px;font-size:13px;line-height:1.7;overflow-wrap:anywhere}.account-error{background:#fbefeb;color:#9d4e3c;border:1px solid #efd4cb}.account-success{background:#edf4e9;color:#446947;border:1px solid #d1e1c9}.account-session-actions{display:flex;justify-content:space-between;gap:16px;margin-top:28px;border-top:1px solid #e5e6dd;padding-top:22px}.account-content .account-text-danger{color:#a66358;border-color:transparent;background:transparent}.account-delete{margin-top:20px;background:#fcf5f1;border:1px solid #efd9d1;padding:20px;border-radius:12px}.account-delete>p{font-size:12px;line-height:1.8;color:#906c61}.account-content .account-danger{color:#fff;background:#a25445;border:0}.account-link-button{display:block;text-align:center;padding:12px;margin-top:24px;border-radius:9px;background:#315b47;color:#fff;text-decoration:none;font-size:14px}.account-shell-wide .account-story{align-self:stretch}@media(min-width:800px){.account-story{padding-top:54px}.account-shell-wide .account-art{position:sticky;top:32px}}@media(max-width:900px){.account-page{padding:20px 16px 45px}.account-shell{grid-template-columns:1fr;border-radius:16px}.account-story{padding:26px 25px}.account-story h1{font-size:26px;margin:12px 0 10px}.account-art{display:none}.account-story .account-local-note{margin-top:16px;max-width:none}.account-content{padding:26px 25px}.account-shell-wide .account-story .account-local-note{margin-bottom:0}}

.account-page{width:100%;padding:32px var(--page-gutter,16px) 64px;overflow-wrap:anywhere}
.account-shell{grid-template-columns:repeat(2,minmax(0,1fr))}
.account-story,.account-content{min-width:0;padding:var(--panel-padding,32px)}
.account-art{max-width:300px;margin-inline:auto}
.account-content input{min-width:0}
.account-content button,.account-link-button,.account-back{min-height:var(--touch-size,44px)}
.account-back{display:inline-flex;align-items:center;margin-bottom:16px}
.account-shell-wide{grid-template-columns:minmax(0,1fr)}
.account-shell-wide .account-art{display:none}
.account-shell-wide .account-story h1{margin:12px 0 8px;font-size:28px}
.account-settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:32px}
.account-settings-grid>section{min-width:0}
.account-settings-grid .account-separated{padding:0;margin:0;border:0}
.account-session-actions{flex-wrap:wrap}
.account-tabs{justify-content:center}
.account-tabs a{min-height:44px}
@media(max-width:900px){
    .account-shell,.account-settings-grid{grid-template-columns:minmax(0,1fr)}
    .account-settings-grid .account-separated{padding-top:24px;border-top:1px solid #e5e6dd}
    .account-story h1,.account-shell-wide .account-story h1{font-size:24px}
    .account-page{padding-top:16px;padding-bottom:40px}
    .account-content input{font-size:16px}
    .account-delete{padding:16px}
}
</style>
