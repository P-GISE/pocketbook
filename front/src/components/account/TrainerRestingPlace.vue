<template>
    <div class="resting-place" aria-hidden="true">
        <span class="resting-caption">POKÉMON RESTING PLACE</span>
        <span v-for="(pokemon,index) in companions" :key="pokemon.id" class="resting-pokemon" :class="'rest-position-'+index"><img :src="pokemon.src" alt="" decoding="async" @error="$event.target.style.visibility='hidden'" /></span>
    </div>
</template>
<script setup>
import {ref,onMounted,onBeforeUnmount} from 'vue'
import {selectCompanions} from '@/lib/decorPokemon'
const companions=ref(selectCompanions('rock',6))
let themeChosen=false
function chooseTheme(event){
    if(themeChosen || typeof event.detail!=='string')return
    companions.value=selectCompanions(event.detail,6)
    themeChosen=true
}
onMounted(()=>window.addEventListener('pocketbook:journey-theme',chooseTheme))
onBeforeUnmount(()=>window.removeEventListener('pocketbook:journey-theme',chooseTheme))
</script>
<style scoped>
.resting-place { position:relative; align-self:stretch; min-width:0; height:47px; pointer-events:none; container-type:inline-size; }
.resting-caption { position:absolute; top:7px; left:18%; color:var(--trainer-muted); font-size:7px; letter-spacing:.14em; white-space:nowrap; }
.resting-pokemon { position:absolute; width:var(--rest-size,44px); height:var(--rest-size,44px); bottom:-7px; }
.resting-pokemon::before { content:''; position:absolute; left:23%; right:19%; bottom:6px; height:3px; border-radius:50%; background:#263c5d26; filter:blur(1px); }
.resting-pokemon img { position:relative; display:block; width:100%; height:100%; object-fit:contain; }
.rest-position-0 { left:10%; --rest-size:42px; bottom:-5px; }
.rest-position-1 { left:37%; --rest-size:48px; }
.rest-position-2 { left:calc(37% + 27px); --rest-size:38px; bottom:-9px; }
.rest-position-3 { left:65%; --rest-size:44px; height:29px; bottom:-1px; overflow:hidden; }
.rest-position-3 img { height:44px; margin-top:-1px; }
.rest-position-4 { right:6%; --rest-size:46px; bottom:-6px; }
.rest-position-5 { right:calc(6% + 31px); --rest-size:34px; bottom:-9px; }
@container(max-width:600px){.rest-position-0,.rest-position-5{display:none}.resting-caption{left:2%}.rest-position-1{left:25%}.rest-position-2{left:calc(25% + 27px)}.rest-position-3{left:62%}.rest-position-4{right:0}}
@container(max-width:370px){.rest-position-3,.rest-position-4,.resting-caption{display:none}}
@container(max-width:150px){.resting-pokemon{display:none}}
</style>
