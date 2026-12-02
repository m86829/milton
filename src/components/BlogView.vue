<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import postsIndexData from '../data/posts-index.json'

// 通知外層父容器 (App.vue) 是否需要鎖定/解鎖水平切換
const emit = defineEmits<{
  (e: 'toggle-lock-scroll', locked: boolean): void
}>()

interface PostMeta {
  id: string
  title: string
  subtitle?: string
  category: string
  date: string
  status: string
  color?: string
}

interface TocItem {
  id: string
  text: string
  level: number
}

interface PostDetail extends PostMeta {
  toc: TocItem[]
  htmlContent: string
}

// 嚴格依照日期 (Date) 由新到舊排序（讀取輕量索引檔）
const posts = ref<PostMeta[]>(
  [...(postsIndexData as PostMeta[])].sort((a, b) => {
    return new Date(b.date).getTime() - new Date(a.date).getTime()
  })
)

// 分類篩選狀態
const activeCategory = ref<string>('全部')

// 動態提取所有分類 (依資料自動擴充)
const categories = computed(() => {
  const catSet = new Set<string>()
  posts.value.forEach((p) => {
    if (p.category && p.category.trim() !== '') {
      catSet.add(p.category.trim())
    }
  })
  return ['全部', ...Array.from(catSet)]
})

// 10 組等明度、低飽和、互不衝突的協調色票（Tailwind 700 階）
const HARMONIOUS_PALETTE = [
  '#15803D', // 01 森林綠（呼應網站主色）
  '#0369A1', // 02 深海藍
  '#6D28D9', // 03 紫羅蘭
  '#0F766E', // 04 青碧色
  '#B45309', // 05 暖琥珀
  '#4338CA', // 06 靛青藍
  '#BE123C', // 07 玫紅色
  '#C2410C', // 08 赤陶橘
  '#4D7C0F', // 09 橄欖青
  '#475569'  // 10 冷岩灰
]

// 建立分類名稱與顏色的對應字典（優先讀取 Notion 填寫的 color，未填則自動依序分配協調色）
const categoryColorMap = computed(() => {
  const map: Record<string, string> = {
    '全部': '#123247' // 統一使用全站深海藍主色
  }

  // 第一輪：先登記 Notion 中明確指定顏色的分類（忽略同步腳本預設的舊橘色 #ea580c）
  posts.value.forEach((p) => {
    const rawColor = p.color?.trim()
    if (p.category && rawColor && rawColor.toLowerCase() !== '#ea580c' && !map[p.category]) {
      map[p.category] = rawColor
    }
  })

  // 第二輪：尚未指定顏色的分類，自動從 10 色票中依序分配
  let paletteIdx = 0
  posts.value.forEach((p) => {
    if (p.category && !map[p.category]) {
      map[p.category] = HARMONIOUS_PALETTE[paletteIdx % HARMONIOUS_PALETTE.length]
      paletteIdx++
    }
  })

  return map
})

function getCategoryColor(cat: string): string {
  return categoryColorMap.value[cat] || '#15803D'
}


// 依選取分類篩選
const filteredPosts = computed(() => {
  if (activeCategory.value === '全部') {
    return posts.value
  }
  return posts.value.filter((p) => p.category === activeCategory.value)
})

// 當前點選閱讀的文章 ID 與載入狀態
const selectedPostId = ref<string | null>(null)
const currentDetail = ref<PostDetail | null>(null)
const isLoadingPost = ref<boolean>(false)
const shouldFadeContent = ref<boolean>(false)

// 記憶體快取：已點擊閱讀過的文章直接快取，重複點開零網路延遲
const detailCache = new Map<string, PostDetail>()

// 當前選中的索引 (依全體文章計算前後篇)
const currentIndex = computed(() => {
  return posts.value.findIndex((p) => p.id === selectedPostId.value)
})

// 列表基本資料（載入內文瞬間也能先顯示標題與分類）
const currentMeta = computed(() => {
  if (currentIndex.value === -1) return null
  return posts.value[currentIndex.value]
})

// 上一篇：歷史較早文章 (Index + 1)
const prevPost = computed(() => {
  if (currentIndex.value !== -1 && currentIndex.value < posts.value.length - 1) {
    return posts.value[currentIndex.value + 1]
  }
  return null
})

// 下一篇：時間較新文章 (Index - 1)
const nextPost = computed(() => {
  if (currentIndex.value > 0) {
    return posts.value[currentIndex.value - 1]
  }
  return null
})

// 直接讀取預渲染好的目錄與 HTML
const tocList = computed<TocItem[]>(() => {
  return currentDetail.value?.toc || []
})

const renderedContent = computed(() => {
  return currentDetail.value?.htmlContent || ''
})

// 記憶桌機版離開文章列表前的捲動位置（手機版列表層保持掛載在底層，位置自動保留）
const savedWindowScrollY = ref(0)
const articleSheetRef = ref<HTMLElement | null>(null)
const isMobileViewport = ref(typeof window !== 'undefined' ? window.innerWidth <= 1050 : false)

// 手機版跟手拖曳與進場／退場滑動狀態
const dragOffsetX = ref(0)
const isDraggingSheet = ref(false)
const isClosingSheet = ref(false)
const hasEnteredSheet = ref(false)

// 計算手機版文章卡片即時位移樣式（桌機版不套用 transform，確保內部 fixed 目錄欄正常）
const mobileSheetStyle = computed(() => {
  if (!isMobileViewport.value) return {}

  if (isClosingSheet.value) {
    return {
      transform: 'translate3d(100%, 0, 0)',
      transition: 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)'
    }
  }
  if (isDraggingSheet.value) {
    return {
      transform: `translate3d(${dragOffsetX.value}px, 0, 0)`,
      transition: 'none'
    }
  }
  // 拖曳放開彈回原位期間維持過渡，完全歸位後移除 transform 避免 iOS Safari 重繪閃爍
  if (hasEnteredSheet.value) {
    return {
      transform: 'translate3d(0, 0, 0)',
      transition: 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)'
    }
  }
  return {}
})

// 輔助函式：將文章閱讀容器捲回頂端
function scrollArticleToTop() {
  if (window.innerWidth > 1050) {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  if (articleSheetRef.value) {
    articleSheetRef.value.scrollTo({ top: 0, behavior: 'instant' })
  }
}

// 進行中的預抓請求字典，避免重複發送 fetch
const inflightRequests = new Map<string, Promise<PostDetail | null>>()

// 靜默抓取文章 JSON 並寫入快取（支援懸停/觸碰提前預抓與正式點擊共用）
function fetchPostDetail(id: string): Promise<PostDetail | null> {
  if (detailCache.has(id)) {
    return Promise.resolve(detailCache.get(id)!)
  }
  if (inflightRequests.has(id)) {
    return inflightRequests.get(id)!
  }

  const req = fetch(`/posts/${id}.json`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`無法載入文章內容 (HTTP ${res.status})`)
      const data: PostDetail = await res.json()
      detailCache.set(id, data)

      // 順手提取文章內嵌的 <img> 圖片網址，提前下載並解碼進 GPU 快取，防止開啟後撐開跳動
      if (data.htmlContent) {
        const imgMatches = Array.from(data.htmlContent.matchAll(/<img[^>]+src=["']([^"']+)["']/gi))
        imgMatches.forEach((m) => {
          if (m[1]) {
            const img = new Image()
            img.src = m[1]
            if (typeof img.decode === 'function') {
              img.decode().catch(() => {})
            }
          }
        })
      }

      return data
    })
    .catch((err) => {
      console.error('載入文章失敗:', err)
      return null
    })
    .finally(() => {
      inflightRequests.delete(id)
    })

  inflightRequests.set(id, req)
  return req
}

