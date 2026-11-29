<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { marked } from 'marked' 
import AboutView from './components/AboutView.vue'
import SolutionsView from './components/SolutionsView.vue'
import PortfolioView from './components/PortfolioView.vue'
import PersonalPortfolioView from './components/Personal-PortfolioView.vue'
import BlogView from './components/BlogView.vue'

function renderMarkdown(content: string) {
  return marked.parse(content)
}

// 5 個主分頁的順序定義
const tabs = ['about', 'solutions', 'home', 'portfolio', 'blog']
const activeTabIndex = ref(0)

// 🌟 區分桌機版與手機版（900px 為界線）
const isMobile = ref(false)
function checkDeviceMode() {
  const wasMobile = isMobile.value
  isMobile.value = window.innerWidth <= 900
  // 若從桌機縮小進入手機版，自動將水平捲軸對齊到當前分頁
  if (!wasMobile && isMobile.value) {
    nextTick(() => {
      if (scrollerRef.value) {
        scrollerRef.value.scrollLeft = activeTabIndex.value * scrollerRef.value.clientWidth
      }
    })
  }
}

const scrollerRef = ref<HTMLElement | null>(null)
const isNavVisible = ref(true)
let lastScrollY = 0
let isClickScrolling = false

// 控制手機版在文章詳情頁時是否凍結橫向滑動
const isScrollLocked = ref(false)
function handleToggleLockScroll(locked: boolean) {
  isScrollLocked.value = locked
}

// 當前頁面的 Banner 中文標題
const currentBannerTitle = computed(() => {
  const tab = tabs[activeTabIndex.value]
  if (tab === 'about') return '關於我'
  if (tab === 'solutions') return '解決方案'
  if (tab === 'home') return '商業精選作品'
  if (tab === 'portfolio') return '個人作品'
  if (tab === 'blog') return '部落格'
  return '關於我'
})

// 點擊頂部導覽按鈕
function changeTabByIndex(index: number) {
  activeTabIndex.value = index
  
  // 🌟 只有在手機版才需要計算水平滑動位置
  if (isMobile.value && scrollerRef.value) {
    isClickScrolling = true
    const pageWidth = scrollerRef.value.clientWidth
    scrollerRef.value.scrollTo({
      left: index * pageWidth,
      behavior: 'smooth'
    })
    setTimeout(() => {
      isClickScrolling = false
    }, 400)
  }

  window.scrollTo({ top: 0, behavior: 'smooth' })

  // 切換頁面後顯示底部快速導覽按鈕組，並重算新頁面內容底部狀態
  nextTick(() => {
    isAtContentBottom.value = 0 >= getCurrentContentBottomY() - 40
    showScrollNav.value = true
  })
}

// 手機版橫向滑動監聽
function handleHorizontalScroll() {
  if (!isMobile.value || isClickScrolling || !scrollerRef.value) return
  const scrollLeft = scrollerRef.value.scrollLeft
  const pageWidth = scrollerRef.value.clientWidth
  if (pageWidth === 0) return

  const newIndex = Math.round(scrollLeft / pageWidth)
  if (newIndex >= 0 && newIndex < tabs.length && newIndex !== activeTabIndex.value) {
    activeTabIndex.value = newIndex

    // 剛左右切換分頁時，顯示底部兩個三角形並重算該頁面內容底部位置
    nextTick(() => {
      isAtContentBottom.value = window.scrollY >= getCurrentContentBottomY() - 40
      showScrollNav.value = true
    })
  }
}

// 控制底部導覽按鈕組（▼ 內容底部 / ▲ 回到頂部）顯示狀態
const showScrollNav = ref(false)
const isAtContentBottom = ref(false)

