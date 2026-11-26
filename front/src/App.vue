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
#app .v-application { background:var(--paper,#fcfdfb);color:var(--ink,#171a18); }
.pokemon-party-topline{position:relative;z-index:2;display:flex;align-items:center;justify-content:flex-end;gap:7px;height:27px;padding:2px max(18px,calc((100% - 1500px)/2));border-bottom:1px solid #e8ece7;background:#fbfcfa}
.topline-caption{color:#9aa195;font-size:7px;font-weight:700;letter-spacing:1.2px}
@media(max-width:640px){.pokemon-party-topline{height:24px;padding-inline:12px}}
</style>