// 手指剛碰到或滑鼠移上文章列時，提早 100~200ms 在背景預抓 JSON
function prefetchPost(id: string) {
  if (!detailCache.has(id) && !inflightRequests.has(id)) {
    fetchPostDetail(id)
  }
}

// 點選文章：按需動態載入 public/posts/[id].json（含骨架屏與滑入動畫停穩保護）
async function selectPost(id: string) {
  const isFirstOpenOnMobile = !selectedPostId.value && window.innerWidth <= 1050
  if (!selectedPostId.value && window.innerWidth > 1050) {
    savedWindowScrollY.value = window.scrollY
  }

  dragOffsetX.value = 0
  isDraggingSheet.value = false
  isClosingSheet.value = false
  hasEnteredSheet.value = false
  selectedPostId.value = id
  isBlogVisible.value = true
  emit('toggle-lock-scroll', true)

  // 進場動畫播完（0.45s）後永久解除 CSS animation，避免後續拖曳放開時重播閃跳
  const slideDuration = isFirstOpenOnMobile ? 450 : 0
  setTimeout(() => {
    if (selectedPostId.value === id) {
      hasEnteredSheet.value = true
    }
  }, slideDuration + 10)

  await nextTick()
  scrollArticleToTop()
  requestAnimationFrame(() => {
    updateSidebarPosition()
  })

  // 桌機版或已在閱讀內頁點擊「上一篇／下一篇」時，若快取命中直接秒開
  if (detailCache.has(id) && !isFirstOpenOnMobile) {
    shouldFadeContent.value = false
    isLoadingPost.value = false
    currentDetail.value = detailCache.get(id)!
    return
  }

  // 手機版初次滑入（無論快取是否已命中）：先以輕量骨架屏滑入，等 450ms 動畫完全停穩後再寫入長文並淡入，避免 iOS Safari 邊滑邊渲染長圖閃爍
  shouldFadeContent.value = true
  currentDetail.value = null
  isLoadingPost.value = true
  const enterStartTime = Date.now()

  const data = await fetchPostDetail(id)
  if (selectedPostId.value !== id) return

  const elapsed = Date.now() - enterStartTime
  const remainingSlideMs = isFirstOpenOnMobile ? Math.max(0, slideDuration - elapsed) : 0
  if (remainingSlideMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, remainingSlideMs))
  }

  if (selectedPostId.value === id) {
    currentDetail.value = data
    isLoadingPost.value = false
  }
}

async function backToList() {
  // 手機版先播完往右滑出動畫再卸載文章層，完整露出底下列表
  if (window.innerWidth <= 1050 && !isClosingSheet.value) {
    isDraggingSheet.value = false
    isClosingSheet.value = true
    setTimeout(() => {
      selectedPostId.value = null
      currentDetail.value = null
      isClosingSheet.value = false
      dragOffsetX.value = 0
      emit('toggle-lock-scroll', false)
    }, 250)
    return
  }

  selectedPostId.value = null
  currentDetail.value = null
  isClosingSheet.value = false
  dragOffsetX.value = 0
  emit('toggle-lock-scroll', false)

  await nextTick()
  window.scrollTo({ top: savedWindowScrollY.value, behavior: 'instant' })
}

// 即時跟手向右拖曳返回手勢 (Interactive Drag-to-Back)
let touchStartX = 0
let touchStartY = 0
let touchStartTime = 0
let gestureAxis: 'none' | 'horizontal' | 'vertical' = 'none'

function handleTouchStart(e: TouchEvent) {
  if (window.innerWidth > 1050 || isClosingSheet.value) return
  touchStartX = e.touches[0].clientX
  touchStartY = e.touches[0].clientY
  touchStartTime = Date.now()
  gestureAxis = 'none'
}

function handleTouchMove(e: TouchEvent) {
  if (window.innerWidth > 1050 || isClosingSheet.value) return
  const currentX = e.touches[0].clientX
  const currentY = e.touches[0].clientY
  const diffX = currentX - touchStartX
  const diffY = currentY - touchStartY

  // 鎖定手勢軸向，避免上下閱讀捲動時誤觸左右滑動
  if (gestureAxis === 'none') {
    if (Math.abs(diffX) > 10 || Math.abs(diffY) > 10) {
      gestureAxis = Math.abs(diffX) > Math.abs(diffY) * 1.15 && diffX > 0 ? 'horizontal' : 'vertical'
    }
  }

  if (gestureAxis === 'horizontal') {
    if (e.cancelable) e.preventDefault()
    isDraggingSheet.value = true
    dragOffsetX.value = Math.max(0, diffX)
  }
}

function handleTouchEnd() {
  if (gestureAxis !== 'horizontal') {
    gestureAxis = 'none'
    return
  }

  const elapsed = Date.now() - touchStartTime
  const velocityX = dragOffsetX.value / Math.max(elapsed, 1)
  const threshold = window.innerWidth * 0.32

  isDraggingSheet.value = false
  gestureAxis = 'none'

  // 往右滑超過螢幕 32% 或快速輕撥即順勢滑出返回，否則彈回原位
  if (dragOffsetX.value > threshold || (dragOffsetX.value > 55 && velocityX > 0.5)) {
    backToList()
  } else {
    dragOffsetX.value = 0
  }
}

function scrollToHeading(id: string) {
  const el = document.getElementById(id)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' })
  }
}

// ==================== Threads 風格全螢幕相簿燈箱（Shared Element 原圖飛入飛出＋兩指縮放） ====================
const lightboxImageSrc = ref<string | null>(null)
const lightboxImageAlt = ref<string>('')
const lightboxImgRef = ref<HTMLImageElement | null>(null)
let lightboxOriginImgEl: HTMLImageElement | null = null

const lbScale = ref(1)
const lbTranslateX = ref(0)
const lbTranslateY = ref(0)
const lbIsAnimating = ref(false)
const lbIsClosing = ref(false)
const lbIsDraggingDismiss = ref(false)
const lbBgOpacity = ref(0.95)
const lbImgOpacity = ref(1)

