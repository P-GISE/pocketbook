const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

async function checkCard(origin, session, name) {
    assert.equal(new URL(origin).hostname, '127.0.0.1')
    const browser = await chromium.launch({channel:'chrome', headless:true})
    try {
        const context = await browser.newContext({viewport:{width:1600,height:980}})
        await context.addCookies([{name:'pocketbook_session',value:session,url:origin,httpOnly:true}])
        const page = await context.newPage()
        page.setDefaultTimeout(15000)
        await page.route('**/*', route => new URL(route.request().url()).origin === origin
            ? route.continue() : route.abort())
        const errors = []
        page.on('pageerror', error => errors.push(error.message))
        const loaded = page.waitForResponse(r => r.url() === origin+'/api/auth/collection')
        await page.goto(origin+'/cards', {waitUntil:'domcontentloaded'})
        assert.equal((await loaded).status(), 200)
        const heading = page.locator('#detail-heading')
        await heading.waitFor()
        assert.equal((await heading.textContent()).trim(), name)
        const [price] = await Promise.all([
            page.waitForResponse(r => new URL(r.url()).pathname === '/api/cards/catalog/618/prices'),
            page.locator('#detail .detail-cta').click()
        ])
        assert.equal(price.status(), 200)
        assert.equal(price.request().method(), 'GET')
        assert.deepEqual(errors, [])
    } finally {
        await browser.close()
    }
}

module.exports = {checkCard}
