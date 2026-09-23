// Network-free tests for the Nano settle verifier. No external deps — node:test.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { xnoToRaw, verifyNanoPayment } from '../src/nano.js'

test('xnoToRaw: converts decimals to 30-decimal raw string', () => {
  assert.equal(xnoToRaw('1'), '1000000000000000000000000000000')
  assert.equal(xnoToRaw('0.01'), '10000000000000000000000000000')
  assert.equal(xnoToRaw('0.000000000000000000000000000001'), '1')
  assert.equal(xnoToRaw('0'), '0')
})

test('xnoToRaw: rejects malformed input', () => {
  assert.throws(() => xnoToRaw('1.2.3'))
  assert.throws(() => xnoToRaw('abc'))
  assert.throws(() => xnoToRaw('-1'))
  assert.throws(() => xnoToRaw(''))
})

function fakeFetch(handler) {
  return async () => ({
    json: async () => handler(),
  })
}

test('verifyNanoPayment: confirms an exact settled block (confirmed=1, amount meets raw)', async () => {
  const ok = await verifyNanoPayment({
    payment: { hash: 'a'.repeat(64), amountRaw: xnoToRaw('0.01') },
    fetchImpl: fakeFetch(() => ({ confirmed: '1', amount: xnoToRaw('0.01') })),
  })
  assert.equal(ok, true)
})

test('verifyNanoPayment: false when settled amount is below the expected amount', async () => {
  const ok = await verifyNanoPayment({
    payment: { hash: 'a'.repeat(64), amountRaw: xnoToRaw('0.02') },
    fetchImpl: fakeFetch(() => ({ confirmed: '1', amount: xnoToRaw('0.01') })),
  })
  assert.equal(ok, false)
})

test('verifyNanoPayment: false when the block is not confirmed', async () => {
  const ok = await verifyNanoPayment({
    payment: { hash: 'a'.repeat(64), amountRaw: xnoToRaw('0.01') },
    fetchImpl: fakeFetch(() => ({ confirmed: 'false', amount: xnoToRaw('0.01') })),
  })
  assert.equal(ok, false)
})

test('verifyNanoPayment: false when the node returns an error or the block is unknown', async () => {
  const err = await verifyNanoPayment({
    payment: { hash: 'a'.repeat(64), amountRaw: xnoToRaw('0.01') },
    fetchImpl: fakeFetch(() => ({ error: 'Block not found' })),
  })
  assert.equal(err, false)
})

test('verifyNanoPayment: fail-closed on missing hash / amount / fetch', async () => {
  assert.equal(await verifyNanoPayment({ payment: {}, fetchImpl: fakeFetch(() => ({})) }), false)
  assert.equal(
    await verifyNanoPayment({ payment: { hash: 'a'.repeat(64) }, fetchImpl: fakeFetch(() => ({})) }),
    false,
  )
  assert.equal(await verifyNanoPayment({ payment: { hash: 'a'.repeat(64), amountXno: 0.01 }, fetchImpl: undefined }), false)
})

test('verifyNanoPayment: network throw is fail-closed, not an exception', async () => {
  const ok = await verifyNanoPayment({
    payment: { hash: 'a'.repeat(64), amountRaw: xnoToRaw('0.01') },
    fetchImpl: async () => {
      throw new Error('network down')
    },
  })
  assert.equal(ok, false)
})
