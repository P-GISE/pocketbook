<template>
    <nav class="account-nav" aria-label="계정 메뉴">
        <div class="account-nav-context">
            <router-link class="account-brand" to="/">
                <strong>▦ pocketbook</strong>
                <span>COLLECT LITTLE JOYS</span>
            </router-link>
        </div>
        <TrainerRestingPlace v-if="pocketbookTemplate === 'pokemon'" />
        <label class="template-picker">
            <span>화면 테마</span>
            <select :value="pocketbookTemplate" aria-label="화면 테마 선택" @change="changePocketbookTemplate">
                <option v-for="template in templates" :key="template.value" :value="template.value">{{ template.label }}</option>
            </select>
        </label>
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
import TrainerRestingPlace from './TrainerRestingPlace.vue'
import {pocketbookTemplate,setPocketbookTemplate,POCKETBOOK_TEMPLATES} from '@/lib/pocketbook-template'
export default {
    name:'AccountNav',components:{TrainerRestingPlace},data:()=>({state:accountState,templates:POCKETBOOK_TEMPLATES}),
    computed:{pocketbookTemplate(){return pocketbookTemplate.value}},
    mounted(){refreshAccount();window.addEventListener('focus',this.checkSession);document.addEventListener('visibilitychange',this.checkSession)},
    beforeUnmount(){window.removeEventListener('focus',this.checkSession);document.removeEventListener('visibilitychange',this.checkSession)},
    methods:{checkSession(){if(!document.hidden)refreshAccount()},changePocketbookTemplate(event){setPocketbookTemplate(event.target.value)}}
}
</script>
<style scoped>
:global(:root){--ink:#171a18;--muted:#707572;--paper:#fcfdfb;--surface:#fff;--green:#171a18;--line:#e8e8e8;--panel-line:#d8d8d8;--page-max:1920px;--page-gutter:clamp(16px,3.5vw,48px);--layout-gap:clamp(16px,2vw,24px);--panel-padding:clamp(16px,3vw,32px);--touch-size:44px}
.account-nav { position:relative; z-index:2; display:flex; flex-wrap:nowrap; align-items:center; gap:16px; box-sizing:border-box; height:48px; min-height:48px; max-height:48px; padding:0 max(var(--page-gutter),calc((100% - var(--page-max))/2 + var(--page-gutter))); border-bottom:1px solid var(--trainer-line,#dce5f4); background:#fcfdfb; color:var(--trainer-navy,#263c5d); font-size:12px; }
.account-nav-context { flex:none; min-width:0; }
.account-nav .account-brand { display:flex; flex-direction:column; justify-content:center; align-items:flex-start; gap:0; height:44px; text-decoration:none; }
.account-brand strong { display:block; color:var(--trainer-navy,#263c5d); font-size:18px; line-height:22px; letter-spacing:-.7px; }
.account-brand > span { padding-left:19px; color:var(--trainer-muted,#687898); font-size:.625rem; line-height:1.2; letter-spacing:1.5px; }
.account-nav :deep(.resting-place) { flex:1 1 auto; }
.template-picker { display:flex; flex:none; align-items:center; gap:6px; margin-left:auto; color:var(--trainer-muted); font-size:11px; white-space:nowrap; }
.template-picker select { min-height:44px; min-width:84px; padding:6px 20px 6px 8px; border:1px solid var(--trainer-line); border-radius:8px; background:var(--surface); color:var(--trainer-navy); font:inherit; }
.template-picker select:focus-visible { outline:2px solid var(--focus); outline-offset:2px; }
.account-nav-links { display:flex; flex:none; justify-content:flex-end; align-items:center; gap:12px; max-width:45%; min-width:0; margin-left:auto; }
.account-nav-links a { position:relative; display:inline-flex; flex:none; align-items:center; justify-content:center; min-height:44px; color:var(--trainer-navy,#263c5d); font-weight:700; text-decoration:none; white-space:nowrap; }
.account-nav-links a:hover { color:var(--trainer-hover,#172b49); text-decoration:underline; text-underline-offset:4px; }
.account-nav a:focus-visible { outline:2px solid var(--trainer-navy,#263c5d); outline-offset:2px; border-radius:4px; }
.account-nav-name { min-width:0; color:var(--trainer-muted,#687898); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.account-nav-divider { opacity:.4; }
@media(max-width:700px) {
    .account-nav { gap:6px; padding-inline:12px; }
    .account-nav-links { max-width:50%; gap:8px; }
    .account-brand strong { font-size:17px; }
    .account-brand > span { padding-left:18px; font-size:8px; letter-spacing:1.2px; }
    .template-picker > span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
    .template-picker select { min-width:72px; padding-right:16px; font-size:11px; }
    .account-nav-name { display:none; }
}
@media(max-width:380px) {
    .account-nav { flex-wrap:wrap; height:auto; max-height:none; padding-bottom:4px; }
    .template-picker { order:3; width:100%; justify-content:flex-end; }
    .template-picker > span { position:static; width:auto; height:auto; overflow:visible; clip-path:none; }
}
@media(max-width:390px) {
    .account-nav { gap:4px; padding-inline:10px; }
    .account-nav-name { max-width:72px; }
    .account-nav-links { gap:6px; font-size:11px; }
}
</style>
