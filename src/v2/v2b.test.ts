// V2 第二階段規則測試：平行故事、回述差異、支持行動
import { describe, expect, it } from 'vitest'
import { back, choose, currentNode, edited, endings, playable, triedEndings, validate, type Story, type StoryRun } from './story'
import { BUILTIN_STORIES } from './stories'
import { canAddAction, cancel, cardStage, compareRetell, giveFeedback, overlap, report, type SupportAction } from './understand'
import { isClean } from '../safety'
import type { Card } from '../store'

let n = 0
const id = () => 'g' + n++

describe('F04 平行故事', () => {
  it('內建故事都通過檢查，而且至少三種走得到的結局', () => {
    for (const s of BUILTIN_STORIES) {
      expect(validate(s)).toEqual([])
      expect(endings(s).length).toBeGreaterThanOrEqual(3)
      expect(s.review).toBe('approved')
    }
  })
  it('內建故事的文字不含診斷、責怪或評分字眼', () => {
    for (const s of BUILTIN_STORIES) for (const node of s.nodes) {
      const texts = [node.text, ...node.choices.flatMap((c) => [c.label, c.reflect, ...c.outcomes])]
      for (const t of texts) { expect(isClean(t)).toBe(true); expect(t).not.toMatch(/你的錯|活該|正確答案|扣分|分數/) }
    }
  })
  it('檢查能抓到：接到不存在的段落、繞圈、走不到的段落、沒有結局', () => {
    const base: Story = structuredClone(BUILTIN_STORIES[0])
    const bad1 = structuredClone(base); bad1.nodes[0].choices[0].next = 'nope'
    expect(validate(bad1).join()).toContain('不存在')
    const bad2 = structuredClone(base); bad2.nodes[1].choices[0].next = 'n1'
    expect(validate(bad2).join()).toContain('循環')
    const bad3 = structuredClone(base); bad3.nodes.push({ id: 'zz', text: '孤單的段落', choices: [], ending: true })
    expect(validate(bad3).join()).toContain('走不到')
    const bad4: Story = { ...base, start: 'a', nodes: [{ id: 'a', text: 'x', choices: [] }] }
    expect(validate(bad4).length).toBeGreaterThan(0)
  })
  it('沒核准或檢查不過的故事，學生看不到', () => {
    const s = BUILTIN_STORIES[0]
    const draft = edited(s, { title: '改過' })
    expect(draft.review).toBe('draft')
    expect(draft.version).toBe(s.version + 1)
    const broken = { ...structuredClone(s), id: 'b', nodes: [] }
    expect(playable([s, draft, broken]).map((x) => x.id)).toEqual([s.id])
  })
  it('回上一步重選：路徑退回、每一次嘗試都留著，可以比較不同結局', () => {
    const s = BUILTIN_STORIES[0]
    let r: StoryRun = { id: 'r', storyId: s.id, storyVersion: 1, path: [], log: [], reflections: [], startedAt: 0 }
    expect(currentNode(s, r)?.id).toBe('n1')
    r = choose(s, r, 'b'); r = choose(s, r, 'a3')
    expect(r.ending).toBe('e3')
    r = back(back(r))
    expect(r.ending).toBeUndefined()
    expect(currentNode(s, r)?.id).toBe('n1')
    r = choose(s, r, 'c'); r = choose(s, r, 'a4')
    expect(r.ending).toBe('e4')
    expect(r.log).toHaveLength(4)
    expect(triedEndings(s, r)).toEqual(['e3', 'e4'])
  })
  it('不存在的選項不會改變進度', () => {
    const s = BUILTIN_STORIES[1]
    const r: StoryRun = { id: 'r', storyId: s.id, storyVersion: 1, path: [], log: [], reflections: [], startedAt: 0 }
    expect(choose(s, r, 'nope')).toBe(r)
  })
})

