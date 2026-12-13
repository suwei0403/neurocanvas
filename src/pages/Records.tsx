// 我的紀錄：所有作品、畫意、希望版本
import { setState, useStore, fmtDate } from '../store'
import { confirmedMeanings } from '../safety'

export default function Records({ go }: { go: (page: string, id?: string) => void }) {
  const entries = useStore((s) => s.entries)
  if (!entries.length)
    return (
      <div className="empty">
        <p>還沒有任何作品。</p>
        <button className="btn" onClick={() => go('create')}>🎨 畫第一張</button>
      </div>
    )
  return (
    <div className="records">
      {entries.map((e) => (
        <article key={e.id} className="rec">
          <div className="thumbs">
            <img src={e.thumb} alt={e.title} />
            {e.hopeThumb && <><span className="arrow sm">→</span><img src={e.hopeThumb} alt="希望" /></>}
          </div>
          <div className="body">
            <h3>{e.title}</h3>
            <p className="muted small">{fmtDate(e.createdAt)}{e.discomfort !== null && ` ・ 不適自評 ${e.discomfort}/10`}</p>
            {confirmedMeanings(e.meanings).length > 0 && (
              <ul className="meanings plain">{confirmedMeanings(e.meanings).map((m) => <li key={m.id}>✓ {m.answer}</li>)}</ul>
            )}
            {e.notes.map((n, i) => <p key={i} className="small">{n.via === 'voice' ? '🎤' : '✏️'} {n.text}</p>)}
            {e.faces?.map((f) => <p key={f.at} className="small">🙂 表情線索：{f.cues.join('、') || '沒有明顯動作'} → 你說「{f.match}」{f.words && `：${f.words}`}</p>)}
            {e.hopeNeed && <p className="need">🌱 我的需求：{e.hopeNeed}</p>}
            <div className="row wrap">
              <button className="btn sm ghost" onClick={() => go('create', e.id)}>繼續畫／聊</button>
              <button className="btn sm ghost" onClick={() => go('sandbox', e.id)}>現在 → 希望</button>
              <button className="btn sm" onClick={() => go('cards', e.id)}>💌 做成表達卡</button>
              <span className="grow" />
              <button className="link danger" onClick={() => confirm('確定刪除這張畫和它的畫意嗎？刪除後無法復原。') && setState((s) => ({ ...s, entries: s.entries.filter((x) => x.id !== e.id) }))}>刪除</button>
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}