// 取得當前分頁「實際有內容的最底部」目標 Y 座標
function getCurrentContentBottomY(): number {
  let activeContentEl: HTMLElement | null = null

  if (isMobile.value && scrollerRef.value) {
    // 手機版：抓取當前 activeTabIndex 對應的 section 裡面的實際頁面元件
    const panes = scrollerRef.value.querySelectorAll('.swipe-page-pane')
    const currentPane = panes[activeTabIndex.value] as HTMLElement | undefined
    if (currentPane && currentPane.firstElementChild) {
      activeContentEl = currentPane.firstElementChild as HTMLElement
    }
  } else {
    // 桌機版：抓取目前顯示中的分頁元件
    const desktopContainer = document.querySelector('.desktop-single-container')
    if (desktopContainer) {
      const children = Array.from(desktopContainer.children) as HTMLElement[]
      activeContentEl = children.find((el) => el.style.display !== 'none') || null
    }
  }

  if (!activeContentEl) {
    return document.documentElement.scrollHeight - window.innerHeight
  }

  // 計算該元件實際內容的最底部距離頁面頂端的絕對高度
  const rect = activeContentEl.getBoundingClientRect()
  const contentAbsoluteBottom = rect.top + window.scrollY + activeContentEl.offsetHeight

  // 讓內容最底部剛好停在螢幕可視區域下方（預留 70px 給底部按鈕與呼吸空間）
  const targetY = contentAbsoluteBottom - window.innerHeight + 70
  return Math.max(0, targetY)
}

// 平滑捲動到當前分頁有內容的最底部
function scrollToContentBottom() {
  const targetY = getCurrentContentBottomY()
  window.scrollTo({
    top: targetY,
    behavior: 'smooth'
  })
}

// 平滑捲動回到頁面最上方
function scrollToTop() {
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  })
}

// 智慧偵測垂直滾輪方向與是否已達內容底部
function handleScroll() {
  const currentScrollY = window.scrollY
  const contentBottomY = getCurrentContentBottomY()

  // 判斷是否已經接近或超過該分頁有內容的最底部（誤差 40px 內）
  isAtContentBottom.value = currentScrollY >= contentBottomY - 40

  if (currentScrollY < 50) {
    isNavVisible.value = true
    showScrollNav.value = false
  } else if (currentScrollY > lastScrollY) {
    // 手指往上滑（頁面往下捲動）：隱藏頂部導覽列，並顯示快速跳轉按鈕組
    isNavVisible.value = false
    if (currentScrollY > 180) {
      showScrollNav.value = true
    }
  } else {
    // 手指往下滑（頁面往上捲動）：展開頂部導覽列，自動隱藏按鈕組
    isNavVisible.value = true
    showScrollNav.value = false
  }
  lastScrollY = currentScrollY
}

onMounted(() => { 
  checkDeviceMode()
  window.addEventListener('resize', checkDeviceMode)
  window.addEventListener('scroll', handleScroll) 
  
  if (scrollerRef.value) {
    scrollerRef.value.scrollLeft = 0
  }

  // 背景喚醒 Render 伺服器
  fetch('https://milton-rag-api.onrender.com/').catch(() => {})
})

onUnmounted(() => { 
  window.removeEventListener('resize', checkDeviceMode)
  window.removeEventListener('scroll', handleScroll) 
})

// ==================== Milton AI 助理互動邏輯 ====================
interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

const isChatOpen = ref(false)
const inputMessage = ref('')
const isLoading = ref(false)
const chatMessagesRef = ref<HTMLElement | null>(null)

const messages = ref<ChatMessage[]>([
  {
    role: 'assistant',
    content: '您好！我是 Milton 的個人AI助理。您可以詢問我關於 Milton 的學歷、工作經歷、專業專案等問題！\n\n*(💡 提示：若雲端伺服器處於待機狀態，首次發問需等待約 30~50 秒喚醒，感謝您的耐心等候！)*'
  }
])

let hasPrewarmed = false

function toggleChat() {
  isChatOpen.value = !isChatOpen.value
  if (isChatOpen.value) {
    scrollToBottom()

    if (!hasPrewarmed) {
      hasPrewarmed = true
      fetch('https://milton-rag-api.onrender.com/').catch(() => {})
    }
  }
}

async function scrollToBottom() {
  await nextTick()
  if (chatMessagesRef.value) {
    chatMessagesRef.value.scrollTop = chatMessagesRef.value.scrollHeight
  }
}

