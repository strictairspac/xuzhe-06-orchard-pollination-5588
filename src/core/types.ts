export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Bloom = { open: number; close: number }
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }
export type Correction = { id: string; donorId: string; prev: string; open: number; close: number; note: string; at: string }
export type CorrectionDraft = { id: string; donorId: string; prev: string; period: string; note: string }
export type Ratification = { donorId: string; fork: string; orderId: string; at: string }
export type Fork = { point: string; options: string[]; chosen: string; resolved: boolean }
export type Resolution = {
  donorId: string
  donorName: string
  ledger: { open: number; close: number }
  effective: { open: number; close: number }
  source: string
  touched: boolean
  orders: Correction[]
  missing: string[]
  waiting: string[]
  parked: string[]
  orphan: string[]
  followed: string[]
  forks: Fork[]
  stoppedAt?: { point: string; options: string[] }
}
export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  role: Role
  corrections: Correction[]
  ratifications: Ratification[]
}
