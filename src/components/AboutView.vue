<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import rawTimeline from '../data/timeline.json'

interface TimelineItem {
  id: string
  type: 'point' | 'range'
  color?: string          // 直接支援自訂色碼 (如 #ea580c 或 teal)
  track?: number | string // 手動指定軌道 (1, 2, 3...)
  title: string
  subtitle?: string
  startDate: string
  endDate?: string | null
  isOngoing?: boolean
  dateDisplay: string
  points: string[]
}

const timelineItems = ref<TimelineItem[]>(rawTimeline as TimelineItem[])
const activeHoverId = ref<string | null>(null)

// ==================== 手機版專屬：動態偵測實際邊界 + 區域雙指縮放 + 單指平移 ====================
const viewportRef = ref<HTMLElement | null>(null)
const containerRef = ref<HTMLElement | null>(null)
const isMobile = ref(false)
const baseScale = ref(0.42)     // 全覽基準縮放比例
const currentScale = ref(0.42)  // 當前手勢縮放比例
const panX = ref(0)             // 放大後的水平位移
const panY = ref(0)             // 放大後的垂直位移

// 動態偵測到的真實內容邊界與置中偏移
const dynamicCanvasWidth = ref(860)
const dynamicLeftShift = ref(40)
const SIDE_PADDING = 36         // 左右兩側各自保留的額外留白 (px)

// 手勢狀態紀錄
let gestureMode: 'none' | 'pan' | 'pinch' = 'none'
let startTouchX = 0
let startTouchY = 0
let startPanX = 0
let startPanY = 0
let startPinchDist = 0
let startPinchScale = 1
let startPinchMidX = 0
let startPinchMidY = 0

function measureAndFitMobileLayout() {
  const mobile = window.innerWidth <= 820
  isMobile.value = mobile
  if (!mobile || !containerRef.value || !viewportRef.value) return

  // 1. 暫時歸零 transform 並將寬度撐開至 1200px，避免右側卡片在量測時被手機窄螢幕擠壓變窄
  const containerEl = containerRef.value
  const prevTransform = containerEl.style.transform
  const prevWidth = containerEl.style.width

  containerEl.style.transform = 'none'
  containerEl.style.width = '1200px'

  const containerRect = containerEl.getBoundingClientRect()
  let minLeft = SPINE_X - 40
  let maxRight = SPINE_X + 40

  const nodes = containerEl.querySelectorAll('.metro-card, .metro-date-badge')
  nodes.forEach((node) => {
    const r = node.getBoundingClientRect()
    const relLeft = r.left - containerRect.left
    const relRight = r.right - containerRect.left
    if (relLeft < minLeft) minLeft = relLeft
    if (relRight > maxRight) maxRight = relRight
  })

  // 還原暫時樣式
  containerEl.style.width = prevWidth
  containerEl.style.transform = prevTransform

  // 2. 根據真實左右極限 + 左右額外留白，反推出精準畫布總寬與平移補償
  const contentRealWidth = maxRight - minLeft
  const totalWidth = Math.ceil(contentRealWidth + SIDE_PADDING * 2)
  const shiftX = SIDE_PADDING - minLeft

  dynamicCanvasWidth.value = totalWidth
  dynamicLeftShift.value = shiftX

  // 3. 依視口可用寬度計算預設全覽比例
  const vpWidth = viewportRef.value.clientWidth || (window.innerWidth - 34)
  const fitScale = Math.min(0.95, Math.max(0.28, vpWidth / totalWidth))

  baseScale.value = fitScale
  currentScale.value = fitScale
  panX.value = 0
  panY.value = 0
}

function clampPan(nextX: number, nextY: number, scale: number) {
  const vp = viewportRef.value
  if (!vp) return { x: nextX, y: nextY }

  const vpW = vp.clientWidth
  const vpH = vp.clientHeight
  const contentW = dynamicCanvasWidth.value * scale
  const contentH = canvasHeight.value * scale

  // 水平邊界限制：未超出視口時置中對齊，放大超出後可左右平移至邊緣
  let clampedX = 0
  if (contentW <= vpW) {
    clampedX = (vpW - contentW) / 2
  } else {
    const minX = vpW - contentW
    clampedX = Math.min(0, Math.max(minX, nextX))
  }

  // 垂直邊界限制
  let clampedY = 0
  if (contentH <= vpH) {
    clampedY = 0
  } else {
    const minY = vpH - contentH
    clampedY = Math.min(0, Math.max(minY, nextY))
  }

  return { x: clampedX, y: clampedY }
}

