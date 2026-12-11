// ① 多模態創作畫布 ＋ ② 畫意梳理與本人確認
import { useMemo, useRef, useState } from 'react'
import Canvas, { type Tool } from '../Canvas'
import { getState, setState, uid, emptyModalities, type El, type Entry, type Meaning, type Rect, type Brush } from '../store'
import { thumbnail, shrinkImage, cropRegion, W, H } from '../render'
import { askAI, useAiMode } from '../ai'
import { PALETTE, STICKERS, describeRegion, firstQuestion, followUp, summarize, speak, needsCare, seenText, type RegionInfo, type Step } from '../guide'
import { MicButton, Modal, HelpResources, useAskText } from '../ui'

interface Ask {
  region: Rect
  info: RegionInfo
  step: Step
  stage: 'kind' | 'follow' | 'confirm'
  kind: string
  picks: string[]
  free: string
  summary: string
  editing: boolean
  image?: string
  thinking?: boolean
}

const BRUSHES: { b: Brush; name: string; icon: string }[] = [
  { b: 'crayon', name: '蠟筆', icon: '🖍️' },
  { b: 'watercolor', name: '水彩', icon: '🖌️' },
  { b: 'marker', name: '麥克筆', icon: '🖊️' },
]

export function AiBadge() {
  const m = useAiMode()
  if (m === 'llm') return <span className="aibadge on" title="由 Claude 語言模型產生提問">Claude</span>
  if (m === 'local') return <span className="aibadge" title="沒有連上語言模型，使用固定的提問規則">本機規則版</span>
  return null
}

