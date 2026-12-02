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
const STORAGE_TAB_KEY = 'milton_active_tab'

function getInitialTabIndex(): number {
  if (typeof window === 'undefined') return 0
  // 1. 優先讀取網址 hash（例如 #blog、#portfolio）
  const hashName = window.location.hash.replace('#', '').trim().toLowerCase()
  const hashIdx = tabs.indexOf(hashName)
  if (hashIdx !== -1) return hashIdx

  // 2. 其次讀取同一個瀏覽器分頁階段紀錄的上次頁面
  const saved = sessionStorage.getItem(STORAGE_TAB_KEY)
  if (saved !== null) {
    const parsed = Number(saved)
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed < tabs.length) {
      return parsed
    }
  }
  return 0
}

const activeTabIndex = ref(getInitialTabIndex())

// 🌟 區分桌機版與手機版（900px 為界線）
const isMobile = ref(typeof window !== 'undefined' ? window.innerWidth <= 900 : false)
function checkDeviceMode() {
  const wasMobile = isMobile.value
  isMobile.value = window.innerWidth <= 900

  if (!wasMobile && isMobile.value) {
    // 從桌機進入手機版：對齊水平捲軸，並重置外層 window 捲動
    window.scrollTo(0, 0)
    nextTick(() => {
      if (scrollerRef.value) {
        scrollerRef.value.scrollLeft = activeTabIndex.value * scrollerRef.value.clientWidth
      }
      syncBottomNavState()
    })
  } else if (wasMobile && !isMobile.value) {
    // 回到桌機版：確保導覽列展開
    isNavVisible.value = true
    nextTick(() => syncBottomNavState())
  }
}

// 🌟 偵測使用者是否用兩指放大瀏覽器視窗（Visual Viewport > 1）
const isPinchZoomed = ref(false)
function handleVisualViewportResize() {
  if (!window.visualViewport) return
  isPinchZoomed.value = window.visualViewport.scale > 1.03
}

const scrollerRef = ref<HTMLElement | null>(null)
const isNavVisible = ref(true)
const isNavScrolled = ref(false)
const lastPaneScrollTop = ref<number[]>([0, 0, 0, 0, 0])
let isClickScrolling = false
let clickScrollTimer: ReturnType<typeof setTimeout> | null = null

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
  if (tab === 'home') return '工作專案'
  if (tab === 'portfolio') return '個人作品'
  if (tab === 'blog') return '部落格'
  return '關於我'
})

// 取得目前作用中的手機版獨立捲動容器（.swipe-page-pane）
function getActivePaneEl(index = activeTabIndex.value): HTMLElement | null {
  if (!scrollerRef.value) return null
  const panes = scrollerRef.value.querySelectorAll('.swipe-page-pane')
  return (panes[index] as HTMLElement) || null
}

// 同步更新底部按鈕組（▼ / ▲）與導覽列陰影狀態
function syncBottomNavState() {
  if (isMobile.value) {
    const pane = getActivePaneEl()
    if (!pane) return
    const currentTop = pane.scrollTop
    const maxScroll = Math.max(0, pane.scrollHeight - pane.clientHeight)
    isAtContentBottom.value = currentTop >= maxScroll - 30
    isNavScrolled.value = currentTop > 20
  } else {
    const currentScrollY = window.scrollY
    const contentBottomY = getDesktopContentBottomY()
    isAtContentBottom.value = currentScrollY >= contentBottomY - 40
    isNavScrolled.value = currentScrollY > 20
  }
}

// 紀錄目前分頁到 sessionStorage 並同步網址 hash（不產生多餘歷史紀錄）
function persistActiveTab(index: number) {
  sessionStorage.setItem(STORAGE_TAB_KEY, String(index))
  const tabName = tabs[index]
  if (tabName && window.location.hash !== `#${tabName}`) {
    window.history.replaceState(null, '', `#${tabName}`)
  }
}