function getTouchDistance(t1: Touch, t2: Touch) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)
}

function onTouchStart(e: TouchEvent) {
  if (!isMobile.value || !viewportRef.value) return

  if (e.touches.length === 2) {
    gestureMode = 'pinch'
    const t1 = e.touches[0]
    const t2 = e.touches[1]
    startPinchDist = getTouchDistance(t1, t2)
    startPinchScale = currentScale.value

    const rect = viewportRef.value.getBoundingClientRect()
    startPinchMidX = (t1.clientX + t2.clientX) / 2 - rect.left
    startPinchMidY = (t1.clientY + t2.clientY) / 2 - rect.top
    startPanX = panX.value
    startPanY = panY.value
  } else if (e.touches.length === 1 && currentScale.value > baseScale.value + 0.02) {
    // 只有在放大狀態下才接管單指平移，預設全覽狀態保留頁面正常上下捲動
    gestureMode = 'pan'
    startTouchX = e.touches[0].clientX
    startTouchY = e.touches[0].clientY
    startPanX = panX.value
    startPanY = panY.value
  } else {
    gestureMode = 'none'
  }
}

function onTouchMove(e: TouchEvent) {
  if (!isMobile.value || !viewportRef.value) return

  if (gestureMode === 'pinch' && e.touches.length === 2) {
    e.preventDefault() // 阻止整頁網頁縮放，僅縮放地鐵圖
    const t1 = e.touches[0]
    const t2 = e.touches[1]
    const dist = getTouchDistance(t1, t2)
    if (startPinchDist <= 0) return

    const maxScale = Math.max(1.8, baseScale.value * 4)
    const nextScale = Math.min(maxScale, Math.max(baseScale.value, startPinchScale * (dist / startPinchDist)))
    const ratio = nextScale / startPinchScale

    // 以兩指中心點為焦點進行縮放定位
    const rawX = startPinchMidX - (startPinchMidX - startPanX) * ratio
    const rawY = startPinchMidY - (startPinchMidY - startPanY) * ratio
    const clamped = clampPan(rawX, rawY, nextScale)

    currentScale.value = nextScale
    panX.value = clamped.x
    panY.value = clamped.y
  } else if (gestureMode === 'pan' && e.touches.length === 1) {
    e.preventDefault() // 放大閱讀細節時，單指專心移動畫布不誤觸整頁捲動
    const dx = e.touches[0].clientX - startTouchX
    const dy = e.touches[0].clientY - startTouchY
    const clamped = clampPan(startPanX + dx, startPanY + dy, currentScale.value)
    panX.value = clamped.x
    panY.value = clamped.y
  }
}

function onTouchEnd(e: TouchEvent) {
  if (!isMobile.value) return
  if (e.touches.length === 0) {
    gestureMode = 'none'
    // 若縮小回接近基準比例，自動貼齊歸位
    if (currentScale.value <= baseScale.value + 0.03) {
      currentScale.value = baseScale.value
      panX.value = 0
      panY.value = 0
    }
  } else if (e.touches.length === 1 && currentScale.value > baseScale.value + 0.02) {
    // 雙指放開一指時平滑銜接為單指平移
    gestureMode = 'pan'
    startTouchX = e.touches[0].clientX
    startTouchY = e.touches[0].clientY
    startPanX = panX.value
    startPanY = panY.value
  }
}

onMounted(async () => {
  await nextTick()
  measureAndFitMobileLayout()
  window.addEventListener('resize', measureAndFitMobileLayout)
})

onUnmounted(() => {
  window.removeEventListener('resize', measureAndFitMobileLayout)
})

// 顏色解析：直接讀取自訂色碼，未設定時使用預設深灰色
function resolveItemColor(item: TimelineItem): string {
  if (item.color && item.color.trim()) {
    return item.color.trim()
  }
  return '#475569'
}

// 軌道索引解析：依 track 屬性指定軌道 (1 轉為 index 0)，未設定預設為第 1 軌 (index 0)
function resolveTrackIndex(item: TimelineItem): number {
  if (item.track !== undefined && item.track !== null && item.track !== '') {
    const parsed = typeof item.track === 'number' ? item.track : parseInt(String(item.track).trim(), 10)
    if (!isNaN(parsed) && parsed > 0) {
      return parsed - 1
    }
  }
  return 0
}

