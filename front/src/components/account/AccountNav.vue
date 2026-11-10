<template>
    <nav class="account-nav" aria-label="계정 메뉴">
        <div class="account-nav-context">
            <span class="account-nav-note">나만의 작은 컬렉션</span>
            <span id="collectionStatusSlot" class="account-nav-status-slot"></span>
        </div>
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
:global(:root){--ink:#171a18;--muted:#707572;--paper:#fcfdfb;--surface:#fff;--green:#171a18;--line:#e8e8e8;--panel-line:#d8d8d8;--page-max:1920px;--page-gutter:clamp(16px,3.5vw,48px);--layout-gap:clamp(16px,2vw,24px);--panel-padding:clamp(16px,3vw,32px);--touch-size:44px}
.account-nav{display:flex;justify-content:space-between;align-items:center;gap:6px 16px;flex-wrap:wrap;min-height:32px;padding:0 max(var(--page-gutter),calc((100% - var(--page-max))/2 + var(--page-gutter)));border-bottom:1px solid #e8e8e8;background:#fcfdfb;color:#686d69;font-size:11px;letter-spacing:.01em}
.account-nav-context{display:flex;align-items:center;gap:7px;min-width:0}.account-nav-status-slot{display:inline-flex;min-width:0}.account-nav-links{display:flex;justify-content:flex-end;align-items:center;gap:6px 12px;flex-wrap:wrap;min-width:0;margin-left:auto}.account-nav a{display:inline-flex;align-items:center;min-height:32px;color:#171a18;text-decoration:none;font-weight:600}.account-nav a:hover{text-decoration:underline}.account-nav a:focus-visible{outline:2px solid #555;outline-offset:2px}.account-nav-divider{opacity:.35}.account-nav-name{color:#686d69;overflow-wrap:anywhere;min-width:0}.account-nav-note{flex-shrink:0}@media(max-width:480px){.account-nav{padding-block:4px}.account-nav-context{width:100%;justify-content:center}.account-nav-links{justify-content:center;margin-inline:auto}}
</style>
