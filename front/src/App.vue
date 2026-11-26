<template>
  <v-app>
    <v-main>
      <div class="pokemon-party-topline" aria-label="작은 포켓몬 파티">
        <span class="topline-caption">TODAY'S PARTY</span>
        <PokemonParty :members="['eevee','ditto','vulpix','pikachu']" />
      </div>
      <AccountNav/>
      <router-view v-slot="{ Component, route }">
        <component :is="Component" :key="route.path + (accountState.user?.id || 'guest')" v-if="!route.meta.requiresAuth || accountState.user"/>
      </router-view>
    </v-main>
  </v-app>
</template>

<script>
import AccountNav from '@/components/account/AccountNav.vue'
import PokemonParty from '@/components/PokemonParty.vue'
import {accountState} from '@/lib/account-session'

export default {
  name: 'App',
  components: { AccountNav, PokemonParty },
  watch: { 'accountState.user'(user) { if(!user && this.$route.meta.requiresAuth) this.$router.replace({name:'login',query:{redirect:this.$route.fullPath}}) } },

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
.pokemon-party-topline{position:relative;z-index:2;display:flex;align-items:center;justify-content:flex-end;gap:7px;height:27px;padding:2px max(18px,calc((100% - 1500px)/2));border-bottom:1px solid #e8ece7;background:#fbfcfa}
.topline-caption{color:#59675e;font-size:.625rem;font-weight:700;letter-spacing:.08em}
@media(max-width:640px){.pokemon-party-topline{height:24px;padding-inline:12px}}
</style>