async function handleSendMessage() {
  const query = inputMessage.value.trim()
  if (!query || isLoading.value) return

  messages.value.push({ role: 'user', content: query })
  inputMessage.value = ''
  isLoading.value = true
  scrollToBottom()

  try {
    const res = await fetch('https://milton-rag-api.onrender.com/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ message: query })
    })

    if (!res.ok) {
      throw new Error(`伺服器回應錯誤 (${res.status})`)
    }

    const data = await res.json()
    messages.value.push({
      role: 'assistant',
      content: data.answer || '抱歉，目前暫時無法取得回答。'
    })
  } catch (err: any) {
    messages.value.push({
      role: 'assistant',
      content: '目前與雲端 AI 助理連線逾時或失敗，請稍候片刻重新整理後再試一次。'
    })
  } finally {
    isLoading.value = false
    scrollToBottom()
  }
}
</script>

<template>
  <div class="designer-layout">
    
    <nav class="navbar" :class="{ 'nav-hidden': !isNavVisible, 'nav-scrolled': lastScrollY > 20 }">
      <div class="nav-container">
        <div class="nav-logo" @click="changeTabByIndex(0)">
          MILTON HSU
        </div>
        <div class="nav-right-side">
          <div class="nav-menu-horizontal">
            <button :class="{ active: activeTabIndex === 0 }" @click="changeTabByIndex(0)">ABOUT</button>
            <button :class="{ active: activeTabIndex === 1 }" @click="changeTabByIndex(1)">SOLUTIONS</button>
            <button :class="{ active: activeTabIndex === 2 }" @click="changeTabByIndex(2)">
              {{ isMobile ? 'WORK' : 'WORK PORTFOLIO' }}
            </button>
            <button :class="{ active: activeTabIndex === 3 }" @click="changeTabByIndex(3)">
              {{ isMobile ? 'PERSONAL' : 'PERSONAL PORTFOLIO' }}
            </button>
            <button :class="{ active: activeTabIndex === 4 }" @click="changeTabByIndex(4)">BLOG</button>
          </div>
        </div>
      </div>
    </nav>

    <div class="page-banner">
      <div class="banner-overlay"></div>
      <h1 class="banner-title">
        {{ currentBannerTitle }}
      </h1>
    </div>

    <!-- 🌟 模式 A：桌機版（純粹單頁切換，無水平並排容器，縮小視窗絕對不跑版） -->
    <main v-if="!isMobile" class="desktop-single-container">
      <AboutView v-show="activeTabIndex === 0" />
      <SolutionsView v-show="activeTabIndex === 1" />
      <PortfolioView v-show="activeTabIndex === 2" />
      <PersonalPortfolioView v-show="activeTabIndex === 3" />
      <BlogView v-show="activeTabIndex === 4" @toggle-lock-scroll="handleToggleLockScroll" />
    </main>

    <!-- 🌟 模式 B：手機/平板版（保留原本的 5 頁左右滑動切換體驗） -->
    <main 
      v-else
      ref="scrollerRef" 
      class="main-scroller-container" 
      :class="{ 'snap-locked': isScrollLocked }"
      @scroll.passive="handleHorizontalScroll"
    >
      <section class="swipe-page-pane">
        <AboutView />
      </section>

      <section class="swipe-page-pane">
        <SolutionsView />
      </section>

      <section class="swipe-page-pane">
        <PortfolioView />
      </section>

      <section class="swipe-page-pane">
        <PersonalPortfolioView />
      </section>

      <section class="swipe-page-pane blog-page-wrapper">
        <BlogView @toggle-lock-scroll="handleToggleLockScroll" />
      </section>
    </main>

    <footer class="site-footer">
      <div>© 2026 MILTON-HSU All Rights Reserved. 聯絡信箱：m8682906@gmail.com</div>
    </footer>

