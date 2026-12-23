// V2 F07｜真人支持行動驗證：回述差異提示、支持行動
// 原則：只提示「可能」不一樣的地方，不判定對方懂不懂、更不判定誰說謊；最後由本人決定。
import type { Card, Retell } from '../store'

export interface CandidateGap {
  id: string
  kind: 'omission' | 'contradiction' | 'new_inference' | 'uncertain'
  original: string // 原本卡片的那句話（沒有就空字串）
  excerpt: string // 回述裡對應的片段
  explain: string
  question: string
  status: 'pending' | 'accepted' | 'corrected' | 'rejected'
  fix?: string
}

export const GAP_NAME: Record<CandidateGap['kind'], string> = {
  omission: '可能漏掉了',
  contradiction: '可能相反了',
  new_inference: '對方多加的推論',
  uncertain: '還不確定',
}

const STOP = new Set([...'我你他她它們的了是在很也就都有和跟嗎呢吧啊喔呀這那個一些會要想說時候還只因為所以但可以把被給對覺得'])
const PUNCT = /[\s，。！？、；：,.!?;:「」『』（）()"'…—\-~～]/

/** 去掉代名詞、虛詞後的雙字組，用來粗略比對兩段話有沒有講到同樣的東西 */
export function bigrams(t: string): Set<string> {
  const out = new Set<string>()
  for (const part of t.split(PUNCT)) {
    const cs = [...part].filter((ch) => !STOP.has(ch))
    for (let i = 0; i < cs.length - 1; i++) out.add(cs[i] + cs[i + 1])
  }
  return out
}

export function overlap(a: string, b: string): number {
  const A = bigrams(a)
  if (!A.size) return 1
  const B = bigrams(b)
  let hit = 0
  A.forEach((g) => { if (B.has(g)) hit++ })
  return hit / A.size
}

export const sentences = (t: string) => t.split(/[。！？!?；;\n]+/).map((s) => s.trim()).filter((s) => [...s].length >= 3)

const NEG = /(不是|沒有|並不|不)([\u4e00-\u9fff]{2,4})/g
const INFER = /(一定|其實是|應該是|就是因為|是不是因為|處不好|故意|太敏感|想太多)/

/** 比對卡片原文和回述，列出「可能」不一樣的地方。每一項都要本人看過決定 */
export function compareRetell(original: string, paraphrase: string, id: () => string): CandidateGap[] {
  const gaps: CandidateGap[] = []
  const para = paraphrase.trim()
  if ([...para].length < 6) {
    gaps.push({ id: id(), kind: 'uncertain', original: '', excerpt: para, explain: '回述很短，可能還說不清楚理解到什麼。', question: '要不要請對方再多說一點？', status: 'pending' })
  }
  // 相反：原本說「不是生氣」，回述卻直接說「生氣」
  for (const m of original.matchAll(NEG)) {
    const word = m[2].slice(0, 2)
    const at = para.indexOf(word)
    if (at < 0) continue
    const before = para.slice(Math.max(0, at - 3), at)
    if (/不|沒|非/.test(before)) continue
    const s = sentences(original).find((x) => x.includes(m[0])) ?? m[0]
    gaps.push({ id: id(), kind: 'contradiction', original: s, excerpt: sentences(para).find((x) => x.includes(word)) ?? para, explain: `原本說「${m[0]}」，回述裡出現「${word}」，意思可能相反了。`, question: `要不要跟對方說清楚「${m[0]}」？`, status: 'pending' })
  }
  // 漏掉：原本的句子，回述裡幾乎沒有相同的詞
  for (const s of sentences(original)) {
    if (gaps.some((g) => g.original === s)) continue
    if (overlap(s, para) < 0.2) gaps.push({ id: id(), kind: 'omission', original: s, excerpt: '', explain: '這一句在回述裡好像沒有提到。', question: '這一句對你重要嗎？要不要請對方再看一次？', status: 'pending' })
  }
  // 多加的推論：回述裡原本沒有的說法，或帶有「一定、其實是」這類推測
  for (const s of sentences(para)) {
    if (gaps.some((g) => g.excerpt === s) && !INFER.test(s)) continue
    if (INFER.test(s) || overlap(s, original) < 0.15) gaps.push({ id: id(), kind: 'new_inference', original: '', excerpt: s, explain: '這句是原本卡片沒有寫的，可能是對方自己的推想。', question: '這是你的意思嗎？不是的話可以改正。', status: 'pending' })
  }
  return gaps
}

/** 卡片要比對的原文：只拿本人選擇分享的部分 */
export const cardText = (c: Pick<Card, 'message' | 'need' | 'share'>) => [c.message, c.share.need && c.need ? `我需要的是${c.need}` : ''].filter(Boolean).join('。')

/* ── 支持行動 ── */
export type Feedback = '有幫助' | '部分有幫助' | '沒有幫助' | '不願回答'
export const FEEDBACK: Feedback[] = ['有幫助', '部分有幫助', '沒有幫助', '不願回答']

export interface SupportAction {
  id: string
  retellId: string
  what: string
  who: string // 由誰做（對象名稱，或「我」）
  when: string // 何時（可空白）
  willing: '願意' | '還不確定' // 本人是否願意參與
  counselor: boolean // 需要輔導老師協助
  status: 'agreed' | 'reported' | 'feedback' | 'cancelled'
  claim?: { by: string; at: number } // 對方說已經做了（不等於本人覺得有幫助）
  feedback?: Feedback
  note?: string
  at: number
}

/** 卡片進行到哪一步（給畫面上的步驟條用） */
export const STAGES = ['分享', '對方回述', '釐清', '確認理解', '約定行動', '對方回報', '我的回饋'] as const
export function cardStage(c: Pick<Card, 'retells'> & { actions?: SupportAction[] }): number {
  const acts = (c.actions ?? []).filter((a) => a.status !== 'cancelled')
  if (acts.some((a) => a.feedback)) return 6
  if (acts.some((a) => a.claim)) return 5
  if (acts.length) return 4
  if (c.retells.some((r) => r.status === 'ok')) return 3
  if (c.retells.some((r) => r.status === 'fix' || r.gaps?.some((g) => g.status !== 'pending'))) return 2
  if (c.retells.length) return 1
  return 0
}

/** 只有在本人確認「對方懂了」之後，才能約定支持行動 */
export const canAddAction = (r: Retell) => r.status === 'ok'

export function report(a: SupportAction, by: string, now = Date.now()): SupportAction {
  if (a.status === 'cancelled' || a.feedback) return a
  return { ...a, status: 'reported', claim: { by, at: now } }
}
export function giveFeedback(a: SupportAction, f: Feedback, note = ''): SupportAction {
  if (a.status === 'cancelled') return a
  return { ...a, status: 'feedback', feedback: f, note }
}
export const cancel = (a: SupportAction): SupportAction => ({ ...a, status: 'cancelled' })