const lightboxBackdropStyle = computed(() => ({
  backgroundColor: `rgba(0, 0, 0, ${lbIsClosing.value ? 0 : lbBgOpacity.value})`,
  transition: lbIsAnimating.value || lbIsClosing.value ? 'background-color 0.28s cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
}))

const lightboxImgStyle = computed(() => ({
  transform: `translate3d(${lbTranslateX.value}px, ${lbTranslateY.value}px, 0) scale(${lbScale.value})`,
  opacity: lbImgOpacity.value,
  transition: lbIsAnimating.value || lbIsClosing.value
    ? 'transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease'
    : 'none'
}))

// 計算燈箱大圖相對於文章原圖的 FLIP 位移與縮放比例
function getOriginFlipTransform() {
  if (!lightboxOriginImgEl || !lightboxImgRef.value) return null
  const originRect = lightboxOriginImgEl.getBoundingClientRect()
  const targetWidth = lightboxImgRef.value.offsetWidth
  const targetHeight = lightboxImgRef.value.offsetHeight
  if (!originRect.width || !originRect.height || !targetWidth || !targetHeight) return null

  const originCenterX = originRect.left + originRect.width / 2
  const originCenterY = originRect.top + originRect.height / 2
  const viewportCenterX = window.innerWidth / 2
  const viewportCenterY = window.innerHeight / 2

  return {
    x: originCenterX - viewportCenterX,
    y: originCenterY - viewportCenterY,
    scale: Math.min(originRect.width / targetWidth, originRect.height / targetHeight)
  }
}

function resetLightboxTransform(animate = false) {
  lbIsAnimating.value = animate
  lbIsDraggingDismiss.value = false
  lbScale.value = 1
  lbTranslateX.value = 0
  lbTranslateY.value = 0
  lbBgOpacity.value = 0.95
  lbImgOpacity.value = 1
  if (animate) {
    setTimeout(() => {
      lbIsAnimating.value = false
    }, 300)
  }
}

async function handleArticleContentClick(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  if (target && target.tagName === 'IMG') {
    const imgEl = target as HTMLImageElement
    if (imgEl.src) {
      lightboxOriginImgEl = imgEl
      lbIsClosing.value = false
      lbIsDraggingDismiss.value = false
      lbIsAnimating.value = false
      lbBgOpacity.value = 0
      lbImgOpacity.value = 1
      lightboxImageSrc.value = imgEl.src
      lightboxImageAlt.value = imgEl.alt || '文章圖片檢視'

      await nextTick()
      const startFlip = getOriginFlipTransform()
      if (startFlip) {
        // 先無動畫對齊文章原圖位置與大小，下一幀再平滑展開到全螢幕正中央
        lbScale.value = startFlip.scale
        lbTranslateX.value = startFlip.x
        lbTranslateY.value = startFlip.y
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resetLightboxTransform(true)
          })
        })
      } else {
        resetLightboxTransform(false)
      }
    }
  }
}

function closeLightbox(flyBackToOrigin = true) {
  if (lbIsClosing.value) return
  lbIsClosing.value = true
  lbIsAnimating.value = true
  lbBgOpacity.value = 0

  if (flyBackToOrigin) {
    const endFlip = getOriginFlipTransform()
    if (endFlip) {
      // 平滑飛回文章裡原圖的精準位置與大小
      lbScale.value = endFlip.scale
      lbTranslateX.value = endFlip.x
      lbTranslateY.value = endFlip.y
    } else {
      lbImgOpacity.value = 0
    }
  } else {
    lbImgOpacity.value = 0
  }

  setTimeout(() => {
    lightboxImageSrc.value = null
    lightboxImageAlt.value = ''
    lightboxOriginImgEl = null
    lbIsClosing.value = false
    resetLightboxTransform(false)
  }, 210)
}

// 限制放大平移時不超出圖片合理邊界
function clampLightboxPan(x: number, y: number, scale: number) {
  const img = lightboxImgRef.value
  if (!img || scale <= 1) return { x: 0, y: 0 }
  const maxOffsetX = Math.max(0, (img.offsetWidth * scale - window.innerWidth) / 2 + 24)
  const maxOffsetY = Math.max(0, (img.offsetHeight * scale - window.innerHeight) / 2 + 24)
  return {
    x: Math.max(-maxOffsetX, Math.min(maxOffsetX, x)),
    y: Math.max(-maxOffsetY, Math.min(maxOffsetY, y))
  }
}

// 燈箱手勢狀態變數（支援雙指縮放、雙擊放大、未放大時任意方向拖曳關閉）
let lbGestureMode: 'none' | 'pan-or-dismiss' | 'pinch' = 'none'
let lbStartX = 0
let lbStartY = 0
let lbStartTranslateX = 0
let lbStartTranslateY = 0
let lbStartTime = 0
let lbInitialPinchDist = 0
let lbInitialScale = 1
let lbPinchMidX = 0
let lbPinchMidY = 0
let lbLastTapTime = 0
let lbLastTapX = 0
let lbLastTapY = 0

function getTouchDistance(t1: Touch, t2: Touch) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)
}

function handleLightboxTouchStart(e: TouchEvent) {
  if (lbIsClosing.value) return
  lbIsAnimating.value = false

  if (e.touches.length === 2) {
    lbGestureMode = 'pinch'
    lbInitialPinchDist = getTouchDistance(e.touches[0], e.touches[1])
    lbInitialScale = lbScale.value
    lbStartTranslateX = lbTranslateX.value
    lbStartTranslateY = lbTranslateY.value
    lbPinchMidX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - window.innerWidth / 2
    lbPinchMidY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - window.innerHeight / 2
  } else if (e.touches.length === 1) {
    const touch = e.touches[0]
    const now = Date.now()

    // 偵測雙擊（300ms 內連續點擊同一區域）：在 1x 與 2.5x 間平滑切換
    if (
      now - lbLastTapTime < 300 &&
      Math.hypot(touch.clientX - lbLastTapX, touch.clientY - lbLastTapY) < 32
    ) {
      lbLastTapTime = 0
      lbGestureMode = 'none'
      if (lbScale.value > 1.05) {
        resetLightboxTransform(true)
      } else {
        const targetScale = 2.5
        const tapOffsetX = touch.clientX - window.innerWidth / 2
        const tapOffsetY = touch.clientY - window.innerHeight / 2
        const clamped = clampLightboxPan(-tapOffsetX * 1.2, -tapOffsetY * 1.2, targetScale)
        lbIsAnimating.value = true
        lbScale.value = targetScale
        lbTranslateX.value = clamped.x
        lbTranslateY.value = clamped.y
        lbBgOpacity.value = 0.95
        setTimeout(() => {
          lbIsAnimating.value = false
        }, 280)
      }
      return
    }

    lbLastTapTime = now
    lbLastTapX = touch.clientX
    lbLastTapY = touch.clientY

    lbGestureMode = 'pan-or-dismiss'
    lbStartX = touch.clientX
    lbStartY = touch.clientY
    lbStartTranslateX = lbTranslateX.value
    lbStartTranslateY = lbTranslateY.value
    lbStartTime = now
  }
}

