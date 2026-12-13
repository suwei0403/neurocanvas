// AI 夥伴（本機規則版）
// 鐵則：只描述「看得到的東西」並提問，絕不把顏色、圖案、沉默解讀成情緒或診斷。
// 例：使用者塗紅色 → 只會問「這片紅色對你來說是什麼？」，不會說「你很暴躁」。
import { getState, type El, type Rect, type Settings } from './store'
import { inRect } from './render'

export const PALETTE = [
  ['#1f1f1f', '黑色'], ['#6b6b6b', '灰色'], ['#e53935', '紅色'], ['#fb8c00', '橘色'],
  ['#fdd835', '黃色'], ['#43a047', '綠色'], ['#1e88e5', '藍色'], ['#3949ab', '深藍色'],
  ['#8e24aa', '紫色'], ['#ec407a', '粉紅色'], ['#8d6e63', '咖啡色'], ['#ffffff', '白色'],
] as const

export const colorName = (hex: string) => PALETTE.find(([h]) => h === hex)?.[1] ?? '這個顏色'

export const STICKERS: { emoji: string; name: string }[] = [
  { emoji: '☀️', name: '太陽' }, { emoji: '☁️', name: '雲' }, { emoji: '🌧️', name: '雨' }, { emoji: '⛈️', name: '雷雨' },
  { emoji: '🌈', name: '彩虹' }, { emoji: '🌙', name: '月亮' }, { emoji: '⭐', name: '星星' }, { emoji: '🌊', name: '海浪' },
  { emoji: '🏠', name: '房子' }, { emoji: '🏫', name: '學校' }, { emoji: '🛏️', name: '床' }, { emoji: '🚪', name: '門' },
  { emoji: '🧱', name: '牆' }, { emoji: '☂️', name: '傘' }, { emoji: '🎒', name: '書包' }, { emoji: '📚', name: '書' },
  { emoji: '📱', name: '手機' }, { emoji: '🎧', name: '耳機' }, { emoji: '🧍', name: '一個人' }, { emoji: '👥', name: '一群人' },
  { emoji: '👨‍👩‍👧', name: '家人' }, { emoji: '🐱', name: '貓' }, { emoji: '🐶', name: '狗' }, { emoji: '🌱', name: '小芽' },
  { emoji: '🌳', name: '樹' }, { emoji: '🌸', name: '花' }, { emoji: '❤️', name: '心' }, { emoji: '💔', name: '裂開的心' },
  { emoji: '🔥', name: '火' }, { emoji: '❄️', name: '雪' }, { emoji: '🪨', name: '石頭' }, { emoji: '🌀', name: '漩渦' },
]
export const stickerName = (e: string) => STICKERS.find((s) => s.emoji === e)?.name ?? '這個圖案'

/** 情緒詞卡：給使用者「挑」，不是 AI 替他選 */
export const FEELINGS = [
  '平靜', '開心', '期待', '安心', '被理解', '感謝',
  '難過', '委屈', '孤單', '累', '煩', '緊張', '害怕', '生氣', '失望', '空空的',
  '說不上來', '很多種混在一起',
]

export const KINDS = ['一種感覺', '一個人', '一個地方', '一件事', '一個願望', '我還不確定']

export interface Step {
  question: string
  hint?: string
  chips: string[]
  multi?: boolean
}

export interface RegionInfo {
  strokes: number
  colors: string[]
  stickers: string[]
  texts: string[]
  images: number
}

