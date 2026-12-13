// 跨裝置分享（不需帳號、不需伺服器）
// 內容整個壓縮後放在網址的 # 後面。# 後面的東西瀏覽器不會送到網站伺服器，
// 只有拿到連結的人打得開。連結裡只放「本人勾選要分享」的內容，不放畫意、紀錄或其他卡。
import { type Card, type Contact, type Retell } from './store'

/** 傳給接收者的表達卡（孩子 → 家人／老師） */
export interface SharedCard {
  v: 1
  k: 'card'
  id: string
  from: string // 暱稱
  to: { id: string; name: string }
  at: number
  message: string
  need?: string
  img?: string
  retells: Omit<Retell, 'by'>[] // 只有這位接收者自己的回述與孩子的確認
}

/** 接收者回傳的回述（家人／老師 → 孩子） */
export interface SharedRetell {
  v: 1
  k: 'retell'
  card: string
  to: string // 接收者的 contact id
  by: string
  id: string
  text: string
  reply: string
  at: number
}

/** 趨勢摘要（孩子 → 輔導老師等），只放本人勾選的項目，而且是統計數字，不是原始內容 */
export interface SharedSummary {
  v: 1
  k: 'sum'
  id: string
  from: string
  to: { id: string; name: string }
  at: number
  days: number // 涵蓋最近幾天（0 = 全部）
  bsrs?: Pt[]
  who5?: Pt[]
  disc?: Pt[]
  sit?: { label: string; rows: [string, number][] }[]
  needs?: string[]
  topics?: [string, number][]
}
export type Pt = [at: number, v: number]

const MAX_TEXT = 2000
const MAX_IMG = 150_000

// ---- 編碼 ----
const b64url = (bytes: Uint8Array) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const unb64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
const canZip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'

async function pipe(bytes: Uint8Array, t: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(t))
  return new Uint8Array(await out.arrayBuffer())
}

async function pack(obj: unknown): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(obj))
  if (canZip) return 'z' + b64url(await pipe(raw, new CompressionStream('deflate-raw')))
  return 'j' + b64url(raw)
}

async function unpack(s: string): Promise<unknown> {
  const tag = s[0]
  const bytes = unb64url(s.slice(1))
  if (tag === 'z') {
    if (!canZip) throw new Error('這個瀏覽器太舊，打不開這個連結。請改用新版 Chrome、Edge 或 Safari。')
    return JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw'))))
  }
  if (tag === 'j') return JSON.parse(new TextDecoder().decode(bytes))
  throw new Error('連結格式不對')
}

// ---- 檢查收到的內容（連結可能被改過，不能直接相信） ----
const str = (v: unknown, max = MAX_TEXT) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : 0)
const okImg = (v: unknown) => typeof v === 'string' && v.length < MAX_IMG && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)
const okStatus = (v: unknown): Retell['status'] => (v === 'ok' || v === 'fix' ? v : 'pending')

function cleanCard(o: Record<string, unknown>): SharedCard {
  const to = (o.to ?? {}) as Record<string, unknown>
  const rts = Array.isArray(o.retells) ? (o.retells as Record<string, unknown>[]).slice(0, 50) : []
  const c: SharedCard = {
    v: 1, k: 'card', id: str(o.id, 40), from: str(o.from, 40), to: { id: str(to.id, 40), name: str(to.name, 40) },
    at: num(o.at), message: str(o.message),
    retells: rts.map((r) => ({ id: str(r.id, 40), text: str(r.text), reply: str(r.reply), at: num(r.at), status: okStatus(r.status), fix: str(r.fix) || undefined })),
  }
  if (str(o.need)) c.need = str(o.need)
  if (okImg(o.img)) c.img = o.img as string
  if (!c.id || !c.message) throw new Error('連結內容不完整')
  return c
}

function cleanRetell(o: Record<string, unknown>): SharedRetell {
  const r: SharedRetell = { v: 1, k: 'retell', card: str(o.card, 40), to: str(o.to, 40), by: str(o.by, 40), id: str(o.id, 40), text: str(o.text), reply: str(o.reply), at: num(o.at) }
  if (!r.card || !r.id || !r.text) throw new Error('連結內容不完整')
  return r
}