function handleLightboxTouchMove(e: TouchEvent) {
  if (lbIsClosing.value) return
  if (e.cancelable) e.preventDefault()

  if (lbGestureMode === 'pinch' && e.touches.length === 2) {
    const currentDist = getTouchDistance(e.touches[0], e.touches[1])
    const ratio = currentDist / Math.max(lbInitialPinchDist, 1)
    const nextScale = Math.max(1, Math.min(4.5, lbInitialScale * ratio))
    const scaleDelta = nextScale / lbInitialScale

    lbScale.value = nextScale
    if (nextScale === 1) {
      lbTranslateX.value = 0
      lbTranslateY.value = 0
    } else {
      const clamped = clampLightboxPan(
        lbPinchMidX - (lbPinchMidX - lbStartTranslateX) * scaleDelta,
        lbPinchMidY - (lbPinchMidY - lbStartTranslateY) * scaleDelta,
        nextScale
      )
      lbTranslateX.value = clamped.x
      lbTranslateY.value = clamped.y
    }
    lbBgOpacity.value = 0.95
  } else if (lbGestureMode === 'pan-or-dismiss' && e.touches.length === 1) {
    const dx = e.touches[0].clientX - lbStartX
    const dy = e.touches[0].clientY - lbStartY

    if (lbScale.value > 1.02) {
      // 已放大狀態：單指自由平移檢視圖片細節
      const clamped = clampLightboxPan(lbStartTranslateX + dx, lbStartTranslateY + dy, lbScale.value)
      lbTranslateX.value = clamped.x
      lbTranslateY.value = clamped.y
    } else {
      // 未放大狀態（Threads 手感）：上下左右任一方向跟手滑動，背景透明度隨距離漸淡，並隱藏右上角關閉鈕
      lbTranslateX.value = dx
      lbTranslateY.value = dy
      const dist = Math.hypot(dx, dy)
      lbIsDraggingDismiss.value = dist > 8
      lbBgOpacity.value = Math.max(0.18, 0.95 - (dist / 320) * 0.77)
    }
  }
}

function handleLightboxTouchEnd(e: TouchEvent) {
  if (lbIsClosing.value) return

  // 雙指縮放放開後，若剩下一根手指，平順過渡避免跳動；全部放開則檢查倍率回彈
  if (e.touches.length > 0) {
    lbGestureMode = 'none'
    return
  }

  if (lbGestureMode === 'pinch') {
    lbGestureMode = 'none'
    if (lbScale.value <= 1.05) {
      resetLightboxTransform(true)
    } else {
      const clamped = clampLightboxPan(lbTranslateX.value, lbTranslateY.value, lbScale.value)
      lbIsAnimating.value = true
      lbTranslateX.value = clamped.x
      lbTranslateY.value = clamped.y
      setTimeout(() => {
        lbIsAnimating.value = false
      }, 280)
    }
    return
  }

  if (lbGestureMode === 'pan-or-dismiss') {
    lbGestureMode = 'none'
    lbIsDraggingDismiss.value = false
    if (lbScale.value <= 1.02) {
      const dist = Math.hypot(lbTranslateX.value, lbTranslateY.value)
      const elapsed = Math.max(Date.now() - lbStartTime, 1)
      const velocity = dist / elapsed

      // 往任何方向滑動超過 95px 或快速輕撥即順勢滑出螢幕關閉
      if (dist > 95 || (dist > 45 && velocity > 0.45)) {
        const factor = dist > 0 ? Math.max(window.innerWidth, window.innerHeight) / dist : 2
        lbIsAnimating.value = true
        lbTranslateX.value = lbTranslateX.value * factor
        lbTranslateY.value = lbTranslateY.value * factor
        closeLightbox(false)
      } else {
        resetLightboxTransform(true)
      }
    }
  }
}

// 桌機版支援滑鼠雙擊放大／還原
function handleLightboxDoubleClick(e: MouseEvent) {
  if (lbScale.value > 1.05) {
    resetLightboxTransform(true)
  } else {
    const targetScale = 2.2
    const offsetX = e.clientX - window.innerWidth / 2
    const offsetY = e.clientY - window.innerHeight / 2
    const clamped = clampLightboxPan(-offsetX * 1.1, -offsetY * 1.1, targetScale)
    lbIsAnimating.value = true
    lbScale.value = targetScale
    lbTranslateX.value = clamped.x
    lbTranslateY.value = clamped.y
    setTimeout(() => {
      lbIsAnimating.value = false
    }, 280)
  }
}

function handleGlobalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && lightboxImageSrc.value) {
    closeLightbox()
  }
}

// 動態計算左側目錄的頂部距離，並偵測 Blog 分頁是否在目前螢幕中
const sidebarTop = ref<number>(360)
const isBlogVisible = ref<boolean>(true)
let visibilityObserver: IntersectionObserver | null = null
let isTicking = false

function updateSidebarPosition() {
  isMobileViewport.value = window.innerWidth <= 1050
  if (isMobileViewport.value || isTicking) return
  isTicking = true
  requestAnimationFrame(() => {
    const container = document.querySelector('.blog-container')
    if (container) {
      const rectTop = container.getBoundingClientRect().top
      sidebarTop.value = Math.max(100, rectTop + 40)
    }
    isTicking = false
  })
}

// 當從其他分頁（如 ABOUT）切回 BLOG 時，重新對齊左側目錄高度並重置捲動位置
watch(isBlogVisible, (visible) => {
  if (visible && selectedPostId.value && window.innerWidth > 1050) {
    updateSidebarPosition()
    setTimeout(updateSidebarPosition, 120)
    setTimeout(updateSidebarPosition, 350)
  }
})

onMounted(() => {
  updateSidebarPosition()
  window.addEventListener('scroll', updateSidebarPosition, { passive: true })
  window.addEventListener('resize', updateSidebarPosition, { passive: true })
  window.addEventListener('keydown', handleGlobalKeydown)

  // 監聽 Blog 區塊是否還在目前視窗內（切換去別的分頁時自動隱藏目錄）
  const container = document.querySelector('.blog-container')
  if (container) {
    visibilityObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        const inHorizontalView =
          entry.boundingClientRect.right > 50 &&
          entry.boundingClientRect.left < window.innerWidth - 50
        isBlogVisible.value = entry.isIntersecting && inHorizontalView
      },
      { threshold: 0 }
    )
    visibilityObserver.observe(container)
  }
})

onUnmounted(() => {
  window.removeEventListener('scroll', updateSidebarPosition)
  window.removeEventListener('resize', updateSidebarPosition)
  window.removeEventListener('keydown', handleGlobalKeydown)
  if (visibilityObserver) {
    visibilityObserver.disconnect()
  }
})
</script>

