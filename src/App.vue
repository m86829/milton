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
  updateMobileChatViewport()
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
  if (tab === 'home') return '精選專案'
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

// 依據跨頁距離回傳對應的平滑捲動落地時間（ms）
function getScrollDurationByDistance(distance: number): number {
  if (distance <= 1) return 280
  if (distance === 2) return 340
  if (distance === 3) return 400
  return 450
}

// 點擊頂部導覽按鈕
function changeTabByIndex(index: number) {
  const prevIndex = activeTabIndex.value
  const isSameTab = prevIndex === index
  const pageDistance = Math.abs(index - prevIndex)
  const scrollDuration = getScrollDurationByDistance(pageDistance)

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

      // 跨頁跳轉落地後，強制預熱「左側相鄰頁」與「當前頁」的 Banner 圖層，防止後續左滑閃白底
      ;[index - 1, index].forEach((targetIdx) => {
        if (targetIdx < 0 || targetIdx >= tabs.length) return
        const pane = getActivePaneEl(targetIdx)
        const banner = pane?.querySelector<HTMLElement>('.page-banner')
        const img = pane?.querySelector<HTMLImageElement>('.pane-banner-img')
        if (img && typeof img.decode === 'function') {
          img.decode().catch(() => {})
        }
        if (banner) {
          banner.style.willChange = 'transform'
          void banner.offsetHeight
        }
      })
    }, scrollDuration)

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

// 手機版橫向滑動監聽（Threads 風格：各分頁保留各自獨立垂直位置，零 JS 計算、原生硬體合成）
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

// 🌟 手機版：防止在頁面最頂端（scrollTop === 0）繼續往下拉產生 iOS 橡皮筋露底色
let paneTouchStartX = 0
let paneTouchStartY = 0

function handlePaneTouchStart(e: TouchEvent) {
  if (!isMobile.value || e.touches.length !== 1) return
  paneTouchStartX = e.touches[0].clientX
  paneTouchStartY = e.touches[0].clientY
}

function handlePaneTouchMove(e: TouchEvent) {
  if (!isMobile.value || e.touches.length !== 1) return
  const pane = e.currentTarget as HTMLElement
  const deltaX = e.touches[0].clientX - paneTouchStartX
  const deltaY = e.touches[0].clientY - paneTouchStartY
  const isVertical = Math.abs(deltaY) > Math.abs(deltaX)

  // 1. 垂直邊界鎖定：已處於最頂端（scrollTop <= 0）且明確向下拉動時鎖住邊界
  if (isVertical && pane.scrollTop <= 0 && deltaY > 0) {
    if (e.cancelable) {
      e.preventDefault()
    }
    return
  }

  // 2. 水平首末頁邊界鎖定：防止在第一頁往左邊界外拉（deltaX > 0）或最後一頁往右邊界外拉時扯出白縫
  if (!isVertical && scrollerRef.value) {
    const scrollLeft = scrollerRef.value.scrollLeft
    const maxLeft = scrollerRef.value.scrollWidth - scrollerRef.value.clientWidth
    if ((scrollLeft <= 0 && deltaX > 0) || (scrollLeft >= maxLeft - 1 && deltaX < 0)) {
      if (e.cancelable) {
        e.preventDefault()
      }
    }
  }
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
  window.visualViewport?.addEventListener('scroll', handleVisualViewportResize)
  
  nextTick(() => {
    if (scrollerRef.value) {
      scrollerRef.value.scrollLeft = activeTabIndex.value * scrollerRef.value.clientWidth
    }
    syncBottomNavState()

    // 強制將各分頁 Banner 圖片預先解碼推進 GPU 顯存
    document.querySelectorAll<HTMLImageElement>('.pane-banner-img').forEach((img) => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {})
      }
    })
  })

  // 背景喚醒 Render 伺服器
  fetch('https://milton-rag-api-us.onrender.com/').catch(() => {})
})

onUnmounted(() => { 
  window.removeEventListener('resize', checkDeviceMode)
  window.removeEventListener('scroll', handleDesktopWindowScroll)
  window.visualViewport?.removeEventListener('resize', handleVisualViewportResize)
  window.visualViewport?.removeEventListener('scroll', handleVisualViewportResize)
})

