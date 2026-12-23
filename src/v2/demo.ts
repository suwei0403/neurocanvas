// V2 示範資料：全部是虛構案例（發表、測試用），不是真實學生
import type { Entry } from '../store'
import type { Scene } from './scene'
import { hashEls } from './scene'
import type { Perspective } from './perspective'
import type { RelVersion } from './relmap'
import { ME } from './relmap'

export function makeV2Demo(entries: Entry[], id: () => string, now = Date.now()) {
  const day = 86400000
  const a = id(), b = id(), c = id(), ball = id()
  const fic: Scene = {
    id: id(), createdAt: now - 5 * day, updatedAt: now - 5 * day, version: 1, schemaVersion: 1,
    title: '下課想加入遊戲（虛構練習）', originalEntryId: null, mode: 'fiction', bg: 'yard', status: 'confirmed', confirmedAt: now - 5 * day, dismissed: [],
    objects: [
      { id: a, kind: 'person', label: '我', emoji: '🧒', provenance: 'manual', confirmed: true },
      { id: b, kind: 'person', label: '同學 A', emoji: '👦', provenance: 'manual', confirmed: true },
      { id: c, kind: 'person', label: '同學 B', emoji: '👧', provenance: 'manual', confirmed: true },
      { id: ball, kind: 'prop', label: '球', emoji: '⚽', provenance: 'manual', confirmed: true },
    ],
    events: [
      { id: id(), title: '下課鐘響', secs: 2.5, poses: { [a]: { x: 0.15, y: 0.72, s: 1, r: 0 }, [b]: { x: 0.62, y: 0.68, s: 1, r: 0 }, [c]: { x: 0.78, y: 0.72, s: 1, r: 0 }, [ball]: { x: 0.7, y: 0.86, s: 0.7, r: 0 } } },
      { id: id(), title: '我走過去', secs: 3, poses: { [a]: { x: 0.45, y: 0.72, s: 1, r: 0, say: '我可以一起玩嗎？' } } },
      { id: id(), title: '他們說人滿了', secs: 3, poses: { [b]: { x: 0.6, y: 0.68, s: 1, r: 0, say: '我們人數剛好了' }, [a]: { x: 0.45, y: 0.72, s: 1, r: 0 } } },
      { id: id(), title: '我去找老師', secs: 3, poses: { [a]: { x: 0.1, y: 0.7, s: 1, r: 0, say: '我想找人說說' } } },
    ],
  }
  const rain = entries.find((e) => e.title === '下雨的教室')
  const scenes: Scene[] = [fic]
  if (rain) {
    const me = id(), ppl = id()
    scenes.push({
      id: id(), createdAt: now - 3 * day, updatedAt: now - 3 * day, version: 1, schemaVersion: 1,
      title: '下雨的教室 的情境', originalEntryId: rain.id, originalHash: hashEls(rain.elements), mode: 'now', bg: 'drawing', status: 'draft', dismissed: [],
      objects: [
        { id: me, kind: 'person', label: '我', emoji: '🧒', provenance: 'manual', confirmed: true },
        { id: ppl, kind: 'prop', label: '一群人', emoji: '👥', provenance: 'manual', confirmed: false },
      ],
      events: [
        { id: id(), title: '上台前', secs: 2.5, poses: { [me]: { x: 0.66, y: 0.62, s: 1, r: 0 }, [ppl]: { x: 0.3, y: 0.75, s: 1.2, r: 0 } } },
        { id: id(), title: '走上台', secs: 3, poses: { [me]: { x: 0.5, y: 0.4, s: 1, r: 0, say: '手在抖' } } },
      ],
    })
  }
  const t = now - 5 * day
  const perspectives: Perspective[] = [
    { id: id(), sceneId: fic.id, role: 'self', name: '我', feelings: ['難過', '委屈'], need: '下課時有人可以一起', choice: '下次先問老師有沒有別的活動', skipped: false, updatedAt: t,
      statements: [
        { id: id(), text: '他們在踢球，人看起來是三對三', sourceType: 'observed', prompt: '那時候你看到了什麼？', at: t },
        { id: id(), text: '我覺得自己被拒絕了，很想走開', sourceType: 'self_report', prompt: '那時候你心裡有什麼感覺？', at: t, confirmedAt: t },
        { id: id(), text: '他們是不是不喜歡我？', sourceType: 'unknown', at: t },
      ] },
    { id: id(), sceneId: fic.id, role: 'other', name: '同學 A（可能）', feelings: [], need: '', choice: '', skipped: false, updatedAt: t,
      statements: [
        { id: id(), text: '他可能只是覺得人數要剛好比較公平', sourceType: 'hypothesis', prompt: '有沒有不只一種可能的解釋？', at: t },
        { id: id(), text: '下一場可不可以加入，要問了才知道', sourceType: 'unknown', at: t },
      ] },
  ]
  const n1 = id(), n2 = id(), n3 = id(), n4 = id()
  const v1: RelVersion = { id: id(), at: now - 20 * day, mode: 'now', notes: [],
    nodes: [{ id: ME, alias: '我', role: '我', x: 0.5, y: 0.5 }, { id: n1, alias: '媽媽', role: '家人', x: 0.7, y: 0.3 }, { id: n2, alias: '同學 A', role: '同學', x: 0.88, y: 0.82 }, { id: n3, alias: '小貓', role: '其他', x: 0.32, y: 0.36 }],
    edges: [{ id: id(), source: ME, target: n1, label: '親近', color: '#d9825b', dash: false }, { id: id(), source: ME, target: n2, label: '還不確定', color: '#7b7369', dash: true }] }
  const v2: RelVersion = { ...structuredClone(v1), id: id(), at: now - 2 * day,
    nodes: [...structuredClone(v1.nodes.map((n) => (n.id === n2 ? { ...n, x: 0.74, y: 0.72 } : n.id === n1 ? { ...n, support: true } : n))), { id: n4, alias: '輔導老師', role: '老師', x: 0.28, y: 0.7, support: true }],
    notes: [{ id: id(), text: '最近分組時同學 A 有找我，所以放近一點', nodeId: n2, at: now - 2 * day, confirmedAt: now - 2 * day }] }
  v2.edges = [...v2.edges, { id: id(), source: ME, target: n4, label: '信任', color: '#3b7f5f', dash: false }]
  return { scenes, perspectives, relVersions: [v1, v2], relDrafts: {} }
}

/** 示範：已確認理解的表達卡，加上一個約定好、對方回報、本人回饋過的支持行動 */
export function addDemoActions(cards: import('../store').Card[], id: () => string, now = Date.now()) {
  const day = 86400000
  for (const c of cards) {
    const ok = c.retells.find((r) => r.status === 'ok')
    if (!ok) continue
    c.actions = [{ id: id(), retellId: ok.id, what: '分組時先讓我跟熟的同學一組', who: ok.by, when: '下週的分組課', willing: '願意', counselor: false, status: 'feedback', claim: { by: ok.by, at: now - 8 * day }, feedback: '有幫助', note: '比較不緊張了', at: now - 11 * day }]
    break
  }
}
