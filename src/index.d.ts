// Type definitions for @harpd/mcp-paid-tool-starter

export const STARTER_VERSION: string

export function xnoToRaw(xno: string): string

export function verifyNanoPayment(args: {
  payment?: { hash?: string; amountXno?: string | number; amountRaw?: string }
  price?: { usd: number }
  rpcUrl?: string
  fetchImpl?: (url: string, init?: object) => Promise<{ json: () => Promise<any> }>
}): Promise<boolean>

export interface Price {
  usd: number
  asset: string | null
  free: boolean
}

export interface PaidToolSpec {
  name: string
  description?: string
  inputSchema?: any
  price?: { usd?: number; amount?: number; asset?: string | null }
  handler: (ctx: { args: any; context: any; payment: any }) => any
}

export interface PaidTool {
  name: string
  description: string
  inputSchema: any
  pricing: Price
  handler: PaidToolSpec['handler']
}

export function definePaidTool(spec: PaidToolSpec): PaidTool

export interface PaymentProof {
  amountUsd?: number
  amount?: number
  asset?: string
  expiresAt?: number
  [k: string]: any
}

export interface EnforceResult {
  allowed: boolean
  reason?: string
  tool: string
  price: Price
  paid?: any
}

export function enforcePayment(args: {
  tool: PaidTool
  payment: PaymentProof
  now?: number
  verify?: (p: any) => boolean
}): EnforceResult

export function runPaidTool(args: {
  tool: PaidTool
  payment: PaymentProof
  args?: any
  context?: any
  verify?: (p: any) => boolean
}): Promise<any>

export const __internal: {
  normalizePrice: (p: any) => Price
  enforcePayment: typeof enforcePayment
  runPaidTool: typeof runPaidTool
  definePaidTool: typeof definePaidTool
}
