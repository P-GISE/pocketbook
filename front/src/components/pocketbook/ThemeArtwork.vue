<template>
    <ThemeMascots class="theme-artwork" :theme="theme" :variant="variant" />
</template>
<script>
import ThemeMascots from './ThemeMascots.vue'
export default {name:'ThemeArtwork',components:{ThemeMascots},props:{theme:{type:String,required:true},variant:{type:String,default:'hero'}}}
</script>
<style scoped>
.theme-artwork.theme-mascots--hero{width:174px;height:78px}
</style>
