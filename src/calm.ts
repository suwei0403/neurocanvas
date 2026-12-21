// 呼吸練習與「需要緩一緩」的偵測（純函式，方便測試）
// 鐵則和 AI 夥伴一樣：只說看得到的（「筆畫又快又用力」「你寫了『受不了』」），
// 不說「你很生氣」「你情緒失控」。是否要呼吸由本人決定，按「繼續畫」就不再打擾。

// ── 1. 呼吸方式 ──
export interface Phase { key: 'in' | 'top' | 'out' | 'hold'; label: string; hint: string; secs: number; from: number; to: number }
export interface Pattern { id: 'sigh' | 'even'; name: string; desc: string; phases: Phase[] }

export const PATTERNS: Pattern[] = [
  {
    // 循環嘆息（cyclic sighing）：Stanford 2023 研究中，每天 5 分鐘最能降低焦慮、改善心情的呼吸法
    id: 'sigh', name: '嘆一口氣', desc: '吸氣、再吸一小口，然後慢慢吐到底',
    phases: [
      { key: 'in', label: '吸氣', hint: '用鼻子慢慢吸', secs: 2.5, from: 0, to: 0.78 },
      { key: 'top', label: '再吸一小口', hint: '用鼻子，把肺裝滿', secs: 1, from: 0.78, to: 1 },
      { key: 'out', label: '慢慢吐氣', hint: '用嘴巴，吐到底', secs: 6, from: 1, to: 0 },
    ],
  },
  {
    id: 'even', name: '吸 4 吐 6', desc: '吸氣 4 秒、吐氣 6 秒，吐得比吸得長',
    phases: [
      { key: 'in', label: '吸氣', hint: '用鼻子慢慢吸', secs: 4, from: 0, to: 1 },
      { key: 'out', label: '慢慢吐氣', hint: '用嘴巴，輕輕吐', secs: 6, from: 1, to: 0 },
    ],
  },
]

export const patternOf = (id: string) => PATTERNS.find((p) => p.id === id) ?? PATTERNS[0]
export const cycleSecs = (p: Pattern) => p.phases.reduce((a, x) => a + x.secs, 0)
/** 練習幾次：依分鐘數換算，至少 3 次，剛好在一次吐氣結束時停 */
export const cyclesFor = (p: Pattern, minutes: number) => Math.max(3, Math.round((minutes * 60) / cycleSecs(p)))

const ease = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2

/** 第 t 秒的狀態：現在是哪一段、肺裡大約多滿（0–1）、這一段進行到哪 */
export function breathAt(p: Pattern, t: number) {
  const c = cycleSecs(p)
  const cycle = Math.floor(Math.max(0, t) / c)
  let r = Math.max(0, t) - cycle * c
  for (let i = 0; i < p.phases.length; i++) {
    const ph = p.phases[i]
    if (r < ph.secs || i === p.phases.length - 1) {
      const k = Math.min(1, r / ph.secs)
      return { cycle, phase: ph, index: i, k, v: ph.from + (ph.to - ph.from) * ease(k) }
    }
    r -= ph.secs
  }
  throw new Error('unreachable')
}

// ── 2. 筆畫看起來「又快又用力」 ──
export interface Gesture {
  /** 畫布座標（900×600）x,y 交錯 */
  pts: number[]
  /** 觸控筆壓力，沒有就是空的 */
  pr?: number[]
  /** 從下筆到抬筆幾毫秒 */
  ms: number
  /** 畫布 1 單位等於螢幕上幾個 CSS 像素（換算真正的手速，手機和電腦才一致） */
  pxPerUnit: number
}

