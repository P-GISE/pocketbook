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
