import { ref } from 'vue'
import mascots from './theme-mascots.json'

export const IDOL_CHARACTERS = Object.freeze([
    'wish-kuri','enchin-kishu','minive-ganganji','bt21-cooky',
    'truz-chilli','enchin-wonchu','minive-cherry','truz-som'
].map(id=>mascots.find(character=>character.id===id)))

export const POCKETBOOK_TEMPLATES = Object.freeze([
    { value: 'pokemon', label: '포켓몬', icon:'◒', description:'함께 떠나는 수집 모험' },
    { value: 'sports', label: '스포츠', icon:'🏆', description:'나만의 올스타 라인업' },
    { value: 'idol', label: '아이돌', icon:'🎤', description:'좋아하는 순간의 포토 아카이브' },
    { value: 'general', label: '일반', icon:'⭐', description:'별처럼 반짝이는 나의 취향' }
])

const STORAGE_KEY = 'pocketbook-template-v1'
const templateKeys = new Set(POCKETBOOK_TEMPLATES.map(template => template.value))

function readSavedTemplate() {
    try {
        const value = localStorage.getItem(STORAGE_KEY)
        return templateKeys.has(value) ? value : 'pokemon'
    } catch {
        return 'pokemon'
    }
}

export const pocketbookTemplate = ref(readSavedTemplate())
export const activeBinderColor = ref('#bc8f94')

export function binderPalette(color) {
    const value = typeof color === 'string' && /^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(color) ? color.toLowerCase() : '#bc8f94'
    return { '--binder-accent': value.length === 4 ? '#' + [...value.slice(1)].map(char => char + char).join('') : value }
}

export function setBinderColor(color) {
    activeBinderColor.value = binderPalette(color)['--binder-accent']
}

export function setPocketbookTemplate(value) {
    if (!templateKeys.has(value)) return false
    pocketbookTemplate.value = value
    try {
        localStorage.setItem(STORAGE_KEY, value)
    } catch {
        // Keep the selected template for this session if browser storage is unavailable.
    }
    return true
}

