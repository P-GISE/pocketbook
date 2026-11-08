<template>
  <v-app>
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

export default {
  name: 'App',
  components: { AccountNav },
  watch: { 'accountState.user'(user) { if(!user && this.$route.meta.requiresAuth) this.$router.replace({name:'login',query:{redirect:this.$route.fullPath}}) } },

  data: () => ({
    accountState,
  }),
}
</script>

<style>
#app .v-application { background:var(--paper,#faf9f5);color:var(--ink,#293d36); }
</style>
