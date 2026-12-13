// 表情線索（可不用）：用前鏡頭拍一下，只在這台裝置上分析臉部動作，照片不保存、不上傳。
// AI 只說看到的動作（例如「嘴角往上」），再問本人：這和你心裡的感覺一樣嗎？本人確認後才記下。
import { useEffect, useRef, useState } from 'react'
import { faceCues, faceQuestion, FACE_CHIPS, type Blend } from './face'
import type { FaceNote } from './store'
import { Modal, MicButton } from './ui'
import { speak } from './guide'

type Landmarker = { detect(img: HTMLCanvasElement): { faceBlendshapes?: { categories: { categoryName: string; score: number }[] }[] }; close(): void }
let loading: Promise<Landmarker> | null = null

/** 第一次用到才下載模型（約 18 MB），之後瀏覽器會快取 */
function loadLandmarker(): Promise<Landmarker> {
  loading ??= (async () => {
    const [{ FaceLandmarker }, loader, wasm] = await Promise.all([
      import('@mediapipe/tasks-vision'),
      import('../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url'),
      import('../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url'),
    ])
    return (await FaceLandmarker.createFromOptions(
      { wasmLoaderPath: loader.default, wasmBinaryPath: wasm.default },
      { baseOptions: { modelAssetPath: new URL('models/face_landmarker.task', document.baseURI).href }, outputFaceBlendshapes: true, runningMode: 'IMAGE', numFaces: 1 },
    )) as unknown as Landmarker
  })()
  loading.catch(() => { loading = null })
  return loading
}

type Stage = 'intro' | 'camera' | 'thinking' | 'ask' | 'words'

export default function FaceCue({ onConfirm, onClose, speakOn }: { onConfirm: (n: FaceNote) => void; onClose: () => void; speakOn: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [stage, setStage] = useState<Stage>('intro')
  const [err, setErr] = useState('')
  const [cues, setCues] = useState<string[]>([])
  const [match, setMatch] = useState('')
  const [words, setWords] = useState('')

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null }
  useEffect(() => stop, [])

  const open = async () => {
    setErr('')
    if (!navigator.mediaDevices?.getUserMedia) { setErr('這個瀏覽器不能用相機。可以直接跳過，不影響其他功能。'); return }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false })
      setStage('camera')
      loadLandmarker().catch(() => {}) // 開相機的同時先載入模型
      requestAnimationFrame(() => { if (video.current && stream.current) { video.current.srcObject = stream.current; video.current.play().catch(() => {}) } })
    } catch {
      setErr('沒有拿到相機權限。沒關係，表情只是輔助，可以直接跳過。')
    }
  }

  const snap = async () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth; c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    stop() // 拍完馬上關相機
    setStage('thinking')
    try {
      const lm = await loadLandmarker()
      const r = lm.detect(c)
      c.width = 0 // 丟掉影像
      const cats = r.faceBlendshapes?.[0]?.categories
      if (!cats) { setErr('沒有找到臉。可以再試一次，或直接跳過。'); setStage('intro'); return }
      const b: Blend = {}
      cats.forEach((x) => { b[x.categoryName] = x.score })
      const cs = faceCues(b)
      setCues(cs)
      setStage('ask')
      speak(faceQuestion(cs), speakOn)
    } catch {
      setErr('表情分析載入失敗（可能網路不穩）。可以直接跳過，不影響其他功能。')
      setStage('intro')
    }
  }

  const close = () => { stop(); onClose() }

  return (
    <Modal title="表情線索（可以不用）" onClose={close}>
      {stage === 'intro' && (
        <>
          <p>如果你願意，可以用前鏡頭拍一下自己的表情，當作一個<b>小線索</b>。</p>
          <ul className="small">
            <li>照片只在這台裝置上分析，<b>不會保存、不會上傳</b>。</li>
            <li>AI 只會說它看到的臉部動作（像「嘴角往上」），<b>不會</b>說你是什麼心情。</li>
            <li>表情是什麼意思，由你決定；你按確認才會記下來。拍完後如果選「不想說」，就什麼都不記。</li>
          </ul>
          {err && <p className="fix-tag">{err}</p>}
          <div className="row"><span className="grow" /><button className="btn ghost" onClick={close}>先不要</button><button className="btn" onClick={open}>📷 打開相機</button></div>
        </>
      )}
      {stage === 'camera' && (
        <>
          <video ref={video} className="face-video" playsInline muted />
          <p className="muted small">準備好就按「拍一下」。不想拍可以直接關掉。</p>
          <div className="row"><span className="grow" /><button className="btn ghost" onClick={close}>取消</button><button className="btn" onClick={snap}>拍一下</button></div>
        </>
      )}
      {stage === 'thinking' && <p className="bubble thinking">看一看臉上的動作…（第一次要下載一下）</p>}
      {stage === 'ask' && (
        <>
          <p className="bubble">{faceQuestion(cues)}</p>
          <div className="chips">
            {FACE_CHIPS.map((c) => <button key={c} className={`chip ${match === c ? 'on' : ''}`} onClick={() => { if (c === '不想說') { close(); return } setMatch(c); setStage('words') }}>{c}</button>)}
          </div>
        </>
      )}
      {stage === 'words' && (
        <>
          <p className="bubble">{match === '一樣' ? '想用幾個字說說那是什麼感覺嗎？不寫也可以。' : '那你心裡真正的感覺比較像什麼？不寫也可以。'}</p>
          <textarea rows={2} value={words} onChange={(e) => setWords(e.target.value)} placeholder="寫一點點，或跳過" />
          <div className="row">
            <MicButton onText={(t) => setWords((w) => w + t)} />
            <span className="grow" />
            <button className="btn" onClick={() => onConfirmNow(match)}>✓ 就這樣記下來</button>
          </div>
        </>
      )}
    </Modal>
  )

  function onConfirmNow(m: string) {
    onConfirm({ cues, match: m, words: words.trim(), at: Date.now() })
    close()
  }
}
