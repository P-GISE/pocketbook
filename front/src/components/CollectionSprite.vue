<template>
  <button class="collection-sprite" type="button" :aria-label="`${companion.name}와 인사하기`" @click="greet">
    <span class="sprite-shadow" aria-hidden="true"></span>
    <img :key="reaction" :class="{ greeting: reaction > 0 }" :src="`/characters/${companion.id}.png`" alt="" width="120" height="120" />
    <span v-if="reaction" :key="'spark'+reaction" class="sprite-sparks" aria-hidden="true">✧ <i>✦</i> ✧</span>
  </button>
</template>
<script>
const companions = [
  { id: 'eevee', name: '이브이' },
  { id: 'pikachu', name: '피카츄' },
  { id: 'mew', name: '뮤' },
  { id: 'bulbasaur', name: '이상해씨' },
  { id: 'charmander', name: '파이리' },
  { id: 'squirtle', name: '꼬부기' },
]
export default {
  name: 'CollectionSprite',
  props: { character: { type: String, default: '' } },
  data: () => ({ reaction: 0, randomCompanion: companions[Math.floor(Math.random() * companions.length)] }),
  computed: { companion() { return companions.find(item => item.id === this.character) || this.randomCompanion } },
  methods: { greet() { this.reaction += 1 } },
}
</script>
<style scoped>
button.collection-sprite,button.collection-sprite:hover,button.collection-sprite:active,button.collection-sprite:focus{background:transparent;border:0;box-shadow:none;padding:0;backdrop-filter:none;}
button.collection-sprite:focus:not(:focus-visible){outline:none;}
button.collection-sprite:focus-visible{outline:2px solid currentColor;outline-offset:3px;}
.collection-sprite{position:relative;display:block;width:116px;height:124px;border:0;background:transparent;cursor:pointer;padding:0;isolation:isolate;}
.collection-sprite img{position:relative;display:block;width:100%;height:100%;object-fit:contain;transform-origin:50% 85%;animation:sprite-idle 5s ease-in-out infinite;filter:drop-shadow(0 5px 1px #fff8);transition:filter .2s;}
.collection-sprite:hover img{filter:drop-shadow(0 0 10px #e8c8ff);}
.collection-sprite img.greeting{animation:sprite-greet .85s ease-in-out,sprite-idle 5s .85s ease-in-out infinite;}
.sprite-shadow{position:absolute;bottom:7px;left:22%;width:56%;height:10px;border-radius:50%;background:#59765c22;filter:blur(3px);}
.sprite-sparks{position:absolute;inset:0;color:#ac81ce;pointer-events:none;animation:sprite-sparks .8s both;font-size:22px;}
.sprite-sparks i{display:inline-block;margin:0 14px;transform:translateY(-14px);font-style:normal;color:#d7a449;}
@keyframes sprite-idle{0%,70%,100%{transform:translateY(0) rotate(-3deg)}80%{transform:translateY(-5px) rotate(3deg)}90%{transform:translateY(0) rotate(-1deg)}}
@keyframes sprite-greet{0%,100%{transform:translateY(0)}30%{transform:translateY(-22px) rotate(9deg)}60%{transform:translateY(0) rotate(-7deg)}80%{transform:translateY(-9px) rotate(4deg)}}
@keyframes sprite-sparks{0%{opacity:0;transform:translateY(0) scale(.5)}35%{opacity:1}100%{opacity:0;transform:translateY(-35px) scale(1.2)}}
@media(prefers-reduced-motion:reduce){.collection-sprite img,.collection-sprite img.greeting,.sprite-sparks{animation:none;}.sprite-sparks{display:none}}
</style>
