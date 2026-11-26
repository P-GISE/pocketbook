<template>
    <div class="resting-place" aria-hidden="true">
        <span class="resting-caption">POKÉMON RESTING PLACE</span>
        <span class="resting-pokemon resting-flower"><img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/45.png" alt="" decoding="async" /></span>
        <span class="resting-pokemon resting-eevee"><img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/133.png" alt="" decoding="async" /></span>
        <span class="resting-pokemon resting-pikachu"><img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png" alt="" decoding="async" /></span>
        <span class="resting-pokemon resting-peek"><img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/65.png" alt="" decoding="async" /></span>
        <span class="resting-pokemon resting-charizard"><img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/6.png" alt="" decoding="async" /></span>
    </div>
</template>

<style scoped>
.resting-place { position:relative; align-self:stretch; min-width:0; height:47px; pointer-events:none; container-type:inline-size; }
.resting-caption { position:absolute; top:10px; left:26%; color:var(--trainer-muted,#687898); font-size:8px; font-weight:700; letter-spacing:.14em; white-space:nowrap; }
.resting-pokemon { position:absolute; bottom:-4px; width:var(--rest-size); height:var(--rest-size); }
.resting-pokemon::before { content:""; position:absolute; z-index:0; left:22%; right:16%; bottom:4px; height:3px; border-radius:50%; background:#263c5d26; filter:blur(1px); }
.resting-pokemon img { position:relative; z-index:1; display:block; width:100%; height:100%; object-fit:contain; }
.resting-flower { --rest-size:34px; left:14%; bottom:-1px; }
.resting-eevee { --rest-size:36px; left:48%; bottom:-6px; }
.resting-pikachu { --rest-size:43px; left:calc(48% + 27px); bottom:-5px; }
.resting-peek { --rest-size:40px; left:72%; height:27px; bottom:-2px; overflow:hidden; }
.resting-peek img { height:40px; margin-top:-2px; }
.resting-charizard { --rest-size:46px; right:3%; bottom:-7px; }
@container(max-width:580px) {
    .resting-caption { left:8%; top:5px; font-size:7px; }
    .resting-flower { display:none; }
    .resting-eevee { left:34%; }
    .resting-pikachu { left:calc(34% + 25px); }
    .resting-peek { left:68%; }
    .resting-charizard { right:0; }
}
@container(max-width:370px) {
    .resting-caption,.resting-peek,.resting-charizard { display:none; }
    .resting-eevee { left:24%; }
    .resting-pikachu { left:calc(24% + 27px); }
}
@container(max-width:150px) { .resting-pokemon { display:none; } }
</style>
