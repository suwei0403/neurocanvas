// 安全規則（純函式，不碰畫面與儲存），集中在這裡方便自動測試。
// 改這個檔案時請一併跑 `npm test`。
import type { Entry, Meaning } from './store'

// ── 1. AI 輸出把關：模型若寫出詮釋句或診斷詞，就退回本機規則版 ──
export const BANNED = /代表你|表示你|說明你|意味著你|看起來你很|你一定|你應該是|憂鬱症|焦慮症|自閉|診斷/

/** 整個物件（含巢狀欄位）都沒有禁用詞才算通過 */
export function isClean(o: unknown): boolean {
  return !BANNED.test(JSON.stringify(o) ?? '')
}

// ── 2. BSRS-5 心情溫度計 ──
// 前 5 題各 0–4 分，加總 0–20；第 6 題（自殺想法）是附加題，不計入總分。
// 第 6 題 ≥ 2 或總分 ≥ 15 時，一定要顯示求助資源。
export function bsrsScore(items: number[]) {
  const total = items.slice(0, 5).reduce((a, b) => a + b, 0)
  const s6 = items[5] ?? 0
  return { total, s6, needsHelp: s6 >= 2 || total >= 15 }
}

export function bsrsBand(total: number) {
  if (total <= 5) return { label: '身心適應狀況良好', cls: 'b0' }
  if (total <= 9) return { label: '輕度情緒困擾，建議找家人或朋友談談', cls: 'b1' }
  if (total <= 14) return { label: '中度情緒困擾，建議尋求心理諮商或專業諮詢', cls: 'b2' }
  return { label: '重度情緒困擾，建議尋求專業輔導或精神科治療', cls: 'b3' }
}

// ── 3. 只有本人確認過的畫意才算數 ──
export const confirmedMeanings = (ms: Meaning[]) => ms.filter((m) => m.confirmed)

/** 趨勢分析用的文字：本人確認的畫意 + 本人寫/說的話 + 本人填的需求 */
export function confirmedTexts(e: Pick<Entry, 'meanings' | 'notes' | 'hopeNeed'> & Partial<Pick<Entry, 'faces'>>): string[] {
  return [...confirmedMeanings(e.meanings).map((m) => m.answer), ...e.notes.map((n) => n.text), ...(e.faces ?? []).map((f) => f.words), e.hopeNeed ?? '']
}

// ── 4. 關懷字詞：出現時溫和提供資源，不貼標籤 ──
const CARE = ['想死', '自殺', '不想活', '消失就好', '活著好累', '傷害自己', '割']
export const needsCare = (text: string) => CARE.some((w) => text.includes(w))

// ── 5. WHO-5 幸福指數 ──
// 5 題、各 0–5 分（最近兩星期），原始分 0–25，乘以 4 換成 0–100。
// 原始分 < 13（百分比 < 52）代表幸福感偏低，建議找人聊聊；≤ 7（≤ 28）一定要顯示求助資源。
// 這是自我覺察用的量表，不是診斷，所以文字只說「幸福感」，不說疾病名稱。
export function who5Score(items: number[]) {
  const raw = items.slice(0, 5).reduce((a, b) => a + Math.max(0, Math.min(5, b)), 0)
  return { raw, pct: raw * 4, low: raw < 13, needsHelp: raw <= 7 }
}

export function who5Band(pct: number) {
  if (pct <= 28) return { label: '最近的幸福感很低，很值得找信任的大人或專業人員聊聊', cls: 'b3' }
  if (pct < 52) return { label: '最近的幸福感偏低，可以找家人、朋友或輔導老師談談', cls: 'b2' }
  if (pct < 72) return { label: '最近的幸福感普通', cls: 'b1' }
  return { label: '最近的幸福感不錯', cls: 'b0' }
}
