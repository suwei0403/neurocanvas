import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

// 標題用的圓體（粉圓 Huninn，SIL OFL）：非同步載入，不擋住第一次畫面；只會下載用到的字
import('@fontsource/huninn')

createRoot(document.getElementById('root')!).render(<App />)
