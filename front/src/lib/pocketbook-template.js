import { ref } from 'vue'

export const POCKETBOOK_TEMPLATES = Object.freeze([
    { value: 'pokemon', label: '포켓몬' },
    { value: 'sports', label: '스포츠' },
    { value: 'idol', label: '아이돌' },
    { value: 'general', label: '일반' }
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
        kicker: "KANTO · TRAINER'S JOURNEY", title: '챔피언 로드',
        subtitle: '카드를 모으며 관동의 체육관에 도전해요', action: '카드 모으기',
        progressLabel: 'GYM BADGES', routeKicker: 'YOUR KANTO ROUTE',
        routeTitle: '체육관 배지', routeAriaLabel: '관동 체육관 배지 진행 상황',
        finaleKicker: 'FINAL BATTLE', finaleTitle: '챔피언', finaleMark: '♛'
    },
    sports: {
        kicker: 'COLLECTOR LEAGUE · SEASON 01', title: '경기 수집 리그',
        subtitle: '좋아하는 팀과 선수의 장면을 모아요', action: '카드 모으기',
        progressLabel: 'SEASON STAGES', routeKicker: 'MY SPORTS SEASON',
        routeTitle: '시즌 수집 트랙', routeAriaLabel: '스포츠 시즌 수집 진행 상황',
        finaleKicker: 'FINAL ROUND', finaleTitle: '레전드', finaleMark: '🏆'
    },
    idol: {
        kicker: 'COMEBACK ARCHIVE · ERA 01', title: '컴백 아카이브',
        subtitle: '앨범과 팬 이벤트의 순간을 모아요', action: '포토카드 모으기',
        progressLabel: 'ERA MILESTONES', routeKicker: 'MY FAN ARCHIVE',
        routeTitle: '활동 기록', routeAriaLabel: '앨범 활동 수집 진행 상황',
        finaleKicker: 'ENCORE STAGE', finaleTitle: '앤코어', finaleMark: '✦'
    },
    general: {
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
        ['시작', '첫 수집', '01'], ['기록', '수집 시작', '02'], ['분류', '갈래 만들기', '03'],
        ['정리', '절반 달성', '04'], ['발견', '새 관심사', '05'], ['확장', '바인더 추가', '06'],
        ['완성', '기록 돌아보기', '07'], ['보관', '아카이브', '08']
    ]
}

export function templatePresentation(value) {
    return presentations[templateKeys.has(value) ? value : 'pokemon']
}

export function templateRoute(value, gyms) {
    if (!templateKeys.has(value) || value === 'pokemon') return gyms
    return routes[value].map(([leader, badge, symbol], index) => ({
        key: leader, leader, badge, symbol, type: value, threshold: gyms[index].threshold
    }))
}
