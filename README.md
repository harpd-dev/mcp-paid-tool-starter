# @harpd/mcp-paid-tool-starter

A **starter SDK for MCP (Model Context Protocol) tools that require payment
before they run.** Define a tool with a price, gate it with `enforcePayment`,
and run it through `runPaidTool`. **Zero runtime dependencies** — drop it into
any MCP server (the official `@modelcontextprotocol/sdk` is a peer, not a dep).

> Part of Harpd's open-source agent-commerce toolkit. Pairs with
> [`@harpd/x402-logging-middleware`](https://github.com/harpd-dev/x402-logging-middleware)
> (log the payment) and
> [`@harpd/agent-transaction-audit-schema`](https://github.com/harpd-dev/agent-transaction-audit-schema)
> (normalize it into an audit record).

## Install

```bash
npm install @harpd/mcp-paid-tool-starter
# optional, in your server:
npm install @modelcontextprotocol/sdk
```

## Define a paid tool

```ts
import { definePaidTool } from '@harpd/mcp-paid-tool-starter'

const weatherTool = definePaidTool({
  name: 'get_weather',
  description: 'Get current weather. Costs $0.01 per call.',
  inputSchema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] },
  price: { usd: 0.01, asset: 'eip155:8453/erc20:0xUSDC' },
  handler: async ({ args }) => ({
    content: [{ type: 'text', text: `Sunny in ${args.city}, 24°C.` }],
  }),
})
```

`definePaidTool` returns a normal MCP tool object, just augmented with a
`pricing` field. Register it with your MCP server exactly as you would any tool.

## Gate it

```ts
import { runPaidTool } from '@harpd/mcp-paid-tool-starter'

// In your server's tools/call handler:
const result = await runPaidTool({
  tool: weatherTool,
  args: request.params.arguments,
  // `payment` is the x402 proof the client attached to the transport.
  payment: request.payment ?? null,
})

if (result.isError) {
  // 402-style denial: result.content[0].text explains the reason
  return result
}
// otherwise result is your handler's output
```

`enforcePayment` checks, in order: a payment was presented, it covers the
tool's `usd` price, the asset matches (if the tool pins one), it hasn't
expired, and an optional `verify(payment)` callback passes (use it to validate
signatures / on-chain settlement).

```ts
import { enforcePayment } from '@harpd/mcp-paid-tool-starter'
const decision = enforcePayment({ tool: weatherTool, payment, verify: myX402Verifier })
```

## Verify a settlement on Nano (XNO) — receive-only, keyless

Nano (XNO) is a settlement network where the usual x402 facilitator/signer/gas
setup disappears: a send is a settled block on-chain, verified in ~1s with zero
fee by reading it from any public Nano node. `verifyNanoPayment` fills the
`verify(payment)` hook with exactly that — a keyless on-chain check, no private
key ever in your server.

```ts
import { verifyNanoPayment } from '@harpd/mcp-paid-tool-starter'

const result = await runPaidTool({
  tool: weatherTool,
  args: request.params.arguments,
  payment: request.payment ?? null,
  verify: async (p) => verifyNanoPayment({
    // the client pins the exact XNO amount at quote time
    payment: { hash: p.hash, amountRaw: p.amountRaw },
  }),
})
```

`verifyNanoPayment` calls a public Nano node (`rpc.nano.to` by default,
override with `rpcUrl`) with a `block_info` request for the payment hash and
returns `true` only when the block is confirmed and its raw amount is at least
the expected amount. It **fails closed**: an RPC error, an unknown block, an
unconfirmed block, a missing hash/amount, or a short amount all return `false`
— it never trusts the client's claimed amount, only the node's settled amount.
Utility `xnoToRaw('0.01')` converts decimal XNO to the 30-decimal raw string.

```bash
npm test            # network-free: node --test test/
```

## Run the starter example

```bash
node starter/paid-tool-example.mjs
```

It shows a call without payment being denied, and a call with a valid payment
succeeding — no external dependencies required.

## Why a starter (not a full server)

MCP servers differ in transport, auth, and framework. This package owns the one
piece that's annoying to get right — the **price + payment gate** — and stays
out of your server's way. Wire the gate into whatever MCP SDK you already use.

## Further reading

- [x402 vs MPP vs AP2: agent payment protocols compared](https://harpd.com/blog/x402-vs-mpp-vs-ap2/) — which payment protocol to charge per tool call, compared on fees, rails and settlement speed.
- [x402 in practice](https://harpd.com/blog/x402-in-practice/) — what actually breaks when you run paid MCP tools in production.

## License

MIT © Harpd. Issues and PRs welcome at
[github.com/harpd-dev/mcp-paid-tool-starter](https://github.com/harpd-dev/mcp-paid-tool-starter).

---

## About Harpd

[Harpd](https://harpd.com) is the AI Cost Intelligence platform for the agent era — measure, optimize and control production AI spend, from **[cost per successful task](https://harpd.com/cost-per-successful-task/)** to agent-payment budgets ([x402](https://github.com/harpd-dev/observe) / USDC).

- Website: <https://harpd.com>
- GitHub org: <https://github.com/harpd-dev>
- Contact: <mailto:harpdsupport@gmail.com>