// ==================== Milton AI 助理互動邏輯 ====================
interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

const isChatOpen = ref(false)
const inputMessage = ref('')
const isLoading = ref(false)
const isSlowWakeup = ref(false)
const chatMessagesRef = ref<HTMLElement | null>(null)
let slowWakeupTimer: ReturnType<typeof setTimeout> | null = null

const quickPrompts = [
  '專長',
  '人格特質',
  '最近讀過的書',
  '為什麼自己做網站？',
  '怎麼形容自己的工作風格？',
  '這個網站解決了什麼痛點？',
  '你最自豪的作品是哪一個？',
  '簡報與報告重構怎麼做？',
  '如何把工作變成自動化？',
  '能提供什麼合作服務？',
  '這個網站用了哪些技術？',
  '為什麼能做到零伺服器月費？',
  'AI 助理的知識庫怎麼做的？',
  '你怎麼跟 AI 協作開發？',
  '遇過最難解的 Bug 是什麼？',
  '最近關注哪些趨勢？',
  '《納瓦爾寶典》帶來什麼啟發？',
  '《當下的力量》如何應用在工作？',
  '過去經歷如何連結未來職位？',
  '怎麼聯絡 Milton？'
]

const messages = ref<ChatMessage[]>([
  {
    role: 'assistant',
    content: '您好！我是 Milton 的個人 AI 助理，歡迎詢問關於他的專案作品、學經歷或個人特質！'
  }
])

const chatInputRef = ref<HTMLInputElement | null>(null)
const mobileKeyboardHeight = ref<number>(0)
const isMobileKeyboardOpen = ref<boolean>(false)

function updateMobileChatViewport() {
  if (window.innerWidth > 768 || !window.visualViewport) return
  if (isChatOpen.value && window.scrollY !== 0) {
    window.scrollTo(0, 0)
  }
  const vv = window.visualViewport
  const kbHeight = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
  isMobileKeyboardOpen.value = kbHeight > 100
  mobileKeyboardHeight.value = kbHeight > 100 ? kbHeight : 0

  if (isChatOpen.value && kbHeight > 100) {
    scrollToBottom()
  }
}

function syncKeyboardHeightRepeatedly() {
  ;[0, 120, 300].forEach((delay) => {
    setTimeout(() => {
      updateMobileChatViewport()
    }, delay)
  })
}

// 1. 在 touchstart 瞬間處理聚焦與防連點，徹底杜絕 iOS 雙擊選字與左上角誤彈「貼上」氣泡
let lastInputTapTime = 0
function handleChatInputTouchStart(e: TouchEvent) {
  if (window.innerWidth > 768 || isLoading.value || !chatInputRef.value) return
  const target = e.target as HTMLElement | null
  if (target?.closest('.chat-send-btn') || target?.closest('.quick-prompts-wrapper')) return

  const isAlreadyFocused = document.activeElement === chatInputRef.value
  const isDirectlyOnInput = target === chatInputRef.value

  // 鍵盤已開啟時，若手指點在輸入框周圍白色留白區，直接攔截不讓 iOS 誤判連點彈出「貼上」選單
  if (isAlreadyFocused && !isDirectlyOnInput) {
    e.preventDefault()
    return
  }

  const now = Date.now()
  if (now - lastInputTapTime < 600) {
    e.preventDefault()
    return
  }
  lastInputTapTime = now

  if (!isAlreadyFocused) {
    e.preventDefault()
    chatInputRef.value.focus({ preventScroll: true })
    syncKeyboardHeightRepeatedly()
    scrollToBottom()
  }
}

function handleChatInputFocus() {
  if (window.innerWidth > 768) return
  syncKeyboardHeightRepeatedly()
  scrollToBottom()
}

// 2. 阻擋標題列與輸入區的手指拖動穿透，但放行快捷提問膠囊列的左右滑動
function preventOuterTouchMove(e: TouchEvent) {
  if (window.innerWidth <= 768) {
    const target = e.target as HTMLElement | null
    if (target?.closest('.quick-prompts-row')) return
    e.preventDefault()
  }
}

const quickPromptsRef = ref<HTMLElement | null>(null)
const canScrollPromptsLeft = ref(false)
const canScrollPromptsRight = ref(true)

