import { useState } from 'react'
import Create from './pages/Create'
import Sandbox from './pages/Sandbox'
import Records from './pages/Records'
import Cards from './pages/Cards'
import Receiver from './pages/Receiver'
import Trends from './pages/Trends'
import { Bsrs, Situations } from './pages/Check'
import Settings from './pages/Settings'
import { Modal, HelpResources } from './ui'
import { useStore } from './store'

const NAV = [
  ['home', '🏡 首頁'],
  ['create', '🎨 畫畫'],
  ['records', '🗂 我的紀錄'],
  ['cards', '💌 表達卡'],
  ['bsrs', '🌡 心情溫度計'],
  ['situations', '📍 情境紀錄'],
  ['trends', '📈 趨勢'],
  ['receiver', '👪 接收者'],
  ['settings', '⚙ 設定'],
] as const

function Home({ go }: { go: (p: string) => void }) {
  const name = useStore((s) => s.settings.nickname)
  return (
    <div className="home">
      <h1>繪療 NeuroCanvas<span>｜畫，也是話</span></h1>
      <p className="lead">{name ? `${name}，` : ''}說不出口也沒關係。先畫一筆、說一點點，我們慢慢來。</p>
      <div className="flow">
        {['表達', 'AI 提問釐清', '本人確認', '趨勢整理', '真人支持'].map((s, i) => (
          <span key={s}>{i > 0 && <em>→</em>}<b>{s}</b></span>
        ))}
      </div>
      <div className="tiles">
        <button onClick={() => go('create')}><b>🎨 先畫一筆</b><span>蠟筆、水彩、貼圖、照片、文字、語音都可以</span></button>
        <button onClick={() => go('records')}><b>🌱 現在 → 希望</b><span>把畫裡的東西搬一搬，找出真正的需求</span></button>
        <button onClick={() => go('cards')}><b>💌 讓對方懂我</b><span>做成表達卡，對方回述、你來確認</span></button>
        <button onClick={() => go('bsrs')}><b>🌡 心情溫度計</b><span>BSRS-5，一分鐘了解最近的自己</span></button>
      </div>
      <p className="promise">AI 不猜心，解釋權在你手上。只有你確認過的內容，才會被記下來。</p>
      <p className="disclaimer">本系統是情緒表達與陪伴的學生研究原型，不提供醫療診斷。需要時請尋求專業協助。</p>
    </div>
  )
}

export default function App() {
  const [route, setRoute] = useState<{ page: string; id: string | null; key: number }>({ page: 'home', id: null, key: 0 })
  const [help, setHelp] = useState(false)
  const go = (page: string, id?: string) => setRoute((r) => ({ page, id: id ?? null, key: r.key + 1 }))

  let body
  switch (route.page) {
    case 'create': body = <Create key={route.key} entryId={route.id} onDone={() => go('records')} />; break
    case 'sandbox': body = route.id ? <Sandbox key={route.key} entryId={route.id} onDone={() => go('records')} /> : null; break
    case 'records': body = <Records go={go} />; break
    case 'cards': body = <Cards key={route.key} entryId={route.id} />; break
    case 'receiver': body = <Receiver />; break
    case 'trends': body = <Trends />; break
    case 'bsrs': body = <Bsrs />; break
    case 'situations': body = <Situations />; break
    case 'settings': body = <Settings />; break
    default: body = <Home go={go} />
  }

  return (
    <div className="app">
      <header className="top">
        <button className="brand" onClick={() => go('home')}>🎨 繪療 <small>NeuroCanvas</small></button>
        <nav>
          {NAV.slice(1).map(([k, l]) => (
            <button key={k} className={route.page === k || (k === 'records' && route.page === 'sandbox') ? 'on' : ''} onClick={() => go(k)}>{l}</button>
          ))}
        </nav>
      </header>
      <main>{body}</main>
      <button className="sos" onClick={() => setHelp(true)}>🤝 我需要有人陪</button>
      {help && <Modal title="我需要有人陪" onClose={() => setHelp(false)}><HelpResources /></Modal>}
    </div>
  )
}
