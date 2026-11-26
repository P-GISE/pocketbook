const entries = [
    [1,'이상해씨'],[4,'파이리'],[6,'리자몽'],[7,'꼬부기'],[25,'피카츄'],[26,'라이츄'],
    [35,'삐삐'],[39,'푸린'],[43,'뚜벅쵸'],[45,'라플레시아'],[54,'고라파덕'],[59,'윈디'],
    [63,'캐이시'],[64,'윤겔라'],[65,'후딘'],[74,'꼬마돌'],[81,'코일'],[94,'팬텀'],
    [95,'롱스톤'],[110,'또가스'],[112,'뿔카노'],[121,'별가사리'],[131,'라프라스'],
    [132,'메타몽'],[133,'이브이'],[134,'샤미드'],[135,'쥬피썬더'],[136,'부스터'],
    [143,'잠만보'],[149,'망나뇽'],[151,'뮤'],[175,'토게피'],[183,'마릴'],
    [196,'에브이'],[197,'블래키'],[448,'루카리오'],[722,'나몰빼미'],[906,'나오하']
]
export const DECOR_POKEMON = Object.freeze(entries.map(([id,name]) => Object.freeze({id,name,src:`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`})))
export const THEME_POOLS = Object.freeze({
    rock:[74,95,112],water:[54,121,7,131],electric:[25,26,81,135],grass:[1,43,45,906],
    poison:[94,110,132],psychic:[63,64,65,151,196],fire:[4,6,59,136],ground:[74,95,112],
    finale:[149,143,6,131,25,133],champion:[149,143,6,131,25,133]
})

function shuffle(values, random) {
    const result = [...values]
    for (let index = result.length - 1; index > 0; index--) {
        const target = Math.min(index, Math.max(0, Math.floor(random() * (index + 1))))
        ;[result[index], result[target]] = [result[target], result[index]]
    }
    return result
}

export function selectCompanions(theme, count = 6, random = Math.random) {
    const related = shuffle(THEME_POOLS[theme] || THEME_POOLS.rock, random).slice(0, Math.min(2, count))
    const rest = shuffle(DECOR_POKEMON.filter(pokemon => !related.includes(pokemon.id)), random)
    return [...related.map(id => DECOR_POKEMON.find(pokemon => pokemon.id === id)), ...rest]
        .slice(0, Math.max(0, Math.min(count, DECOR_POKEMON.length)))
}
