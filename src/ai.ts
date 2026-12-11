// 前端呼叫 AI 夥伴（伺服器端 /api/guide）。任何失敗都回傳 null，由呼叫端退回本機規則版。
import { useSyncExternalStore } from 'react'
import { getState } from './store'

export type AiMode = 'unknown' | 'llm' | 'local'
let mode: AiMode = 'unknown'
const ls = new Set<() => void>()
const setMode = (m: AiMode) => { if (m !== mode) { mode = m; ls.forEach((l) => l()) } }
export const useAiMode = () => useSyncExternalStore((l) => { ls.add(l); return () => ls.delete(l) }, () => mode)

let configured: boolean | null = null
async function isConfigured() {
  if (configured !== null) return configured
  try {
    const r = await fetch('./api/guide')
    configured = r.ok && (await r.json()).configured === true
  } catch { configured = false }
  if (!configured) setMode('local')
  return configured
}
isConfigured()

export async function askAI<T>(body: Record<string, unknown>, timeoutMs = 25000): Promise<T | null> {
  if (!getState().settings.cloudAI || !(await isConfigured())) { setMode('local'); return null }
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const r = await fetch('./api/guide', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal })
    if (!r.ok) { setMode('local'); return null }
    setMode('llm')
    return (await r.json()) as T
  } catch {
    setMode('local')
    return null
  } finally {
    clearTimeout(t)
  }
}
