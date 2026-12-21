// V2 F02｜多重視角：每個視角自己一份；「推測」永遠是推測，不能升格成事實
export type SourceType = 'observed' | 'self_report' | 'hypothesis' | 'unknown'
export type Role = 'self' | 'other' | 'bystander' | 'adult'

export interface Statement { id: string; text: string; sourceType: SourceType; prompt?: string; at: number; confirmedAt?: number }

export interface Perspective {
  id: string
  sceneId: string
  role: Role
  name: string // 例如「我」「同學 A（可能）」「旁邊的人」
  statements: Statement[]
  feelings: string[]
  need: string
  choice: string // 想怎麼做（可以空白）
  skipped: boolean
  updatedAt: number
}

export const SOURCE_NAME: Record<SourceType, string> = {
  observed: '我看到／聽到的',
  self_report: '我自己的感受或想法',
  hypothesis: '我猜的（假設）',
  unknown: '還不知道',
}

export const ROLE_NAME: Record<Role, string> = { self: '我自己的視角', other: '對方可能的視角', bystander: '旁觀者視角', adult: '可信任大人的視角' }

/**
 * 每種視角能用的標籤：
 * 自己 → 看到的、自己的感受、還不知道
 * 其他人 → 只能是「我猜的」或「還不知道」。系統不代替真實的對方說話。
 */
export function allowedSources(role: Role): SourceType[] {
  return role === 'self' ? ['observed', 'self_report', 'unknown'] : ['hypothesis', 'unknown']
}

/** 只有自己視角裡的「自己的感受或想法」，才能由本人按確認 */
export const canConfirm = (role: Role, st: Statement) => role === 'self' && st.sourceType === 'self_report'

/** 新增或修改一句話：標籤不在允許範圍就改成「我猜的」或「還不知道」 */
export function normalizeSource(role: Role, s: SourceType): SourceType {
  const ok = allowedSources(role)
  if (ok.includes(s)) return s
  return role === 'self' ? 'unknown' : 'hypothesis'
}

/** 改標籤時，原本的確認要清掉；不能留著確認又改成別的 */
export function retag(role: Role, st: Statement, s: SourceType): Statement {
  const sourceType = normalizeSource(role, s)
  return { ...st, sourceType, confirmedAt: canConfirm(role, { ...st, sourceType }) ? st.confirmedAt : undefined }
}

/** 四欄比較：事實 / 我的感受 / 我推測的他人觀點 / 尚未確認 */
export function compare(ps: Perspective[]) {
  const facts: [Perspective, Statement][] = []
  const mine: [Perspective, Statement][] = []
  const guesses: [Perspective, Statement][] = []
  const unknown: [Perspective, Statement][] = []
  for (const p of ps) {
    if (p.skipped) continue
    for (const st of p.statements) {
      const t = normalizeSource(p.role, st.sourceType)
      if (t === 'unknown') unknown.push([p, st])
      else if (p.role !== 'self') guesses.push([p, st])
      else if (t === 'observed') facts.push([p, st])
      else mine.push([p, st])
    }
  }
  return { facts, mine, guesses, unknown }
}

/** 安全題庫：開放式、不替對方回答。AI 沒接上時就用這些 */
export const QUESTIONS: Record<Role, string[]> = {
  self: ['那時候你看到了什麼？', '你聽到誰說了什麼？', '那時候你心裡有什麼感覺？', '你最希望發生什麼？', '有沒有哪裡是你還不確定的？'],
  other: ['對方可能看到了什麼？（只是猜猜看）', '有沒有不只一種可能的解釋？', '如果換個角度，這件事看起來會不會不一樣？', '有哪些事是要問了才知道的？'],
  bystander: ['旁邊的人可能看到了什麼？', '旁邊的人可以怎麼幫忙？', '如果你是旁邊的人，你會想找誰？'],
  adult: ['一個你信任的大人，可能會注意到什麼？', '你希望大人怎麼幫你？', '你想讓大人知道哪一部分？哪一部分先不要？'],
}

/** 被欺負或受傷的人可以直接跳過換位思考，不需要理解或原諒對方 */
export const SKIP_NOTE = '可以跳過。你不需要去理解或原諒傷害你的人；先照顧好自己最重要。'
