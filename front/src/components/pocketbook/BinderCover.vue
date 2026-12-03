<template>
    <component :is="interactive ? 'button' : miniature ? 'span' : 'div'" class="cover-content"
        :class="{ 'serif-cover': binder.theme.font === 'serif', 'miniature-cover': miniature, 'long-title': binder.name.length > 24 }"
        :type="interactive ? 'button' : undefined"
        :aria-label="interactive ? (back ? '뒤표지 열기' : '앞표지 열기') : undefined"
        :aria-hidden="miniature ? 'true' : undefined">
        <span v-if="!miniature" class="cover-kicker">{{ back ? 'COLLECT LITTLE JOYS' : 'MY COLLECTION' }}</span>
        <strong>{{ binder.name }}</strong>
        <span v-if="!miniature && !workshop" class="cover-caption">{{ back ? '다시 펼쳐보기 ←' : '표지를 눌러 펼치기 →' }}</span>
        <slot name="photos">
        <img v-for="(layer, index) in binder.theme.imageLayers" :key="'photo' + index" class="cover-photo-layer"
            :src="layer.src" :style="imageLayerStyle(layer)" alt="" />
        </slot>
        <span v-if="binder.theme.closure !== 'none'" class="cover-closure" :class="binder.theme.closure" aria-hidden="true"></span>
        <slot name="stickers">
        <span v-for="(sticker, index) in binder.theme.stickers" :key="index" class="book-sticker"
            :style="{ left: sticker.x + '%', top: sticker.y + '%' }">{{ sticker.symbol }}</span>
        </slot>
    </component>
</template>

<script setup>
import { imageLayerStyle } from '@/lib/pocketbook'

defineProps({
    binder: { type: Object, required: true },
    back: Boolean,
    interactive: Boolean,
    miniature: Boolean,
    workshop: Boolean
})
</script>

<style scoped>
.cover-content { position:relative; display:flex; flex:1; width:100%; min-height:0; box-sizing:border-box; flex-direction:column; align-items:center; justify-content:center; gap:18px; padding:30px 24px; border:0; border-radius:inherit; background:transparent; color:inherit; text-align:center; overflow:hidden; container-type:inline-size; }
button.cover-content:hover { background:#ffffff0c; }
.cover-content strong { position:relative; z-index:1; max-width:100%; font-size:clamp(16px,11cqi,34px); line-height:1.45; word-break:keep-all; overflow-wrap:anywhere; text-wrap:balance; text-shadow:0 1px 1px #ffffff28; }
.cover-content.long-title strong { font-size:clamp(13px,9cqi,28px); }
.cover-kicker { font-size:10px; letter-spacing:3px; opacity:.75; }
.cover-caption { font-size:12px; opacity:.8; }
.serif-cover { font-family:Georgia,'Noto Serif KR',serif; }
.book-sticker { position:absolute; transform:translate(-50%,-50%); font-size:clamp(18px,3vw,38px); pointer-events:none; }
.cover-content::before { content:'';position:absolute;top:0;bottom:0;left:0;width:var(--cover-spine,14px);background:linear-gradient(90deg,#00000026,#ffffff0a);border-right:1px solid #ffffff35;pointer-events:none; }
.book-sticker { z-index:4; }
.cover-photo-layer { position:absolute;z-index:2;display:block;max-width:none;object-fit:contain;pointer-events:none; }
.cover-closure { position:absolute;pointer-events:none;z-index:5; }
.cover-closure.snap { right:-1px;top:45%;width:23%;height:12%;border-radius:45% 0 0 45%;background:linear-gradient(120deg,#ffffff66,#ffffff18);border:1px solid #00000025;box-shadow:0 3px 5px #00000030; }
.cover-closure.snap::after { content:'';position:absolute;left:20%;top:30%;width:24%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 30% 30%,#fff,#abb2b0 55%,#68716e);box-shadow:0 1px 2px #0005; }
.cover-closure.zipper { right:2%;bottom:5%;height:25px;width:10px;border-radius:5px;background:linear-gradient(90deg,#6f7974,#f1f3ef,#8a938d);box-shadow:0 2px 3px #0004; }

.miniature-cover {
    height:100%; padding:0 4px 0 7px; background-position:center;
    box-shadow:inset 2px 0 5px #1c282833,inset 0 0 0 1px #ffffff30;
    border-radius:calc(var(--cover-radius) * .24) !important;
}
.miniature-cover::before { width:clamp(3px,calc(var(--cover-spine) * .27),7px); z-index:1; }
.miniature-cover::after { content:""; position:absolute; inset:0; background-image:var(--cover-finish); pointer-events:none; }
.miniature-cover strong { display:block; overflow:hidden; max-width:100%; font-size:9px; white-space:nowrap; text-overflow:ellipsis; }
.miniature-cover.long-title strong { font-size:9px; }
.miniature-cover .book-sticker { font-size:11px; }
.miniature-cover .cover-closure.zipper { width:4px; height:9px; }
</style>
