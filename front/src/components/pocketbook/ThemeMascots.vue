<template>
    <div class="theme-mascots" :class="'theme-mascots--'+variant" aria-hidden="true">
        <span v-for="(item,index) in companions" :key="index" class="mascot-companion" :class="'mascot-position-'+index" :data-mascot="item.id" :title="item.team+' · '+item.name">
            <span v-if="item.symbol" class="mascot-symbol">{{ item.symbol }}</span>
            <span v-else class="mascot-image"><img :src="item.src" alt="" decoding="async" /></span>
        </span>
    </div>
</template>
<script>
import {selectMascots} from '@/lib/theme-mascots'
export default {
    name:'ThemeMascots',
    props:{theme:{type:String,required:true},variant:{type:String,default:'hero'}},
    data(){return {companions:selectMascots(this.theme,this.variant==='nav'?6:this.variant==='backdrop'?4:3)}},
    watch:{theme(){this.refresh()}},
    methods:{
        refresh(){this.companions=selectMascots(this.theme,this.variant==='nav'?6:this.variant==='backdrop'?4:3,this.companions.map(item=>item.id))}
    }
}
</script>
<style scoped>
.theme-mascots{pointer-events:none;user-select:none}
.mascot-companion{display:block;width:50px;height:50px}
.mascot-image{position:relative;display:block;width:100%;height:100%;overflow:hidden}
.mascot-image img{display:block;width:100%;height:100%;object-fit:contain}
.mascot-symbol{display:grid;place-items:center;width:100%;height:100%;font-size:23px}
.theme-mascots--nav{position:relative;display:flex;align-items:flex-end;justify-content:space-around;align-self:stretch;flex:1 1 auto;gap:8px;min-width:0;height:47px;overflow:hidden;container-type:inline-size;padding-inline:3%}
.theme-mascots--nav .mascot-companion{position:relative;flex:none;bottom:1px;width:34px;height:34px}
.theme-mascots--nav .mascot-position-1{bottom:-2px;width:30px;height:30px}.theme-mascots--nav .mascot-position-2{bottom:4px;width:28px;height:28px}.theme-mascots--nav .mascot-position-3{bottom:-1px;width:38px;height:38px}.theme-mascots--nav .mascot-position-5{bottom:3px;width:28px;height:28px}
.theme-mascots--hero{display:flex;align-items:flex-end;justify-content:center;gap:0;width:100%;height:100%}
.theme-mascots--hero .mascot-companion{flex:none;width:56px;height:62px}
.theme-mascots--hero .mascot-position-0{transform:rotate(-11deg) translateY(-1px)}
.theme-mascots--hero .mascot-position-1{width:48px;height:53px;margin-inline:-13px;z-index:2;transform:rotate(5deg) translateY(4px)}
.theme-mascots--hero .mascot-position-2{transform:rotate(9deg) translateY(-4px)}
.theme-mascots--hero .mascot-symbol{font-size:30px}
.theme-mascots--backdrop{position:absolute;inset:0;z-index:-1;overflow:hidden;opacity:.13}
.theme-mascots--backdrop .mascot-companion{position:absolute;width:66px;height:66px}
.theme-mascots--backdrop .mascot-position-0{left:5%;top:12%;transform:rotate(-9deg)}.theme-mascots--backdrop .mascot-position-1{right:3%;top:33%;transform:rotate(8deg)}.theme-mascots--backdrop .mascot-position-2{left:11%;bottom:20%;width:50px;height:50px;transform:rotate(5deg)}.theme-mascots--backdrop .mascot-position-3{right:9%;bottom:5%;width:76px;height:76px;transform:rotate(-7deg)}
@container(max-width:500px){.theme-mascots--nav .mascot-position-2,.theme-mascots--nav .mascot-position-5{display:none}}
@container(max-width:230px){.theme-mascots--nav .mascot-position-0,.theme-mascots--nav .mascot-position-3{display:none}}
@media(max-width:700px){.theme-mascots--nav{display:none}.theme-mascots--hero .mascot-companion{width:44px;height:50px}.theme-mascots--hero .mascot-position-1{width:38px;height:44px;margin-inline:-10px}.theme-mascots--hero .mascot-symbol{font-size:27px}.theme-mascots--backdrop{opacity:.09}.theme-mascots--backdrop .mascot-companion{width:44px;height:44px}.theme-mascots--backdrop .mascot-position-2,.theme-mascots--backdrop .mascot-position-3{display:none}}
@media(prefers-reduced-motion:reduce){.theme-mascots{visibility:hidden}}
</style>
