// 共用小元件：語音輸入、彈窗、求助資源
import { useEffect, useRef, useState, type ReactNode } from 'react'

type SR = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onend: () => void; onerror: (e: { error: string }) => void }

export const canListen = () => !!((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition)

/** 按一下開始說話，說完自動轉成文字 */
export function MicButton({ onText, label = '🎤 用說的' }: { onText: (t: string) => void; label?: string }) {
  const [on, setOn] = useState(false)
  const rec = useRef<SR | null>(null)
  if (!canListen()) return <button className="btn ghost" disabled title="這個瀏覽器不支援語音輸入，建議用 Chrome 或 Edge">🎤 不支援</button>
  const toggle = () => {
    if (on) { rec.current?.stop(); return }
    const C = ((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as new () => SR
    const r = new C()
    r.lang = 'zh-TW'
    r.interimResults = false
    r.continuous = false
    r.onresult = (e) => {
      let t = ''
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript
      if (t) onText(t)
    }
    r.onend = () => setOn(false)
    r.onerror = (e) => { setOn(false); if (e.error === 'not-allowed') alert('需要允許麥克風，才能用說的。') }
    rec.current = r
    r.start()
    setOn(true)
  }
  return <button className={`btn ${on ? 'rec' : 'ghost'}`} onClick={toggle} type="button">{on ? '● 正在聽…再按一下停止' : label}</button>
}

export function Modal({ title, children, onClose, wide }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="x" onClick={onClose} aria-label="關閉">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function HelpResources() {
  return (
    <div className="help">
      <p>你不需要一個人撐著。下面這些地方都有人願意聽，<b>免付費、24 小時</b>：</p>
      <ul>
        <li><b>1925</b> 安心專線（衛福部）</li>
        <li><b>1995</b> 生命線</li>
        <li><b>1980</b> 張老師專線</li>
        <li>如果現在有立即危險，請打 <b>119</b> 或 <b>110</b>。</li>
      </ul>
      <p className="muted">也可以直接把這個畫面給身邊信任的大人看。到「表達卡」可以把想說的話傳給家人或輔導老師。</p>
    </div>
  )
}

/** 簡易文字輸入彈窗（取代 prompt，支援語音） */
export function useAskText() {
  const [ask, setAsk] = useState<{ title: string; resolve: (v: string | null) => void } | null>(null)
  const [val, setVal] = useState('')
  const open = (title: string) => new Promise<string | null>((resolve) => { setVal(''); setAsk({ title, resolve }) })
  const close = (v: string | null) => { ask?.resolve(v); setAsk(null) }
  const node = ask ? (
    <Modal title={ask.title} onClose={() => close(null)}>
      <textarea autoFocus value={val} onChange={(e) => setVal(e.target.value)} rows={3} placeholder="寫一點點就好" />
      <div className="row">
        <MicButton onText={(t) => setVal((v) => v + t)} />
        <span className="grow" />
        <button className="btn ghost" onClick={() => close(null)}>取消</button>
        <button className="btn" onClick={() => close(val)}>放上去</button>
      </div>
    </Modal>
  ) : null
  return { open, node }
}