const presentations = {
    pokemon: {
        scanner:{kicker:"TRAINER'S CARD SCANNER",title:'새로운 카드 발견!',intro:'소중한 한 장을 나만의 컬렉션에 담아보세요.',captureKicker:'SCAN YOUR CARD',captureTitle:'새로운 카드를 발견해 볼까요?',ready:'카드 한 장을 준비해주세요',photoKind:'일반 포토카드',photoHint:'아이돌 · 야구 · 기념 카드',editKicker:'CARD WORKSHOP',resultKicker:'CARD DISCOVERY'},
        navKicker:'POKÉMON RESTING PLACE', navTitle:'모험 사이, 잠깐의 쉼', navMark:'◒',
        profileKicker:'TRAINER CARD', profileTitle:'나의 트레이너 기록', stageLabel:'체육관 배지',
        drawerTitle:'내 카드 서랍', collectionKicker:"TRAINER’S COLLECTION", profileDescription:'차곡차곡 쌓이는 나만의 모험',
        loginTitle:'다시 만나 반가워요!', signupTitle:'첫 모험을 시작해요!', loginAction:'로그인 · 모험 이어가기',
        kicker: "KANTO · TRAINER'S JOURNEY", title: '챔피언 로드',
        subtitle: '카드를 모으며 관동의 체육관에 도전해요', action: '카드 모으기',
        progressLabel: 'GYM BADGES', routeKicker: 'YOUR KANTO ROUTE',
        routeTitle: '체육관 배지', routeAriaLabel: '관동 체육관 배지 진행 상황',
        finaleKicker: 'FINAL BATTLE', finaleTitle: '챔피언', finaleMark: '♛'
    },
    sports: {
        scanner:{kicker:'LINEUP · CARD SCANNER',title:'나의 라인업에 한 장 더',intro:'좋아하는 선수와 팀의 카드를 이번 시즌에 기록해요.',captureKicker:'BUILD YOUR LINEUP',captureTitle:'어떤 선수의 순간을 담아볼까요?',ready:'선수 카드 한 장을 준비해주세요',photoKind:'선수 · 스포츠 카드',photoHint:'선수 · 구단 · 경기 기념 카드',editKicker:'LINEUP WORKSHOP',resultKicker:'NEW LINEUP'},
        navKicker:'THE COLLECTOR CLUB', navTitle:'좋아하는 순간을, 나의 라인업으로', navMark:'◈',
        profileKicker:'COLLECTOR RECORD', profileTitle:'나의 시즌 기록', stageLabel:'시즌 단계',
        drawerTitle:'나의 선수 카드', collectionKicker:'MY STARTING LINEUP', profileDescription:'선수와 팀의 순간을 담은 나의 시즌',
        loginTitle:'다시, 나의 라인업으로', signupTitle:'나의 수집 시즌을 시작해요', loginAction:'로그인 · 라인업 열기',
        kicker: 'COLLECTOR LEAGUE · SEASON 01', title: '경기 수집 리그',
        subtitle: '좋아하는 팀과 선수의 장면을 모아요', action: '카드 모으기',
        progressLabel: 'SEASON STAGES', routeKicker: 'MY SPORTS SEASON',
        routeTitle: '시즌 수집 트랙', routeAriaLabel: '스포츠 시즌 수집 진행 상황',
        finaleKicker: 'FINAL ROUND', finaleTitle: '레전드', finaleMark: '🏆'
    },
    idol: {
        scanner:{kicker:'PHOTO ARCHIVE · CARD SCANNER',title:'좋아하는 순간을 한 장 더',intro:'앨범과 무대의 기억을 나만의 포토카드로 모아요.',captureKicker:'SAVE YOUR MOMENT',captureTitle:'어떤 포토카드를 기록할까요?',ready:'소중한 포토카드를 준비해주세요',photoKind:'아이돌 포토카드',photoHint:'앨범 · 특전 · 팬 이벤트 포토카드',editKicker:'PHOTO WORKSHOP',resultKicker:'NEW MOMENT'},
        navKicker:'MOMENTS, ON REPEAT', navTitle:'좋아하는 마음을 모으는 공간', navMark:'✧',
        profileKicker:'MY FAN DIARY', profileTitle:'나의 팬 아카이브', stageLabel:'활동 기록',
        drawerTitle:'나의 포토카드', collectionKicker:'MY PHOTO ARCHIVE', profileDescription:'앨범과 무대, 그 순간의 마음까지',
        loginTitle:'우리의 순간을 다시 펼쳐요', signupTitle:'나만의 팬 아카이브를 시작해요', loginAction:'로그인 · 아카이브 열기',
        kicker: 'COMEBACK ARCHIVE · ERA 01', title: '컴백 아카이브',
        subtitle: '앨범과 팬 이벤트의 순간을 모아요', action: '포토카드 모으기',
        progressLabel: 'ERA MILESTONES', routeKicker: 'MY FAN ARCHIVE',
        routeTitle: '활동 기록', routeAriaLabel: '앨범 활동 수집 진행 상황',
        finaleKicker: 'ENCORE STAGE', finaleTitle: '앤코어', finaleMark: '✦'
    },
    general: {
        scanner:{kicker:'PERSONAL ARCHIVE · CARD SCANNER',title:'나의 취향을 한 장 더',intro:'오래 간직하고 싶은 수집품을 한 장씩 기록해요.',captureKicker:'KEEP YOUR FAVORITES',captureTitle:'오늘은 무엇을 모아볼까요?',ready:'기록할 카드 한 장을 준비해주세요',photoKind:'일반 · 기념 카드',photoHint:'취향을 담은 카드 · 사진 · 수집품',editKicker:'ARCHIVE WORKSHOP',resultKicker:'NEW COLLECTION'},
        navKicker:'A PLACE FOR YOUR FAVORITES', navTitle:'일상의 취향을 차곡차곡', navMark:'▤',
        profileKicker:'PERSONAL RECORD', profileTitle:'나의 수집 기록', stageLabel:'수집 단계',
        drawerTitle:'내 수집품 서랍', collectionKicker:'MY PERSONAL ARCHIVE', profileDescription:'오래 간직하고 싶은 것들의 기록',
        loginTitle:'나의 기록으로 돌아오기', signupTitle:'첫 번째 기록을 남겨보세요', loginAction:'로그인 · 컬렉션 열기',
        kicker: 'POCKETBOOK · PERSONAL ARCHIVE', title: '나만의 컬렉션',
        subtitle: '좋아하는 기억과 수집품을 모아봐요', action: '카드 모으기',
        progressLabel: 'COLLECTION STAGES', routeKicker: 'MY COLLECTION INDEX',
        routeTitle: '수집 기록', routeAriaLabel: '컬렉션 수집 진행 상황',
        finaleKicker: 'ARCHIVE COMPLETE', finaleTitle: '완성', finaleMark: '▤'
    }
}
const routes = {
    sports: [
        ['야구', '루키', '⚾'], ['농구', '올스타', '🏀'], ['축구', '더비', '⚽'],
        ['배구', '에이스', '🏐'], ['레이스', '피트', '◉'], ['플레이오프', '4강', '▤'],
        ['파이널', '결승', '🏆'], ['레전드', '명예의 전당', '✦']
    ],
    idol: [
        ['티저', '콘셉트 포토', '◇'], ['컴백', '앨범 버전', '✦'], ['음방', '첫 주 활동', '◎'],
        ['팬사인회', '럭키드로우', '♡'], ['팬미팅', '포토카드', '✧'], ['투어', '공연 기록', '◉'],
        ['앙코르', '추가 특전', '✶'], ['아카이브', '활동 완성', '★']
    ],
    general: [
        ['시작', '첫 수집', '⭐'], ['기록', '수집 시작', '💛'], ['분류', '갈래 만들기', '🌈'],
        ['정리', '절반 달성', '🍀'], ['발견', '새 관심사', '🦋'], ['확장', '바인더 추가', '💎'],
        ['완성', '기록 돌아보기', '🌟'], ['보관', '아카이브', '🎀']
    ]
}

export function templatePresentation(value) {
    return presentations[templateKeys.has(value) ? value : 'pokemon']
}

export function templateRoute(value, gyms) {
    if (!templateKeys.has(value) || value === 'pokemon') return gyms
    return routes[value].map(([leader, badge, symbol], index) => ({
        key: leader, leader, badge, symbol, type: value, threshold: gyms[index].threshold,
        ...(value === 'idol' ? {character:IDOL_CHARACTERS[index]} : {})
    }))
}
