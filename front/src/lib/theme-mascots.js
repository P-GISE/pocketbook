import mascots from './theme-mascots.json'

export const MASCOTS = Object.freeze(mascots.filter(item=>item.artwork==='official-basic-character' && item.backgroundFree===true && item.pixelAudit?.changedRetainedPixels===0 && item.src.startsWith('/themes/mascots/official/')))
const everyday = ['⭐','💛','🌷','🍀','🎀','🌈','🦋','💎'].map((symbol,index)=>({id:'everyday-'+index,theme:'general',team:symbol,name:symbol,symbol}))

export function selectMascots(theme,count=5,previousIds=[],random=Math.random) {
    const pool=theme==='general' ? everyday : MASCOTS.filter(item=>item.theme===theme)
    const fresh=pool.filter(item=>!previousIds.includes(item.id))
    const candidates=[...fresh,...pool.filter(item=>previousIds.includes(item.id))]
    // Prefer different groups before adding a second character from a group.
    for(let index=fresh.length-1;index>0;index--){const other=Math.floor(random()*(index+1));[candidates[index],candidates[other]]=[candidates[other],candidates[index]]}
    const selected=[],teams=new Set()
    for(const item of candidates){if(selected.length>=count)break;if(teams.has(item.team))continue;selected.push(item);teams.add(item.team)}
    for(const item of candidates){if(selected.length>=count)break;if(!selected.includes(item))selected.push(item)}
    return selected
}