<template>
  <div class="blog-container">
    <!-- 1. 文章列表畫面（手機版閱讀時保留在底層，桌機版閱讀時隱藏） -->
    <div
      class="posts-list-view"
      :class="{ 'is-background-under-post': Boolean(selectedPostId) }"
    >
      <div class="blog-list-header">
        <h2 class="section-title">全部文章</h2>
        <div class="header-count">共 {{ filteredPosts.length }} 篇，新的在上面</div>
      </div>

      <!-- 自動擴充分類切換列（手機版單排橫向滑動，阻止冒泡避免誤觸全站橫向分頁切換） -->
      <div class="category-tabs-bar" @touchmove.stop>
        <button
          v-for="cat in categories"
          :key="cat"
          class="cat-tab-btn"
          :class="{ active: activeCategory === cat }"
          :style="activeCategory === cat ? {
            backgroundColor: getCategoryColor(cat),
            boxShadow: `0 2px 8px ${getCategoryColor(cat)}40`
          } : {}"
          @click="activeCategory = cat"
        >
          {{ cat }}
        </button>
      </div>

      <div v-if="filteredPosts.length === 0" class="empty-state">
        此分類目前尚無文章。
      </div>

      <!-- 緊湊型高密度文章列表 -->
      <div class="dense-posts-list">
        <article
          v-for="post in filteredPosts"
          :key="post.id"
          class="dense-post-row"
          @mouseenter="prefetchPost(post.id)"
          @touchstart.passive="prefetchPost(post.id)"
          @click="selectPost(post.id)"
        >
          <div class="row-left-col">
            <span
              class="row-category"
              :style="{
                color: getCategoryColor(post.category),
                backgroundColor: `color-mix(in srgb, ${getCategoryColor(post.category)} 9%, #ffffff)`,
                borderColor: `color-mix(in srgb, ${getCategoryColor(post.category)} 25%, #ffffff)`
              }"
            >
              {{ post.category }}
            </span>
            <span class="row-date">{{ post.date }}</span>
          </div>

          <div class="row-main-col">
            <h3 class="row-title">{{ post.title }}</h3>
            <p v-if="post.subtitle" class="row-subtitle">
              {{ post.subtitle }}
            </p>
          </div>
        </article>
      </div>
    </div>

    <!-- 2. 文章閱讀內頁（手機版為覆蓋在列表上方的可拖曳白紙卡） -->
    <Teleport to="body" :disabled="!isMobileViewport">
      <div
        v-if="selectedPostId"
        ref="articleSheetRef"
        class="post-detail-layout"
        :class="{ 'is-dragging-sheet': hasEnteredSheet || isDraggingSheet || dragOffsetX > 0 || isClosingSheet }"
        :style="mobileSheetStyle"
        @touchstart.passive="handleTouchStart"
        @touchmove="handleTouchMove"
        @touchend.passive="handleTouchEnd"
      >
      <!-- 左側固定目錄欄（桌機版顯示） -->
      <aside
        v-show="isBlogVisible"
        class="detail-sidebar"
        :style="{
          top: `${sidebarTop}px`,
          maxHeight: `calc(100vh - ${sidebarTop + 30}px)`
        }"
      >
        <button class="back-link-btn" @click="backToList">
          ← 回所有文章
        </button>

        <div v-if="tocList.length > 0" class="toc-wrapper">
          <div class="toc-heading">這篇的段落</div>
          <nav class="toc-nav">
            <a
              v-for="(item, idx) in tocList"
              :key="idx"
              :class="['toc-item', `toc-level-${item.level}`]"
              @click.prevent="scrollToHeading(item.id)"
            >
              {{ item.text }}
            </a>
          </nav>
        </div>
      </aside>

      <!-- 右側文章主體 -->
      <main class="detail-main-content">
        <header class="detail-header">
          <div class="post-meta">
            <span
              class="post-category-tag"
              :style="{
                backgroundColor: `${getCategoryColor(currentMeta?.category || '')}14`,
                color: getCategoryColor(currentMeta?.category || ''),
                border: `1px solid ${getCategoryColor(currentMeta?.category || '')}30`
              }"
            >
              {{ currentMeta?.category }}
            </span>
            <span class="post-date">{{ currentMeta?.date }}</span>
          </div>
          <h1 class="detail-title">{{ currentMeta?.title }}</h1>
          <p v-if="currentMeta?.subtitle" class="detail-subtitle">
            {{ currentMeta.subtitle }}
          </p>
        </header>

        <!-- 段落骨架屏（預留文章高度，消除版面跳動與閃爍） -->
        <div v-if="isLoadingPost" class="article-skeleton-wrapper" aria-hidden="true">
          <div class="skeleton-line w-92"></div>
          <div class="skeleton-line w-100"></div>
          <div class="skeleton-line w-85"></div>
          <div class="skeleton-heading"></div>
          <div class="skeleton-line w-96"></div>
          <div class="skeleton-line w-100"></div>
          <div class="skeleton-line w-78"></div>
          <div class="skeleton-line w-90"></div>
        </div>

        <!-- 預渲染 HTML 內文（僅慢網載入後柔順淡入，預抓秒開時直接隨卡片滑入） -->
        <article
          v-else
          class="markdown-body"
          :class="{ 'article-content-fade': shouldFadeContent }"
          @click="handleArticleContentClick"
          v-html="renderedContent"
        ></article>

        <!-- 底部上一篇 / 下一篇（等內文高度就緒後再顯示，避免先出現在螢幕中間又被往下推開） -->
        <nav v-show="!isLoadingPost" class="post-pagination-section">
          <div class="pagination-col prev-col">
            <div
              v-if="prevPost"
              class="pagination-card"
              @click="selectPost(prevPost.id)"
            >
              <span class="nav-direction">← 上一篇</span>
              <span class="nav-title">{{ prevPost.title }}</span>
            </div>
          </div>

          <div class="pagination-col next-col">
            <div
              v-if="nextPost"
              class="pagination-card"
              @click="selectPost(nextPost.id)"
            >
              <span class="nav-direction">下一篇 →</span>
              <span class="nav-title">{{ nextPost.title }}</span>
            </div>
          </div>
        </nav>
      </main>
      </div>
    </Teleport>

    <!-- Threads 風格全螢幕相簿燈箱（無多餘文字、兩指縮放、未放大時任意方向滑動關閉） -->
    <Teleport to="body">
      <div
        v-if="lightboxImageSrc"
        class="article-image-lightbox"
        :class="{ 'is-closing': lbIsClosing }"
        role="dialog"
        aria-modal="true"
        :style="lightboxBackdropStyle"
        @touchstart="handleLightboxTouchStart"
        @touchmove="handleLightboxTouchMove"
        @touchend="handleLightboxTouchEnd"
        @touchcancel="handleLightboxTouchEnd"
      >
        <button
          type="button"
          class="lightbox-close-btn"
          :class="{ 'is-hidden': lbIsClosing || lbIsDraggingDismiss }"
          aria-label="關閉圖片檢視"
          @click.stop="closeLightbox()"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>

        <div class="lightbox-stage">
          <img
            ref="lightboxImgRef"
            :src="lightboxImageSrc"
            :alt="lightboxImageAlt"
            class="lightbox-full-img"
            :style="lightboxImgStyle"
            @dblclick="handleLightboxDoubleClick"
          />
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.blog-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 40px 24px 80px;
}

