// V2 規則測試：情境重建、多重視角、人際地圖
import { describe, expect, it } from 'vitest'
import type { El, Meaning } from '../store'
import { candidatesFrom, forkScene, frameAt, hashEls, poseAt, sceneSummary, totalSecs, type Scene } from './scene'
import { allowedSources, canConfirm, compare, normalizeSource, retag, QUESTIONS, type Perspective } from './perspective'
import { blankMap, diffMaps, diffText, moveQuestion, ME, type RelVersion } from './relmap'
import { isClean } from '../safety'

const els: El[] = [
  { id: 's1', kind: 'sticker', emoji: '🧍', x: 450, y: 300, size: 60 },
  { id: 's2', kind: 'sticker', emoji: '🌧️', x: 90, y: 60, size: 60 },
  { id: 't1', kind: 'text', text: '好吵', x: 800, y: 500, color: '#000', size: 30 },
  { id: 'k1', kind: 'stroke', brush: 'crayon', color: '#e53935', width: 10, pts: [0, 0, 10, 10] },
]
const meanings: Meaning[] = [
  { id: 'm1', region: { x: 0, y: 0, w: 100, h: 100 }, question: '', answer: '下課的走廊', feelings: [], confirmed: true, at: 1 },
  { id: 'm2', region: { x: 0, y: 0, w: 100, h: 100 }, question: '', answer: '還沒確認的', feelings: [], confirmed: false, at: 1 },
]

const scene = (): Scene => ({
  id: 'sc', createdAt: 0, updatedAt: 0, version: 1, schemaVersion: 1, title: '測試', originalEntryId: 'e1', mode: 'now', bg: 'class', status: 'draft',
  objects: [
    { id: 'a', kind: 'person', label: '我', emoji: '🧒', provenance: 'manual', confirmed: true },
    { id: 'b', kind: 'person', label: '同學 A', emoji: '👦', provenance: 'manual', confirmed: false },
  ],
  events: [
    { id: 'e1', title: '下課', secs: 2, poses: { a: { x: 0.2, y: 0.5, s: 1, r: 0 }, b: { x: 0.8, y: 0.5, s: 1, r: 0 } } },
    { id: 'e2', title: '走過來', secs: 2, poses: { b: { x: 0.4, y: 0.5, s: 1, r: 0, say: '要不要一起？' } } },
    { id: 'e3', title: '我離開', secs: 2, poses: { a: { x: 0.0, y: 0.5, s: 1, r: 0, hidden: true } } },
  ],
})

describe('F01 情境重建', () => {
  it('候選物件只列看得到的貼圖、文字與「已確認」畫意，不包含筆畫或未確認畫意', () => {
    const c = candidatesFrom(els, meanings)
    expect(c.map((x) => x.sourceRegionId)).toEqual(['s1', 's2', 't1', 'm1'])
    expect(c[0]).toMatchObject({ kind: 'person', label: '一個人', x: 0.5, y: 0.5 })
    expect(c[1].kind).toBe('prop')
    for (const x of c) expect(isClean(x.label)).toBe(true)
  })
  it('原畫雜湊：同樣內容相同，改一筆就不同', () => {
    const h = hashEls(els)
    expect(hashEls(structuredClone(els))).toBe(h)
    const changed = structuredClone(els); (changed[0] as { x: number }).x = 451
    expect(hashEls(changed)).not.toBe(h)
  })
  it('事件沒設定位置時沿用前一個事件', () => {
    const s = scene()
    expect(poseAt(s, 1, 'a')).toMatchObject({ x: 0.2 })
    expect(poseAt(s, 2, 'b')).toMatchObject({ x: 0.4 })
  })
  it('播放：三個自訂事件依序到達，泡泡只在到達後出現', () => {
    const s = scene()
    expect(totalSecs(s)).toBe(6)
    expect(frameAt(s, 0).poses.b.x).toBeCloseTo(0.8)
    const mid = frameAt(s, 2.2)
    expect(mid.idx).toBe(1)
    expect(mid.poses.b.x).toBeGreaterThan(0.4)
    expect(mid.poses.b.say).toBeUndefined()
    const arrived = frameAt(s, 3.5)
    expect(arrived.poses.b.x).toBeCloseTo(0.4)
    expect(arrived.poses.b.say).toBe('要不要一起？')
    expect(frameAt(s, 5.9).idx).toBe(2)
    expect(frameAt(s, 5.9).poses.a.hidden).toBe(true)
  })
  it('摘要：草稿不產生摘要；確認後只放本人確認的物件，並標示非事件證據', () => {
    const s = scene()
    expect(sceneSummary(s)).toEqual([])
    const lines = sceneSummary({ ...s, status: 'confirmed' })
    expect(lines[0]).toContain('非事件證據')
    expect(lines.join('\n')).not.toContain('同學 A')
    expect(lines.join('\n')).not.toContain('要不要一起')
  })
  it('另存「希望」版本：新 id、草稿、記得從哪來，原本的不變', () => {
    const s = { ...scene(), status: 'confirmed' as const }
    const f = forkScene(s, 'hope', 'new', 5)
    expect(f).toMatchObject({ id: 'new', mode: 'hope', status: 'draft', forkOf: 'sc', version: 1 })
    f.events[0].poses.a.x = 0.9
    expect(s.events[0].poses.a.x).toBe(0.2)
  })
})

