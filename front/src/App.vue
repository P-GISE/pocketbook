<template>
  <v-app :data-pocketbook-template="pocketbookTemplate">
    <v-main>
      <div class="pokemon-party-topline" :aria-label="themeCaption">
        <label class="template-picker">
          <span>화면 테마</span>
          <select :value="pocketbookTemplate" aria-label="화면 테마 선택" @change="changePocketbookTemplate">
            <option v-for="template in templates" :key="template.value" :value="template.value">{{ template.label }}</option>
          </select>
        </label>
        <span class="topline-caption">{{ themeCaption }}</span>
        <PokemonParty v-if="pocketbookTemplate === 'pokemon'" :members="['eevee','ditto','vulpix','pikachu']" />
        <span v-else class="template-mark" :class="'template-mark-' + pocketbookTemplate" aria-hidden="true">{{ themeMark }}</span>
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
import {pocketbookTemplate, setPocketbookTemplate, POCKETBOOK_TEMPLATES} from '@/lib/pocketbook-template'

export default {
  name: 'App',
  components: { AccountNav, PokemonParty },
  data: () => ({ accountState, templates: POCKETBOOK_TEMPLATES }),
  computed: {
    pocketbookTemplate() { return pocketbookTemplate.value },
    themeCaption() {
      return {
        pokemon: "TODAY'S PARTY",
        sports: 'COLLECT YOUR SEASON',
        idol: 'YOUR FAN ARCHIVE',
        general: 'YOUR COLLECTIONS'
      }[this.pocketbookTemplate]
    },
    themeMark() {
      return {
        sports: '⚾　◉　🏀',
        idol: '✦　◇　✧',
        general: '▤　·　▧'
      }[this.pocketbookTemplate]
    }
  },
  methods: {
    changePocketbookTemplate(event) { setPocketbookTemplate(event.target.value) }
  },
  watch: { 'accountState.user'(user) { if(!user && this.$route.meta.requiresAuth) this.$router.replace({name:'login',query:{redirect:this.$route.fullPath}}) } },
}
</script>

<style>
#app .v-application { background:var(--paper,#fcfdfb);color:var(--ink,#171a18); }
.pokemon-party-topline{position:relative;z-index:2;display:flex;align-items:center;justify-content:flex-end;gap:9px;height:27px;padding:2px max(18px,calc((100% - 1500px)/2));border-bottom:1px solid var(--line);background:var(--paper)}
.topline-caption{color:#9aa195;font-size:7px;font-weight:700;letter-spacing:1.2px}
.template-picker{display:inline-flex;align-items:center;gap:5px;color:var(--muted);font-size:9px;white-space:nowrap}
.template-picker select{height:21px;min-height:21px;padding:1px 20px 1px 7px;border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--ink);font-size:10px}
.template-mark{display:inline-flex;align-items:center;justify-content:flex-end;min-width:104px;color:var(--muted);font-size:10px;letter-spacing:2px;white-space:nowrap}
.template-mark-sports{color:#315b9e}.template-mark-idol{color:#8a3b52}.template-mark-general{color:#62666a}
.v-application[data-pocketbook-template="sports"]{--ink:#1b2434;--muted:#657087;--paper:#f4f4f2;--surface:#fff;--surface-muted:#eceff4;--green:#1c2b47;--green-hover:#29466f;--line:#dce0e7;--panel-line:#cbd1dc;--focus:#3268c8}
.v-application[data-pocketbook-template="idol"]{--ink:#241e22;--muted:#756b70;--paper:#f3f0ef;--surface:#fffdfc;--surface-muted:#eee7e8;--green:#75283e;--green-hover:#91384e;--line:#e2dadd;--panel-line:#d2c6ca;--focus:#a54d68}
.v-application[data-pocketbook-template="general"]{--ink:#282a2a;--muted:#717477;--paper:#f2f3f2;--surface:#fff;--surface-muted:#e9ebeb;--green:#3b4248;--green-hover:#515961;--line:#dfe1e2;--panel-line:#cfd3d5;--focus:#606d77}
.v-application[data-pocketbook-template="sports"] .pokemon-party-topline{border-color:#dce0e7}
.v-application[data-pocketbook-template="idol"] .pokemon-party-topline{border-color:#e2dadd}
.v-application[data-pocketbook-template="general"] .pokemon-party-topline{border-color:#dfe1e2}
@media(max-width:640px){.pokemon-party-topline{height:24px;padding-inline:12px;gap:6px}.template-picker{gap:3px;font-size:8px}.template-picker select{padding-right:14px;padding-left:5px;font-size:9px}.topline-caption{font-size:6px;letter-spacing:.6px}.template-mark{min-width:82px;font-size:9px;letter-spacing:1px}.pokemon-party{gap:8px}}
</style>