<!-- 底部正中央快速導覽按鈕組（左：內容最底端 / 右：頁面最頂端） -->
    <transition name="fade-btn">
      <div v-if="showScrollNav" class="scroll-nav-group">
        <button
          class="scroll-circle-btn"
          :disabled="isAtContentBottom"
          title="前往本頁內容最底部"
          aria-label="前往本頁內容最底部"
          @click="scrollToContentBottom"
        >
          <span class="triangle-icon triangle-down">▼</span>
        </button>
        <button
          class="scroll-circle-btn"
          title="回到頁面最上方"
          aria-label="回到頁面最上方"
          @click="scrollToTop"
        >
          <span class="triangle-icon triangle-up">▲</span>
        </button>
      </div>
    </transition>

    <!-- Milton AI 懸浮對話助理 -->
    <div class="milton-ai-widget">
      <transition name="chat-slide">
        <div v-if="isChatOpen" class="milton-chat-card">
          <div class="chat-header">
            <div class="chat-header-title">
              <span class="chat-status-dot"></span>
              <div>
                <div class="title-main">Milton AI 助理</div>
                <div class="title-sub">RAG 履歷即時知識庫</div>
              </div>
            </div>
            <button class="chat-close-btn" @click="toggleChat" title="關閉視窗">✕</button>
          </div>

          <div ref="chatMessagesRef" class="chat-messages-container">
            <div 
              v-for="(msg, mIdx) in messages" 
              :key="mIdx" 
              :class="['chat-bubble-wrapper', msg.role === 'user' ? 'bubble-user-wrap' : 'bubble-bot-wrap']"
            >
              <div class="chat-bubble markdown-body" v-html="renderMarkdown(msg.content)"></div>
            </div>

            <div v-if="isLoading" class="chat-bubble-wrapper bubble-bot-wrap">
              <div class="chat-bubble chat-loading">
                <span class="loading-dot"></span>
                <span class="loading-dot"></span>
                <span class="loading-dot"></span>
              </div>
            </div>
          </div>

          <div class="chat-input-area">
            <input 
              v-model="inputMessage" 
              type="text" 
              placeholder="詢問 Milton 的學歷、經歷、作品..." 
              :disabled="isLoading"
              @keyup.enter="handleSendMessage"
            />
            <button 
              class="chat-send-btn" 
              :disabled="isLoading || !inputMessage.trim()" 
              @click="handleSendMessage"
            >
              發送
            </button>
          </div>
        </div>
      </transition>

      <button class="ai-launcher-btn" :class="{ 'btn-active': isChatOpen }" @click="toggleChat">
        <span v-if="!isChatOpen" class="launcher-icon">💬</span>
        <span v-else class="launcher-icon">✕</span>
        <span v-if="!isChatOpen" class="launcher-label">詢問 AI 助理</span>
      </button>
    </div>

  </div>
</template>

<style scoped>
.designer-layout {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
}

/* 🌟 桌機版單頁容器：乾淨獨立，沒有水平並排 */
.desktop-single-container {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
}

/* 🌟 手機/平板版橫向滑動容器 */
.main-scroller-container {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  width: 100% !important;
  max-width: 100% !important;
  overflow-x: scroll !important;
  overflow-y: hidden !important;
  scroll-snap-type: x mandatory;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x pan-y !important;
  overscroll-behavior-x: contain;
  box-sizing: border-box;
}

.main-scroller-container.snap-locked {
  overflow-x: hidden !important;
  scroll-snap-type: none !important;
  touch-action: pan-y !important;
}

.swipe-page-pane {
  flex: 0 0 100% !important;
  width: 100% !important;
  min-width: 100% !important;
  max-width: 100% !important;
  box-sizing: border-box;
  overflow-y: visible !important;
  overflow-x: hidden;
  scroll-snap-align: start;
  scroll-snap-stop: always;
}

@media (max-width: 768px) {
  .navbar {
    width: 100% !important;
    max-width: 100vw !important;
    height: auto !important;
    min-height: 76px !important;
    padding: 16px 0 8px 0 !important;
    box-sizing: border-box !important;
  }

  .nav-hidden {
    transform: translateY(-100%) !important;
  }

  .nav-container {
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    justify-content: center !important;
    width: 100% !important;
    max-width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    gap: 10px !important;
    box-sizing: border-box !important;
  }

  .nav-logo {
    display: block !important;
    width: 100% !important;
    text-align: center !important;
    margin: 0 auto !important;
    padding: 0 !important;
    font-size: 1.15rem !important;
    font-weight: 800 !important;
    letter-spacing: 0.08em;
  }

  .nav-right-side {
    width: 100%;
    display: flex;
    justify-content: center;
  }

  .nav-social {
    display: none !important;
  }

  .nav-menu-horizontal {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 4px;
    width: 100%;
    padding: 0 14px;
    box-sizing: border-box;
    overflow: visible;
  }

  .nav-menu-horizontal button {
    color: #64748b !important;
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.03em;
    padding: 4px 4px 6px 4px;
    border-bottom: 2.5px solid transparent;
    border-radius: 0 !important;
    outline: none !important;
    white-space: nowrap;
    opacity: 1 !important;
    transition: color 0.2s ease, border-color 0.2s ease;
  }

  .nav-menu-horizontal button:hover {
    opacity: 1 !important;
  }

  .nav-menu-horizontal button.active {
    color: #111111 !important;
    border-bottom: 2.5px solid #15803d !important;
    font-weight: 800;
    opacity: 1 !important;
  }
}

