<template>
  <v-app :data-pocketbook-template="pocketbookTemplate" :style="themeStyle">
    <v-main>
      <AccountNav/>
      <router-view v-slot="{ Component, route }">
        <component :is="Component" :key="route.path + (accountState.user?.id || 'guest')" v-if="!route.meta.requiresAuth || accountState.user"/>
      </router-view>
    </v-main>
  </v-app>
</template>

<script>
import AccountNav from '@/components/account/AccountNav.vue'
import {accountState} from '@/lib/account-session'
import '@/assets/pocketbook/trainer-theme.css'
import '@/assets/pocketbook/collection-themes.css'
import {pocketbookTemplate,activeBinderColor,binderPalette,setBinderColor} from '@/lib/pocketbook-template'

export default {
  name: 'App',
  components: { AccountNav },
  computed: { pocketbookTemplate() { return pocketbookTemplate.value }, themeStyle() { return binderPalette(activeBinderColor.value) } },
  watch: { 'accountState.user'(user,previous) { if(user?.id !== previous?.id) setBinderColor(null); if(!user && this.$route.meta.requiresAuth) this.$router.replace({name:'login',query:{redirect:this.$route.fullPath}}) } },

  data: () => ({
    accountState,
  }),
}
</script>

<style>
@font-face {
    font-family:Pretendard;
    src:url('/fonts/PretendardVariable.woff2') format('woff2');
    font-weight:45 920;
    font-style:normal;
    font-display:swap;
}
:root {
    --ui-font:Pretendard,system-ui,-apple-system,BlinkMacSystemFont,'Malgun Gothic',sans-serif;
    --ui-text:clamp(.875rem,.85rem + .12vw,.9375rem);
    --ui-label:.8125rem;
    --ui-heading:clamp(1rem,.9rem + .4vw,1.25rem);
    --ui-gap:clamp(10px,1.2vw,20px);
}
body, #app .v-application {
    font-family:var(--ui-font);
    font-size:var(--ui-text);
    line-height:1.5;
}
#app .v-application { background:var(--paper,#fcfdfb);color:var(--ink,#171a18); }
#app :where(button,input,select,textarea) { font-family:inherit; }
</style>
