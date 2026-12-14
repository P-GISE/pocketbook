import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const source = await readFile(new URL('../src/lib/cardDetail.js', import.meta.url))
const {catalogIdFor} = await import('data:text/javascript;base64,' + source.toString('base64'))
const local = '/api/cards/catalog/618/image'
const edition = 'tcgdex:ja:SV1a-004'
const remote = '/api/cards/catalog/remote/' + encodeURIComponent(edition) + '/image'

for (const [path, expected] of [[local, '618'], [remote, edition]]) {
    test('catalog image retains ' + expected + ' across query and fragment boundaries', () => {
        for (const suffix of ['', '?v=1', '#', '#preview', '?v=1#preview', '#preview?v=1']) {
            assert.equal(catalogIdFor({image: path + suffix}), expected, suffix)
        }
    })
}

test('explicit identity and earlier valid reference take priority', () => {
    assert.equal(catalogIdFor({catalogId: 54, referenceImage: local + '#x'}), '54')
    assert.equal(catalogIdFor({referenceImage: remote + '#x', sourceImage: local}), edition)
})

test('only complete image paths and once-decoded edition keys are accepted', () => {
    for (const suffix of ['2', 's', '/', '/extra', '.png', '%3Fv=1']) {
        assert.equal(catalogIdFor({image: local + suffix + '#preview'}), null, suffix)
    }
    const twice = remote.replaceAll('%3A', '%253A')
    assert.equal(catalogIdFor({image: twice + '#preview'}), null)
})

test('bad reference encoding skips one candidate without dropping the saved card', () => {
    const broken = '/api/cards/catalog/remote/%ZZ/image#preview'
    assert.equal(catalogIdFor({referenceImage: broken, sourceImage: local + '#photo'}), '618')
    assert.equal(catalogIdFor({referenceImage: broken, image: broken}), null)
})
