<template>
    <nav class="account-nav" aria-label="계정 메뉴">
        <span class="account-nav-note">나만의 작은 컬렉션</span>
        <div class="account-nav-links">
            <span v-if="!state.ready" role="status">계정 확인 중…</span>
            <template v-else-if="state.user">
                <span class="account-nav-name">{{ state.user.nickname }}님</span>
                <router-link to="/mypage">마이페이지 <span aria-hidden="true">↗</span></router-link>
            </template>
            <template v-else>
                <router-link to="/login">로그인</router-link>
                <span class="account-nav-divider" aria-hidden="true">/</span>
                <router-link to="/signup">회원가입</router-link>
            </template>
        </div>
    </nav>
</template>
<script>
import {accountState,refreshAccount} from '@/lib/account-session'
export default {
    name:'AccountNav',data:()=>({state:accountState}),
    mounted(){refreshAccount();window.addEventListener('focus',this.checkSession);document.addEventListener('visibilitychange',this.checkSession)},
    beforeUnmount(){window.removeEventListener('focus',this.checkSession);document.removeEventListener('visibilitychange',this.checkSession)},
    methods:{checkSession(){if(!document.hidden)refreshAccount()}}
}
</script>
<style scoped>
.account-nav{display:flex;justify-content:space-between;align-items:center;gap:16px;min-height:38px;padding:8px 3.5%;border-bottom:1px solid #e5e6dd;background:#f2f3ec;color:#63736a;font-size:12px;letter-spacing:.02em}
.account-nav-links{display:flex;align-items:center;gap:14px;flex-wrap:wrap}.account-nav a{color:#315b47;text-decoration:none;font-weight:600}.account-nav a:hover{text-decoration:underline}.account-nav a:focus-visible{outline:2px solid #315b47;outline-offset:4px}.account-nav-divider{opacity:.45}.account-nav-name{color:#63736a}@media(max-width:480px){.account-nav-note{display:none}.account-nav{justify-content:flex-end}}
</style>