function getYearMonthKey(dateStr: string) {
  if (!dateStr) return ''
  const [y, m] = dateStr.split('-')
  return `${y}.${m.padStart(2, '0')}`
}

function getMonthValue(dateStr: string) {
  const [y, m] = dateStr.split('-').map(Number)
  return y * 12 + m
}

// 座標系統常數
const SPINE_X = 320             // 中央綠線 X 座標
const CURRENT_DATE_STR = '2026-11-01'
const CURRENT_MONTH_VAL = getMonthValue(CURRENT_DATE_STR)
const PIXELS_PER_MONTH = 14     // 1 個月 = 14px

function getRawY(dateStr: string) {
  const mVal = getMonthValue(dateStr)
  const diff = CURRENT_MONTH_VAL - mVal
  return Math.max(30, 50 + diff * PIXELS_PER_MONTH)
}

// 1. 中央不重複的年月刻度（防碰撞安全間距 42px）
const tickNodes = computed(() => {
  const set = new Set<string>()
  timelineItems.value.forEach(item => {
    set.add(getYearMonthKey(item.startDate))
    if (item.endDate) set.add(getYearMonthKey(item.endDate))
  })

  const sortedYm = Array.from(set).sort((a, b) => {
    const [y1, m1] = a.split('.').map(Number)
    const [y2, m2] = b.split('.').map(Number)
    return (y2 * 12 + m2) - (y1 * 12 + m1)
  })

  const result: { ymText: string; y: number }[] = []
  let lastY = -999

  sortedYm.forEach(ym => {
    const [y, m] = ym.split('.')
    let currentY = getRawY(`${y}-${m}-01`)
    
    // 安全間隙防重疊
    if (currentY - lastY < 42) {
      currentY = lastY + 42
    }

    result.push({ ymText: ym, y: currentY })
    lastY = currentY
  })

  return result
})

const tickYMap = computed(() => {
  const map = new Map<string, number>()
  tickNodes.value.forEach(t => map.set(t.ymText, t.y))
  return map
})

// 2. 幾何座標與專屬軌道計算
const processedItems = computed(() => {
  const sorted = [...timelineItems.value].sort((a, b) => {
    return new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
  })

  return sorted.map(item => {
    const startYm = getYearMonthKey(item.startDate)
    const startY = tickYMap.value.get(startYm) ?? getRawY(item.startDate)
    const color = resolveItemColor(item)
    const trackIndex = resolveTrackIndex(item)

    let endY = 0
    if (item.type === 'range') {
      if (item.isOngoing) {
        endY = 25 // 直接對齊中央綠線頂端 (y1="25")
      } else if (item.endDate) {
        const endYm = getYearMonthKey(item.endDate)
        endY = tickYMap.value.get(endYm) ?? getRawY(item.endDate)
      }
    }

    // 專屬軌道 X 座標：依軌道索引平移，每軌間隔 48px
    const trackX = SPINE_X + 70 + trackIndex * 48

    // 計算卡片最終 Y 軸定位：區間項目取垂直中點，單點項目取開始點
    const cardY = item.type === 'range' ? (startY + endY) / 2 : startY

    // 區間項目中央掛接微引線
    let centerConnectorPath = ''
    if (item.type === 'range') {
      centerConnectorPath = `M ${trackX} ${cardY} L ${trackX + 20} ${cardY}`
    }

    // SVG 路徑建構
    let pathD = ''
    let endArrowPath = ''

    if (item.type === 'point') {
      // 左側單點：自中央綠線水平連到左側卡片邊緣
      pathD = `M ${SPINE_X} ${startY} L ${SPINE_X - 52} ${startY}`
    } else {
      // 右側區間：向上生長
      if (item.isOngoing) {
        // L 型向上
        pathD = `M ${SPINE_X} ${startY} L ${trackX} ${startY} L ${trackX} ${endY}`
      } else {
        const targetSpineEdge = SPINE_X + 44
        // ㄇ 型向上至 endY，向左回切至主幹刻度
        pathD = `M ${SPINE_X} ${startY} L ${trackX} ${startY} L ${trackX} ${endY} L ${targetSpineEdge} ${endY}`
        // 結束向左小箭頭
        endArrowPath = `M ${targetSpineEdge + 8} ${endY - 4} L ${targetSpineEdge} ${endY} L ${targetSpineEdge + 8} ${endY + 4} Z`
      }
    }

    return {
      ...item,
      color,
      startY,
      endY,
      cardY,
      trackX,
      pathD,
      centerConnectorPath,
      endArrowPath,
      ymStartDate: startYm,
      ymEndDate: item.endDate ? getYearMonthKey(item.endDate) : (item.isOngoing ? '至今' : '')
    }
  })
})

