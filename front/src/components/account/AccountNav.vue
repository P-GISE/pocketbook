<template>
    <nav class="account-nav" aria-label="계정 메뉴">
        <div class="account-nav-context">
            <router-link class="account-brand" to="/">
                <strong>▦ pocketbook</strong>
                <span>COLLECT LITTLE JOYS</span>
            </router-link>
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
.account-nav { padding-top:10px; padding-bottom:10px; }
.account-nav .account-brand { display:flex; flex-direction:column; align-items:flex-start; gap:2px; text-decoration:none; }
.account-brand strong { font-size:20px; line-height:1.1; letter-spacing:-.7px; color:#171a18; }
.account-brand > span { padding-left:21px; font-size:6px; letter-spacing:2.3px; color:#707572; }
@media(min-width:1180px) { .account-nav { box-sizing:border-box; height:60px; min-height:60px; padding-top:6px; padding-bottom:6px; } }
.account-binder-slot { min-width:0; flex:1; max-width:758px; margin-inline:auto; }
@media(min-width:1180px) { .account-nav { height:auto; min-height:60px; flex-wrap:nowrap; align-items:center; gap:20px; } .account-nav-context,.account-nav-links { flex:0 0 auto; } }
@media(max-width:1179px) { .account-binder-slot { flex-basis:100%; order:3; } }
.account-nav { border-bottom:1px solid #e3e5e1; }
@media(min-width:1180px) {
    .account-nav { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,758px) minmax(0,1fr); }
    .account-nav-context { grid-column:1; justify-self:start; }
    .account-binder-slot { grid-column:2; width:100%; margin:0; justify-self:center; }
    .account-nav-links { grid-column:3; justify-self:end; margin-left:0; }
}
@media(min-width:1180px) {
    .account-nav { align-items:start; }
    .account-nav-context,.account-nav-links { align-self:start; margin-top:10px; }
    .account-binder-slot { align-self:center; }
}
@media(min-width:1180px) {
    .account-nav { padding-top:12px; padding-bottom:12px; }
    .account-nav-context,.account-nav-links { grid-row:1; align-self:start; margin-top:0; }
    .account-nav-context { padding:0; }
    .account-nav .account-brand { gap:3px; min-height:0; }
    .account-brand strong { display:block; font-size:20px; line-height:28px; }
    .account-nav-links { display:flex; align-items:center; min-height:28px; padding:0; line-height:28px; }
    .account-nav-links a { min-height:28px; line-height:28px; }
    .account-nav-name { line-height:28px; }
    .account-binder-slot { grid-row:1; }
}
.account-nav { box-sizing:border-box; height:48px; min-height:48px; max-height:48px; display:flex; flex-wrap:nowrap; align-items:center; padding-top:0; padding-bottom:0; }
.account-nav .account-nav-context,.account-nav .account-nav-links { align-self:center; margin-top:0; padding:0; width:auto; }
.account-nav .account-nav-links { margin-left:auto; }
.account-nav .account-brand { gap:0; }
.account-brand strong { font-size:18px; line-height:22px; }
.account-brand > span { font-size:.625rem; line-height:1.2; }
.account-nav .account-nav-links { min-width:0; }
.account-nav-name { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.account-nav .account-nav-links a { flex-shrink:0; }
</style>