/* ==================== 頂部標題與分類 ==================== */
.blog-list-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  max-width: 960px;
  margin: 0 auto 1.5rem;
}

.section-title {
  font-size: 2.2rem;
  font-weight: 800;
  color: #0f172a;
  letter-spacing: -0.02em;
  margin: 0;
}

.header-count {
  font-size: 0.9rem;
  color: #64748b;
  font-weight: 500;
}

.category-tabs-bar {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  max-width: 960px;
  margin: 0 auto 2.5rem;
}

.cat-tab-btn {
  background: #f1f5f9;
  border: 1px solid transparent;
  color: #475569;
  padding: 6px 18px;
  border-radius: 9999px;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.cat-tab-btn:hover {
  background: #e2e8f0;
  color: #0f172a;
}

.cat-tab-btn.active {
  background: #123247;
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(18, 50, 71, 0.2);
}

.empty-state {
  color: #64748b;
  padding: 60px 0;
  text-align: center;
  font-size: 0.95rem;
}

/* ==================== 段落骨架屏與內文淡入 ==================== */
.article-skeleton-wrapper {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 8px 0 40px;
}

.skeleton-heading {
  height: 26px;
  width: 48%;
  margin-top: 24px;
  margin-bottom: 4px;
  border-radius: 6px;
  background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
  background-size: 200% 100%;
  animation: skeletonShimmer 1.4s infinite ease-in-out;
}

.skeleton-line {
  height: 16px;
  border-radius: 6px;
  background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
  background-size: 200% 100%;
  animation: skeletonShimmer 1.4s infinite ease-in-out;
}

.skeleton-line.w-100 { width: 100%; }
.skeleton-line.w-96 { width: 96%; }
.skeleton-line.w-92 { width: 92%; }
.skeleton-line.w-90 { width: 90%; }
.skeleton-line.w-85 { width: 85%; }
.skeleton-line.w-78 { width: 78%; }

@keyframes skeletonShimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

.article-content-fade {
  animation: articleFadeIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes articleFadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

/* ==================== 緊湊型文章列表 ==================== */
.dense-posts-list {
  display: flex;
  flex-direction: column;
  max-width: 960px;
  margin: 0 auto;
  border-top: 1px solid #e2e8f0;
}

.dense-post-row {
  display: flex;
  align-items: flex-start;
  gap: 24px;
  padding: 20px 12px;
  border-bottom: 1px solid #e2e8f0;
  cursor: pointer;
  transition: background-color 0.15s ease;
  border-radius: 6px;
}

@media (hover: hover) and (pointer: fine) {
  .dense-post-row:hover {
    background-color: rgba(248, 250, 252, 0.8);
  }

  .dense-post-row:hover .row-title {
    color: #15803d;
  }
}

.row-left-col {
  width: 230px;
  flex-shrink: 0;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  align-self: center;
  gap: 16px;
}

.row-category {
  min-width: 96px;
  text-align: center;
  flex-shrink: 0;
  font-size: 0.78rem;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 6px;
  border: 1px solid transparent;
  white-space: nowrap;
}

.row-date {
  font-size: 0.85rem;
  color: #64748b;
  font-weight: 500;
  white-space: nowrap;
}

.row-main-col {
  flex: 1;
  min-width: 0;
}

.row-title {
  font-size: 1.15rem;
  font-weight: 700;
  color: #0f172a;
  margin: 0 0 6px 0;
  line-height: 1.45;
  transition: color 0.15s ease;
}

.row-subtitle {
  font-size: 0.92rem;
  line-height: 1.6;
  color: #64748b;
  margin: 0;
}

/* ==================== 閱讀內頁兩欄 Fixed 配置 ==================== */
.post-detail-layout {
  display: block;
  position: relative;
  width: 100%;
  padding-left: 340px;
  box-sizing: border-box;
  overscroll-behavior-x: contain;
  touch-action: pan-y;
}

.detail-sidebar {
  position: fixed;
  top: 100px;
  left: max(24px, calc((100vw - 1200px) / 2 + 24px));
  width: 290px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-height: calc(100vh - 130px);
  overflow-y: auto;
  padding-right: 12px;
  z-index: 20;
}


.back-link-btn {
  background: transparent;
  border: none;
  font-size: 15px;
  font-weight: 600;
  color: #475569;
  cursor: pointer;
  padding: 0;
  display: inline-flex;
  align-items: center;
  text-align: left;
  transition: color 0.15s ease;
}

.back-link-btn:hover {
  color: #0f172a;
}

.toc-wrapper {
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-top: 1px solid #e2e8f0;
  padding-top: 16px;
}

.toc-heading {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #94a3b8;
  text-transform: uppercase;
}

.toc-nav {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.toc-item {
  line-height: 1.5;
  text-decoration: none;
  cursor: pointer;
  transition: color 0.15s ease;
  word-break: break-word;
}

.toc-level-1 {
  font-size: 14.5px;
  font-weight: 700;
  color: #0f172a;
  margin-top: 6px;
}

.toc-level-2 {
  font-size: 13.5px;
  font-weight: 400;
  color: #64748b;
  padding-left: 14px;
  border-left: 2px solid #e2e8f0;
}

.toc-item:hover {
  color: #ea580c;
}

/* ==================== 內文樣式 ==================== */
.detail-main-content {
  flex: 1 1 0%;
  width: 100%;
  min-width: 0 !important;
  max-width: 100%;
  box-sizing: border-box;
}

.detail-header {
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 24px;
  margin-bottom: 32px;
}

.post-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.post-category-tag {
  background: #f1f5f9;
  color: #0f172a;
  padding: 2px 10px;
  border-radius: 999px;
  font-weight: 600;
  font-size: 12px;
}

.detail-title {
  font-size: 34px;
  font-weight: 800;
  line-height: 1.35;
  margin: 0 0 12px 0;
  color: #0f172a;
  letter-spacing: -0.02em;
}

.detail-subtitle {
  font-size: 1.05rem;
  line-height: 1.6;
  color: #64748b;
  margin: 0;
}

:deep(.article-h1) {
  scroll-margin-top: 110px;
  font-size: 26px;
  font-weight: 800;
  color: #0f172a;
  margin-top: 52px;
  margin-bottom: 20px;
  padding-bottom: 10px;
  border-bottom: 2px solid #e2e8f0;
}

:deep(.article-h2) {
  scroll-margin-top: 110px;
  font-size: 21px;
  font-weight: 700;
  color: #1e293b;
  margin-top: 36px;
  margin-bottom: 16px;
}

:deep(.markdown-body p) {
  line-height: 1.85;
  color: #334155;
  font-size: 16.5px;
  margin-bottom: 20px;
}

:deep(.markdown-body ul),
:deep(.markdown-body ol) {
  margin: 16px 0;
  padding-left: 24px;
  color: #334155;
  line-height: 1.85;
}

:deep(.markdown-body li) {
  margin-bottom: 8px;
}

:deep(.markdown-body img) {
  display: block;
  width: auto;
  max-width: 100%;
  height: auto;
  border-radius: 10px;
  margin: 24px auto;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.06);
  cursor: zoom-in;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

:deep(.markdown-body img:hover) {
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
}

:deep(.markdown-body) {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  overflow-wrap: break-word;
  word-break: break-word;
}

:deep(.markdown-body pre) {
  background: #0f172a;
  color: #f8fafc;
  padding: 16px;
  border-radius: 8px;
  max-width: 100% !important;
  overflow-x: auto !important;
  box-sizing: border-box !important;
  margin: 24px 0;
}

:deep(.markdown-body :not(pre) > code) {
  background: #f1f5f9;
  color: #0f172a;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 0.9em;
  white-space: normal !important;
  word-break: break-all !important;
}

:deep(.markdown-body pre code) {
  background: transparent;
  color: inherit;
  padding: 0;
}

:deep(.markdown-body table) {
  display: block !important;
  width: 100% !important;
  max-width: 100% !important;
  overflow-x: auto !important;
  box-sizing: border-box !important;
  border-collapse: collapse;
  margin: 24px 0;
}

:deep(.markdown-body th),
:deep(.markdown-body td) {
  padding: 8px 12px;
  border: 1px solid #e2e8f0;
}

:deep(.markdown-body blockquote) {
  max-width: 100%;
  box-sizing: border-box;
  margin: 20px 0;
  padding: 12px 18px;
  border-left: 4px solid #ea580c;
  background: #f8fafc;
}

/* ==================== 底部：上一篇 / 下一篇 ==================== */
.post-pagination-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-top: 60px;
  padding-top: 32px;
  border-top: 1px solid #e2e8f0;
}

.pagination-col {
  display: flex;
}

.next-col {
  justify-content: flex-end;
}

.pagination-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 20px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #ffffff;
  cursor: pointer;
  width: 100%;
  max-width: 340px;
  transition: all 0.2s ease;
}

.pagination-card:hover {
  transform: translateY(-2px);
  border-color: #cbd5e1;
  box-shadow: 0 6px 16px rgba(15, 23, 42, 0.05);
}

.next-col .pagination-card {
  align-items: flex-end;
  text-align: right;
}

.nav-direction {
  font-size: 12px;
  font-weight: 700;
  color: #059669;
}

.nav-title {
  font-size: 15px;
  font-weight: 600;
  color: #0f172a;
  line-height: 1.4;
}

/* ==================== 行動端響應式降級（原生雙層卡片推入與跟手拖曳） ==================== */
@keyframes slideInArticleFromRight {
  from {
    transform: translate3d(100%, 0, 0);
  }
  to {
    transform: translate3d(0, 0, 0);
  }
}   

@media (max-width: 1050px) {
  .blog-container {
    padding: 20px 16px 120px !important;
    overflow-x: hidden !important;
  }

  /* 手機版：縮小「全部文章」並與篇數合併靠左，對齊下方分類按鈕 */
  .blog-list-header {
    justify-content: flex-start;
    align-items: baseline;
    gap: 10px;
    margin-bottom: 1rem;
  }

  .section-title {
    font-size: 1.35rem;
    color: #0f172a;
  }

  .header-count {
    font-size: 0.85rem;
    color: #64748b;
  }

  /* 手機版：分類膠囊改為單排橫向滑動，隱藏捲動條並預留右側滑動提示 */
  .category-tabs-bar {
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior-x: contain;
    touch-action: pan-x;
    scrollbar-width: none;
    margin: 0 -16px 1.5rem;
    padding: 2px 16px 6px;
  }

  .category-tabs-bar::-webkit-scrollbar {
    display: none;
  }

  .cat-tab-btn {
    flex-shrink: 0;
  }

  /* 手機版點進文章後，列表層保持掛載在底層（拖曳文章卡片時左側直接透出此列表） */
  .posts-list-view.is-background-under-post {
    pointer-events: none;
  }

  .detail-title {
    font-size: clamp(1.4rem, 5.5vw, 2rem) !important;
    line-height: 1.35 !important;
    word-break: break-word !important;
  }

  .dense-post-row {
    flex-direction: column;
    gap: 8px;
  }

  .row-left-col {
    width: 100%;
    justify-content: flex-start;
    align-self: auto;
    gap: 16px;
  }

  /* 手機版文章閱讀層：全螢幕覆蓋在最上層的純白獨立捲動卡片，進場從右側滑入 */
  .post-detail-layout {
    position: fixed !important;
    inset: 0 !important;
    z-index: 2000 !important;
    width: 100vw !important;
    height: 100dvh !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
    -webkit-overflow-scrolling: touch;
    background: #ffffff !important;
    padding: calc(env(safe-area-inset-top, 0px) + 28px) 18px 120px !important;
    box-shadow: -8px 0 28px rgba(15, 23, 42, 0.14);
    will-change: transform;
    animation: slideInArticleFromRight 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }

  /* 手指拖曳或滑出動畫期間，停用進場 animation 讓 inline transform 完全接管 */
  .post-detail-layout.is-dragging-sheet {
    animation: none !important;
  }

  .detail-sidebar {
    display: none !important;
  }

  .post-pagination-section {
    grid-template-columns: 1fr;
  }

  .pagination-card {
    max-width: 100%;
  }

  .next-col {
    justify-content: flex-start;
  }

  .next-col .pagination-card {
    align-items: flex-start;
    text-align: left;
  }
}

/* 桌機版閱讀文章時隱藏列表層（手機版則保留在底層） */
@media (min-width: 1051px) {
  .posts-list-view.is-background-under-post {
    display: none;
  }
}
</style>

<!-- 手機版透過 Teleport 傳送到 body 後的專屬樣式（避免污染其他頁面） -->
<style>
@media (max-width: 1050px) {
  body > .post-detail-layout {
    position: fixed !important;
    inset: 0 !important;
    z-index: 2000 !important;
    width: 100vw !important;
    height: 100dvh !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
    -webkit-overflow-scrolling: touch;
    background: #ffffff !important;
    padding: calc(env(safe-area-inset-top, 0px) + 28px) 18px 120px !important;
    box-sizing: border-box;
    box-shadow: -8px 0 28px rgba(15, 23, 42, 0.14);
    will-change: transform;
    contain: layout style paint;
    -webkit-backface-visibility: hidden;
    backface-visibility: hidden;
    animation: slideInArticleFromRight 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }

  body > .post-detail-layout.is-dragging-sheet {
    animation: none !important;
  }

  body > .post-detail-layout .detail-sidebar {
    display: none !important;
  }

  body > .post-detail-layout .detail-main-content {
    width: 100%;
    max-width: 100%;
    min-width: 0 !important;
    min-height: calc(100dvh - 140px);
    box-sizing: border-box;
    transform: translateZ(0);
    -webkit-backface-visibility: hidden;
    backface-visibility: hidden;
  }

  body > .post-detail-layout .detail-header {
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 24px;
    margin-bottom: 32px;
  }

  body > .post-detail-layout .post-meta {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
  }

  body > .post-detail-layout .post-category-tag {
    padding: 2px 10px;
    border-radius: 999px;
    font-weight: 600;
    font-size: 12px;
  }

  body > .post-detail-layout .post-date {
    font-size: 0.85rem;
    color: #64748b;
  }

  body > .post-detail-layout .detail-title {
    font-size: clamp(1.4rem, 5.5vw, 2rem) !important;
    font-weight: 800;
    line-height: 1.35 !important;
    margin: 0 0 12px 0;
    color: #0f172a;
    word-break: break-word !important;
  }

  body > .post-detail-layout .detail-subtitle {
    font-size: 1.05rem;
    line-height: 1.6;
    color: #64748b;
    margin: 0;
  }

  body > .post-detail-layout .article-skeleton-wrapper {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 8px 0 40px;
  }

  body > .post-detail-layout .skeleton-heading {
    height: 24px;
    width: 52%;
    margin-top: 20px;
    margin-bottom: 4px;
    border-radius: 6px;
    background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
    background-size: 200% 100%;
    animation: skeletonShimmer 1.4s infinite ease-in-out;
  }

  body > .post-detail-layout .skeleton-line {
    height: 16px;
    border-radius: 6px;
    background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
    background-size: 200% 100%;
    animation: skeletonShimmer 1.4s infinite ease-in-out;
  }

  body > .post-detail-layout .skeleton-line.w-100 { width: 100%; }
  body > .post-detail-layout .skeleton-line.w-96 { width: 96%; }
  body > .post-detail-layout .skeleton-line.w-92 { width: 92%; }
  body > .post-detail-layout .skeleton-line.w-90 { width: 90%; }
  body > .post-detail-layout .skeleton-line.w-85 { width: 85%; }
  body > .post-detail-layout .skeleton-line.w-78 { width: 78%; }

  body > .post-detail-layout .article-content-fade {
    animation: articleFadeIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  body > .post-detail-layout .article-h1 {
    font-size: 24px;
    font-weight: 800;
    color: #0f172a;
    margin-top: 44px;
    margin-bottom: 18px;
    padding-bottom: 10px;
    border-bottom: 2px solid #e2e8f0;
  }

  body > .post-detail-layout .article-h2 {
    font-size: 20px;
    font-weight: 700;
    color: #1e293b;
    margin-top: 32px;
    margin-bottom: 14px;
  }

  body > .post-detail-layout .markdown-body {
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
    overflow-wrap: break-word;
    word-break: break-word;
  }

  body > .post-detail-layout .markdown-body p {
    line-height: 1.85;
    color: #334155;
    font-size: 16.5px;
    margin-bottom: 20px;
  }

  body > .post-detail-layout .markdown-body ul,
  body > .post-detail-layout .markdown-body ol {
    margin: 16px 0;
    padding-left: 24px;
    color: #334155;
    line-height: 1.85;
  }

  body > .post-detail-layout .markdown-body li {
    margin-bottom: 8px;
  }

  body > .post-detail-layout .markdown-body img {
    display: block;
    width: auto;
    max-width: 100%;
    height: auto;
    border-radius: 10px;
    margin: 24px auto;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.06);
    cursor: zoom-in;
  }

  body > .post-detail-layout .markdown-body pre {
    background: #0f172a;
    color: #f8fafc;
    padding: 16px;
    border-radius: 8px;
    max-width: 100% !important;
    overflow-x: auto !important;
    box-sizing: border-box !important;
    margin: 24px 0;
  }

  body > .post-detail-layout .markdown-body :not(pre) > code {
    background: #f1f5f9;
    color: #0f172a;
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 0.9em;
    white-space: normal !important;
    word-break: break-all !important;
  }

  body > .post-detail-layout .markdown-body pre code {
    background: transparent;
    color: inherit;
    padding: 0;
  }

  body > .post-detail-layout .markdown-body table {
    display: block !important;
    width: 100% !important;
    max-width: 100% !important;
    overflow-x: auto !important;
    box-sizing: border-box !important;
    border-collapse: collapse;
    margin: 24px 0;
  }

  body > .post-detail-layout .markdown-body th,
  body > .post-detail-layout .markdown-body td {
    padding: 8px 12px;
    border: 1px solid #e2e8f0;
  }

  body > .post-detail-layout .markdown-body blockquote {
    max-width: 100%;
    box-sizing: border-box;
    margin: 20px 0;
    padding: 12px 18px;
    border-left: 4px solid #ea580c;
    background: #f8fafc;
  }

  body > .post-detail-layout .post-pagination-section {
    display: grid;
    grid-template-columns: 1fr;
    gap: 16px;
    margin-top: 60px;
    padding-top: 32px;
    border-top: 1px solid #e2e8f0;
  }

  body > .post-detail-layout .pagination-card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    gap: 6px;
    padding: 16px 20px;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    background: #ffffff;
    cursor: pointer;
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
  }

  body > .post-detail-layout .nav-direction {
    font-size: 12px;
    font-weight: 700;
    color: #059669;
  }

  body > .post-detail-layout .nav-title {
    font-size: 15px;
    font-weight: 600;
    color: #0f172a;
    line-height: 1.4;
  }
}

/* ==================== Threads 風格全螢幕相簿燈箱（桌機與手機共用） ==================== */
.article-image-lightbox {
  position: fixed;
  inset: 0;
  z-index: 9999;
  width: 100vw;
  height: 100dvh;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.article-image-lightbox.is-closing,
.article-image-lightbox.is-closing * {
  pointer-events: none !important;
  touch-action: auto !important;
}

.lightbox-close-btn {
  position: fixed;
  top: calc(env(safe-area-inset-top, 0px) + 16px);
  right: 18px;
  z-index: 10000;
  width: 42px;
  height: 42px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(38, 38, 38, 0.82);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 1;
  transition: opacity 0.12s ease, background-color 0.2s ease, transform 0.2s ease;
}

.lightbox-close-btn.is-hidden {
  opacity: 0;
  pointer-events: none;
  transition: none;
}

.lightbox-close-btn:hover {
  background: rgba(64, 64, 64, 0.92);
  transform: scale(1.06);
}

.lightbox-stage {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 12px;
  box-sizing: border-box;
  pointer-events: auto;
}

.lightbox-full-img {
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  will-change: transform;
  transform-origin: center center;
  pointer-events: auto;
  -webkit-user-drag: none;
}
</style>