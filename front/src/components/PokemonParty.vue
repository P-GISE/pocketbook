<template>
    <div class="pokemon-party" aria-hidden="true">
        <span v-for="pokemon in roster" :key="pokemon.id" class="pokemon-party__member" :title="pokemon.name">
            <img :src="spriteUrl(pokemon.id)" alt="" loading="lazy" />
        </span>
    </div>
</template>

<script>
const POKEMON = {
    pikachu:{id:25,name:'피카츄'}, eevee:{id:133,name:'이브이'}, bulbasaur:{id:1,name:'이상해씨'},
    charmander:{id:4,name:'파이리'}, squirtle:{id:7,name:'꼬부기'}, jigglypuff:{id:39,name:'푸린'},
    meowth:{id:52,name:'나옹'}, psyduck:{id:54,name:'고라파덕'}, gengar:{id:94,name:'팬텀'},
    snorlax:{id:143,name:'잠만보'}, vulpix:{id:37,name:'식스테일'}, ditto:{id:132,name:'메타몽'},
    piplup:{id:393,name:'팽도리'}, riolu:{id:447,name:'리오르'}, mimikyu:{id:778,name:'따라큐'},
    sylveon:{id:700,name:'님피아'}, dragonite:{id:149,name:'망나뇽'}, psyduck2:{id:55,name:'골덕'},
}

export default {
    name:'PokemonParty',
    props:{members:{type:Array,default:()=>['eevee','ditto','vulpix','pikachu']}},
    data(){return {pokemonMap:POKEMON}},
    computed:{roster(){return this.members.map(key=>POKEMON[key]).filter(Boolean)}},
    methods:{spriteUrl(id){return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`}},
}
</script>

<style scoped>
.pokemon-party{display:flex;align-items:center;justify-content:flex-end;gap:14px;min-width:0;pointer-events:none}
.pokemon-party__member{display:grid;place-items:center;width:19px;height:19px;flex:0 0 auto}
.pokemon-party__member img{display:block;width:100%;height:100%;object-fit:contain;image-rendering:pixelated;filter:drop-shadow(0 1px 1px #26322c20)}
</style>
