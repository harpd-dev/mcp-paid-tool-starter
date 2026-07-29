// Minimal MCP "paid tool" server example — no external SDK required.
// Run: node starter/paid-tool-example.mjs
//
// Shows the shape of an MCP tools/call request and how runPaidTool gates it.
// In a real server the `payment` comes from the x402 Payment header the client
// attached to the MCP transport; here we pass it through the request object.

import { definePaidTool, runPaidTool } from '../src/index.js'

const weatherTool = definePaidTool({
  name: 'get_weather',
  description: 'Get current weather. Costs $0.01 per call.',
  inputSchema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] },
  price: { usd: 0.01, asset: 'eip155:8453/erc20:0xUSDC' },
  handler: async ({ args }) => ({
    content: [{ type: 'text', text: `Sunny in ${args.city}, 24°C.` }],
  }),
})

async function handleToolCall(request) {
  const tool = { get_weather: weatherTool }[request.params?.name]
  if (!tool) return { error: 'unknown tool' }
  return runPaidTool({
    tool,
    args: request.params?.arguments ?? {},
    payment: request.payment ?? null,
  })
}

// A call without payment is denied; with a valid payment it runs.
const denied = await handleToolCall({ params: { name: 'get_weather', arguments: { city: 'Tokyo' } } })
console.log('no payment ->', denied.isError ? 'DENIED: ' + denied.content[0].text : 'ok')

const allowed = await handleToolCall({
  params: { name: 'get_weather', arguments: { city: 'Tokyo' } },
  payment: { amountUsd: 0.01, asset: 'eip155:8453/erc20:0xUSDC', expiresAt: Date.now() + 60000 },
})
console.log('with payment ->', allowed.isError ? 'DENIED' : allowed.content[0].text)