const canvasHeight = computed(() => {
  if (processedItems.value.length === 0) return 900
  const maxItemY = Math.max(...processedItems.value.map(i => i.startY))
  const maxTickY = Math.max(...tickNodes.value.map(t => t.y))
  return Math.max(maxItemY, maxTickY) + 160
})

// 手機版畫布動態變換：自動對稱左右留白 + 支援局部雙指縮放與平移
const containerDynamicStyle = computed(() => {
  if (isMobile.value) {
    return {
      width: `${dynamicCanvasWidth.value}px`,
      height: `${canvasHeight.value}px`,
      transform: `translate3d(${panX.value}px, ${panY.value}px, 0) scale(${currentScale.value}) translateX(${dynamicLeftShift.value}px)`,
      transformOrigin: 'top left'
    }
  }
  return {
    height: `${canvasHeight.value}px`
  }
})

// 固定外層視口高度為全覽高度（雙指放大時框框大小不亂跳，直接在框內放大漫遊）
const viewportDynamicStyle = computed(() => {
  if (isMobile.value) {
    return {
      height: `${Math.ceil(canvasHeight.value * baseScale.value) + 24}px`
    }
  }
  return {}
})
</script>

<template>
  <div class="about-page-wrapper fade-in">
    <!-- 上半層：Hero 核心簡介層 -->
    <section class="about-hero-section">
      <div class="hero-left">
        <div class="hero-tag">Milton Hsu・29・男・台北</div>
        <h1 class="hero-slogan">
          我擅長與Gemini協作，<br />
          實現符合預期之解決方案!
        </h1>
      </div>

      <div class="hero-right">
        <p class="hero-desc">
          我具備重塑複雜架構讓別人一目了然的能力。在當YouTuber時期，透過教學相長，掌握如何研究機制及簡化呈現，教學影片10萬觀看。
        </p>
        <p class="hero-desc">
          我能高度掌握客戶需求，敏捷交付，客戶也滿意。現在仍協助產學計畫主持人，高效產出其高度認可之對外文件及專案。
        </p>
      </div>
    </section>

    <div class="section-divider-line"></div>

    <!-- 下半層：SVG 向量完美咬合地鐵圖 -->
    <section class="timeline-section">
      <div class="timeline-section-header">
        <h2 class="timeline-section-title">經歷與里程碑</h2>
        <span class="timeline-section-sub">CAREER & MILESTONES</span>
      </div>

      <!-- 外層視口：侷限於此區域內支援兩指縮放與放大後單指拖曳 -->
      <div
        ref="viewportRef"
        class="metro-viewport"
        :style="viewportDynamicStyle"
        @touchstart="onTouchStart"
        @touchmove="onTouchMove"
        @touchend="onTouchEnd"
        @touchcancel="onTouchEnd"
      >
        <div ref="containerRef" class="metro-timeline-container" :style="containerDynamicStyle">
          
          <!-- ==================== 最底層：SVG 向量幾何繪圖層 (z-index: 1) ==================== -->
          <svg class="metro-svg-canvas" :style="{ height: `${canvasHeight}px` }">
            <!-- 1. 中央主幹綠線 -->
            <line 
              :x1="SPINE_X" 
              y1="25" 
              :x2="SPINE_X" 
              :y2="canvasHeight - 40" 
              class="svg-main-spine" 
            />

            <!-- 2. 所有經歷的軌道路徑線條 -->
            <!-- 區間卡片中央水平掛接引線 -->
            <path
              v-for="item in processedItems.filter(i => i.centerConnectorPath)"
              :key="'center-' + item.id"
              :d="item.centerConnectorPath"
              :stroke="item.color"
              class="svg-timeline-path"
              fill="none"
            />

            <!-- 主軌道路徑線 -->
            <path 
              v-for="item in processedItems" 
              :key="'path-' + item.id"
              :d="item.pathD"
              :stroke="item.color"
              class="svg-timeline-path"
              fill="none"
            />

            <!-- 3. ㄇ字型結束向左小箭頭 -->
            <path
              v-for="item in processedItems.filter(i => i.endArrowPath)"
              :key="'arrow-' + item.id"
              :d="item.endArrowPath"
              :fill="item.color"
            />

            <!-- 4. 進行中項目頂端的端點小圓點 -->
            <circle 
              v-for="item in processedItems.filter(i => i.isOngoing)" 
              :key="'dot-' + item.id"
              :cx="item.trackX" 
              :cy="item.endY" 
              r="3.5" 
              :fill="item.color" 
            />
          </svg>

          <!-- ==================== 中層：中央年月刻度框 (z-index: 5) ==================== -->
          <div 
            v-for="tick in tickNodes" 
            :key="tick.ymText"
            class="metro-spine-anchor"
            :style="{ top: `${tick.y}px`, left: `${SPINE_X}px` }"
          >
            <div class="metro-date-badge">{{ tick.ymText }}</div>
          </div>

          <!-- ==================== 上層：卡片本體 (z-index: 10，懸浮提升至 999) ==================== -->
          <div 
            v-for="item in processedItems" 
            :key="item.id"
            class="metro-card-wrapper"
            :class="[
              item.type === 'point' ? 'align-left' : 'align-right',
              { 'is-hovered-wrapper': activeHoverId === item.id }
            ]"
            :style="{ 
              top: `${item.cardY}px`,
              left: item.type === 'point' ? `${SPINE_X - 52}px` : `${item.trackX + 20}px`
            }"
            @mouseenter="activeHoverId = item.id"
            @mouseleave="activeHoverId = null"
            @click="activeHoverId = activeHoverId === item.id ? null : item.id"
          >
            <div 
              class="metro-card"
              :style="{ borderColor: item.color }"
              :class="{ 
                'is-active': activeHoverId === item.id,
                'is-ongoing-card': item.isOngoing 
              }"
            >
              <div class="metro-card-title">{{ item.title }}</div>
              <div v-if="item.subtitle" class="metro-card-subtitle">{{ item.subtitle }}</div>

              <!-- 最頂層：懸浮說明詳細彈窗 (z-index: 9999) -->
              <div v-if="activeHoverId === item.id" class="metro-card-popover">
                <div class="popover-tag" :style="{ background: item.color }">
                  {{ item.type === 'point' ? item.ymStartDate : `${item.ymStartDate} ~ ${item.ymEndDate}` }}
                </div>
                <ul v-if="item.points && item.points.length">
                  <li v-for="(p, pIdx) in item.points" :key="pIdx">{{ p }}</li>
                </ul>
                <div v-else class="popover-empty-desc">{{ item.subtitle || item.title }}</div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.about-page-wrapper {
  max-width: 1140px;
  margin: 0 auto;
  padding: 4rem 1.5rem 6rem;
}

