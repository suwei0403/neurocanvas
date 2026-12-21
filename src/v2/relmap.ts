// V2 F03｜人際關係地圖：資料、版本比較。距離只是畫面位置，不解讀成情緒或風險
export interface RNode { id: string; alias: string; role: string; x: number; y: number; support?: boolean }
export interface REdge { id: string; source: string; target: string; label: string; color: string; dash: boolean }
export interface RNote { id: string; text: string; nodeId?: string; at: number; confirmedAt: number }

export interface RelVersion {
  id: string
  at: number
  mode: 'now' | 'hope'
  nodes: RNode[]
  edges: REdge[]
  notes: RNote[] // 本人確認過的說明（例如「為什麼把他移遠一點」）
}

export const ME = 'me'
export const ROLES = ['家人', '朋友', '同學', '老師', '其他']
export const LABELS = ['親近', '信任', '希望保持距離', '需要協助', '還不確定']
export const COLORS = ['#3f7570', '#d9825b', '#7867a8', '#3b7f5f', '#a97a24', '#7b7369']

export const blankMap = (): Pick<RelVersion, 'nodes' | 'edges' | 'notes'> => ({ nodes: [{ id: ME, alias: '我', role: '我', x: 0.5, y: 0.5 }], edges: [], notes: [] })

export interface MapDiff {
  added: RNode[]
  removed: RNode[]
  moved: { node: RNode; from: [number, number]; to: [number, number]; closer: boolean | null }[]
  renamed: { from: string; to: string }[]
  support: { node: RNode; on: boolean }[]
  edgeAdded: REdge[]
  edgeRemoved: REdge[]
  relabeled: { edge: REdge; from: string; to: string }[]
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

/** 用穩定的 id 比較兩個版本。移動門檻 0.03（約畫面 3%），太小的晃動不算 */
export function diffMaps(a: Pick<RelVersion, 'nodes' | 'edges'>, b: Pick<RelVersion, 'nodes' | 'edges'>): MapDiff {
  const A = new Map(a.nodes.map((n) => [n.id, n]))
  const B = new Map(b.nodes.map((n) => [n.id, n]))
  const meA = A.get(ME), meB = B.get(ME)
  const d: MapDiff = { added: [], removed: [], moved: [], renamed: [], support: [], edgeAdded: [], edgeRemoved: [], relabeled: [] }
  for (const n of b.nodes) {
    const o = A.get(n.id)
    if (!o) { d.added.push(n); continue }
    if (o.alias !== n.alias) d.renamed.push({ from: o.alias, to: n.alias })
    if (!!o.support !== !!n.support) d.support.push({ node: n, on: !!n.support })
    if (dist(o, n) > 0.03) {
      let closer: boolean | null = null
      if (n.id !== ME && meA && meB) {
        const before = dist(o, meA), after = dist(n, meB)
        closer = Math.abs(after - before) < 0.03 ? null : after < before
      }
      d.moved.push({ node: n, from: [o.x, o.y], to: [n.x, n.y], closer })
    }
  }
  for (const n of a.nodes) if (!B.has(n.id)) d.removed.push(n)
  const EA = new Map(a.edges.map((e) => [e.id, e]))
  const EB = new Map(b.edges.map((e) => [e.id, e]))
  for (const e of b.edges) {
    const o = EA.get(e.id)
    if (!o) d.edgeAdded.push(e)
    else if (o.label !== e.label) d.relabeled.push({ edge: e, from: o.label, to: e.label })
  }
  for (const e of a.edges) if (!EB.has(e.id)) d.edgeRemoved.push(e)
  return d
}

/** 把差異寫成白話，只說「改了什麼」，不說「代表什麼」 */
export function diffText(d: MapDiff, nameOf: (id: string) => string): string[] {
  const out: string[] = []
  d.added.forEach((n) => out.push(`加上了「${n.alias}」`))
  d.removed.forEach((n) => out.push(`拿掉了「${n.alias}」`))
  d.renamed.forEach((r) => out.push(`「${r.from}」改名叫「${r.to}」`))
  d.moved.forEach((m) => out.push(m.closer === null ? `「${m.node.alias}」換了位置` : `「${m.node.alias}」放得離「我」${m.closer ? '近' : '遠'}一點`))
  d.support.forEach((s) => out.push(s.on ? `把「${s.node.alias}」標成可以求助的人` : `「${s.node.alias}」不再標成求助對象`))
  d.edgeAdded.forEach((e) => out.push(`「${nameOf(e.source)}」和「${nameOf(e.target)}」之間加上「${e.label}」`))
  d.edgeRemoved.forEach((e) => out.push(`拿掉「${nameOf(e.source)}」和「${nameOf(e.target)}」之間的「${e.label}」`))
  d.relabeled.forEach((r) => out.push(`「${nameOf(r.edge.source)}」和「${nameOf(r.edge.target)}」從「${r.from}」改成「${r.to}」`))
  return out
}

/** 移動之後的提問：只問原因，不猜原因 */
export const moveQuestion = (alias: string) => `你把「${alias}」換了位置，想說說為什麼嗎？（可以不回答）`