export function describeRegion(els: El[], r: Rect): RegionInfo {
  const inside = els.filter((e) => inRect(e, r))
  const colorCount = new Map<string, number>()
  const info: RegionInfo = { strokes: 0, colors: [], stickers: [], texts: [], images: 0 }
  for (const e of inside) {
    if (e.kind === 'stroke') {
      info.strokes++
      colorCount.set(e.color, (colorCount.get(e.color) ?? 0) + e.pts.length)
    } else if (e.kind === 'sticker') info.stickers.push(e.emoji)
    else if (e.kind === 'text') info.texts.push(e.text)
    else info.images++
  }
  info.colors = [...colorCount.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
  return info
}

/** 給 AI 的畫面清單（只有客觀內容） */
export function seenText(info: RegionInfo): string {
  const a: string[] = []
  if (info.stickers.length) a.push('貼圖：' + info.stickers.map((s) => `${s}${stickerName(s)}`).join('、'))
  if (info.colors.length) a.push('筆畫顏色：' + info.colors.map(colorName).join('、'))
  if (info.texts.length) a.push('文字：' + info.texts.map((t) => `「${t}」`).join('、'))
  if (info.images) a.push(`照片 ${info.images} 張`)
  return a.join('；')
}

/** 第一個問題：只說看得到的東西 */
export function firstQuestion(info: RegionInfo): Step {
  const seen: string[] = []
  if (info.stickers.length) seen.push(info.stickers.slice(0, 2).map((s) => `${s}${stickerName(s)}`).join('、'))
  if (info.colors.length) seen.push(`${info.colors.slice(0, 2).map(colorName).join('和')}的筆畫`)
  if (info.texts.length) seen.push(`「${info.texts[0].slice(0, 10)}」這幾個字`)
  if (info.images) seen.push('一張照片')
  const what = seen.length ? `我看到這裡有${seen.join('，還有')}。` : '這一塊看起來空空的，留白也可以有意思。'
  return {
    question: `${what}它對你來說比較像是什麼呢？`,
    hint: '沒有標準答案，也可以跳過。',
    chips: KINDS,
  }
}

export function followUp(kind: string, info: RegionInfo, guide: Settings['guide']): Step | null {
  if (guide === 'less') return null
  const thing = info.stickers[0] ? `${info.stickers[0]}${stickerName(info.stickers[0])}` : info.colors[0] ? `這片${colorName(info.colors[0])}` : '這一塊'
  const more = guide === 'more'
  switch (kind) {
    case '一種感覺':
      return { question: `如果${thing}是一種感覺，你會想用哪些詞來說？可以選好幾個，也可以自己寫。`, chips: FEELINGS, multi: true }
    case '一個人':
      return { question: `${thing}讓你想到誰呢？不想說名字也沒關係。`, chips: more ? ['家人', '朋友', '同學', '老師', '我自己', '不想說'] : ['家人', '朋友', '我自己', '不想說'] }
    case '一個地方':
      return { question: `那是什麼地方？在那裡的時候，你通常是什麼樣子？`, chips: ['家裡', '學校', '教室', '房間', '路上', '網路上'] }
    case '一件事':
      return { question: `可以說一點點那件事嗎？一句話就好，或只說是什麼時候發生的。`, chips: more ? ['今天', '最近', '很久以前', '一直都是這樣'] : [] }
    case '一個願望':
      return { question: `如果這個願望實現了，你覺得會有什麼不一樣？`, chips: more ? ['輕鬆一點', '有人陪', '被聽懂', '可以休息'] : [] }
    default:
      return { question: '沒關係，不確定也是一種答案。要不要先替它取個名字，或之後再回來？', chips: ['之後再說', '先叫它「那個」'] }
  }
}

/** 把使用者自己給的內容整理成一句話，讓本人確認（不加任何詮釋） */
export function summarize(kind: string, feelings: string[], free: string): string {
  const parts: string[] = []
  if (kind && kind !== '我還不確定') parts.push(`這一塊對你來說是${kind}`)
  if (feelings.length) parts.push(`和「${feelings.join('、')}」有關`)
  if (free.trim()) parts.push(`你說：「${free.trim()}」`)
  if (!parts.length) return '這一塊你還不確定它的意思，我們先把它留著。'
  return parts.join('，') + '。'
}

/** 「現在 → 希望」比較：只陳述改了什麼，再問需求 */
export function diffQuestions(now: El[], hope: El[], out?: string[]): string[] {
  const ids = new Set(now.map((e) => e.id))
  const hopeIds = new Set(hope.map((e) => e.id))
  const qs: string[] = []
  const label = (e: El) =>
    e.kind === 'sticker' ? `${e.emoji}${stickerName(e.emoji)}` : e.kind === 'text' ? `「${e.text.slice(0, 8)}」` : e.kind === 'image' ? '照片' : `${colorName(e.color)}的筆畫`
  const removed = now.filter((e) => !hopeIds.has(e.id))
  const added = hope.filter((e) => !ids.has(e.id))
  const moved = hope.filter((e) => {
    const o = now.find((n) => n.id === e.id)
    return !!o && JSON.stringify(o) !== JSON.stringify(e)
  })
  if (out) {
    removed.forEach((e) => out.push(`拿掉了 ${label(e)}`))
    added.forEach((e) => out.push(`加上了 ${label(e)}`))
    moved.forEach((e) => out.push(`移動或改變了 ${label(e)}`))
  }
  if (removed.length) qs.push(`你把${removed.slice(0, 3).map(label).join('、')}拿掉了。如果現實裡也能少一點什麼，你希望是什麼？`)
  if (added.length) qs.push(`你加上了${added.slice(0, 3).map(label).join('、')}。在真實生活裡，它可能是什麼樣子？`)
  if (moved.length) qs.push(`你移動了${moved.slice(0, 3).map(label).join('、')}。距離或位置改變，對你來說代表什麼？`)
  if (!qs.length) qs.push('「希望」版本和現在一樣。也許現在這樣就好，或還沒想到要改什麼，都可以。')
  return qs
}

// ── 語詞趨勢與主題（只分析本人確認過的文字） ──
const POS = ['開心', '平靜', '期待', '安心', '被理解', '感謝', '輕鬆', '喜歡', '快樂', '放鬆', '溫暖', '陪', '好多了', '舒服', '笑']
const NEG = ['難過', '委屈', '孤單', '累', '煩', '緊張', '害怕', '生氣', '失望', '空空', '哭', '討厭', '痛', '壓力', '不想', '焦慮', '吵']
export const TOPICS = ['學校', '考試', '功課', '家人', '媽媽', '爸爸', '朋友', '同學', '老師', '睡', '手機', '網路', '吵架', '一個人', '房間', '未來', '身體', '吃']

export function wordScore(text: string) {
  let pos = 0, neg = 0
  for (const w of POS) pos += text.split(w).length - 1
  for (const w of NEG) neg += text.split(w).length - 1
  return { pos, neg }
}

export function topicCount(texts: string[]) {
  const m = new Map<string, number>()
  for (const t of texts) for (const k of TOPICS) if (t.includes(k)) m.set(k, (m.get(k) ?? 0) + 1)
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

// ── 關懷字詞：出現時溫和提供資源，不貼標籤、不以沉默判斷 ──
export { needsCare } from './safety'

// ── 語音 ──
// 挑最自然的中文聲音：先找系統標成 Natural／Neural／Online／Premium 的（Edge、Chrome、iOS 都有），
// 再找台灣中文，最後才用任何中文。使用者也可以在「設定」自己選。
const NICE = /natural|neural|online|premium|enhanced|siri|google/i
export function zhVoices(): SpeechSynthesisVoice[] {
  if (!('speechSynthesis' in window)) return []
  const vs = speechSynthesis.getVoices().filter((v) => /^(zh|cmn)/i.test(v.lang))
  const rank = (v: SpeechSynthesisVoice) => (/TW|Hant/i.test(v.lang) ? 0 : /HK/i.test(v.lang) ? 2 : 1) * 2 + (NICE.test(v.name) ? 0 : 1)
  return vs.sort((a, b) => rank(a) - rank(b))
}

export function pickVoice(uri = ''): SpeechSynthesisVoice | undefined {
  const vs = zhVoices()
  return vs.find((v) => v.voiceURI === uri) ?? vs[0]
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.getVoices() // 先叫一次，有些瀏覽器要這樣才會載入聲音

export function speak(text: string, on: boolean, voice?: string, rate?: number) {
  if (!on || !('speechSynthesis' in window)) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  const st = getState().settings // 沒有指定時用「設定」裡的選擇
  const v = pickVoice(voice ?? st.voice)
  u.lang = v?.lang ?? 'zh-TW'
  if (v) u.voice = v
  u.rate = rate ?? st.rate ?? 0.92
  u.pitch = 1
  speechSynthesis.speak(u)
}
