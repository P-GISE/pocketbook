const sprite = id => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`
export const CHAMPION_TARGET = 60

export const GYM_ROAD = Object.freeze([
    { leader:'웅', badge:'회색 배지', type:'rock', threshold:6, sprite:sprite(95), color:'#d8c7a6' },
    { leader:'이슬', badge:'블루 배지', type:'water', threshold:12, sprite:sprite(121), color:'#80c9eb' },
    { leader:'마티스', badge:'오렌지 배지', type:'electric', threshold:18, sprite:sprite(26), color:'#ffe176' },
    { leader:'민화', badge:'레인보우 배지', type:'grass', threshold:24, sprite:sprite(45), color:'#a6d78d' },
    { leader:'독수', badge:'핑크 배지', type:'poison', threshold:30, sprite:sprite(110), color:'#d8a2d3' },
    { leader:'초련', badge:'골드 배지', type:'psychic', threshold:36, sprite:sprite(65), color:'#c8a3ee' },
    { leader:'강연', badge:'진홍 배지', type:'fire', threshold:42, sprite:sprite(59), color:'#ffad7b' },
    { leader:'비주기', badge:'그린 배지', type:'ground', threshold:48, sprite:sprite(112), color:'#c8b883' }
].map(gym => Object.freeze(gym)))

export function getJourney(cardCount) {
    const count = Number.isFinite(cardCount) ? Math.max(0, Math.floor(cardCount)) : 0
    const nextGym = GYM_ROAD.find(gym => count < gym.threshold) || null
    const target = nextGym?.threshold ?? CHAMPION_TARGET
    const unlockedGymCount = GYM_ROAD.filter(gym => count >= gym.threshold).length
    const isChampion = count >= CHAMPION_TARGET && unlockedGymCount === GYM_ROAD.length
    return {
        count, nextGym, target, isChampion,
        unlockedGymCount,
        remaining: Math.max(0, target - count),
        championTarget: CHAMPION_TARGET,
        championRemaining: Math.max(0, CHAMPION_TARGET - count),
        theme: nextGym?.type || (isChampion ? 'champion' : 'finale'),
        color: nextGym?.color || '#ffe176',
        label: nextGym ? `다음 도전 · ${nextGym.leader}` : isChampion ? '챔피언 달성' : 'FINAL BATTLE · 챔피언',
        sprite: nextGym?.sprite || 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/149.png'
    }
}
