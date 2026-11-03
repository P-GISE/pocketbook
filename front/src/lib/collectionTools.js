import {catalogIdFor} from './cardDetail.js'
import {editionAliases} from './edition-aliases.js'

// Personal UUIDs describe physical cards. Only a source/language/printing key identifies an edition.
export function catalogKey(card) {
    const explicit = catalogIdFor({catalogId:card?.catalogId})
    // A bare number in card.id identifies a personal copy, not a historical catalog row.
    const remoteId = typeof card?.id === 'string' && card.id.includes(':') ? catalogIdFor({catalogId:card.id}) : null
    const key = explicit || remoteId || catalogIdFor(card)
    if (!key) return null
    const edition = editionAliases[key] || key
    return edition.includes(':') ? editionAliases[edition] || edition : null
}

export function copiesFor(cards, card) {
    if (!card) return []
    const key = catalogKey(card)
    if (key) return cards.filter(item => catalogKey(item) === key)
    const group = card.copyGroupId || String(card.id)
    return cards.filter(item => !catalogKey(item) && (item.copyGroupId || String(item.id)) === group)
}

export function cardLocations(cardId, binders) {
    return locationsByCard(binders, new Set([cardId])).get(cardId) || []
}

export function locationsByCard(binders, ids) {
    const locations = new Map()
    for (const binder of binders) binder.pages.forEach((page, p) => page.forEach((id, i) => {
        if (!ids.has(id)) return
        if (!locations.has(id)) locations.set(id,[])
        locations.get(id).push({binderName:binder.name, page:p+1, pocket:i+1})
    }))
    return locations
}

export function ownedSetProgress(cards, remoteRecords) {
    const ownedKeys = new Set(cards.map(catalogKey).filter(Boolean))
    const seen = new Set(), missing = []
    for (const record of remoteRecords) {
        const key = catalogKey(record)
        if (!key || seen.has(key)) continue
        seen.add(key)
        if (!ownedKeys.has(key)) missing.push(record)
    }
    return {owned:seen.size-missing.length, total:seen.size, missing}
}
