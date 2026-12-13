<template>
    <div class="theme-picker" :class="{'theme-picker--compact':compact}" @keydown="navigate" @focusout="leave">
        <button ref="trigger" type="button" class="theme-picker-trigger" :aria-label="compact?'화면 테마 선택':'마이페이지 화면 테마 선택'" aria-haspopup="listbox" :aria-expanded="open" :aria-controls="pickerId+'-options'" @click="toggle">
            <span class="theme-picker-icon" :data-theme="current.value" aria-hidden="true">{{ current.icon }}</span>
            <span class="theme-picker-current"><small>화면 테마</small><strong>{{ current.label }}</strong><span v-if="!compact">{{ current.description }}</span></span>
            <span class="theme-picker-chevron" :class="{'is-open':open}" aria-hidden="true">⌄</span>
        </button>
        <div v-if="open" class="theme-picker-options">
            <div :id="pickerId+'-options'" ref="options" role="listbox" aria-label="화면 테마 목록">
            <button v-for="(theme,index) in themes" :key="theme.value" type="button" role="option" :aria-label="theme.label+' 테마'" :aria-selected="theme.value===current.value" :tabindex="index===focusIndex?0:-1" :data-theme="theme.value" @focus="focusIndex=index" @click="choose(theme.value)">
                <span class="theme-option-preview" :data-theme="theme.value" aria-hidden="true">
                    <img v-if="theme.value==='pokemon'" src="/characters/pikachu.png" alt="" />
                    <img v-else-if="theme.value==='idol'" src="/themes/mascots/official/wish-kuri.png" alt="" />
                    <img v-else-if="theme.value==='sports'" src="/themes/mascots/official/sports-kia-horangi.png" alt="" />
                    <span v-else>{{ theme.icon }}</span>
                </span>
                <span class="theme-option-text"><strong>{{ theme.label }}</strong><small>{{ theme.description }}</small></span>
                <span class="theme-option-check" aria-hidden="true">{{ theme.value===current.value?'✓':'' }}</span>
            </button>
            </div>
        </div>
    </div>
