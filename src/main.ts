import { createApp } from 'vue'
import font400 from '@fontsource/noto-sans-tc/400.css?inline'
import font500 from '@fontsource/noto-sans-tc/500.css?inline'
import font600 from '@fontsource/noto-sans-tc/600.css?inline'
import font700 from '@fontsource/noto-sans-tc/700.css?inline'
import font800 from '@fontsource/noto-sans-tc/800.css?inline'
import './style.css'
import App from './App.vue'

// 1. 注入本機思源黑體
const style = document.createElement('style')
style.textContent = [font400, font500, font600, font700, font800]
    .join('\n')
    .replace(/font-display:\s*swap/g, 'font-display: block')
document.head.appendChild(style)

// 2. 掛載 Vue 應用程式
const app = createApp(App)
app.mount('#app')

// 3. 等思源黑體完全就緒後，平滑淡出「載入中...」遮罩
document.fonts.ready.then(() => {
    const loader = document.getElementById('app-loader')
    if (!loader) return
    requestAnimationFrame(() => {
        loader.classList.add('is-hidden')
        setTimeout(() => loader.remove(), 500)
    })
})