/* 底部正中央快速導覽按鈕組（左 ▼ 內容底部 / 右 ▲ 回到頂部） */
.scroll-nav-group {
  position: fixed;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 999;
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.scroll-circle-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(6px);
  color: #123247;
  border: 1px solid #cbd5e1;
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.14);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  transition: opacity 0.2s ease, background-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
  -webkit-tap-highlight-color: transparent;
}

.scroll-circle-btn:hover:not(:disabled) {
  background: #123247;
  color: #ffffff;
  border-color: #123247;
  transform: translateY(-2px);
}

.scroll-circle-btn:active:not(:disabled) {
  transform: scale(0.92);
}

.scroll-circle-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.triangle-icon {
  font-size: 0.65rem;
  line-height: 1;
}

.triangle-up {
  transform: translateY(-1px);
}

.triangle-down {
  transform: translateY(1px);
}

.fade-btn-enter-active,
.fade-btn-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.fade-btn-enter-from,
.fade-btn-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(10px);
}

@media (max-width: 768px) {
  .scroll-nav-group {
    bottom: 18px;
    gap: 8px;
  }

  .scroll-circle-btn {
    width: 34px;
    height: 34px;
  }
}

.milton-ai-widget {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-family: inherit;
}

.ai-launcher-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: #123247;
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 9999px;
  padding: 12px 20px;
  font-size: 0.92rem;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(18, 50, 71, 0.28);
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}

.ai-launcher-btn:hover {
  background: #15803d;
  transform: translateY(-2px);
  box-shadow: 0 12px 30px rgba(21, 128, 61, 0.35);
}

.ai-launcher-btn.btn-active {
  background: #475569;
  padding: 12px 16px;
}

.launcher-icon {
  font-size: 1.1rem;
}

.milton-chat-card {
  width: 380px;
  height: 520px;
  max-width: calc(100vw - 48px);
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 18px;
  box-shadow: 0 20px 45px rgba(15, 23, 42, 0.16);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  margin-bottom: 14px;
}

.chat-header {
  background: #123247;
  color: #ffffff;
  padding: 14px 18px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 2px solid #15803d;
}

.chat-header-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.chat-status-dot {
  width: 9px;
  height: 9px;
  background: #22c55e;
  border-radius: 50%;
  box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.35);
}

.title-main {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.2;
}

.title-sub {
  font-size: 0.72rem;
  color: #cbd5e1;
  letter-spacing: 0.02em;
}

.chat-close-btn {
  background: transparent;
  border: none;
  color: #94a3b8;
  font-size: 1.2rem;
  cursor: pointer;
  padding: 4px;
  line-height: 1;
  transition: color 0.15s ease;
}

.chat-close-btn:hover {
  color: #ffffff;
}

.chat-messages-container {
  flex: 1;
  padding: 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #f8fafc;
}

.chat-bubble-wrapper {
  display: flex;
  width: 100%;
}

.bubble-user-wrap {
  justify-content: flex-end;
}

.bubble-bot-wrap {
  justify-content: flex-start;
}

.chat-bubble {
  max-width: 82%;
  padding: 10px 14px;
  border-radius: 14px;
  font-size: 0.9rem;
  line-height: 1.5;
  white-space: normal;
  word-break: break-word;
}

.bubble-user-wrap .chat-bubble {
  background: #123247;
  color: #ffffff;
  border-bottom-right-radius: 4px;
}