</template>
<script>
import {POCKETBOOK_TEMPLATES,pocketbookTemplate,setPocketbookTemplate} from '@/lib/pocketbook-template'
export default {
    name:'ThemePicker',
    props:{compact:{type:Boolean,default:false},pickerId:{type:String,required:true}},
    data:()=>({open:false,focusIndex:0,themes:POCKETBOOK_TEMPLATES}),
    computed:{current(){return this.themes.find(theme=>theme.value===pocketbookTemplate.value)||this.themes[0]}},
    mounted(){document.addEventListener('pointerdown',this.outside)},
    beforeUnmount(){document.removeEventListener('pointerdown',this.outside)},
    methods:{
        focusOption(){this.$nextTick(()=>this.$refs.options?.querySelectorAll('[role="option"]')[this.focusIndex]?.focus())},
        toggle(){this.open=!this.open;if(this.open){this.focusIndex=this.themes.indexOf(this.current);this.focusOption()}},
        choose(value){if(!setPocketbookTemplate(value))return false;this.open=false;this.$refs.trigger?.focus();return true},
        outside(event){if(!this.$el.contains(event.target))this.open=false},
        leave(event){if(!event.currentTarget.contains(event.relatedTarget))this.open=false},
        navigate(event){
            if(event.key==='Escape'){event.preventDefault();this.open=false;this.$refs.trigger?.focus();return}
            if(event.key==='Tab')return
            if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return
            event.preventDefault()
            if(!this.open){this.open=true;this.focusIndex=this.themes.indexOf(this.current)}
            else if(event.key==='ArrowDown')this.focusIndex=(this.focusIndex+1)%this.themes.length
            else if(event.key==='ArrowUp')this.focusIndex=(this.focusIndex+this.themes.length-1)%this.themes.length
            if(event.key==='Home')this.focusIndex=0
            if(event.key==='End')this.focusIndex=this.themes.length-1
            this.focusOption()
        }
    }
}
</script>
<style scoped>
.theme-picker{position:relative;min-width:0;color:var(--ink);font-size:13px;line-height:1.4}
.theme-picker-trigger{display:flex;align-items:center;gap:12px;width:100%;min-height:66px;padding:11px 14px;border:1px solid var(--theme-accent);border-radius:13px;background:#fff;color:var(--ink);text-align:left;cursor:pointer;box-shadow:0 3px 10px #2620310a;font:inherit}
.theme-picker-trigger:hover{background:var(--theme-paper)}
.theme-picker-trigger:focus-visible,.theme-picker-options button:focus-visible{outline:2px solid var(--theme-accent);outline-offset:3px}
.theme-picker-icon{display:grid;place-items:center;flex:none;width:36px;height:36px;border-radius:10px;font-size:23px;background:var(--theme-soft)}
.theme-picker-current{display:grid;gap:2px;flex:1;min-width:0}.theme-picker-current small{color:var(--muted);font-size:10px;font-weight:600}.theme-picker-current strong{font-size:14px;font-weight:750}.theme-picker-current>span{color:var(--muted);font-size:11px}
.theme-picker-chevron{flex:none;font-size:22px;line-height:1;transform:translateY(-3px);transition:transform .15s}.theme-picker-chevron.is-open{transform:rotate(180deg)}
.theme-picker--compact{flex:none;margin-left:auto;width:138px}.theme-picker--compact .theme-picker-trigger{min-height:38px;padding:4px 9px;gap:7px;border-color:var(--line);border-radius:10px}.theme-picker--compact .theme-picker-icon{width:26px;height:26px;border-radius:7px;font-size:18px}.theme-picker--compact .theme-picker-current small{font-size:8px}.theme-picker--compact .theme-picker-current strong{font-size:11px}
.theme-picker-options{position:absolute;z-index:80;top:calc(100% + 8px);right:0;width:320px;max-width:calc(100vw - 24px);max-height:calc(100dvh - 120px);overflow:auto;overscroll-behavior:contain;padding:10px;border:1px solid var(--line);border-radius:16px;background:#fff;box-shadow:0 16px 48px #27203530;text-align:left}
.theme-picker-heading{display:grid;gap:3px;padding:7px 7px 12px;color:var(--ink)}.theme-picker-heading strong{font-size:13px}.theme-picker-heading small{font-size:11px;color:var(--muted)}
.theme-picker-options [role="option"]{display:flex;align-items:center;gap:12px;width:100%;min-height:70px;padding:9px;border:1px solid transparent;border-radius:11px;background:#fff;color:#292637;text-align:left;cursor:pointer;font:inherit}.theme-picker-options [role="option"]+button{margin-top:4px}.theme-picker-options [role="option"]:hover,.theme-picker-options [aria-selected="true"]{border-color:var(--theme-accent);background:var(--theme-paper)}
.theme-option-preview{display:grid;place-items:center;flex:none;width:56px;height:48px;border-radius:9px;overflow:hidden;background:#f8c75d;font-size:29px}.theme-option-preview[data-theme="sports"]{background:linear-gradient(135deg,#0e594a,#20a279)}.theme-option-preview[data-theme="idol"]{background:#bf2b70}.theme-option-preview[data-theme="general"]{background:linear-gradient(135deg,#5867d9,#bcb1ff)}.theme-option-preview img{display:block;width:100%;height:100%;object-fit:cover}.theme-option-preview[data-theme="pokemon"] img{object-fit:contain;padding:2px}
.theme-option-text{flex:1;min-width:0;display:grid;gap:4px}.theme-option-text strong{font-size:13px}.theme-option-text small{font-size:11px;color:#655d70;line-height:1.4}.theme-option-check{width:19px;color:var(--theme-accent);font-size:16px;font-weight:800}
.theme-picker-options [role="option"]{min-height:54px;padding:7px;gap:10px}
.theme-option-preview,.theme-option-preview[data-theme]{width:36px;height:36px;border-radius:0;background:transparent;font-size:23px}
.theme-option-preview img{object-fit:contain}
.theme-option-preview svg{display:block;width:100%;height:100%;overflow:hidden}
.theme-option-text{gap:2px}
@media(max-width:700px){.theme-picker--compact{order:3;flex-basis:100%;width:100%}.theme-picker--compact .theme-picker-trigger{width:152px;margin-left:auto;min-height:44px}.theme-picker-options{width:320px}.theme-picker-trigger{min-height:70px}}
@media(prefers-reduced-motion:reduce){.theme-picker-chevron{transition:none}}
</style>
