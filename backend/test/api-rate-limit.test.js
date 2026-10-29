const assert = require('node:assert/strict')
const { test } = require('node:test')
const createRateLimit = require('../lib/api-rate-limit')

function attempt(limiter, peer, forwarded) {
    let accepted = false
    const response = { statusCode: 200, set() { return this }, status(code) { this.statusCode = code; return this }, json() {} }
    limiter({ socket: { remoteAddress: peer }, headers: { 'cf-connecting-ip': forwarded } }, response, () => { accepted = true })
    return { accepted, status: response.statusCode }
}

test('rate identity trusts only a configured exact peer and single numeric provider IP', () => {
    const limiter = createRateLimit({ trustedProxyAddresses: '172.24.0.1' })
    for (let i = 0; i < 60; i++) assert.equal(attempt(limiter, '::ffff:172.24.0.1', '203.0.113.1').accepted, true)
    assert.equal(attempt(limiter, '172.24.0.1', '203.0.113.1').status, 429)
    assert.equal(attempt(limiter, '172.24.0.1', '203.0.113.2').accepted, true)
    for (let i = 0; i < 60; i++) assert.equal(attempt(limiter, '198.51.100.1', '192.0.2.' + i).accepted, true)
    assert.equal(attempt(limiter, '198.51.100.1', '192.0.2.99').status, 429)
})

test('global request budget remains bounded across client identities and resets with time', () => {
    let now = 1_000_000
    const limiter = createRateLimit({ trustedProxyAddresses: '172.24.0.1', now: () => now })
    for (let i = 0; i < 300; i++) assert.equal(attempt(limiter, '172.24.0.1', '2001:db8::' + i.toString(16)).accepted, true)
    assert.equal(attempt(limiter, '172.24.0.1', '2001:db8::ffff').status, 429)
    now += 60_001
    assert.equal(attempt(limiter, '172.24.0.1', '2001:db8::ffff').accepted, true)
})