/* ==================== 上半層：Hero 自述區 ==================== */
.about-hero-section {
  display: grid;
  grid-template-columns: 1.45fr 1fr;
  gap: 4rem;
  align-items: start;
  padding-bottom: 3.5rem;
}

.hero-left {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-top: 20px;
}

.hero-tag {
  color: #ea580c;
  font-size: 0.92rem;
  font-weight: 700;
  letter-spacing: 0.05em;
}

.hero-slogan {
  font-size: 2.8rem;
  font-weight: 800;
  color: #0f172a;
  line-height: 1.25;
  letter-spacing: -0.02em;
  margin: 0;
}

.hero-right {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  padding-top: 0.5rem;
}

.hero-desc {
  font-size: 1.05rem;
  line-height: 1.8;
  color: #334155;
  margin: 0;
}

.section-divider-line {
  width: 100%;
  height: 1px;
  background: #e2e8f0;
  margin-bottom: 4rem;
}

/* ==================== 下半層：地鐵圖時間軸 ==================== */
.timeline-section-header {
  margin-bottom: 3rem;
}

.timeline-section-title {
  font-size: 1.8rem;
  font-weight: 800;
  color: #0f172a;
  margin: 0 0 0.3rem 0;
}

.timeline-section-sub {
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #94a3b8;
}