// 點擊頂部導覽按鈕
function changeTabByIndex(index: number) {
  const isSameTab = activeTabIndex.value === index
  activeTabIndex.value = index
  persistActiveTab(index)
  isNavVisible.value = true

if (isMobile.value && scrollerRef.value) {
    isClickScrolling = true
    if (clickScrollTimer) clearTimeout(clickScrollTimer)
    scrollerRef.value.classList.add('is-programmatic-scrolling')

    const pageWidth = scrollerRef.value.clientWidth
    scrollerRef.value.scrollTo({
      left: index * pageWidth,
      behavior: 'smooth'
    })
    clickScrollTimer = setTimeout(() => {
      isClickScrolling = false
      scrollerRef.value?.classList.remove('is-programmatic-scrolling')
    }, 450)

    // 若點擊的是「目前已經在看的分頁」或頂部導覽列，貼心平滑捲回該分頁最上方
    const targetPane = getActivePaneEl(index)
    if (targetPane && (isSameTab || targetPane.scrollTop > 0)) {
      targetPane.scrollTo({ top: 0, behavior: 'smooth' })
      lastPaneScrollTop.value[index] = 0
    }
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  nextTick(() => {
    syncBottomNavState()
    showScrollNav.value = true
  })
}

// 手機版橫向滑動監聽（Threads 風格：各分頁保留各自獨立垂直位置，零跳躍、零截斷）
function handleHorizontalScroll() {
  if (!isMobile.value || isClickScrolling || !scrollerRef.value) return
  const scrollLeft = scrollerRef.value.scrollLeft
  const pageWidth = scrollerRef.value.clientWidth
  if (pageWidth === 0) return

const newIndex = Math.round(scrollLeft / pageWidth)
  if (newIndex >= 0 && newIndex < tabs.length && newIndex !== activeTabIndex.value) {
    activeTabIndex.value = newIndex
    persistActiveTab(newIndex)
    // 切換分頁時自動展開頂端導覽列，讓使用者隨時掌握目前所在分頁
    isNavVisible.value = true

    nextTick(() => {
      syncBottomNavState()
      const pane = getActivePaneEl(newIndex)
      if (pane && pane.scrollTop > 180) {
        showScrollNav.value = true
      }
    })
  }
}

// 🌟 手機版：各分頁獨立垂直捲動監聽
function handlePaneScroll(index: number, e: Event) {
  if (!isMobile.value || index !== activeTabIndex.value) return
  const pane = e.target as HTMLElement
  const currentTop = pane.scrollTop
  const prevTop = lastPaneScrollTop.value[index] || 0
  const maxScroll = Math.max(0, pane.scrollHeight - pane.clientHeight)

  isNavScrolled.value = currentTop > 20
  isAtContentBottom.value = currentTop >= maxScroll - 30

  if (currentTop < 50) {
    isNavVisible.value = true
    showScrollNav.value = false
  } else if (currentTop > prevTop) {
    // 往下看內容：自動收起頂部導覽列，顯示快速導覽雙三角形
    isNavVisible.value = false
    if (currentTop > 180) {
      showScrollNav.value = true
    }
  } else if (currentTop < prevTop) {
    // 往回滑：展開頂部導覽列，隱藏雙三角形
    isNavVisible.value = true
    showScrollNav.value = false
  }

  lastPaneScrollTop.value[index] = currentTop
}

// 控制底部導覽按鈕組（▼ 內容底部 / ▲ 回到頂部）顯示狀態
const showScrollNav = ref(false)
const isAtContentBottom = ref(false)

// 桌機版：取得當前分頁「實際有內容的最底部」目標 Y 座標
function getDesktopContentBottomY(): number {
  let activeContentEl: HTMLElement | null = null
  const desktopContainer = document.querySelector('.desktop-single-container')
  if (desktopContainer) {
    const children = Array.from(desktopContainer.children) as HTMLElement[]
    activeContentEl = children.find((el) => el.style.display !== 'none') || null
  }

  if (!activeContentEl) {
    return document.documentElement.scrollHeight - window.innerHeight
  }

  const rect = activeContentEl.getBoundingClientRect()
  const contentAbsoluteBottom = rect.top + window.scrollY + activeContentEl.offsetHeight
  const targetY = contentAbsoluteBottom - window.innerHeight + 70
  return Math.max(0, targetY)
}

// 平滑捲動到當前分頁有內容的最底部（手機版直接捲到該分頁 Footer 盡頭）
function scrollToContentBottom() {
  if (isMobile.value) {
    const pane = getActivePaneEl()
    if (pane) {
      pane.scrollTo({
        top: pane.scrollHeight,
        behavior: 'smooth'
      })
    }
    return
  }

  const targetY = getDesktopContentBottomY()
  window.scrollTo({
    top: targetY,
    behavior: 'smooth'
  })
}

// 平滑捲動回到頁面最上方
function scrollToTop() {
  if (isMobile.value) {
    const pane = getActivePaneEl()
    if (pane) {
      pane.scrollTo({
        top: 0,
        behavior: 'smooth'
      })
    }
    return
  }

  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  })
}