describe('F07 回述差異提示', () => {
  const original = '最近下課時我常常不想說話，不是生氣，只是很累。我需要的是先陪我坐一下就好'
  it('意思相反會被標出來（不是生氣 → 你在生氣）', () => {
    const g = compareRetell(original, '你最近下課在生氣，所以不想說話。', id)
    expect(g.some((x) => x.kind === 'contradiction' && x.excerpt.includes('生氣'))).toBe(true)
  })
  it('有說「不是生氣」就不算相反', () => {
    const g = compareRetell(original, '你下課不想說話不是生氣，是累了，希望我陪你坐一下。', id)
    expect(g.some((x) => x.kind === 'contradiction')).toBe(false)
  })
  it('漏掉的句子、多加的推論會分開列出', () => {
    const g = compareRetell(original, '你下課很累不想說話。你一定是跟同學處不好。', id)
    expect(g.some((x) => x.kind === 'omission' && x.original.includes('陪我坐'))).toBe(true)
    expect(g.some((x) => x.kind === 'new_inference' && x.excerpt.includes('處不好'))).toBe(true)
  })
  it('回述很短時標成「還不確定」；所有提示都是待本人決定', () => {
    const g = compareRetell(original, '知道了', id)
    expect(g[0].kind).toBe('uncertain')
    expect(g.every((x) => x.status === 'pending')).toBe(true)
  })
  it('提示文字不判斷誰說謊、誰對誰錯', () => {
    const g = compareRetell(original, '你一定是在生氣。', id)
    for (const x of g) for (const t of [x.explain, x.question]) { expect(isClean(t)).toBe(true); expect(t).not.toMatch(/說謊|騙|錯了|不懂/) }
  })
  it('換成對方口吻（我 → 你）仍算有提到', () => {
    expect(overlap('我需要安靜', '你需要安靜')).toBe(1)
  })
})

describe('F07 支持行動', () => {
  const act: SupportAction = { id: 'a', retellId: 'r', what: '陪我坐一下', who: '媽媽', when: '', willing: '願意', counselor: false, status: 'agreed', at: 0 }
  const card = (retells: Card['retells'], actions?: SupportAction[]) => ({ retells, actions })
  const rt = (status: 'pending' | 'ok' | 'fix') => ({ id: 'r', by: '媽媽', text: 'x', reply: '', at: 0, status })
  it('本人確認理解後，才能約定支持行動', () => {
    expect(canAddAction(rt('pending'))).toBe(false)
    expect(canAddAction(rt('fix'))).toBe(false)
    expect(canAddAction(rt('ok'))).toBe(true)
  })
  it('對方回報做了 ≠ 本人覺得有幫助；回饋要本人給', () => {
    const r1 = report(act, '媽媽', 5)
    expect(r1).toMatchObject({ status: 'reported', claim: { by: '媽媽', at: 5 } })
    expect(r1.feedback).toBeUndefined()
    const r2 = giveFeedback(r1, '部分有幫助', '還好')
    expect(r2).toMatchObject({ status: 'feedback', feedback: '部分有幫助' })
  })
  it('取消後不能再回報或回饋', () => {
    const c = cancel(act)
    expect(report(c, '媽媽')).toBe(c)
    expect(giveFeedback(c, '有幫助')).toBe(c)
  })
  it('進度依序：分享 → 回述 → 釐清 → 確認 → 約定 → 回報 → 回饋', () => {
    expect(cardStage(card([]))).toBe(0)
    expect(cardStage(card([rt('pending')]))).toBe(1)
    expect(cardStage(card([rt('fix')]))).toBe(2)
    expect(cardStage(card([rt('ok')]))).toBe(3)
    expect(cardStage(card([rt('ok')], [act]))).toBe(4)
    expect(cardStage(card([rt('ok')], [report(act, '媽媽')]))).toBe(5)
    expect(cardStage(card([rt('ok')], [giveFeedback(act, '有幫助')]))).toBe(6)
    expect(cardStage(card([rt('ok')], [cancel(act)]))).toBe(3)
  })
})