function updateQuickPromptsScrollState() {
  const el = quickPromptsRef.value
  if (!el) return
  canScrollPromptsLeft.value = el.scrollLeft > 4
  canScrollPromptsRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
}

function scrollQuickPrompts(direction: 'left' | 'right') {
  const el = quickPromptsRef.value
  if (!el) return
  const step = Math.max(180, el.clientWidth * 0.65)
  el.scrollBy({
    left: direction === 'right' ? step : -step,
    behavior: 'smooth'
  })
}

function handleQuickPromptsWheel(e: WheelEvent) {
  const el = quickPromptsRef.value
  if (!el) return
  // 滑鼠滾輪下滾 (deltaY > 0) 往右移、上滾 (deltaY < 0) 往左移
  const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
  if (delta !== 0) {
    e.preventDefault()
    el.scrollLeft += delta
    updateQuickPromptsScrollState()
  }
}

// 3. 訊息區邊界觸控鎖定：訊息未滿一頁或已滑到頂／底時阻止事件穿透到外層視窗
let msgTouchStartY = 0
function handleMessagesTouchStart(e: TouchEvent) {
  msgTouchStartY = e.touches[0].clientY
}

function handleMessagesTouchMove(e: TouchEvent) {
  if (window.innerWidth > 768 || !chatMessagesRef.value) return
  const el = chatMessagesRef.value
  const currentY = e.touches[0].clientY
  const deltaY = currentY - msgTouchStartY
  const isNoOverflow = el.scrollHeight <= el.clientHeight + 1
  const isAtTop = el.scrollTop <= 0 && deltaY > 0
  const isAtBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && deltaY < 0

  if (isNoOverflow || isAtTop || isAtBottom) {
    e.preventDefault()
  }
}

let hasPrewarmed = false

function toggleChat() {
  isChatOpen.value = !isChatOpen.value
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('ios-chat-lock', isChatOpen.value && window.innerWidth <= 768)
    document.body.classList.toggle('ios-chat-lock', isChatOpen.value && window.innerWidth <= 768)
  }
  if (isChatOpen.value) {
    window.scrollTo(0, 0)
    updateMobileChatViewport()
    scrollToBottom()

    if (!hasPrewarmed) {
      hasPrewarmed = true
      fetch('https://milton-rag-api-us.onrender.com/').catch(() => {})
    }
  } else {
    mobileKeyboardHeight.value = 0
    isMobileKeyboardOpen.value = false
  }
}


async function scrollToBottom() {
  await nextTick()
  if (chatMessagesRef.value) {
    chatMessagesRef.value.scrollTop = chatMessagesRef.value.scrollHeight
  }
}

function sendQuickPrompt(promptText: string) {
  if (isLoading.value) return
  inputMessage.value = promptText
  handleSendMessage(true)
}

async function handleSendMessage(fromQuickChip = false) {
  const query = inputMessage.value.trim()
  if (!query || isLoading.value) return

  messages.value.push({ role: 'user', content: query })
  inputMessage.value = ''
  isLoading.value = true
  isSlowWakeup.value = false
  if (slowWakeupTimer) clearTimeout(slowWakeupTimer)
  slowWakeupTimer = setTimeout(() => {
    if (isLoading.value) {
      isSlowWakeup.value = true
      scrollToBottom()
    }
  }, 3500)
  scrollToBottom()

  try {
    // 排除一開始的系統預設歡迎詞與剛剛推入的最新這句提問，擷取最近 6 則真實對話紀錄作為上下文
    const recentHistory = messages.value
      .slice(1, -1)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }))

    const res = await fetch('https://milton-rag-api-us.onrender.com/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: query,
        history: recentHistory
      })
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
    if (slowWakeupTimer) clearTimeout(slowWakeupTimer)
    isSlowWakeup.value = false
    isLoading.value = false
    await scrollToBottom()

    // 桌機版一律自動聚焦；手機版若是手動打字送出也自動聚焦，點快捷膠囊則不強迫彈出鍵盤擋畫面
    const isDesktop = typeof window !== 'undefined' && window.innerWidth > 768
    if (isDesktop || !fromQuickChip) {
      chatInputRef.value?.focus({ preventScroll: true })
    }
  }
}
</script>