// 桌機版：偵測 window 垂直滾輪方向與是否已達內容底部
let lastDesktopScrollY = 0
function handleDesktopWindowScroll() {
  if (isMobile.value) return
  const currentScrollY = window.scrollY
  const contentBottomY = getDesktopContentBottomY()

  isNavScrolled.value = currentScrollY > 20
  isAtContentBottom.value = currentScrollY >= contentBottomY - 40

  if (currentScrollY < 50) {
    isNavVisible.value = true
    showScrollNav.value = false
  } else if (currentScrollY > lastDesktopScrollY) {
    isNavVisible.value = false
    if (currentScrollY > 180) {
      showScrollNav.value = true
    }
  } else {
    isNavVisible.value = true
    showScrollNav.value = false
  }
  lastDesktopScrollY = currentScrollY
}

onMounted(() => { 
  checkDeviceMode()
  handleVisualViewportResize()
  window.addEventListener('resize', checkDeviceMode)
  window.addEventListener('scroll', handleDesktopWindowScroll, { passive: true })
  window.visualViewport?.addEventListener('resize', handleVisualViewportResize)
  
  nextTick(() => {
    if (scrollerRef.value) {
      scrollerRef.value.scrollLeft = activeTabIndex.value * scrollerRef.value.clientWidth
    }
    syncBottomNavState()
  })

  // 背景喚醒 Render 伺服器
  fetch('https://milton-rag-api.onrender.com/').catch(() => {})
})

