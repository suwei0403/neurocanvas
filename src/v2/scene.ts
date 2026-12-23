// V2 F01｜動態情境重建：資料模型與純邏輯（沒有畫面，方便測試）
// 原則：原畫永遠不動；候選物件只列「看得到的」，本人接受才算；場景是本人表達或虛構練習，不是事件證據。
import type { El, Meaning } from '../store'
import { stickerName } from '../guide'

/** 座標用 0–1 的相對位置，換螢幕大小也不會跑掉 */
export interface Pose { x: number; y: number; s: number; r: number; say?: string; hidden?: boolean }

export type ObjKind = 'person' | 'prop'
export type Provenance = 'manual' | 'candidate'

export interface SceneObj {
  id: string
  kind: ObjKind
  label: string // 代號或名稱，建議不用真名
  emoji: string
  face?: string // 表情：本人自己選，系統不推斷
  provenance: Provenance
  sourceRegionId?: string // 對應原畫的哪個元素或圈選區域
  confirmed: boolean // 本人確認「這個是我要的」
}

export interface SceneEvent { id: string; title: string; secs: number; poses: Record<string, Pose> }

export interface Scene {
  id: string
  createdAt: number
  updatedAt: number
  version: number
  schemaVersion: 1
  title: string
  originalEntryId: string | null
  originalHash?: string // 建立時原畫的雜湊，用來證明原畫沒被改
  mode: 'now' | 'hope' | 'fiction'
  bg: string
  objects: SceneObj[] // 陣列順序＝圖層順序（後面的在上面）
  events: SceneEvent[]
  status: 'draft' | 'confirmed'
  confirmedAt?: number
  forkOf?: string
  dismissed?: string[] // 本人說「不要」的候選物件
}

export interface Candidate { id: string; kind: ObjKind; label: string; emoji: string; sourceRegionId: string; x: number; y: number }

export const PEOPLE = ['🧑', '🧒', '👧', '👦', '👩', '👨', '🧑‍🏫', '👵', '👴', '🧍']
/** 表情由本人挑；「不選」是預設 */
export const FACES = ['', '🙂', '😐', '😢', '😠', '😨', '😳', '😶']
export const BGS: [id: string, name: string][] = [['paper', '白紙'], ['class', '教室'], ['hall', '走廊'], ['yard', '操場'], ['home', '家裡'], ['drawing', '我的原畫']]
export const MODE_NAME: Record<Scene['mode'], string> = { now: '現在', hope: '希望', fiction: '虛構練習' }

const PEOPLE_EMOJI = new Set(['🧍', '👥', '👨‍👩‍👧'])

/** FNV-1a：夠用來確認「原畫有沒有被改過」，不是密碼學用途 */
export function hashEls(els: El[]): string {
  const s = JSON.stringify(els)
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/**
 * 從原畫整理「看得到的」候選物件：貼圖、文字、本人確認過的畫意。
 * 只列出名稱與位置，不推斷任何人的情緒或事件真相。
 */
export function candidatesFrom(els: El[], meanings: Meaning[], W = 900, H = 600): Candidate[] {
  const out: Candidate[] = []
  for (const e of els) {
    if (e.kind === 'sticker') out.push({ id: 'c-' + e.id, kind: PEOPLE_EMOJI.has(e.emoji) ? 'person' : 'prop', label: stickerName(e.emoji), emoji: e.emoji, sourceRegionId: e.id, x: clamp01(e.x / W), y: clamp01(e.y / H) })
    else if (e.kind === 'text' && e.text.trim()) out.push({ id: 'c-' + e.id, kind: 'prop', label: `文字「${e.text.trim().slice(0, 12)}」`, emoji: '💬', sourceRegionId: e.id, x: clamp01(e.x / W), y: clamp01(e.y / H) })
  }
  for (const m of meanings) {
    if (!m.confirmed) continue // 沒確認的畫意不能變成場景物件
    out.push({ id: 'c-' + m.id, kind: 'prop', label: m.answer.slice(0, 14), emoji: '📍', sourceRegionId: m.id, x: clamp01((m.region.x + m.region.w / 2) / W), y: clamp01((m.region.y + m.region.h / 2) / H) })
  }
  return out
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const defaultPose = (x = 0.5, y = 0.6): Pose => ({ x, y, s: 1, r: 0 })

/** 某個事件裡物件的姿勢：這個事件沒設定就沿用前面最近一次的 */
export function poseAt(scene: Pick<Scene, 'events'>, eventIdx: number, objId: string): Pose | null {
  for (let i = Math.min(eventIdx, scene.events.length - 1); i >= 0; i--) {
    const p = scene.events[i].poses[objId]
    if (p) return p
  }
  return null
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/**
 * 播放時第 time 秒的畫面。每個事件停 secs 秒，前 40% 從上一個事件慢慢移過來。
 * 對話泡泡只在到達該事件後出現，不會在半路冒出來。
 */
export function frameAt(scene: Pick<Scene, 'events' | 'objects'>, time: number): { idx: number; poses: Record<string, Pose> } {
  const ev = scene.events
  if (!ev.length) return { idx: 0, poses: {} }
  let t = Math.max(0, time)
  let idx = 0
  while (idx < ev.length - 1 && t >= ev[idx].secs) { t -= ev[idx].secs; idx++ }
  const secs = Math.max(0.1, ev[idx].secs)
  const k = idx === 0 ? 1 : ease(Math.min(1, t / (secs * 0.4)))
  const poses: Record<string, Pose> = {}
  for (const o of scene.objects) {
    const to = poseAt(scene, idx, o.id)
    if (!to) continue
    const from = idx > 0 ? poseAt(scene, idx - 1, o.id) ?? to : to
    poses[o.id] = {
      x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), s: lerp(from.s, to.s, k), r: lerp(from.r, to.r, k),
      hidden: k < 0.5 ? from.hidden : to.hidden,
      say: k >= 1 ? to.say : undefined,
    }
  }
  return { idx, poses }
}

export const totalSecs = (s: Pick<Scene, 'events'>) => s.events.reduce((a, e) => a + Math.max(0.1, e.secs), 0)

/** 正式摘要只放本人確認的物件；草稿或沒確認的不算 */
export function sceneSummary(s: Scene): string[] {
  if (s.status !== 'confirmed') return []
  const objs = s.objects.filter((o) => o.confirmed)
  const ids = new Set(objs.map((o) => o.id))
  const lines = [`場景「${s.title}」（${MODE_NAME[s.mode]}・本人表達／虛構模擬，非事件證據）`]
  if (objs.length) lines.push('裡面有：' + objs.map((o) => o.label).join('、'))
  s.events.forEach((e, i) => {
    const says = Object.entries(e.poses).filter(([id, p]) => ids.has(id) && p.say).map(([id, p]) => `${objs.find((o) => o.id === id)!.label}：「${p.say}」`)
    lines.push(`${i + 1}. ${e.title}${says.length ? '　' + says.join('　') : ''}`)
  })
  return lines
}

/** 另存成新版本（例如「希望」），原本那份不動 */
export function forkScene(s: Scene, mode: Scene['mode'], newId: string, now = Date.now()): Scene {
  return { ...structuredClone(s), id: newId, createdAt: now, updatedAt: now, version: 1, mode, status: 'draft', confirmedAt: undefined, forkOf: s.id, title: `${s.title}（${MODE_NAME[mode]}）` }
}
