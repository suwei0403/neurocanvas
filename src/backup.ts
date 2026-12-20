// 備份與還原（純函式）：把這台裝置的資料存成一個檔案，換裝置時再匯入。
export const BACKUP_KIND = 'neurocanvas-backup'

export function makeBackup(state: object, now = Date.now()) {
  return JSON.stringify({ kind: BACKUP_KIND, v: 1, at: now, state })
}

const arr = (v: unknown) => Array.isArray(v)

/** 檢查備份檔；格式不對就丟出看得懂的錯誤訊息 */
export function parseBackup(text: string): Record<string, unknown> {
  let o: unknown
  try { o = JSON.parse(text) } catch { throw new Error('這不是備份檔（讀不懂內容）。') }
  if (!o || typeof o !== 'object' || (o as Record<string, unknown>).kind !== BACKUP_KIND) throw new Error('這不是繪療的備份檔。')
  const s = (o as Record<string, unknown>).state as Record<string, unknown> | undefined
  if (!s || typeof s !== 'object') throw new Error('備份檔裡沒有資料。')
  for (const k of ['entries', 'cards', 'situations', 'bsrs', 'contacts']) if (k in s && !arr(s[k])) throw new Error('備份檔內容壞掉了。')
  if (('who5' in s && !arr(s.who5)) || ('breaths' in s && !arr(s.breaths))) throw new Error('備份檔內容壞掉了。')
  if (!arr(s.entries)) throw new Error('備份檔裡沒有作品資料。')
  return s
}
