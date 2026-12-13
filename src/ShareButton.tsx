// 產生連結 → 手機叫出分享選單／電腦複製；都不行就把連結秀出來讓人自己複製
import { useState } from 'react'
import { sendLink } from './share'

export function ShareButton({ make, title, label, className = 'btn sm ghost' }: { make: () => Promise<string>; title: string; label: string; className?: string }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [url, setUrl] = useState('')
  const go = async () => {
    setBusy(true); setMsg('')
    try {
      const u = await make()
      setUrl(u)
      const r = await sendLink(u, title)
      setMsg(r === 'copied' ? '已複製連結，貼到 LINE 或簡訊傳給對方。' : r === 'shared' ? '已叫出分享。' : r === 'cancelled' ? '' : '沒辦法自動複製，請手動複製下面的連結。')
    } catch (e) {
      setMsg('做不出連結：' + (e as Error).message)
    } finally { setBusy(false) }
  }
  return (
    <span className="share-btn">
      <button className={className} disabled={busy} onClick={go} type="button">{busy ? '製作中…' : label}</button>
      {msg && <span className="small muted"> {msg}</span>}
      {url && msg.startsWith('沒辦法') && <input className="link-box" readOnly value={url} onFocus={(e) => e.target.select()} />}
    </span>
  )
}
