// V2 F04｜平行故事與行為選擇：故事圖、檢查、練習紀錄
// 原則：虛構練習，不是預測；同一個選擇可能有好幾種結果；可以不選、可以回頭；選擇不評分。
export interface Choice { id: string; label: string; next: string; outcomes: string[]; reflect: string }
export interface StoryNode { id: string; text: string; choices: Choice[]; ending?: boolean }
export interface Story {
  id: string
  title: string
  intro: string
  version: number
  start: string
  nodes: StoryNode[]
  review: 'draft' | 'approved'
  builtin?: boolean
  updatedAt: number
}
export interface RunStep { node: string; choice: string; at: number }
export interface StoryRun {
  id: string
  storyId: string
  storyVersion: number
  path: RunStep[] // 目前這一條路
  log: RunStep[] // 每一次的選擇（回頭重選也留著）
  reflections: { node: string; choice: string; text: string; at: number }[]
  startedAt: number
  endedAt?: number
  ending?: string
}

export const LIMITS = { nodes: 30, choices: 5, depth: 8 }
export const FICTION_NOTE = '虛構練習，不是預測。真實的人可能有不同的反應，結果也不是你的責任。'
/** 每一段都可以不選 */
export const SKIP_CHOICE = '我先不選'

/** 檢查故事能不能用：連結都在、每段都走得到、至少一個結局、沒有繞圈、不超過限制 */
export function validate(s: Pick<Story, 'start' | 'nodes'>): string[] {
  const err: string[] = []
  const map = new Map(s.nodes.map((n) => [n.id, n]))
  if (!s.nodes.length) return ['還沒有任何段落']
  if (s.nodes.length > LIMITS.nodes) err.push(`段落太多（最多 ${LIMITS.nodes} 段）`)
  if (!map.has(s.start)) err.push('找不到開始的段落')
  for (const n of s.nodes) {
    if (!n.text.trim()) err.push(`「${n.id}」還沒有內容`)
    if (n.ending && n.choices.length) err.push(`「${n.id}」是結局，不能再有選項`)
    if (!n.ending && !n.choices.length) err.push(`「${n.id}」不是結局，至少要有一個選項`)
    if (n.choices.length > LIMITS.choices) err.push(`「${n.id}」選項太多（最多 ${LIMITS.choices} 個）`)
    for (const c of n.choices) {
      if (!c.label.trim()) err.push(`「${n.id}」有一個選項沒有文字`)
      if (!map.has(c.next)) err.push(`「${n.id}」的選項「${c.label}」接到不存在的段落`)
      if (!c.outcomes.some((o) => o.trim())) err.push(`「${n.id}」的選項「${c.label}」還沒寫可能的結果`)
    }
  }
  if (err.length || !map.has(s.start)) return err
  // 走一遍：找繞圈、太深、走不到的段落
  const seen = new Set<string>()
  let cycle = false, deep = false
  const walk = (id: string, stack: Set<string>, depth: number) => {
    if (stack.has(id)) { cycle = true; return }
    if (depth > LIMITS.depth) { deep = true; return }
    seen.add(id)
    const n = map.get(id)!
    stack.add(id)
    for (const c of n.choices) walk(c.next, stack, depth + 1)
    stack.delete(id)
  }
  walk(s.start, new Set(), 1)
  if (cycle) err.push('故事會繞回原來的地方（不能有循環）')
  if (deep) err.push(`故事太長（最多 ${LIMITS.depth} 層）`)
  const lost = s.nodes.filter((n) => !seen.has(n.id))
  if (lost.length) err.push(`有段落走不到：${lost.map((n) => n.id).join('、')}`)
  if (!endings(s).length) err.push('沒有任何結局走得到')
  return err
}

/** 從開始走得到的結局 */
export function endings(s: Pick<Story, 'start' | 'nodes'>): string[] {
  const map = new Map(s.nodes.map((n) => [n.id, n]))
  const out = new Set<string>(), seen = new Set<string>()
  const q = [s.start]
  while (q.length) {
    const id = q.shift()!
    if (seen.has(id)) continue
    seen.add(id)
    const n = map.get(id)
    if (!n) continue
    if (n.ending) out.add(id)
    n.choices.forEach((c) => q.push(c.next))
  }
  return [...out]
}

/** 學生只看得到核准過、而且檢查通過的故事 */
export const playable = (ss: Story[]) => ss.filter((s) => s.review === 'approved' && !validate(s).length)

/** 改了就要重新核准 */
export const edited = (s: Story, patch: Partial<Story>, now = Date.now()): Story =>
  ({ ...s, ...patch, review: 'draft', version: s.review === 'approved' ? s.version + 1 : s.version, updatedAt: now })

export function currentNode(s: Story, r: StoryRun): StoryNode | undefined {
  const last = r.path[r.path.length - 1]
  const id = last ? s.nodes.find((n) => n.id === last.node)?.choices.find((c) => c.id === last.choice)?.next : s.start
  return s.nodes.find((n) => n.id === id)
}

export function choose(s: Story, r: StoryRun, choiceId: string, now = Date.now()): StoryRun {
  const n = currentNode(s, r)
  const c = n?.choices.find((x) => x.id === choiceId)
  if (!n || !c) return r
  const step = { node: n.id, choice: c.id, at: now }
  const next = s.nodes.find((x) => x.id === c.next)
  return { ...r, path: [...r.path, step], log: [...r.log, step], ...(next?.ending ? { endedAt: now, ending: next.id } : {}) }
}

/** 回上一步：路徑退一格，但這次的選擇還留在紀錄裡 */
export const back = (r: StoryRun): StoryRun => ({ ...r, path: r.path.slice(0, -1), endedAt: undefined, ending: undefined })

/** 這次練習走過的不同結局（用來比較） */
export function triedEndings(s: Story, r: StoryRun): string[] {
  const out: string[] = []
  for (const st of r.log) {
    const nx = s.nodes.find((n) => n.id === st.node)?.choices.find((c) => c.id === st.choice)?.next
    const n = s.nodes.find((x) => x.id === nx)
    if (n?.ending && !out.includes(n.id)) out.push(n.id)
  }
  return out
}