.metro-viewport {
  width: 100%;
}

.metro-timeline-container {
  position: relative;
  max-width: 1040px;
  margin: 0 auto;
}

/* 1. 最底層 SVG 畫布 */
.metro-svg-canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  overflow: visible;
  z-index: 1;
  pointer-events: none;
}

.svg-main-spine {
  stroke: #3f6212;
  stroke-width: 10px;
  stroke-linecap: round;
}

.svg-timeline-path {
  stroke-width: 2.5px;
  stroke-linejoin: round;
  stroke-linecap: round;
}

/* 2. 中層：中央年月刻度框 */
.metro-spine-anchor {
  position: absolute;
  transform: translate(-50%, -50%);
  z-index: 5;
  pointer-events: none;
}

.metro-date-badge {
  font-size: 0.78rem;
  font-weight: 800;
  color: #1e293b;
  background: #ffffff;
  border: 1.5px solid #65a30d;
  padding: 3px 8px;
  border-radius: 6px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
  min-width: 68px;
  text-align: center;
  white-space: nowrap;
}

/* 3. 上層：卡片定位封裝 (懸浮時提升至 999 避免被遮擋) */
.metro-card-wrapper {
  position: absolute;
  transform: translateY(-50%);
  z-index: 10;
}

.metro-card-wrapper.align-left {
  transform: translate(-100%, -50%);
}

.metro-card-wrapper.is-hovered-wrapper {
  z-index: 999;
}

/* 卡片本體 */
.metro-card {
  position: relative;
  background: #ffffff;
  border: 2px solid;
  border-radius: 8px;
  padding: 0.75rem 1.25rem;
  min-width: 230px;
  max-width: 280px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.metro-card:hover, 
.metro-card.is-active {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.metro-card-title {
  font-size: 0.95rem;
  font-weight: 800;
  color: #0f172a;
  line-height: 1.35;
}

.metro-card-subtitle {
  font-size: 0.78rem;
  font-weight: 600;
  color: #64748b;
  margin-top: 3px;
}

/* 進行中項目的呼吸光暈動畫 */
.is-ongoing-card {
  animation: ongoingPulse 2.4s infinite ease-in-out;
}

@keyframes ongoingPulse {
  0% {
    box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.55);
  }
  70% {
    box-shadow: 0 0 0 10px rgba(245, 158, 11, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(245, 158, 11, 0);
  }
}

/* 4. 最頂層：懸浮說明視窗 (z-index: 9999) */
.metro-card-popover {
  position: absolute;
  top: calc(100% + 10px);
  left: 0;
  width: 310px;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  padding: 1rem 1.2rem;
  box-shadow: 0 20px 42px rgba(15, 23, 42, 0.25);
  z-index: 9999;
  pointer-events: none;
}

.align-left .metro-card-popover {
  left: auto;
  right: 0;
}

.popover-tag {
  display: inline-block;
  color: #ffffff;
  font-size: 0.72rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 4px;
  margin-bottom: 0.6rem;
}

.metro-card-popover ul {
  margin: 0;
  padding-left: 1.1rem;
  font-size: 0.84rem;
  color: #334155;
  line-height: 1.6;
}

.metro-card-popover li {
  margin-bottom: 0.35rem;
}

.popover-empty-desc {
  font-size: 0.84rem;
  color: #64748b;
  line-height: 1.5;
}

/* ==================== 行動端預設全覽 + 區域內兩指縮放與左右留白 ==================== */
@media (max-width: 820px) {
  .about-page-wrapper {
    padding: 2.5rem 1rem 120px !important;
  }

  .about-hero-section {
    grid-template-columns: 1fr;
    gap: 2rem;
  }

  .hero-slogan {
    font-size: clamp(1.65rem, 6.2vw, 1.95rem);
    line-height: 1.35;
    letter-spacing: -0.01em;
  }

  .timeline-section-header {
    margin-bottom: 1.25rem;
  }

  .metro-viewport {
    position: relative;
    width: 100%;
    overflow: hidden;
    border-radius: 14px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    padding: 0.75rem 0;
    box-sizing: border-box;
    touch-action: pan-y;
  }

  .metro-timeline-container {
    max-width: none;
    margin: 0;
    will-change: transform;
  }
}
</style>