.bubble-bot-wrap .chat-bubble {
  background: #ffffff;
  color: #1e293b;
  border: 1px solid #e2e8f0;
  border-bottom-left-radius: 4px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
}

.chat-bubble.markdown-body :deep(p) {
  margin: 0 0 0.1rem 0;
}

.chat-bubble.markdown-body :deep(p:last-child) {
  margin-bottom: 0 !important;
}

.chat-bubble.markdown-body :deep(ul),
.chat-bubble.markdown-body :deep(ol) {
  margin: 0.3rem 0;
  padding-left: 1.2rem;
}

.chat-bubble.markdown-body :deep(ul:last-child),
.chat-bubble.markdown-body :deep(ol:last-child) {
  margin-bottom: 0 !important;
}

.chat-bubble.markdown-body :deep(li) {
  margin-bottom: 0.1rem;
}

.chat-bubble.markdown-body :deep(strong) {
  font-weight: 700;
  color: #0f172a;
}

.bubble-user-wrap .chat-bubble.markdown-body :deep(strong) {
  color: #ffffff;
}

.chat-loading {
  display: flex;
  gap: 5px;
  padding: 12px 16px;
  align-items: center;
}

.loading-dot {
  width: 6px;
  height: 6px;
  background: #15803d;
  border-radius: 50%;
  animation: typingBounce 1.4s infinite ease-in-out both;
}

.loading-dot:nth-child(1) { animation-delay: -0.32s; }
.loading-dot:nth-child(2) { animation-delay: -0.16s; }

@keyframes typingBounce {
  0%, 80%, 100% { transform: scale(0); }
  40% { transform: scale(1); }
}

.chat-input-area {
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
  width: 100% !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
  padding: 10px 12px !important;
  background: #ffffff !important;
  border-top: 1px solid #e2e8f0 !important;
}

.chat-input-area input {
  flex: 1 1 0% !important;
  min-width: 0 !important;
  width: 100% !important;
  height: 40px !important;
  box-sizing: border-box !important;
  padding: 0 10px !important;
  border: 1px solid #cbd5e1 !important;
  border-radius: 8px !important;
  font-size: 16px !important;
  outline: none !important;
  transition: border-color 0.2s ease !important;
}

.chat-input-area input:focus {
  border-color: #15803d !important;
}

.chat-send-btn {
  flex: 0 0 54px !important;
  width: 54px !important;
  height: 40px !important;
  box-sizing: border-box !important;
  white-space: nowrap !important;
  background: #15803d !important;
  color: #ffffff !important;
  border: none !important;
  border-radius: 8px !important;
  padding: 0 !important;
  font-size: 14px !important;
  font-weight: 700 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  transition: background 0.2s ease !important;
}

.chat-send-btn:hover:not(:disabled) {
  background: #166534 !important;
}

.chat-send-btn:disabled {
  opacity: 0.5 !important;
  cursor: not-allowed !important;
}

.chat-slide-enter-active,
.chat-slide-leave-active {
  transition: all 0.28s cubic-bezier(0.16, 1, 0.3, 1);
}

.chat-slide-enter-from,
.chat-slide-leave-to {
  opacity: 0;
  transform: translateY(16px) scale(0.96);
}

@media (max-width: 768px) {
  .milton-ai-widget {
    bottom: 20px !important;
    right: 16px !important;
  }

  .ai-launcher-btn {
    width: 50px !important;
    height: 50px !important;
    padding: 0 !important;
    justify-content: center !important;
    border-radius: 50% !important;
  }

  .launcher-label {
    display: none !important;
  }

  .launcher-icon {
    font-size: 1.3rem !important;
    line-height: 1 !important;
  }

  .milton-chat-card {
    width: 290px !important;
    max-width: calc(100vw - 32px) !important;
    height: 380px !important;
    max-height: 52vh !important;
    margin-bottom: 10px !important;
    border-radius: 16px !important;
    box-shadow: 0 10px 25px rgba(15, 23, 42, 0.22) !important;
  }
}
</style>

<style>
/* 🌟 全局鎖定右側垂直捲軸軌道空間：防止切換分類或文章數較少時，捲軸消失導致整個網頁往右位移 */
html {
  overflow-y: scroll;
  scrollbar-gutter: stable;
}
</style>