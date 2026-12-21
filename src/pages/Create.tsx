// ① 多模態創作畫布 ＋ ② 畫意梳理與本人確認
import { useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Canvas, { usePenMode, type Tool } from '../Canvas'
import { getState, setState, uid, emptyModalities, type El, type Entry, type Meaning, type Rect, type Brush } from '../store'
import { thumbnail, shrinkImage, cropRegion, W, H } from '../render'
import { askAI, useAiMode } from '../ai'
import { PALETTE, STICKERS, describeRegion, firstQuestion, followUp, summarize, speak, needsCare, seenText, type RegionInfo, type Step } from '../guide'
import { MicButton, Modal, HelpResources, useAskText } from '../ui'
import { createMeter, nudgeText, tenseWord, type Gesture } from '../calm'
import { CalmNudge, openBreathe } from '../Breathe'
import FaceCue from '../FaceCue'
import type { FaceNote } from '../store'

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

/** 工具列上的一顆按鈕：大圖示＋小字，選到時底色會滑過去 */
function RailBtn({ on, icon, label, onClick, disabled }: { on?: boolean; icon: string; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button className={`rt ${on ? 'on' : ''}`} onClick={onClick} disabled={disabled} aria-pressed={on} title={label}>
      {on && <motion.span layoutId="tool-pill" className="rt-pill" transition={{ type: 'spring', duration: 0.35, bounce: 0.15 }} />}
      <span className="rt-ic" aria-hidden="true">{icon}</span><span className="rt-label">{label}</span>
    </button>
  )
}

export function AiBadge() {
  const m = useAiMode()
  if (m === 'llm') return <span className="aibadge on" title="由 Claude 語言模型產生提問">Claude</span>
  if (m === 'local') return <span className="aibadge" title="沒有連上語言模型，使用固定的提問規則">本機規則版</span>
  return null
}

/** 換頁再回來也記得「剛剛提醒過」，才不會一直跳出來 */
const meter = createMeter()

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
  const [faces, setFaces] = useState<FaceNote[]>(existing?.faces ?? [])
  const [faceOpen, setFaceOpen] = useState(false)
  const [nudge, setNudge] = useState<{ text: string; from: 'draw' | 'word' } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const askText = useAskText()
  const [tray, setTray] = useState(false)
  const pen = usePenMode()
  const [lastSticker, setLastSticker] = useState(STICKERS[0].emoji)

  // ── 需要緩一緩的時候：輕輕提醒可以呼吸（設定裡可以關掉） ──
  const onGesture = (g: Gesture) => {
    if (settings.calmNudge && !nudge && meter.add(g)) setNudge({ text: nudgeText({ kind: 'draw' }), from: 'draw' })
  }
  /** 寫到緊繃的字詞；寫到關懷字詞時改顯示求助資源，不疊兩個 */
  const checkWords = (t: string) => {
    if (needsCare(t)) { setCare(true); meter.quiet(); return }
    const w = tenseWord(t)
    if (w && settings.calmNudge && !meter.isQuiet()) { meter.quiet(); setNudge({ text: nudgeText({ kind: 'word', word: w }), from: 'word' }) }
  }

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
    checkWords(a.free)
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
    checkWords(t)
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
      elements: els, thumb, meanings, notes, modalities: mod, discomfort, faces,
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

  const isBrush = tool.t === 'brush' || tool.t === 'text'
  const stickerOn = tool.t === 'sticker'
  const stepNo = !ask ? 0 : ask.stage === 'kind' ? 1 : ask.stage === 'follow' ? 2 : 3

  return (
    <div className="studio">
      {/* 工具列：一直在畫布左邊，像真的筆筒 */}
      <div className="rail-tools" role="toolbar" aria-label="畫畫工具">
        {BRUSHES.map((b) => (
          <RailBtn key={b.b} on={isOn({ t: 'brush', brush: b.b })} icon={b.icon} label={b.name} onClick={() => { setTray(false); setTool({ t: 'brush', brush: b.b }) }} />
        ))}
        <RailBtn on={tool.t === 'eraser'} icon="🧽" label="橡皮擦" onClick={() => { setTray(false); setTool({ t: 'eraser' }) }} />
        <span className="rt-sep" />
        <RailBtn on={stickerOn} icon={stickerOn ? (tool as { emoji: string }).emoji : '🌈'} label="貼圖" onClick={() => { setTray((v) => !v || !stickerOn); setTool({ t: 'sticker', emoji: stickerOn ? (tool as { emoji: string }).emoji : lastSticker }) }} />
        <RailBtn on={tool.t === 'text'} icon="🔤" label="文字" onClick={() => { setTray(false); setTool({ t: 'text' }) }} />
        <RailBtn icon="📷" label="照片" onClick={() => { setTray(false); fileRef.current?.click() }} />
        <RailBtn on={tool.t === 'move'} icon="✋" label="移動" onClick={() => { setTray(false); setTool({ t: 'move' }) }} />
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addPhoto(e.target.files?.[0]); e.target.value = '' }} />
        <span className="rt-sep" />
        <RailBtn icon="↶" label="上一步" onClick={doUndo} disabled={!undo.length} />
        <RailBtn icon="↷" label="下一步" onClick={doRedo} disabled={!redo.length} />

        <AnimatePresence>
          {tray && stickerOn && (
            <motion.div className="tray" role="dialog" aria-label="選一個貼圖"
              initial={{ opacity: 0, x: -8, scale: 0.97 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -4, scale: 0.98, transition: { duration: 0.12 } }}>
              <p className="tray-title">選一個貼圖，再點畫布放上去</p>
              <div className="stickers">
                {STICKERS.map((s) => (
                  <button key={s.emoji} title={s.name} aria-label={s.name} className={`st ${isOn({ t: 'sticker', emoji: s.emoji }) ? 'on' : ''}`}
                    onClick={() => { setLastSticker(s.emoji); setTool({ t: 'sticker', emoji: s.emoji }); setTray(false) }}>{s.emoji}</button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <section className="stage">
        <div className="stage-bar">
          <input className="title-in" placeholder="畫的名字（可以不取）" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="畫的名字" />
          <button className={`btn talk ${tool.t === 'region' ? 'on' : ''}`} onClick={() => { setTray(false); setTool({ t: 'region' }) }}>
            ⬚ 圈一塊，和 AI 夥伴聊聊
          </button>
          <button className="btn save" onClick={() => setSaving(true)} disabled={!els.length && !notes.length && !faces.length}>存起來</button>
        </div>

        <div className="board-wrap">
          <AnimatePresence>
            {tool.t === 'region' && !ask && (
              <motion.div key="tip" className="float-tip" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
                在畫上拖拉，框出你想說說看的地方
              </motion.div>
            )}
            {tool.t === 'move' && selected && (
              <motion.button key="del" className="float-tip del" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
                onClick={() => { change(els.filter((e) => e.id !== selected)); setSelected(null) }}>🗑 刪掉選到的</motion.button>
            )}
          </AnimatePresence>
          <Canvas
            els={els} onChange={change} tool={tool} color={color} width={width}
            marks={marks} onRegion={startAsk} selected={tool.t === 'move' ? selected : null} onSelect={setSelected}
            onAskText={() => askText.open('想放上什麼字？')}
            penOnly={pen.penOnly} onPen={pen.onPen} onGesture={onGesture}
          />
          <AnimatePresence>
            {nudge && <CalmNudge key="calm" text={nudge.text} onYes={() => { const f = nudge.from; setNudge(null); openBreathe(f, true) }} onNo={() => setNudge(null)} />}
          </AnimatePresence>
          {!els.length && tool.t !== 'region' && <p className="board-hint" aria-hidden="true">隨便畫一筆就好，沒有對錯</p>}
        </div>

        {/* 顏色台：放在畫布正下方，手不用移很遠 */}
        <div className={`dock ${isBrush || tool.t === 'eraser' ? '' : 'dim'}`}>
          <div className="swatches" role="radiogroup" aria-label="顏色">
            {PALETTE.map(([hex, name]) => (
              <button key={hex} title={name} aria-label={name} role="radio" aria-checked={color === hex} className={`sw ${color === hex ? 'on' : ''}`} style={{ background: hex }}
                onClick={() => { setColor(hex); if (tool.t !== 'brush' && tool.t !== 'text') setTool({ t: 'brush', brush: 'crayon' }) }} />
            ))}
          </div>
          <span className="dock-sep" />
          <label className="size">
            <span className="sr">粗細</span>
            <span className="size-dot" style={{ width: Math.max(6, width * 0.8), height: Math.max(6, width * 0.8), background: color }} aria-hidden="true" />
            <input type="range" min={3} max={40} value={width} onChange={(e) => setWidth(+e.target.value)} aria-label={tool.t === 'eraser' ? '橡皮擦大小' : '筆的粗細'} />
          </label>
          {pen.hasPen && (
            <>
              <span className="dock-sep" />
              <button className={`pen-toggle ${pen.penOnly ? 'on' : ''}`} onClick={() => pen.setPenOnly(!pen.penOnly)} aria-pressed={pen.penOnly}
                title={pen.penOnly ? '手掌、手指碰到畫布不會畫' : '手指也可以畫'}>
                ✏️ {pen.penOnly ? '只用觸控筆畫' : '手指也能畫'}
              </button>
            </>
          )}
        </div>
        <p className="ethic">AI 夥伴只會描述看得到的東西、問問題。它<b>不會</b>說「塗紅色代表你很暴躁」這種話——你說的才算數。</p>
      </section>

      <aside className="side">
        <div className="card ai-card">
          <div className="ai-head">
            <h4>🫧 AI 夥伴 <AiBadge /></h4>
            {ask && (
              <ol className="steps" aria-label="聊天進度">
                {['是什麼', '多說一點', '你確認'].map((t, i) => <li key={t} className={stepNo > i ? 'done' : ''} aria-current={stepNo === i + 1 ? 'step' : undefined}>{t}</li>)}
              </ol>
            )}
          </div>
          <AnimatePresence mode="wait" initial={false}>
            {ask?.thinking ? (
              <motion.p key="think" className="bubble thinking" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <span className="dots" aria-hidden="true"><i /><i /><i /></span> 想一想怎麼問你比較好…
              </motion.p>
            ) : !ask ? (
              <motion.div key="idle" className="ai-idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <p className="muted">想說說畫裡的某個地方嗎？按上面的<b>「圈一塊」</b>框起來，我會問你一點點問題。不想說也完全沒關係。</p>
              </motion.div>
            ) : ask.stage !== 'confirm' ? (
              <motion.div key={`q-${ask.stage}`} className="ask" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
                {ask.image && <img className="ask-crop" src={ask.image} alt="你圈起來的地方" />}
                <p className="bubble">{ask.step.question}</p>
                {ask.step.hint && <p className="muted small">{ask.step.hint}</p>}
                <div className="chips">
                  {ask.step.chips.map((c, i) => {
                    const on = ask.stage === 'follow' && ask.picks.includes(c)
                    return (
                      <motion.button key={c} className={`chip ${on ? 'on' : ''}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i }} whileTap={{ scale: 0.95 }} onClick={() => {
                        if (ask.stage === 'kind') pickKind(c)
                        else if (ask.step.multi) setAsk({ ...ask, picks: on ? ask.picks.filter((p) => p !== c) : [...ask.picks, c] })
                        else setAsk({ ...ask, picks: on ? [] : [c] })
                      }}>{c}</motion.button>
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
              </motion.div>
            ) : (
              <motion.div key="confirm" className="ask" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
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
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {meanings.length > 0 && (
          <div className="card">
            <h4>已確認的畫意 <span className="count">{meanings.length}</span></h4>
            <ol className="meanings">
              <AnimatePresence initial={false}>
                {meanings.map((m) => (
                  <motion.li key={m.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                    {m.answer}
                    <button className="link" onClick={() => setMeanings((ms) => ms.filter((x) => x.id !== m.id))}>刪除</button>
                  </motion.li>
                ))}
              </AnimatePresence>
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
        <div className="card">
          <h4>表情線索 <span className="muted small">（可以不用）</span></h4>
          <p className="muted small">拍一下自己的表情當小線索。只在這台裝置分析、不存照片；表情是什麼意思由你說。</p>
          <button className="btn sm ghost" onClick={() => setFaceOpen(true)}>📷 用表情當線索</button>
          {faces.length > 0 && (
            <ul className="notes">
              {faces.map((f, i) => (
                <li key={f.at}>🙂 {f.cues.length ? f.cues.join('、') : '沒有明顯動作'} → 你說「{f.match}」{f.words && `：${f.words}`}
                  <button className="link" onClick={() => setFaces((fs) => fs.filter((_, j) => j !== i))}>刪除</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
      {faceOpen && <FaceCue speakOn={settings.speak} onClose={() => setFaceOpen(false)} onConfirm={(f) => { checkWords(f.words); setFaces((fs) => [...fs, f]) }} />}

      {saving && (
        <Modal title="存起來之前" onClose={() => setSaving(false)}>
          <p>如果願意，用 0～10 說說你<b>現在身體或心裡不舒服的程度</b>（0 是完全不會，10 是非常難受）。可以跳過。</p>
          <div className="scale">
            {Array.from({ length: 11 }, (_, i) => (
              <button key={i} className={`n ${discomfort === i ? 'on' : ''}`} onClick={() => setDiscomfort(discomfort === i ? null : i)}>{i}</button>
            ))}
          </div>
          {discomfort !== null && discomfort >= 7 && (
            <div className="calm-inline">
              <span className="calm-orb" aria-hidden="true" />
              <p>{nudgeText({ kind: 'score', score: discomfort })}</p>
              <button className="btn sm ghost" onClick={() => { save(); openBreathe('score', true) }}>存好，然後呼吸</button>
            </div>
          )}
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