<template>
  <div
    class="designer-layout"
    :class="{
      'mobile-app-shell': isMobile,
      'is-pinch-zoomed': isPinchZoomed,
      'chat-fullscreen-active': isMobile && isChatOpen
    }"
  >
    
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

    <!-- 🌟 模式 B：手機/平板版（5 頁各自獨立垂直捲動，Banner 區塊獨立 GPU 合成層零計算、零抖動） -->
    <main 
      v-else
      ref="scrollerRef" 
      class="main-scroller-container" 
      :class="{ 'snap-locked': isScrollLocked }"
      @scroll.passive="handleHorizontalScroll"
    >
      <section
        class="swipe-page-pane"
        @scroll.passive="handlePaneScroll(0, $event)"
        @touchstart.passive="handlePaneTouchStart"
        @touchmove="handlePaneTouchMove"
      >
        <div class="page-banner">
          <picture>
            <source srcset="/images/banner-beach.avif" type="image/avif" />
            <img src="/images/banner-beach.jpg" alt="" class="pane-banner-img" loading="eager" decoding="sync" />
          </picture>
          <div class="banner-overlay"></div>
          <h1 class="banner-title">關於我</h1>
        </div>
        <AboutView />
        <footer class="site-footer">
          <div>© 2026 MILTON-HSU All Rights Reserved.<br class="mobile-br" /> 聯絡信箱：m8682906@gmail.com</div>
        </footer>
      </section>

      <section
        class="swipe-page-pane"
        @scroll.passive="handlePaneScroll(1, $event)"
        @touchstart.passive="handlePaneTouchStart"
        @touchmove="handlePaneTouchMove"
      >
        <div class="page-banner">
          <picture>
            <source srcset="/images/banner-beach.avif" type="image/avif" />
            <img src="/images/banner-beach.jpg" alt="" class="pane-banner-img" loading="eager" decoding="sync" />
          </picture>
          <div class="banner-overlay"></div>
          <h1 class="banner-title">解決方案</h1>
        </div>
        <SolutionsView />
        <footer class="site-footer">
          <div>© 2026 MILTON-HSU All Rights Reserved.<br class="mobile-br" /> 聯絡信箱：m8682906@gmail.com</div>
        </footer>
      </section>

      <section
        class="swipe-page-pane"
        @scroll.passive="handlePaneScroll(2, $event)"
        @touchstart.passive="handlePaneTouchStart"
        @touchmove="handlePaneTouchMove"
      >
        <div class="page-banner">
          <picture>
            <source srcset="/images/banner-beach.avif" type="image/avif" />
            <img src="/images/banner-beach.jpg" alt="" class="pane-banner-img" loading="eager" decoding="sync" />
          </picture>
          <div class="banner-overlay"></div>
          <h1 class="banner-title">精選專案</h1>
        </div>
        <PortfolioView />
        <footer class="site-footer">
          <div>© 2026 MILTON-HSU All Rights Reserved.<br class="mobile-br" /> 聯絡信箱：m8682906@gmail.com</div>
        </footer>
      </section>

      <section
        class="swipe-page-pane"
        @scroll.passive="handlePaneScroll(3, $event)"
        @touchstart.passive="handlePaneTouchStart"
        @touchmove="handlePaneTouchMove"
      >
        <div class="page-banner">
          <picture>
            <source srcset="/images/banner-beach.avif" type="image/avif" />
            <img src="/images/banner-beach.jpg" alt="" class="pane-banner-img" loading="eager" decoding="sync" />
          </picture>
          <div class="banner-overlay"></div>
          <h1 class="banner-title">個人作品</h1>
        </div>
        <PersonalPortfolioView />
        <footer class="site-footer">
          <div>© 2026 MILTON-HSU All Rights Reserved.<br class="mobile-br" /> 聯絡信箱：m8682906@gmail.com</div>
        </footer>
      </section>

      <section
        class="swipe-page-pane blog-page-wrapper"
        @scroll.passive="handlePaneScroll(4, $event)"
        @touchstart.passive="handlePaneTouchStart"
        @touchmove="handlePaneTouchMove"
      >
        <div class="page-banner">
          <picture>
            <source srcset="/images/banner-beach.avif" type="image/avif" />
            <img src="/images/banner-beach.jpg" alt="" class="pane-banner-img" loading="eager" decoding="sync" />
          </picture>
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
    <div class="milton-ai-widget" :class="{ 'is-chat-open': isChatOpen }">
      <!-- 手機版背景微暗遮罩（點擊空白處即可關閉） -->
      <transition name="backdrop-fade">
        <div
          v-if="isChatOpen"
          class="chat-mobile-backdrop"
          aria-hidden="true"
          @click="toggleChat"
        ></div>
      </transition>

      <transition name="chat-slide">
        <div
          v-if="isChatOpen"
          class="milton-chat-card"
          :class="{ 'is-keyboard-open': isMobileKeyboardOpen }"
          :style="{ '--mobile-kb-height': `${mobileKeyboardHeight}px` }"
        >
          <div
            class="chat-header"
            @touchmove="preventOuterTouchMove"
          >
            <div class="chat-header-row">
              <div class="chat-header-title">
                <span class="chat-status-dot"></span>
                <div>
                  <div class="title-main">Milton AI 助理</div>
                  <div class="title-sub">RAG 履歷即時知識庫</div>
                </div>
              </div>
              <button class="chat-close-btn" @click="toggleChat" title="關閉視窗" aria-label="關閉視窗">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>
          </div>

          <div
            ref="chatMessagesRef"
            class="chat-messages-container"
            @touchstart.passive="handleMessagesTouchStart"
            @touchmove="handleMessagesTouchMove"
          >
            <div 
              v-for="(msg, mIdx) in messages" 
              :key="mIdx" 
              :class="['chat-bubble-wrapper', msg.role === 'user' ? 'bubble-user-wrap' : 'bubble-bot-wrap']"
            >
              <div class="chat-bubble markdown-body" v-html="renderMarkdown(msg.content)"></div>
            </div>

            <div v-if="isLoading" class="chat-bubble-wrapper bubble-bot-wrap">
              <div class="chat-bubble chat-loading-box">
                <div class="chat-loading">
                  <span class="loading-dot"></span>
                  <span class="loading-dot"></span>
                  <span class="loading-dot"></span>
                </div>
                <div v-if="isSlowWakeup" class="wakeup-hint">
                  雲端伺服器喚醒中，首次啟動約需 30～50 秒，請稍候…
                </div>
              </div>
            </div>
          </div>

          <div
            class="chat-input-area"
            @touchstart="handleChatInputTouchStart"
            @touchmove="preventOuterTouchMove"
          >
            <!-- 常駐置底於輸入框正上方的 20 題橫向滑動提問膠囊（桌機滾輪下滾往右＋左右箭頭，手機手指左右滑） -->
            <div
              class="quick-prompts-wrapper"
              @wheel="handleQuickPromptsWheel"
            >
              <button
                v-show="canScrollPromptsLeft"
                type="button"
                class="prompts-nav-arrow left"
                aria-label="向左滑動問題"
                @click="scrollQuickPrompts('left')"
              >
                ‹
              </button>

              <div
                ref="quickPromptsRef"
                class="quick-prompts-row"
                @scroll.passive="updateQuickPromptsScrollState"
              >
                <button
                  v-for="prompt in quickPrompts"
                  :key="prompt"
                  type="button"
                  class="quick-prompt-chip"
                  :disabled="isLoading"
                  @click="sendQuickPrompt(prompt)"
                >
                  {{ prompt }}
                </button>
              </div>

              <button
                v-show="canScrollPromptsRight"
                type="button"
                class="prompts-nav-arrow right"
                aria-label="向右滑動問題"
                @click="scrollQuickPrompts('right')"
              >
                ›
              </button>
            </div>

            <div class="chat-input-pill">
              <input 
                ref="chatInputRef"
                v-model="inputMessage" 
                type="text" 
                placeholder="詢問 Milton 的學歷、經歷、作品..." 
                :readonly="isLoading"
                @focus="handleChatInputFocus"
                @blur="updateMobileChatViewport"
                @keyup.enter="handleSendMessage(false)"
              />
              <button 
                class="chat-send-btn" 
                :disabled="isLoading || !inputMessage.trim()" 
                aria-label="發送訊息"
                @mousedown.prevent
                @click="handleSendMessage(false)"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <line x1="12" y1="19" x2="12" y2="5"></line>
                  <polyline points="5 12 12 5 19 12"></polyline>
                </svg>
              </button>
            </div>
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

