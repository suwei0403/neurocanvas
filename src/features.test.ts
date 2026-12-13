// 新功能的安全規則測試：WHO-5、臉部線索、備份檔、趨勢摘要連結
import { describe, expect, it } from 'vitest'
import { who5Score, who5Band, isClean } from './safety'
import { faceCues, faceQuestion, FACE_CHIPS } from './face'
import { makeBackup, parseBackup } from './backup'
import { FEELINGS } from './guide'

describe('WHO-5 幸福指數', () => {
  it('原始分 0–25，百分比乘以 4', () => {
    expect(who5Score([5, 5, 5, 5, 5])).toMatchObject({ raw: 25, pct: 100, low: false, needsHelp: false })
    expect(who5Score([0, 0, 0, 0, 0])).toMatchObject({ raw: 0, pct: 0, low: true, needsHelp: true })
  })
  it('原始分 < 13 算偏低、≤ 7 一定顯示求助資源', () => {
    expect(who5Score([3, 3, 3, 3, 0]).low).toBe(true) // 12
    expect(who5Score([3, 3, 3, 3, 1]).low).toBe(false) // 13
    expect(who5Score([2, 2, 2, 1, 0]).needsHelp).toBe(true) // 7
    expect(who5Score([2, 2, 2, 2, 0]).needsHelp).toBe(false) // 8
  })
  it('超出範圍的分數會被限制在 0–5', () => {
    expect(who5Score([9, -3, 5, 5, 5]).raw).toBe(20)
  })
  it('分級文字不出現疾病或診斷詞', () => {
    for (const p of [0, 28, 40, 60, 100]) expect(isClean(who5Band(p))).toBe(true)
  })
})

describe('臉部表情只是輔助線索', () => {
  const all: Record<string, number> = {}
  for (const k of ['mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight', 'browDownLeft', 'browDownRight', 'browInnerUp', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawOpen', 'mouthPressLeft', 'mouthPressRight', 'eyeLookDownLeft', 'eyeLookDownRight']) all[k] = 1

  it('只描述臉部動作，不出現任何情緒詞', () => {
    const cues = faceCues(all)
    expect(cues.length).toBeGreaterThan(0)
    expect(cues.length).toBeLessThanOrEqual(3)
    const text = faceQuestion(cues)
    for (const f of FEELINGS.filter((x) => x.length > 1 && !['說不上來', '很多種混在一起'].includes(x))) expect(text).not.toContain(f)
    expect(isClean(text)).toBe(true)
  })
  it('笑的動作只說「嘴角往上」，不說開心', () => {
    expect(faceCues({ mouthSmileLeft: 0.8, mouthSmileRight: 0.8 })).toEqual(['嘴角往上'])
    expect(faceQuestion(['嘴角往上'])).not.toContain('開心')
  })
  it('沒有明顯動作時也不猜', () => {
    expect(faceCues({})).toEqual([])
    expect(faceQuestion([])).toContain('沒有什麼明顯的動作')
  })
  it('本人永遠可以說「不一樣」或「不想說」', () => {
    expect(FACE_CHIPS).toContain('不太一樣')
    expect(FACE_CHIPS).toContain('不想說')
  })
})

describe('備份檔', () => {
  it('做出來的備份可以讀回去', () => {
    const s = { entries: [{ id: 'a' }], cards: [], situations: [], bsrs: [], contacts: [], who5: [] }
    expect(parseBackup(makeBackup(s))).toEqual(s)
  })
  it('不是備份檔就拒絕', () => {
    expect(() => parseBackup('hello')).toThrow()
    expect(() => parseBackup(JSON.stringify({ kind: 'other', state: {} }))).toThrow()
    expect(() => parseBackup(JSON.stringify({ kind: 'neurocanvas-backup', state: { entries: 'x' } }))).toThrow()
  })
})

describe('趨勢摘要只放本人勾選的項目', async () => {
  const { buildSummary } = await import('./pages/ShareSummary')
  const now = 100 * 86400000
  const s = {
    entries: [{ id: 'e', createdAt: now - 86400000, title: '', elements: [], thumb: 'data:x', meanings: [{ id: 'm', region: { x: 0, y: 0, w: 1, h: 1 }, question: '', answer: '學校好吵', feelings: [], confirmed: true, at: 0 }], notes: [], modalities: { draw: 1, collage: 0, photo: 0, text: 0, voice: 0 }, discomfort: 6, hopeNeed: '想要安靜' }],
    cards: [], situations: [{ id: 's', at: now - 86400000, kind: '焦慮', where: '教室', who: '全班', what: '上台' }],
    bsrs: [{ id: 'b', at: now - 2 * 86400000, items: [1, 1, 1, 1, 1, 0], total: 5 }, { id: 'old', at: now - 60 * 86400000, items: [], total: 12 }],
    who5: [{ id: 'w', at: now - 86400000, items: [], pct: 60 }], summaries: [], contacts: [],
    settings: { nickname: '小雨', guide: 'normal', speak: true, cloudAI: false, voice: '', rate: 1 }, demo: false,
  } as never
  const to = { id: 't', name: '老師' }

  it('沒勾的項目完全不在連結裡', () => {
    const sum = buildSummary(s, ['bsrs'], 30, to, now)
    expect(sum.bsrs).toEqual([[now - 2 * 86400000, 5]])
    for (const k of ['who5', 'disc', 'sit', 'needs', 'topics']) expect(k in sum).toBe(false)
    expect(JSON.stringify(sum)).not.toContain('學校好吵') // 畫意原文不會外流
    expect(JSON.stringify(sum)).not.toContain('data:x') // 畫不會外流
  })
  it('時間範圍外的紀錄不放進去', () => {
    expect(buildSummary(s, ['bsrs'], 30, to, now).bsrs).toHaveLength(1)
    expect(buildSummary(s, ['bsrs'], 0, to, now).bsrs).toHaveLength(2)
  })
  it('需求與主題只用本人確認過的內容', () => {
    const sum = buildSummary(s, ['needs', 'topics', 'sit'], 0, to, now)
    expect(sum.needs).toEqual(['想要安靜'])
    expect(sum.topics?.[0][0]).toBe('學校')
    expect(sum.sit?.[0].rows).toEqual([['焦慮', 1]])
  })
})
