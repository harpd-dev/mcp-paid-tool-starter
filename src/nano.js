// @harpd/mcp-paid-tool-starter — receive-only Nano (XNO) settlement verifier
//
// Fills the `verify(payment)` hook in `enforcePayment`/`runPaidTool` with a
// keyless on-chain proof: a Nano payment is a settled send block, and its
// validity is checked by reading the block from any public Nano node
// (rpc.nano.to / rpc.banano.cc style) — no facilitator, no signer, no private
// key, no gas. Nano finality is ~1s and the fee is zero, so verify-and-serve
// stays instant.
//
// Zero runtime dependencies: uses the global `fetch` (Node 18+). Keep the
// module dependency-free like the rest of the package.

/**
 * Convert a Nano (XNO) decimal string to raw atomic units as a decimal string.
 * Nano has 30 decimal places: 1 XNO = 10^30 raw.
 * Pure + synchronous, so it is testable without a network.
 * @param {string} xno
 * @returns {string} raw amount as a decimal string
 */
export function xnoToRaw(xno) {
  if (typeof xno !== 'string' || !/^\d+(\.\d+)?$/.test(xno.trim())) {
    throw new Error(`xnoToRaw: expected a non-negative decimal string, got ${JSON.stringify(xno)}`)
  }
  const [whole, frac = ''] = xno.trim().split('.')
  const paddedFrac = (frac + '000000000000000000000000000000').slice(0, 30)
  const raw = BigInt(whole || 0) * 10n ** 30n + BigInt(paddedFrac || 0)
  return raw.toString()
}

const DEFAULT_RPC = 'https://rpc.nano.to'

/**
 * Verify a Nano settlement block on-chain, keylessly.
 *
 * @param {{
 *   payment: { hash?: string, amountXno?: string|number, amountRaw?: string },
 *   price: { usd: number },
 *   rpcUrl?: string,
 *   fetchImpl?: (url: string, init?: object) => Promise<ResponseLike>,
 * }} args
 * @returns {Promise<boolean>} true only if the block is confirmed and its raw
 *   amount is at least the expected amount (or the expected raw amount).
 *
 * Fail-closed: any missing input, RPC error, unrecognised block state, or
 * short amount returns false. It never trusts the client's claimed amount —
 * it reads the settled amount from the node.
 */
export async function verifyNanoPayment({
  payment = {},
  price = { usd: 0 },
  rpcUrl = DEFAULT_RPC,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (typeof fetchImpl !== 'function') return false
  const { hash, amountXno, amountRaw } = payment
  if (!hash || typeof hash !== 'string') return false

  // Expected raw amount: an explicit raw amount, else XNO -> raw.
  let expectedRaw
  try {
    expectedRaw = amountRaw || xnoToRaw(String(amountXno))
  } catch {
    return false
  }
  if (!/^\d+$/.test(expectedRaw)) return false

  let res
  try {
    res = await fetchImpl(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'block_info',
        json_block: 'true',
        hash,
      }),
    })
  } catch {
    return false
  }
  if (!res || typeof res.json !== 'function') return false

  let data
  try {
    data = await res.json()
  } catch {
    return false
  }

  // A valid settled block has amount (raw), confirmed (1/true), and no error.
  if (!data || data.error || !data.amount) return false
  if (data.confirmed !== '1' && data.confirmed !== 'true' && data.confirmed !== true) return false
  if (!/^\d+$/.test(data.amount)) return false

  // Settled amount must meet the expected raw amount. Never 1:1 with USD —
  // the buyer pins the exact XNO amount at quote time.
  return BigInt(data.amount) >= BigInt(expectedRaw)
}

export const __nano = { xnoToRaw, verifyNanoPayment }