/* 🌟 手機版 App Shell：鎖定外層 100dvh 滿版視窗，鎖死邊界並還原乾淨 #f8fafc 底色 */
.designer-layout.mobile-app-shell {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100dvh;
  overflow: hidden;
  overscroll-behavior: none;
  display: flex;
  flex-direction: column;
  background-color: #f8fafc;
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
  overscroll-behavior-x: none;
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
  overscroll-behavior-y: none;
  scroll-snap-align: start;
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

/* 900px 以下（手機與平板模式）的導覽列與 Banner 適配 */
@media (max-width: 900px) {
  .navbar,
  .navbar.nav-scrolled {
    width: 100% !important;
    max-width: 100vw !important;
    height: 89px !important;
    min-height: 89px !important;
    max-height: 89px !important;
    padding: 16px 0 8px 0 !important;
    box-sizing: border-box !important;
    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease !important;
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

  /* 每個獨立分頁內的 Banner（僅針對 120px 小區塊啟用 translate3d(0,0,0) GPU 圖層駐留，零 JS 計算、交界處零抖動） */
  .swipe-page-pane .page-banner {
    position: relative;
    margin-top: 89px;
    height: 120px;
    overflow: hidden;
    background: #2c4257 !important;
    will-change: transform;
    transform: translate3d(0, 0, 0);
    -webkit-transform: translate3d(0, 0, 0);
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
  }

  .swipe-page-pane .pane-banner-img {
    position: absolute;
    inset: 0;
    z-index: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 44%;
    display: block;
    transform: translate3d(0, 0, 0);
    -webkit-transform: translate3d(0, 0, 0);
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
  }

  .swipe-page-pane .banner-overlay {
    position: absolute;
    inset: 0;
    z-index: 1;
    background: linear-gradient(180deg, rgba(15, 23, 42, 0.32) 0%, rgba(15, 23, 42, 0.45) 100%) !important;
    pointer-events: none;
    transform: translate3d(0, 0, 0);
    -webkit-transform: translate3d(0, 0, 0);
  }

  /* 確保各分頁 Banner 下方的內容區與頁尾都有冷調微灰白實體底色 */
  .swipe-page-pane > :not(.page-banner) {
    background-color: #f8fafc;
    position: relative;
    z-index: 1;
  }

  .swipe-page-pane .banner-title {
    position: relative;
    z-index: 2;
    color: #ffffff !important;
    font-size: 1.9rem;
    letter-spacing: 3px;
    line-height: 1;
    transform: translate3d(0, 0, 0);
    -webkit-transform: translate3d(0, 0, 0);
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
  z-index: 2500;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-family: inherit;
}

.chat-mobile-backdrop {
  display: none;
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

@media (hover: hover) {
  .ai-launcher-btn:hover {
    background: #1e4966;
    transform: translateY(-2px);
    box-shadow: 0 12px 30px rgba(18, 50, 71, 0.35);
  }
}

.ai-launcher-btn {
  -webkit-tap-highlight-color: transparent;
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
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.ai-launcher-btn.btn-active .launcher-icon {
  transform: rotate(90deg);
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
  transform-origin: bottom right;
}

.chat-header {
  background: #123247;
  color: #ffffff;
  padding: 14px 18px;
  display: flex;
  flex-direction: column;
  border-bottom: 2px solid #15803d;
}

.sheet-drag-handle {
  display: none;
}

.chat-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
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
  background: rgba(255, 255, 255, 0.08);
  border: none;
  border-radius: 50%;
  width: 30px;
  height: 30px;
  color: #cbd5e1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.chat-close-btn:hover {
  background: rgba(255, 255, 255, 0.18);
  color: #ffffff;
}

.chat-messages-container {
  flex: 1;
  padding: 16px;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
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
  max-width: 84%;
  padding: 10px 14px;
  border-radius: 14px;
  font-size: 0.92rem;
  line-height: 1.55;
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

/* 常駐快捷提問膠囊外層與單行橫向滑動列 */
.quick-prompts-wrapper {
  position: relative;
  display: flex;
  align-items: center;
  margin-bottom: 10px;
}

.quick-prompts-row {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x !important;
  scrollbar-width: none;
  padding-bottom: 2px;
}

.quick-prompts-row::-webkit-scrollbar {
  display: none;
}

.prompts-nav-arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 3;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1px solid #cbd5e1;
  background: rgba(255, 255, 255, 0.96);
  color: #123247;
  font-size: 1.1rem;
  font-weight: 700;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.14);
  transition: background-color 0.15s ease, color 0.15s ease;
}

.prompts-nav-arrow:hover {
  background: #123247;
  color: #ffffff;
  border-color: #123247;
}

.prompts-nav-arrow.left {
  left: -4px;
}

.prompts-nav-arrow.right {
  right: -4px;
}

@media (max-width: 768px) {
  .quick-prompts-wrapper,
  .quick-prompts-row {
    touch-action: pan-x !important;
  }

  .prompts-nav-arrow {
    display: none !important;
  }
}

.quick-prompt-chip {
  flex: 0 0 auto;
  white-space: nowrap;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  color: #123247;
  border-radius: 9999px;
  padding: 6px 14px;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
  transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}

.quick-prompt-chip:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.quick-prompt-chip:hover {
  background: #f1f5f9;
  border-color: #123247;
}

.quick-prompt-chip:active {
  transform: scale(0.96);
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

.chat-loading-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px;
}

.chat-loading {
  display: flex;
  gap: 5px;
  align-items: center;
}

.wakeup-hint {
  font-size: 0.78rem;
  color: #64748b;
  line-height: 1.45;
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

/* 膠囊統合輸入區 */
.chat-input-area {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  background: #ffffff;
  border-top: 1px solid #e2e8f0;
}

.chat-input-pill {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  box-sizing: border-box;
  padding: 4px 4px 4px 14px;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 9999px;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

.chat-input-pill:focus-within {
  background: #ffffff;
  border-color: #15803d;
}

.chat-input-pill input {
  flex: 1 1 0%;
  min-width: 0;
  width: 100%;
  height: 34px;
  box-sizing: border-box;
  padding: 0;
  border: none;
  background: transparent;
  font-size: 15px;
  color: #0f172a;
  outline: none;
  transition: opacity 0.2s ease;
}

.chat-input-pill input:read-only {
  opacity: 0.65;
}

.chat-send-btn {
  flex: 0 0 34px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #15803d;
  color: #ffffff;
  border: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.2s ease, transform 0.15s ease;
}

.chat-send-btn:hover:not(:disabled) {
  background: #166534;
}

.chat-send-btn:active:not(:disabled) {
  transform: scale(0.92);
}

.chat-send-btn:disabled {
  background: #cbd5e1;
  cursor: not-allowed;
}

.chat-slide-enter-active {
  transition:
    transform 0.52s cubic-bezier(0.16, 1, 0.3, 1),
    opacity 0.48s cubic-bezier(0.16, 1, 0.3, 1);
}

.chat-slide-leave-active {
  transition:
    transform 0.32s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.28s ease;
  pointer-events: none;
}

.chat-slide-enter-from,
.chat-slide-leave-to {
  opacity: 0;
  transform: translate3d(0, 8px, 0) scale(0.97);
}

.backdrop-fade-enter-active,
.backdrop-fade-leave-active {
  transition: opacity 0.25s ease;
}

.backdrop-fade-enter-from,
.backdrop-fade-leave-to {
  opacity: 0;
}

/* 🌟 手機版（≤ 768px）：全螢幕整版聊天室 ＋ 關閉鈕固定右下角原位 ＋ 輸入框在左側留防誤觸間距 */
@media (max-width: 768px) {
  .milton-ai-widget {
    bottom: 20px !important;
    right: 16px !important;
  }

  .ai-launcher-btn {
    position: fixed !important;
    bottom: 20px !important;
    right: 16px !important;
    z-index: 2504 !important;
    width: 50px !important;
    height: 50px !important;
    padding: 0 !important;
    justify-content: center !important;
    border-radius: 50% !important;
  }

  .launcher-label {
    display: none !important;
  }

  .chat-mobile-backdrop {
    display: none !important;
  }

  /* 手機版聊天室開啟及關閉退場動畫期間，暫時隱藏外層深藍色漸層托底條，避免退場縮放時閃出深藍橫條 */
  .designer-layout.mobile-app-shell:has(.milton-chat-card) {
    background: #f8fafc !important;
  }

  /* 手機版聊天室全螢幕開啟時，隱藏背後導覽列與分頁，徹底杜絕滑動時閃出背景元素 */
  .designer-layout.chat-fullscreen-active .navbar,
  .designer-layout.chat-fullscreen-active .main-scroller-container,
  .designer-layout.chat-fullscreen-active .scroll-nav-group {
    visibility: hidden !important;
    pointer-events: none !important;
  }

  .milton-chat-card {
    position: fixed !important;
    inset: 0 !important;
    z-index: 2502 !important;
    width: 100vw !important;
    max-width: 100vw !important;
    height: 100dvh !important;
    max-height: 100dvh !important;
    box-sizing: border-box !important;
    margin: 0 !important;
    border: none !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    overscroll-behavior: none !important;
    touch-action: none !important;
    transform-origin: calc(100vw - 41px) calc(100dvh - 45px) !important;
  }

  .chat-header {
    padding: calc(10px + env(safe-area-inset-top, 0px)) 16px 10px !important;
    touch-action: none !important;
  }

  .chat-header-title > div {
    display: flex;
    align-items: baseline;
    gap: 8px;
    flex-wrap: nowrap;
  }

  .title-main {
    font-size: 0.96rem;
    white-space: nowrap;
  }

  .title-sub {
    font-size: 0.72rem;
    white-space: nowrap;
  }

  .chat-messages-container {
    overscroll-behavior: none !important;
    touch-action: pan-y !important;
    padding-bottom: calc(16px + var(--mobile-kb-height, 0px)) !important;
  }

  /* 手機版統一使用右下角原位 ✕ 按鈕，隱藏標題列重複的 ✕ 與手把 */
  .sheet-drag-handle,
  .chat-close-btn {
    display: none !important;
  }

  /* 輸入區底部與右下角關閉按鈕對齊，並收斂上下間距釋放對話閱讀高度 */
  .chat-input-area {
    position: relative;
    z-index: 2;
    padding: 8px 78px 16px 14px !important;
    background: #ffffff !important;
    transform: translate3d(0, calc(var(--mobile-kb-height, 0px) * -1), 0);
    will-change: transform;
    user-select: none !important;
    -webkit-user-select: none !important;
    -webkit-touch-callout: none !important;
  }

  /* 鍵盤彈起時（鍵盤蓋住底部關閉鈕），輸入框自動橫向展開吃滿安全寬度並進一步壓縮高度 */
  .milton-chat-card.is-keyboard-open .chat-input-area {
    padding: 6px 14px 8px !important;
  }

  .quick-prompts-wrapper {
    margin-bottom: 11px !important;
  }

  .quick-prompt-chip {
    padding: 4px 11px !important;
    font-size: 0.78rem !important;
  }

  .chat-input-pill {
    height: 40px !important;
    min-height: 40px !important;
    padding: 0 4px 0 14px !important;
    box-sizing: border-box !important;
    touch-action: manipulation !important;
  }

  .chat-input-pill input {
    height: 100% !important;
    font-size: 16px !important; /* 防止 iOS Safari 聚焦輸入框時自動放大視窗 */
  }

  .chat-send-btn {
    flex: 0 0 32px !important;
    width: 32px !important;
    height: 32px !important;
  }

  .chat-slide-enter-from,
  .chat-slide-leave-to {
    opacity: 0;
    transform: scale(0.97) !important;
  }
}
</style>

<style>
/* 🌟 全局鎖定右側垂直捲軸軌道空間：防止切換分類或文章數較少時，捲軸消失導致整個網頁往右位移 */
html {
  overflow-y: scroll;
  scrollbar-gutter: stable;
  overscroll-behavior-y: none;
}

body {
  overscroll-behavior-y: none;
}

html.ios-chat-lock,
body.ios-chat-lock {
  position: fixed !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  overflow: hidden !important;
  overscroll-behavior: none !important;
}
</style>