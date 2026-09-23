// @harpd/mcp-paid-tool-starter
// Build MCP tools that require payment before they run. Framework-free helpers
// plus a runnable starter (see /starter). Zero runtime dependencies.
//
// The payment gate is intentionally minimal: it checks that a presented payment
// proof covers the tool's price and hasn't expired. Wire in your own `verify`
// callback to validate signatures / on-chain settlement (e.g. x402 settlement).

export const STARTER_VERSION = '0.1.0'

export { xnoToRaw, verifyNanoPayment } from './nano.js'

export function definePaidTool(spec) {
  if (!spec || typeof spec !== 'object') throw new Error('definePaidTool: spec is required')
  if (!spec.name) throw new Error('definePaidTool: spec.name is required')
  if (!spec.handler || typeof spec.handler !== 'function') throw new Error('definePaidTool: spec.handler must be a function')
  const price = normalizePrice(spec.price)
  // Still a normal MCP tool definition — just augmented with pricing metadata
  // and a gated handler. Drop it straight into any MCP server.
  return {
    name: spec.name,
    description: spec.description || '',
    inputSchema: spec.inputSchema || { type: 'object', properties: {} },
    pricing: price,
    handler: spec.handler, // callers should route through runPaidTool so the gate runs
  }
}

function normalizePrice(price) {
  if (price == null) return { usd: 0, asset: null, free: true }
  const usd = Number(price.usd ?? price.amount ?? 0)
  return { usd, asset: price.asset ?? null, free: usd <= 0 }
}

/**
 * Verify a payment proof against a tool's price. Pure + synchronous.
 * @param {{ tool: any, payment: any, now?: number, verify?: (p:any)=>boolean }} args
 */
export function enforcePayment({ tool, payment, now = Date.now(), verify }) {
  if (!tool || !tool.pricing) return { allowed: false, reason: 'no_pricing', tool: tool?.name }
  const price = tool.pricing
  if (price.free) return { allowed: true, tool: tool.name, price, paid: payment || null }
  if (!payment) return { allowed: false, reason: 'missing_payment', tool: tool.name, price }

  const paidUsd = Number(payment.amountUsd ?? payment.amount ?? 0)
  if (!(paidUsd >= price.usd)) {
    return { allowed: false, reason: 'insufficient_amount', tool: tool.name, price, paid: payment }
  }
  if (price.asset && payment.asset && payment.asset !== price.asset) {
    return { allowed: false, reason: 'asset_mismatch', tool: tool.name, price, paid: payment }
  }
  if (payment.expiresAt && Number(payment.expiresAt) < now) {
    return { allowed: false, reason: 'payment_expired', tool: tool.name, price, paid: payment }
  }
  if (typeof verify === 'function' && !verify(payment)) {
    return { allowed: false, reason: 'signature_invalid', tool: tool.name, price, paid: payment }
  }
  return { allowed: true, tool: tool.name, price, paid: payment }
}

/**
 * Run a paid tool: enforce payment, then call the handler. Returns either a
 * 402-style denial or the handler's result. Your MCP server should call this
 * instead of invoking `tool.handler` directly.
 */
export async function runPaidTool({ tool, payment, args = {}, context = {}, verify }) {
  const decision = enforcePayment({ tool, payment, verify })
  if (!decision.allowed) {
    return {
      isError: true,
      content: [{
        type: 'text',
        text: `Payment required for "${tool.name}": ${decision.reason}. Price: ${decision.price.usd} ${decision.price.asset || 'USD'}.`,
      }],
      _payment: decision,
    }
  }
  const result = await tool.handler({ args, context, payment: decision.paid })
  return result
}

export const __internal = { normalizePrice, enforcePayment, runPaidTool, definePaidTool }