const pts = (v: unknown, max: number): Pt[] | undefined =>
  Array.isArray(v) ? v.slice(0, 200).filter((p) => Array.isArray(p)).map((p) => [num(p[0]), Math.max(0, Math.min(max, num(p[1])))] as Pt) : undefined
const pairs = (v: unknown): [string, number][] =>
  Array.isArray(v) ? v.slice(0, 12).filter((p) => Array.isArray(p)).map((p) => [str(p[0], 40), num(p[1])] as [string, number]).filter(([k]) => k) : []

function cleanSummary(o: Record<string, unknown>): SharedSummary {
  const to = (o.to ?? {}) as Record<string, unknown>
  const r: SharedSummary = { v: 1, k: 'sum', id: str(o.id, 40), from: str(o.from, 40), to: { id: str(to.id, 40), name: str(to.name, 40) }, at: num(o.at), days: num(o.days) }
  if (o.bsrs) r.bsrs = pts(o.bsrs, 20)
  if (o.who5) r.who5 = pts(o.who5, 100)
  if (o.disc) r.disc = pts(o.disc, 10)
  if (Array.isArray(o.sit)) r.sit = (o.sit as Record<string, unknown>[]).slice(0, 6).map((g) => ({ label: str(g?.label, 20), rows: pairs(g?.rows) }))
  if (Array.isArray(o.needs)) r.needs = (o.needs as unknown[]).slice(0, 20).map((x) => str(x, 300)).filter(Boolean)
  if (o.topics) r.topics = pairs(o.topics)
  if (!r.id) throw new Error('連結內容不完整')
  return r
}

export type Incoming = { kind: 'card'; data: SharedCard } | { kind: 'retell'; data: SharedRetell } | { kind: 'sum'; data: SharedSummary }

/** 讀網址 # 後面的分享內容；沒有就回傳 null */
export async function readHash(hash = location.hash): Promise<Incoming | null> {
  const m = hash.match(/^#(c|r|s)=([A-Za-z0-9_-]+)$/)
  if (!m) return null
  const o = await unpack(m[2])
  if (!o || typeof o !== 'object') throw new Error('連結格式不對')
  const rec = o as Record<string, unknown>
  if (m[1] === 'c' && rec.k === 'card') return { kind: 'card', data: cleanCard(rec) }
  if (m[1] === 'r' && rec.k === 'retell') return { kind: 'retell', data: cleanRetell(rec) }
  if (m[1] === 's' && rec.k === 'sum') return { kind: 'sum', data: cleanSummary(rec) }
  throw new Error('連結格式不對')
}

export function hasShareHash(hash = location.hash) { return /^#(c|r|s)=/.test(hash) }

const base = () => location.origin + location.pathname

/** 把畫縮小成連結放得下的大小 */
function smallImg(src: string, maxW = 240): Promise<string | undefined> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, maxW / img.width)
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(img, 0, 0, c.width, c.height)
      resolve(c.toDataURL('image/jpeg', 0.6))
    }
    img.onerror = () => resolve(undefined)
    img.src = src
  })
}

/** 孩子端：做出給某位接收者的連結（只含勾選分享的內容與這個人自己的回述） */
export async function cardLink(card: Card, to: Contact, nickname: string, thumb?: string): Promise<string> {
  const data: SharedCard = {
    v: 1, k: 'card', id: card.id, from: nickname || '孩子', to: { id: to.id, name: to.name }, at: card.createdAt,
    message: card.message,
    retells: card.retells.filter((r) => r.by === to.name).map(({ by: _by, ...r }) => r),
  }
  if (card.share.need && card.need) data.need = card.need
  if (card.share.drawing && thumb) data.img = await smallImg(thumb)
  return `${base()}#c=${await pack(data)}`
}

/** 接收者端：做出回傳給孩子的回述連結 */
export async function retellLink(r: SharedRetell): Promise<string> {
  return `${base()}#r=${await pack(r)}`
}

/** 孩子端：趨勢摘要連結 */
export async function summaryLink(sum: SharedSummary): Promise<string> {
  return `${base()}#s=${await pack(sum)}`
}

/** 手機上叫出分享選單（LINE、簡訊…），不支援就複製 */
export async function sendLink(url: string, title: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, url }); return 'shared' } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled' }
  }
  try { await navigator.clipboard.writeText(url); return 'copied' } catch { return 'failed' }
}

export function clearHash() { history.replaceState(null, '', location.pathname + location.search) }
