// 資料模型與本機儲存（全部存在這台裝置的瀏覽器，不上傳）
import { useSyncExternalStore } from 'react'
import type { Scene } from './v2/scene'
import type { Perspective } from './v2/perspective'
import type { RelVersion } from './v2/relmap'
import type { Story, StoryRun } from './v2/story'
import type { CandidateGap, SupportAction } from './v2/understand'

export type Brush = 'crayon' | 'watercolor' | 'marker'
export type Modality = 'draw' | 'collage' | 'photo' | 'text' | 'voice'

export type El =
  | { id: string; kind: 'stroke'; brush: Brush; color: string; width: number; pts: number[]; /** 觸控筆壓力（每個點一個，0–1），沒有就是等粗 */ pr?: number[]; /** 蠟筆紋理亂數種子：被橡皮擦切開後沿用原本的，紋理才不會跳 */ seed?: number }
  | { id: string; kind: 'sticker'; emoji: string; x: number; y: number; size: number }
  | { id: string; kind: 'text'; text: string; x: number; y: number; color: string; size: number }
  | { id: string; kind: 'image'; src: string; x: number; y: number; w: number; h: number }

export interface Rect { x: number; y: number; w: number; h: number }

/** 畫意：AI 只提問，本人確認後才算數 */
export interface Meaning {
  id: string
  region: Rect
  question: string
  answer: string
  feelings: string[]
  confirmed: boolean
  at: number
}

export interface Entry {
  id: string
  createdAt: number
  title: string
  elements: El[]
  thumb: string
  hope?: El[]
  hopeThumb?: string
  hopeNeed?: string // 「現在 → 希望」轉化出的具體需求（本人確認）
  meanings: Meaning[]
  notes: { text: string; via: 'text' | 'voice'; at: number }[]
  modalities: Record<Modality, number>
  discomfort: number | null // 0-10 不適自評
  faces?: FaceNote[] // 表情線索：只記本人確認過的說法，不存照片
}

/** 表情只是輔助線索：記下看到的動作與本人的說法，照片不保存 */
export interface FaceNote { cues: string[]; match: string; words: string; at: number }

export interface Retell {
  id: string
  by: string
  text: string
  reply: string
  at: number
  status: 'pending' | 'ok' | 'fix'
  fix?: string
  gaps?: CandidateGap[] // V2：回述差異提示，本人逐項決定
}

export interface Card {
  id: string
  entryId: string | null
  createdAt: number
  message: string
  need: string
  share: { drawing: boolean; meanings: boolean; need: boolean }
  recipients: string[]
  retells: Retell[]
  actions?: SupportAction[] // V2：確認理解後約定的支持行動
}

export interface Situation {
  id: string
  at: number
  kind: '焦慮' | '沉默' | '拒絕溝通' | '其他'
  where: string
  who: string
  what: string
}

export interface Bsrs { id: string; at: number; items: number[]; total: number }

export interface Who5 { id: string; at: number; items: number[]; pct: number }

/** 呼吸練習：做了多久、從哪裡開始、做完本人覺得怎樣（可以不選） */
export interface Breath { id: string; at: number; secs: number; pattern: string; from: 'button' | 'draw' | 'word' | 'score' | 'bsrs'; after?: string }

/** 分享過的趨勢摘要（給誰、哪些內容），方便回顧 */
export interface SummaryShare { id: string; at: number; to: string; scope: string[] }

export interface Contact { id: string; name: string; role: '家人' | '輔導老師' | '專業人員' | '朋友' }

export interface Settings {
  nickname: string
  guide: 'less' | 'normal' | 'more'
  speak: boolean
  cloudAI: boolean // 允許把圈選的畫面與回答送到雲端 AI
  voice: string // 朗讀用的聲音（voiceURI），空字串＝自動挑最自然的
  rate: number // 朗讀速度
  calmNudge: boolean // 畫得又快又用力、或寫到「受不了」時，輕輕提醒可以呼吸一下
  breathPattern: string // 上次用的呼吸方式
}

export interface State {
  entries: Entry[]
  cards: Card[]
  situations: Situation[]
  bsrs: Bsrs[]
  who5: Who5[]
  breaths: Breath[]
  summaries: SummaryShare[]
  contacts: Contact[]
  /** V2：情境重建、多重視角、人際地圖 */
  scenes: Scene[]
  perspectives: Perspective[]
  relVersions: RelVersion[]
  stories: Story[] // 大人自己寫的故事模板（內建示範故事不存在這裡）
  storyRuns: StoryRun[]
  relDrafts: Partial<Record<RelVersion['mode'], Pick<RelVersion, 'nodes' | 'edges' | 'notes'>>> // 還沒存成版本的編輯中地圖
  settings: Settings
  demo: boolean
}

const KEY = 'mindcanvas.v1' // 保留舊名稱，改名後既有資料才不會消失

const initial: State = {
  entries: [],
  cards: [],
  situations: [],
  bsrs: [],
  who5: [],
  breaths: [],
  summaries: [],
  scenes: [],
  perspectives: [],
  relVersions: [],
  relDrafts: {},
  stories: [],
  storyRuns: [],
  contacts: [
    { id: 'c-mom', name: '媽媽', role: '家人' },
    { id: 'c-teacher', name: '輔導老師', role: '輔導老師' },
  ],
  settings: { nickname: '', guide: 'normal', speak: true, cloudAI: true, voice: '', rate: 0.92, calmNudge: true, breathPattern: 'sigh' },
  demo: false,
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) { const v = JSON.parse(raw); return { ...initial, ...v, settings: { ...initial.settings, ...v.settings } } }
  } catch { /* 損壞就重來 */ }
  return initial
}

let state: State = load()
const listeners = new Set<() => void>()

export function getState() { return state }

export function setState(fn: (s: State) => State) {
  state = fn(state)
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    alert('裝置空間不足，這筆可能沒有存到。可以到「設定」刪除一些舊紀錄。')
  }
  listeners.forEach((l) => l())
}

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l) },
    () => sel(state),
  )
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export function emptyModalities(): Record<Modality, number> {
  return { draw: 0, collage: 0, photo: 0, text: 0, voice: 0 }
}

export function resetAll() {
  state = initial
  localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}

export const fmtDate = (t: number) => {
  const d = new Date(t)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 從備份檔還原（先用 parseBackup 檢查過） */
export function restore(v: Record<string, unknown>) {
  setState(() => ({ ...initial, ...(v as Partial<State>), settings: { ...initial.settings, ...((v.settings as Partial<Settings>) ?? {}) } }))
}
