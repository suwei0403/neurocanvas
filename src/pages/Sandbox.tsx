// ③ 動態心理沙盒：保留原作，另做一份「希望」版本
import { useState } from 'react'
import { askAI } from '../ai'
import { AiBadge } from './Create'
import Canvas, { usePenMode, type Tool } from '../Canvas'
import { getState, setState, type El } from '../store'
import { thumbnail } from '../render'
import { STICKERS, diffQuestions, speak } from '../guide'
import { MicButton } from '../ui'

export default function Sandbox({ entryId, onDone }: { entryId: string; onDone: () => void }) {
  const entry = getState().entries.find((e) => e.id === entryId)
  const settings = getState().settings
  const [hope, setHope] = useState<El[]>(entry?.hope ?? entry?.elements ?? [])
  const [tool, setTool] = useState<Tool>({ t: 'move' })
  const [selected, setSelected] = useState<string | null>(null)
  const [stage, setStage] = useState<'edit' | 'talk'>('edit')
  const [answers, setAnswers] = useState<string[]>([])
  const [need, setNeed] = useState(entry?.hopeNeed ?? '')
  const [qs, setQs] = useState<string[]>([])
  const [thinking, setThinking] = useState(false)
  const pen = usePenMode()

  if (!entry) return <p>找不到這張畫。</p>

  const [preview, setPreview] = useState('')
  const toTalk = async () => {
    if (!entry) return
    const changes: string[] = []
    const rule = diffQuestions(entry.elements, hope, changes)
    const hopeImg = await thumbnail(hope, 512)
    setPreview(hopeImg)
    setStage('talk')
    setThinking(true)
    const ai = await askAI<{ questions: string[] }>({ task: 'diff', nowImage: await thumbnail(entry.elements, 512), hopeImage: hopeImg, changes })
    const list = ai?.questions?.filter(Boolean).slice(0, 3)
    const final = list?.length ? list : rule
    setQs(final)
    setAnswers(final.map(() => ''))
    setThinking(false)
    speak(final[0], settings.speak)
  }

  const save = async (finalNeed: string) => {
    const hopeThumb = await thumbnail(hope)
    setState((s) => ({ ...s, entries: s.entries.map((e) => (e.id === entryId ? { ...e, hope, hopeThumb, hopeNeed: finalNeed.trim() } : e)) }))
    onDone()
  }

  return (
    <div className="sandbox">
      <div className="pair">
        <figure>
          <figcaption>現在（原作不會被改動）</figcaption>
          <img src={entry.thumb} alt="現在" />
        </figure>
        <div className="arrow">→</div>
        <figure className="hopebox">
          <figcaption>希望</figcaption>
          {stage === 'edit' ? (
            <>
              <div className="row wrap tight">
                <button className={`tool ${tool.t === 'move' ? 'on' : ''}`} onClick={() => setTool({ t: 'move' })}>✋ 移動</button>
                <button className={`tool ${tool.t === 'eraser' ? 'on' : ''}`} onClick={() => setTool({ t: 'eraser' })}>🧽 拿掉</button>
                <button className={`tool ${tool.t === 'brush' ? 'on' : ''}`} onClick={() => setTool({ t: 'brush', brush: 'watercolor' })}>🖌️ 畫</button>
                {selected && tool.t === 'move' && <button className="tool danger" onClick={() => { setHope(hope.filter((e) => e.id !== selected)); setSelected(null) }}>🗑 刪掉選到的</button>}
                <button className="tool" onClick={() => setHope(entry.elements)}>↺ 回到原樣</button>
              </div>
              <div className="stickers inline">
                {STICKERS.map((s) => (
                  <button key={s.emoji} title={s.name} className={`st ${tool.t === 'sticker' && tool.emoji === s.emoji ? 'on' : ''}`} onClick={() => setTool({ t: 'sticker', emoji: s.emoji })}>{s.emoji}</button>
                ))}
              </div>
              <Canvas els={hope} onChange={setHope} tool={tool} color="#43a047" width={14} selected={selected} onSelect={setSelected} penOnly={pen.penOnly} onPen={pen.onPen} />
            </>
          ) : (
            <img src={preview} alt="希望" />
          )}
        </figure>
      </div>

      {stage === 'edit' && (
        <div className="row">
          <p className="muted">把畫裡的東西搬一搬、拿掉、或加上新的，做成「希望變成的樣子」。</p>
          <span className="grow" />
          <button className="btn" onClick={toTalk}>改好了，聊聊看</button>
        </div>
      )}

      {stage === 'talk' && (
        <div className="card">
          <h4>🫧 AI 夥伴只說你改了什麼，然後問你 <AiBadge /></h4>
          {thinking && <p className="bubble thinking">看一看你改了什麼…</p>}
          {qs.map((q, i) => (
            <div key={i} className="ask">
              <p className="bubble">{q}</p>
              <textarea rows={2} value={answers[i] ?? ''} onChange={(e) => setAnswers((a) => a.map((x, j) => (j === i ? e.target.value : x)))} placeholder="寫一點點，或跳過" />
              <MicButton onText={(t) => setAnswers((a) => a.map((x, j) => (j === i ? x + t : x)))} />
            </div>
          ))}
          <hr />
          <p><b>整理成一個具體的需求</b>（你可以直接改這句話，存下來才算數）：</p>
          <textarea rows={2} value={need || answers.filter(Boolean).join('；')} onChange={(e) => setNeed(e.target.value)} placeholder="例如：希望下課時可以有 10 分鐘自己待著" />
          <div className="row">
            <button className="btn ghost" onClick={() => setStage('edit')}>回去再改</button>
            <span className="grow" />
            <button className="btn" onClick={() => save(need || answers.filter(Boolean).join('；'))}>✓ 這是我的需求，存起來</button>
          </div>
        </div>
      )}
    </div>
  )
}