export default function Create({ entryId, onDone }: { entryId: string | null; onDone: (id: string) => void }) {
  const existing = entryId ? getState().entries.find((e) => e.id === entryId) : undefined
  const settings = getState().settings
  const [els, setEls] = useState<El[]>(existing?.elements ?? [])
  const [undo, setUndo] = useState<El[][]>([])
  const [redo, setRedo] = useState<El[][]>([])
  const [tool, setTool] = useState<Tool>({ t: 'brush', brush: 'crayon' })
  const [color, setColor] = useState<string>('#1e88e5')
  const [width, setWidth] = useState(10)
  const [meanings, setMeanings] = useState<Meaning[]>(existing?.meanings ?? [])
  const [notes, setNotes] = useState<Entry['notes']>(existing?.notes ?? [])
  const [noteDraft, setNoteDraft] = useState('')
  const [noteVia, setNoteVia] = useState<'text' | 'voice'>('text')
  const [voiceUses, setVoiceUses] = useState(0)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState(existing?.title ?? '')
  const [discomfort, setDiscomfort] = useState<number | null>(existing?.discomfort ?? null)
  const [care, setCare] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const askText = useAskText()

  const change = (next: El[]) => {
    setUndo((u) => [...u.slice(-40), els])
    setRedo([])
    setEls(next)
  }
  const doUndo = () => { if (!undo.length) return; setRedo((r) => [...r, els]); setEls(undo[undo.length - 1]); setUndo((u) => u.slice(0, -1)) }
  const doRedo = () => { if (!redo.length) return; setUndo((u) => [...u, els]); setEls(redo[redo.length - 1]); setRedo((r) => r.slice(0, -1)) }

  const addPhoto = async (f: File | undefined) => {
    if (!f) return
    const { src, w, h } = await shrinkImage(f)
    const k = Math.min(1, 380 / Math.max(w, h))
    change([...els, { id: uid(), kind: 'image', src, x: (W - w * k) / 2, y: (H - h * k) / 2, w: w * k, h: h * k }])
    setTool({ t: 'move' })
  }

  // ── 圈選 → AI 提問 ──
  const startAsk = async (region: Rect) => {
    const info = describeRegion(els, region)
    const base = { region, info, stage: 'kind' as const, kind: '', picks: [], free: '', summary: '', editing: false }
    setAsk({ ...base, step: { question: '', chips: [] }, thinking: true })
    const image = await cropRegion(els, region)
    const ai = await askAI<Step>({ task: 'first', image, seen: seenText(info), guide: settings.guide })
    const step = ai && ai.question && ai.chips?.length ? { ...ai, multi: false } : firstQuestion(info)
    setAsk({ ...base, step, image, thinking: false })
    speak(step.question, settings.speak)
  }
  const pickKind = async (kind: string) => {
    if (!ask) return
    const rule = followUp(kind, ask.info, settings.guide)
    if (!rule) { toConfirm({ ...ask, kind }); return }
    setAsk({ ...ask, kind, thinking: true })
    const ai = await askAI<Step>({ task: 'follow', image: ask.image, seen: seenText(ask.info), kind, guide: settings.guide })
    const f = ai && ai.question ? ai : rule
    setAsk({ ...ask, kind, step: f, stage: 'follow', picks: [], thinking: false })
    speak(f.question, settings.speak)
  }
  const toConfirm = async (a: Ask) => {
    if (needsCare(a.free)) setCare(true)
    setAsk({ ...a, thinking: true })
    const ai = await askAI<{ summary: string }>({ task: 'summary', kind: a.kind, picks: a.picks, free: a.free })
    const summary = ai?.summary?.trim() || summarize(a.kind, a.picks, a.free)
    setAsk({ ...a, stage: 'confirm', summary, editing: false, thinking: false })
    speak(`${summary}這樣說對嗎？`, settings.speak)
  }
  const confirm = () => {
    if (!ask) return
    const m: Meaning = {
      id: uid(), region: ask.region, question: ask.step.question, answer: ask.summary,
      feelings: ask.picks.filter((p) => !['家人', '朋友', '同學', '老師', '我自己', '不想說'].includes(p)),
      confirmed: true, at: Date.now(),
    }
    setMeanings((ms) => [...ms, m])
    setAsk(null)
    setTool({ t: 'brush', brush: 'crayon' })
  }

  const addNote = () => {
    const t = noteDraft.trim()
    if (!t) return
    if (needsCare(t)) setCare(true)
    setNotes((n) => [...n, { text: t, via: noteVia, at: Date.now() }])
    setNoteDraft('')
    setNoteVia('text')
  }

  const save = async () => {
    const mod = emptyModalities()
    for (const e of els) {
      if (e.kind === 'stroke') mod.draw = 1
      else if (e.kind === 'sticker') mod.collage = 1
      else if (e.kind === 'image') mod.photo = 1
      else mod.text = 1
    }
    for (const n of notes) mod[n.via] += 1
    mod.voice += voiceUses
    const thumb = await thumbnail(els)
    const id = existing?.id ?? uid()
    const entry: Entry = {
      id, createdAt: existing?.createdAt ?? Date.now(), title: title.trim() || '沒有名字的畫',
      elements: els, thumb, meanings, notes, modalities: mod, discomfort,
      hope: existing?.hope, hopeThumb: existing?.hopeThumb, hopeNeed: existing?.hopeNeed,
    }
    setState((s) => ({ ...s, entries: existing ? s.entries.map((e) => (e.id === id ? entry : e)) : [entry, ...s.entries] }))
    onDone(id)
  }

  const marks = useMemo(() => [
    ...meanings.map((m, i) => ({ region: m.region, label: `畫意 ${i + 1} ✓`, confirmed: m.confirmed })),
    ...(ask ? [{ region: ask.region, label: '正在聊這裡', confirmed: false }] : []),
  ], [meanings, ask])
  const isOn = (t: Tool) => JSON.stringify(t) === JSON.stringify(tool)

  return (
    <div className="create">
      <aside className="tools">
        <div className="group">
          <h4>筆刷</h4>
          {BRUSHES.map((b) => (
            <button key={b.b} className={`tool ${isOn({ t: 'brush', brush: b.b }) ? 'on' : ''}`} onClick={() => setTool({ t: 'brush', brush: b.b })}>{b.icon} {b.name}</button>
          ))}
          <button className={`tool ${tool.t === 'eraser' ? 'on' : ''}`} onClick={() => setTool({ t: 'eraser' })}>🧽 橡皮擦</button>
        </div>
        <div className="group">
          <h4>顏色</h4>
          <div className="swatches">
            {PALETTE.map(([hex, name]) => (
              <button key={hex} title={name} aria-label={name} className={`sw ${color === hex ? 'on' : ''}`} style={{ background: hex }} onClick={() => { setColor(hex); if (tool.t !== 'brush' && tool.t !== 'text') setTool({ t: 'brush', brush: 'crayon' }) }} />
            ))}
          </div>
          <label className="small">粗細 <input type="range" min={3} max={40} value={width} onChange={(e) => setWidth(+e.target.value)} /></label>
        </div>
        <div className="group">
          <h4>拼貼・文字・照片</h4>
          <div className="stickers">
            {STICKERS.map((s) => (
              <button key={s.emoji} title={s.name} className={`st ${isOn({ t: 'sticker', emoji: s.emoji }) ? 'on' : ''}`} onClick={() => setTool({ t: 'sticker', emoji: s.emoji })}>{s.emoji}</button>
            ))}
          </div>
          <button className={`tool ${tool.t === 'text' ? 'on' : ''}`} onClick={() => setTool({ t: 'text' })}>🔤 放文字</button>
          <button className="tool" onClick={() => fileRef.current?.click()}>📷 拍照／放照片</button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addPhoto(e.target.files?.[0]); e.target.value = '' }} />
          <button className={`tool ${tool.t === 'move' ? 'on' : ''}`} onClick={() => setTool({ t: 'move' })}>✋ 移動</button>
          {tool.t === 'move' && selected && (
            <button className="tool danger" onClick={() => { change(els.filter((e) => e.id !== selected)); setSelected(null) }}>🗑 刪掉選到的</button>
          )}
        </div>
        <div className="group row">
          <button className="btn ghost sm" onClick={doUndo} disabled={!undo.length}>↶ 上一步</button>
          <button className="btn ghost sm" onClick={doRedo} disabled={!redo.length}>↷</button>
        </div>
      </aside>

      <section className="stage">
        <div className="stage-bar">
          <input className="title-in" placeholder="替這張畫取個名字（可以不取）" value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className={`btn ${tool.t === 'region' ? '' : 'accent'}`} onClick={() => setTool({ t: 'region' })}>
            ⬚ 圈一塊，和 AI 夥伴聊聊
          </button>
        </div>
        {tool.t === 'region' && !ask && <div className="tip">在畫上拖拉，框出你想說說看的地方。</div>}
        <Canvas
          els={els} onChange={change} tool={tool} color={color} width={width}
          marks={marks} onRegion={startAsk} selected={tool.t === 'move' ? selected : null} onSelect={setSelected}
          onAskText={() => askText.open('想放上什麼字？')}
        />
        <p className="ethic">AI 夥伴只會描述看得到的東西、問問題。它<b>不會</b>說「塗紅色代表你很暴躁」這種話——你說的才算數。</p>
      </section>

      <aside className="side">
        <div className="card">
          <h4>🫧 AI 夥伴 <AiBadge /></h4>
          {ask?.thinking && <p className="bubble thinking">想一想怎麼問你比較好…</p>}
          {!ask && (
            <p className="muted">想說說畫裡的某個地方嗎？按「圈一塊」框起來，我會問你一點點問題。不想說也完全沒關係。</p>
          )}
          {ask && !ask.thinking && ask.stage !== 'confirm' && (
            <div className="ask">
              <p className="bubble">{ask.step.question}</p>
              {ask.step.hint && <p className="muted small">{ask.step.hint}</p>}
              <div className="chips">
                {ask.step.chips.map((c) => {
                  const on = ask.stage === 'follow' && ask.picks.includes(c)
                  return (
                    <button key={c} className={`chip ${on ? 'on' : ''}`} onClick={() => {
                      if (ask.stage === 'kind') pickKind(c)
                      else if (ask.step.multi) setAsk({ ...ask, picks: on ? ask.picks.filter((p) => p !== c) : [...ask.picks, c] })
                      else setAsk({ ...ask, picks: on ? [] : [c] })
                    }}>{c}</button>
                  )
                })}
              </div>
              {ask.stage === 'follow' && (
                <>
                  <textarea rows={2} placeholder="也可以自己寫（選填）" value={ask.free} onChange={(e) => setAsk({ ...ask, free: e.target.value })} />
                  <div className="row">
                    <MicButton onText={(t) => { setVoiceUses((v) => v + 1); setAsk((a) => a && { ...a, free: a.free + t }) }} />
                    <span className="grow" />
                    <button className="btn" onClick={() => toConfirm(ask)}>好了</button>
                  </div>
                </>
              )}
              <button className="link" onClick={() => setAsk(null)}>先不要聊這塊</button>
            </div>
          )}
          {ask && !ask.thinking && ask.stage === 'confirm' && (
            <div className="ask">
              <p className="muted small">我把你說的整理成一句話，<b>只有你按「對」才會記下來</b>：</p>
              {ask.editing ? (
                <textarea rows={3} value={ask.summary} onChange={(e) => setAsk({ ...ask, summary: e.target.value })} autoFocus />
              ) : (
                <p className="bubble me">{ask.summary}</p>
              )}
              <div className="row wrap">
                <button className="btn" onClick={confirm}>✓ 對，記下來</button>
                <button className="btn ghost" onClick={() => setAsk({ ...ask, editing: !ask.editing })}>{ask.editing ? '改好了' : '✎ 我想改一下'}</button>
                <button className="btn ghost" onClick={() => setAsk(null)}>不要記</button>
              </div>
            </div>
          )}
        </div>

        {meanings.length > 0 && (
          <div className="card">
            <h4>已確認的畫意</h4>
            <ol className="meanings">
              {meanings.map((m) => (
                <li key={m.id}>
                  {m.answer}
                  <button className="link" onClick={() => setMeanings((ms) => ms.filter((x) => x.id !== m.id))}>刪除</button>
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className="card">
          <h4>想用寫的或說的？</h4>
          <textarea rows={3} placeholder="一句話、一個詞都可以" value={noteDraft} onChange={(e) => { setNoteDraft(e.target.value) }} />
          <div className="row">
            <MicButton onText={(t) => { setNoteVia('voice'); setNoteDraft((d) => d + t) }} />
            <span className="grow" />
            <button className="btn sm" onClick={addNote} disabled={!noteDraft.trim()}>加入</button>
          </div>
          {notes.length > 0 && (
            <ul className="notes">
              {notes.map((n, i) => (
                <li key={i}>{n.via === 'voice' ? '🎤' : '✏️'} {n.text}
                  <button className="link" onClick={() => setNotes((ns) => ns.filter((_, j) => j !== i))}>刪除</button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button className="btn big" onClick={() => setSaving(true)} disabled={!els.length && !notes.length}>💾 存起來</button>
      </aside>

      {saving && (
        <Modal title="存起來之前" onClose={() => setSaving(false)}>
          <p>如果願意，用 0～10 說說你<b>現在身體或心裡不舒服的程度</b>（0 是完全不會，10 是非常難受）。可以跳過。</p>
          <div className="scale">
            {Array.from({ length: 11 }, (_, i) => (
              <button key={i} className={`n ${discomfort === i ? 'on' : ''}`} onClick={() => setDiscomfort(discomfort === i ? null : i)}>{i}</button>
            ))}
          </div>
          <div className="row">
            <span className="muted small">{discomfort === null ? '沒有填也可以' : `你選了 ${discomfort}`}</span>
            <span className="grow" />
            <button className="btn" onClick={save}>完成</button>
          </div>
        </Modal>
      )}
      {care && (
        <Modal title="謝謝你願意說出來" onClose={() => setCare(false)}>
          <p>你寫下的話聽起來很不好受。我沒辦法替你判斷什麼，但我想讓你知道有人可以陪你：</p>
          <HelpResources />
          <div className="row"><span className="grow" /><button className="btn" onClick={() => setCare(false)}>我知道了</button></div>
        </Modal>
      )}
      {askText.node}
    </div>
  )
}