describe('F02 多重視角', () => {
  const p = (role: Perspective['role'], sts: [string, Perspective['statements'][0]['sourceType']][], skipped = false): Perspective => ({
    id: role, sceneId: 'sc', role, name: role, feelings: [], need: '', choice: '', skipped, updatedAt: 0,
    statements: sts.map(([text, sourceType], i) => ({ id: role + i, text, sourceType, at: 0 })),
  })
  it('別人的視角只能是假設或未知，自己的視角不能用「假設」', () => {
    expect(allowedSources('other')).toEqual(['hypothesis', 'unknown'])
    expect(allowedSources('self')).not.toContain('hypothesis')
    expect(normalizeSource('other', 'observed')).toBe('hypothesis')
    expect(normalizeSource('bystander', 'self_report')).toBe('hypothesis')
  })
  it('只有自己視角裡的自述可以本人確認；假設不能升格成事實', () => {
    const st = { id: 'x', text: '他想排擠我', sourceType: 'hypothesis' as const, at: 0 }
    expect(canConfirm('other', st)).toBe(false)
    expect(canConfirm('other', { ...st, sourceType: 'self_report' })).toBe(false)
    expect(canConfirm('self', { ...st, sourceType: 'self_report' })).toBe(true)
    expect(canConfirm('self', { ...st, sourceType: 'observed' })).toBe(false)
  })
  it('改標籤時清掉不再適用的確認', () => {
    const st = { id: 'x', text: '我很緊張', sourceType: 'self_report' as const, at: 0, confirmedAt: 9 }
    expect(retag('self', st, 'unknown').confirmedAt).toBeUndefined()
    expect(retag('self', st, 'self_report').confirmedAt).toBe(9)
    expect(retag('other', st, 'observed')).toMatchObject({ sourceType: 'hypothesis', confirmedAt: undefined })
  })
  it('四欄比較：別人視角的話一定落在「假設」，跳過的視角不列入', () => {
    const c = compare([
      p('self', [['他走過來', 'observed'], ['我很緊張', 'self_report'], ['他是不是故意的', 'unknown']]),
      p('other', [['他可能只是想一起玩', 'hypothesis'], ['被偷改成事實', 'observed']]),
      p('bystander', [['旁邊的人沒看到', 'hypothesis']], true),
    ])
    expect(c.facts.map(([, s]) => s.text)).toEqual(['他走過來'])
    expect(c.mine.map(([, s]) => s.text)).toEqual(['我很緊張'])
    expect(c.guesses.map(([, s]) => s.text)).toEqual(['他可能只是想一起玩', '被偷改成事實'])
    expect(c.unknown.map(([, s]) => s.text)).toEqual(['他是不是故意的'])
  })
  it('題庫是開放式問題，不含診斷或替人下結論的字', () => {
    for (const qs of Object.values(QUESTIONS)) for (const q of qs) { expect(isClean(q)).toBe(true); expect(q).toMatch(/[？?]/) }
  })
})

describe('F03 人際地圖', () => {
  const v = (patch: Partial<RelVersion>): RelVersion => ({ id: 'v', at: 0, mode: 'now', ...blankMap(), ...patch })
  const a = v({
    nodes: [{ id: ME, alias: '我', role: '我', x: 0.5, y: 0.5 }, { id: 'n1', alias: '媽媽', role: '家人', x: 0.6, y: 0.5 }, { id: 'n2', alias: '同學 A', role: '同學', x: 0.9, y: 0.9 }],
    edges: [{ id: 'e1', source: ME, target: 'n1', label: '親近', color: '#000', dash: false }],
  })
  it('比較兩個版本：新增、移除、改名、移動、求助標記、連線變化', () => {
    const b = v({
      nodes: [{ id: ME, alias: '我', role: '我', x: 0.5, y: 0.5 }, { id: 'n1', alias: '媽', role: '家人', x: 0.9, y: 0.5, support: true }, { id: 'n3', alias: '老師', role: '老師', x: 0.3, y: 0.3 }],
      edges: [{ id: 'e1', source: ME, target: 'n1', label: '需要協助', color: '#000', dash: false }, { id: 'e2', source: ME, target: 'n3', label: '信任', color: '#000', dash: false }],
    })
    const d = diffMaps(a, b)
    expect(d.added.map((n) => n.id)).toEqual(['n3'])
    expect(d.removed.map((n) => n.id)).toEqual(['n2'])
    expect(d.renamed).toEqual([{ from: '媽媽', to: '媽' }])
    expect(d.moved).toHaveLength(1)
    expect(d.moved[0].closer).toBe(false)
    expect(d.support).toHaveLength(1)
    expect(d.edgeAdded.map((e) => e.id)).toEqual(['e2'])
    expect(d.relabeled[0]).toMatchObject({ from: '親近', to: '需要協助' })
  })
  it('小幅晃動不算移動；相同版本沒有差異', () => {
    const b = structuredClone(a); b.nodes[1].x += 0.01
    const d = diffMaps(a, b)
    expect(diffText(d, () => '')).toEqual([])
  })
  it('差異說明與提問只描述改變，不解讀成情緒、關係好壞或風險', () => {
    const b = structuredClone(a); b.nodes[2].x = 0.55; b.nodes[2].y = 0.55
    const lines = diffText(diffMaps(a, b), (id) => (id === ME ? '我' : id))
    expect(lines).toEqual(['「同學 A」放得離「我」近一點'])
    for (const l of [...lines, moveQuestion('同學 A')]) {
      expect(isClean(l)).toBe(true)
      expect(l).not.toMatch(/風險|變好|變差|分數|霸凌/)
    }
  })
})
