const assert=require('node:assert/strict')
const {getPool,close,dialect}=require('../lib/db')
const {LANGUAGES}=require('./import-all-pokemon.cjs')
async function main(){
    const [languages]=await getPool().query('SELECT DISTINCT language_code FROM catalog_import_sets')
    assert.deepEqual(languages.map(l=>l.language_code).sort(),[...LANGUAGES].sort())
    const [[manifest]]=await getPool().query('SELECT COUNT(*) AS sets,SUM(expected_cards) AS cards FROM catalog_import_sets')
    assert.ok(manifest.sets>1000);assert.ok(Number(manifest.cards)>100000)
    const image=dialect==='postgres'?"l.raw_payload -> 'image'":"JSON_EXTRACT(l.raw_payload,'$.image')"
    const [[missing]]=await getPool().query(`SELECT COUNT(*) AS count FROM card_source_links l LEFT JOIN card_images i ON i.card_id=l.card_id WHERE l.language_code='en' AND (${image}) IS NULL AND i.card_id IS NULL`)
    assert.ok(missing.count>0,'Metadata must survive a missing reference image')
    const [[unindexed]]=await getPool().query('SELECT COUNT(*) AS count FROM card_images i LEFT JOIN card_recognition_features f ON f.card_id=i.card_id AND f.image_hash=i.content_hash WHERE f.card_id IS NULL')
    assert.equal(unindexed.count,0,'New images and edge indexes commit atomically')
    // The running worker owns the catalog lock. Verify its resumable key using SQL
    // instead of starting a second writer against the same cards.
    const [[duplicates]]=await getPool().query('SELECT COUNT(*) AS count FROM (SELECT source_id,language_code,external_card_id FROM card_source_links GROUP BY source_id,language_code,external_card_id HAVING COUNT(*)>1) d')
    assert.equal(duplicates.count,0)
    const [[legacy]]=await getPool().query("SELECT c.id,c.official_name FROM catalog_cards c JOIN card_source_links l ON l.card_id=c.id WHERE l.language_code='en' AND l.external_card_id='base1-4'")
    assert.equal(legacy.id,4);assert.equal(legacy.official_name,'Charizard')
    console.log(JSON.stringify({languages:languages.length,sets:manifest.sets,targetCards:Number(manifest.cards),metadataWithoutImages:missing.count,duplicateSourceIds:duplicates.count,unindexedImages:unindexed.count,legacyCardId:legacy.id}))
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(close)
