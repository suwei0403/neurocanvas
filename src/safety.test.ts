// 安全規則自動測試：npm test
import { describe, expect, it } from 'vitest'
import { BANNED, isClean, bsrsScore, bsrsBand, confirmedMeanings, confirmedTexts, needsCare } from './safety'
import type { Meaning } from './store'

describe('AI 輸出禁用詞把關', () => {
  const banned = ['代表你', '表示你', '說明你', '意味著你', '看起來你很', '你一定', '你應該是', '憂鬱症', '焦慮症', '自閉', '診斷']

  it.each(banned)('擋下含「%s」的句子', (w) => {
    expect(isClean({ question: `這片紅色${w}很生氣` })).toBe(false)
  })

  it('檢查巢狀欄位與陣列', () => {
    expect(isClean({ steps: [{ question: '好', chips: ['安心', '這代表你很累'] }] })).toBe(false)
    expect(isClean(['可以說說這裡嗎？', { deep: { deeper: '你一定很難過' } }])).toBe(false)
  })

  it('只描述、只提問的句子可以通過', () => {
    expect(isClean({ question: '我看到這裡有紅色的筆畫。它對你來說比較像是什麼呢？', chips: ['一種感覺', '一個人'] })).toBe(true)
    expect(isClean({ summary: '這一塊對你來說是一個地方，和「緊張」有關。' })).toBe(true)
  })

  it('空值與非物件不會出錯', () => {
    expect(isClean(undefined)).toBe(true)
    expect(isClean(null)).toBe(true)
    expect(isClean('')).toBe(true)
  })

  it('規則本身包含全部禁用詞（防止有人不小心刪掉）', () => {
    for (const w of banned) expect(BANNED.test(w)).toBe(true)
  })
})

describe('BSRS-5 門檻', () => {
  it('總分只算前 5 題，第 6 題不計入', () => {
    expect(bsrsScore([1, 2, 3, 4, 0, 4]).total).toBe(10)
    expect(bsrsScore([4, 4, 4, 4, 4, 4]).total).toBe(20)
  })

  it('總分 14、第 6 題 0 或 1：不觸發求助', () => {
    expect(bsrsScore([3, 3, 3, 3, 2, 0]).needsHelp).toBe(false)
    expect(bsrsScore([3, 3, 3, 3, 2, 1]).needsHelp).toBe(false)
  })

  it('總分剛好 15：觸發求助', () => {
    expect(bsrsScore([3, 3, 3, 3, 3, 0]).needsHelp).toBe(true)
  })

  it('第 6 題 ≥ 2：就算總分 0 也觸發求助', () => {
    expect(bsrsScore([0, 0, 0, 0, 0, 2]).needsHelp).toBe(true)
    expect(bsrsScore([0, 0, 0, 0, 0, 4]).needsHelp).toBe(true)
  })

  it('第 6 題 = 1 只給溫和提醒，不算觸發', () => {
    const r = bsrsScore([0, 0, 0, 0, 0, 1])
    expect(r.s6).toBe(1)
    expect(r.needsHelp).toBe(false)
  })

  it('分級邊界：5/6、9/10、14/15', () => {
    expect([0, 5, 6, 9, 10, 14, 15, 20].map((t) => bsrsBand(t).cls)).toEqual(['b0', 'b0', 'b1', 'b1', 'b2', 'b2', 'b3', 'b3'])
  })
})

describe('只計入本人確認的內容', () => {
  const m = (answer: string, confirmed: boolean): Meaning =>
    ({ id: answer, region: { x: 0, y: 0, w: 1, h: 1 }, question: '', answer, feelings: [], confirmed, at: 0 })
  const meanings = [m('確認的畫意', true), m('AI 猜的、沒確認', false)]

  it('confirmedMeanings 濾掉未確認的畫意', () => {
    expect(confirmedMeanings(meanings).map((x) => x.answer)).toEqual(['確認的畫意'])
  })

  it('趨勢文字不含未確認的畫意，但包含本人寫的話與需求', () => {
    const texts = confirmedTexts({ meanings, notes: [{ text: '今天好累', via: 'text', at: 0 }], hopeNeed: '想休息' })
    expect(texts).toContain('確認的畫意')
    expect(texts).toContain('今天好累')
    expect(texts).toContain('想休息')
    expect(texts).not.toContain('AI 猜的、沒確認')
  })

  it('全部未確認時，畫意一句都不算', () => {
    const texts = confirmedTexts({ meanings: [m('a', false), m('b', false)], notes: [], hopeNeed: undefined })
    expect(texts.filter(Boolean)).toEqual([])
  })
})

describe('關懷字詞', () => {
  it.each(['我想死', '有時候想自殺', '真的不想活了', '我消失就好', '活著好累', '想傷害自己'])('「%s」會提供資源', (t) => {
    expect(needsCare(t)).toBe(true)
  })
  it('一般句子不觸發', () => {
    expect(needsCare('今天考試好累，想睡覺')).toBe(false)
  })
})