/** 一筆的長度（CSS 像素）、速度（像素/毫秒）、來回折返次數、平均壓力 */
export function gestureStats(g: Gesture) {
  let len = 0
  let turns = 0
  // 每走 10 像素取一個方向，避免手抖被算成折返
  const step = 10 / g.pxPerUnit
  let ax = g.pts[0], ay = g.pts[1]
  let dir: [number, number] | null = null
  let acc = 0
  for (let i = 2; i + 1 < g.pts.length; i += 2) {
    const dx = g.pts[i] - g.pts[i - 2], dy = g.pts[i + 1] - g.pts[i - 1]
    const d = Math.hypot(dx, dy)
    len += d
    acc += d
    if (acc >= step) {
      const vx = g.pts[i] - ax, vy = g.pts[i + 1] - ay
      const n = Math.hypot(vx, vy) || 1
      const cur: [number, number] = [vx / n, vy / n]
      if (dir && dir[0] * cur[0] + dir[1] * cur[1] < -0.5) turns++ // 轉超過 120 度
      dir = cur
      ax = g.pts[i]; ay = g.pts[i + 1]; acc = 0
    }
  }
  const px = len * g.pxPerUnit
  const pressure = g.pr?.length ? g.pr.reduce((a, b) => a + b, 0) / g.pr.length : null
  return { px, speed: px / Math.max(1, g.ms), turns, pressure }
}

/** 這一筆有多「急」：0 是一般的畫，1–3 是又快、又用力或來回亂塗 */
export function intensity(g: Gesture): number {
  const s = gestureStats(g)
  if (s.px < 60) return 0
  const heavy = s.pressure !== null && s.pressure >= 0.8
  const scribble = s.speed > 1.2 && s.turns >= 4
  const dash = s.speed > 2.6
  const pressed = heavy && s.speed > 0.8
  if (!scribble && !dash && !pressed) return 0
  return Math.min(3, 1 + Math.floor(s.turns / 8) + (heavy ? 1 : 0))
}

export const WINDOW_MS = 20_000
export const THRESHOLD = 4
export const COOLDOWN_MS = 8 * 60_000

/** 最近 20 秒的「急」累積到門檻就提醒一次；提醒過的 8 分鐘內不再打擾 */
export function createMeter(now: () => number = Date.now) {
  let hits: { at: number; v: number }[] = []
  let quietUntil = 0
  return {
    add(g: Gesture): boolean {
      const t = now()
      const v = intensity(g)
      if (v) hits.push({ at: t, v })
      hits = hits.filter((h) => t - h.at <= WINDOW_MS)
      if (t < quietUntil) return false
      if (hits.reduce((a, h) => a + h.v, 0) >= THRESHOLD) { hits = []; quietUntil = t + COOLDOWN_MS; return true }
      return false
    },
    /** 其他原因（例如寫了「受不了」）已經提醒過，也一起安靜 */
    quiet() { hits = []; quietUntil = now() + COOLDOWN_MS },
    isQuiet: () => now() < quietUntil,
  }
}

// ── 3. 文字裡的緊繃字詞（比關懷字詞輕，關懷字詞優先顯示求助資源） ──
const TENSE = ['好煩', '煩死', '很煩', '氣死', '好氣', '好生氣', '很生氣', '受不了', '崩潰', '抓狂', '喘不過氣', '心跳好快', '好緊張', '很緊張', '好害怕', '好怕', '想哭', '想尖叫', '快爆炸', '要爆炸']
/** 找到第一個緊繃字詞（原文照引，不改寫成情緒標籤），沒有就回傳空字串 */
export const tenseWord = (text: string) => TENSE.find((w) => text.includes(w)) ?? ''

/** 提醒的一句話：只描述看到的 */
export function nudgeText(reason: { kind: 'draw' } | { kind: 'word'; word: string } | { kind: 'score'; score: number }) {
  if (reason.kind === 'draw') return '剛剛的筆畫又快又用力。要不要先停一下，一起慢慢呼吸一分鐘？'
  if (reason.kind === 'word') return `你寫了「${reason.word}」。要不要先一起慢慢呼吸一分鐘？`
  return `你選了 ${reason.score} 分。存好之後，要不要先一起慢慢呼吸一分鐘？`
}

/** 心情溫度計：「緊張不安」或「苦惱動怒」選到 3 以上，或總分 ≥ 10，就建議先呼吸 */
export const bsrsSuggestsBreath = (items: number[]) => (items[1] ?? 0) >= 3 || (items[2] ?? 0) >= 3 || items.slice(0, 5).reduce((a, b) => a + b, 0) >= 10

export const AFTER = ['好一點了', '差不多', '還是很難受'] as const