onUnmounted(() => { 
  window.removeEventListener('resize', checkDeviceMode)
  window.removeEventListener('scroll', handleDesktopWindowScroll)
  window.visualViewport?.removeEventListener('resize', handleVisualViewportResize)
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
  <div class="designer-layout" :class="{ 'mobile-app-shell': isMobile, 'is-pinch-zoomed': isPinchZoomed }">
    
    <nav class="navbar" :class="{ 'nav-hidden': !isNavVisible, 'nav-scrolled': isNavScrolled }">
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

    <!-- 🌟 模式 A：桌機版（維持原本單頁視窗捲動，完全不更動體驗） -->
    <template v-if="!isMobile">
      <div class="page-banner">
        <div class="banner-overlay"></div>
        <h1 class="banner-title">
          {{ currentBannerTitle }}
        </h1>
      </div>

      <main class="desktop-single-container">
        <AboutView v-show="activeTabIndex === 0" />
        <SolutionsView v-show="activeTabIndex === 1" />
        <PortfolioView v-show="activeTabIndex === 2" />
        <PersonalPortfolioView v-show="activeTabIndex === 3" />
        <BlogView v-show="activeTabIndex === 4" @toggle-lock-scroll="handleToggleLockScroll" />
      </main>

      <footer class="site-footer">
        <div>© 2026 MILTON-HSU All Rights Reserved.<br class="mobile-br" /> 聯絡信箱：m8682906@gmail.com</div>
      </footer>
    </template>

    <!-- 🌟 模式 B：手機/平板版（Threads 風格：100dvh 獨立垂直捲動容器，5 頁各自擁有獨立底部與記憶位置） -->
    <main 
      v-else
      ref="scrollerRef" 
      class="main-scroller-container" 
      :class="{ 'snap-locked': isScrollLocked }"
      @scroll.passive="handleHorizontalScroll"
    >
      <section class="swipe-page-pane" @scroll.passive="handlePaneScroll(0, $event)">
        <div class="page-banner">
          <div class="banner-overlay"></div>
          <h1 class="banner-title">關於我</h1>
        </div>
        <AboutView />
        <footer class="site-footer">
          <div>© 2026 MILTON-HSU All Rights Reserved.<br class="mobile-br" /> 聯絡信箱：m8682906@gmail.com</div>
        </footer>
      </section>

      <section class="swipe-page-pane" @scroll.passive="handlePaneScroll(1, $event)">
        <div class="page-banner">
          <div class="banner-overlay"></div>
          <h1 class="banner-title">解決方案</h1>
        </div>
        <SolutionsView />
        <footer class="site-footer">
          <div>© 2026 MILTON-HSU All Rights Reserved.<br class="mobile-br" /> 聯絡信箱：m8682906@gmail.com</div>
        </footer>
      </section>

      <section class="swipe-page-pane" @scroll.passive="handlePaneScroll(2, $event)">
        <div class="page-banner">
          <div class="banner-overlay"></div>
          <h1 class="banner-title">精選專案</h1>
        </div>
        <PortfolioView />
        <footer class="site-footer">
          <div>© 2026 MILTON-HSU All Rights Reserved.<br class="mobile-br" /> 聯絡信箱：m8682906@gmail.com</div>
        </footer>
      </section>

      <section class="swipe-page-pane" @scroll.passive="handlePaneScroll(3, $event)">
        <div class="page-banner">
          <div class="banner-overlay"></div>
          <h1 class="banner-title">個人作品</h1>
        </div>
        <PersonalPortfolioView />
        <footer class="site-footer">
          <div>© 2026 MILTON-HSU All Rights Reserved.<br class="mobile-br" /> 聯絡信箱：m8682906@gmail.com</div>
        </footer>
      </section>

      <section class="swipe-page-pane blog-page-wrapper" @scroll.passive="handlePaneScroll(4, $event)">
        <div class="page-banner">
          <div class="banner-overlay"></div>
          <h1 class="banner-title">部落格</h1>
        </div>
        <BlogView @toggle-lock-scroll="handleToggleLockScroll" />
        <footer class="site-footer">
          <div>© 2026 MILTON-HSU All Rights Reserved.<br class="mobile-br" /> 聯絡信箱：m8682906@gmail.com</div>
        </footer>
      </section>
    </main>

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
        <span v-if="!isChatOpen" class="launcher-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
            <path d="M20 3v4" />
            <path d="M22 5h-4" />
          </svg>
        </span>
        <span v-else class="launcher-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </span>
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

/* 🌟 手機版 App Shell：鎖定外層 100dvh 滿版視窗，把垂直捲動交給各個分頁自己管理 */
.designer-layout.mobile-app-shell {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100dvh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: linear-gradient(
    to bottom,
    #ffffff 0px,
    #ffffff 89px,
    #2c4257 89px,
    #2c4257 209px,
    #f8fafc 209px
  );
}

/* 🌟 桌機版單頁容器：乾淨獨立，沒有水平並排 */
.desktop-single-container {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
}

/* 🌟 手機/平板版橫向滑動容器（填滿 100dvh，橫向滑動切換 5 個獨立滾動分頁） */
.main-scroller-container {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  width: 100% !important;
  max-width: 100% !important;
  height: 100% !important;
  flex: 1 1 0%;
  overflow-x: scroll !important;
  overflow-y: hidden !important;
  scroll-snap-type: x mandatory;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x pan-y !important;
  overscroll-behavior-x: contain;
  box-sizing: border-box;
}

.main-scroller-container.snap-locked,
.main-scroller-container.is-programmatic-scrolling {
  scroll-snap-type: none !important;
}

.main-scroller-container.snap-locked {
  overflow-x: hidden !important;
  touch-action: pan-y !important;
}

/* 🌟 兩指放大網頁視窗時，暫時關閉橫向分頁吸附並開放全方向自由平移 */
.designer-layout.mobile-app-shell.is-pinch-zoomed,
.designer-layout.mobile-app-shell.is-pinch-zoomed .main-scroller-container,
.designer-layout.mobile-app-shell.is-pinch-zoomed .swipe-page-pane {
  scroll-snap-type: none !important;
  overscroll-behavior: auto !important;
  touch-action: auto !important;
}

.designer-layout.mobile-app-shell.is-pinch-zoomed .main-scroller-container {
  overflow-x: hidden !important;
}

/* 🌟 每個分頁各自擁有獨立的垂直捲軸（滑到底就是自己的 Footer，完全零空白、零跳躍） */
.swipe-page-pane {
  flex: 0 0 100% !important;
  width: 100% !important;
  min-width: 100% !important;
  max-width: 100% !important;
  height: 100% !important;
  max-height: 100% !important;
  box-sizing: border-box;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
  scroll-snap-align: start;
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

/* 900px 以下（手機與平板模式）的導覽列與 Banner 適配 */
@media (max-width: 900px) {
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

  /* 每個獨立分頁內的 Banner 與 Footer 貼合調整 */
  .swipe-page-pane .page-banner {
    margin-top: 89px;
    height: 120px;
    background-color: #2c4257;
  }

/* 確保各分頁 Banner 下方的內容區與頁尾都有冷調微灰白實體底色，往下滑動時不會透出外層 Banner 托底色 */
  .swipe-page-pane > :not(.page-banner) {
    background-color: #f8fafc;
    position: relative;
    z-index: 1;
  }

  .swipe-page-pane .banner-title {
    font-size: 1.9rem;
    letter-spacing: 3px;
    line-height: 1;
  }

  .swipe-page-pane .site-footer {
    margin-top: 1.5rem;
    padding: 2rem 1rem 5.5rem 1rem;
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
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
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