<template>
  <section class="portfolio-container fade-in">
    <div class="portfolio-header">
      <p class="section-desc">好的排版不只好看，更能讓內容被讀懂</p>
    </div>

    <!-- 作品清單列表 -->
    <div class="projects-list">
      <div 
        v-for="project in projects" 
        :key="project.id" 
        :ref="el => setCardRef(project.id, el)"
        class="project-card"
        @mouseenter="handleMouseEnter(project.id)"
        @mouseleave="handleMouseLeave(project.id)"
      >
        <!-- 作品基本資訊 -->
        <div class="project-meta">
          <div class="project-tags" v-if="project.tags && project.tags.length">
            <span v-for="tag in project.tags" :key="tag" class="tag">{{ tag }}</span>
          </div>
          <!-- 🌟 標題：當放不下時才依逗點、直槓等標點處換行 -->
          <h3 class="project-title" v-html="formatResponsiveTitle(project.title)"></h3>
          <p class="project-summary" v-if="project.summary">{{ project.summary }}</p>
        </div>

        <!-- 內容容器：依據是否有 Before 自動切換單欄/雙欄 -->
        <div class="comparison-wrapper">
          <div 
            :ref="el => setGridRef(project.id, el)"
            class="comparison-grid" 
            :class="{ 'single-column-grid': !hasBefore(project) }"
            @scroll.passive="onComparisonScroll(project.id, $event)"
          >
            
            <!-- 左側：改之前 (Before) -->
            <div v-if="hasBefore(project)" class="comparison-column">
              <div class="column-header">
                <span v-if="project.before?.title" class="custom-title">{{ project.before.title }}</span>
                <span class="badge badge-before">Before 改造前</span>
              </div>

              <div class="comparison-panel before-panel">
                <!-- 1. YouTube 影片 -->
                <div v-if="isYoutube(project.before)" class="video-container">
                  <iframe 
                    :src="getYoutubeEmbedUrl(getMediaUrl(project.before))" 
                    title="YouTube video player" 
                    frameborder="0" 
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
                    allowfullscreen
                    class="media-frame"
                  ></iframe>
                </div>

                <!-- 2. PDF 文件預覽 -->
                <template v-else-if="isPdf(project.before)">
                  <!-- 手機版：全頁高清 WebP 圖片瀏覽器 + 智慧優先全頁預載（零閃爍、零閃退） -->
                  <div v-if="isMobile" class="pdf-render-box">
                    <div
                      v-if="shouldRenderPdf(project.id) && !getActiveWebpSrc(project.id, 'before', project.before)"
                      class="pdf-loading-placeholder"
                    >
                      載入中，請稍後~
                    </div>
                    <img
                      v-if="shouldRenderPdf(project.id) && getActiveWebpSrc(project.id, 'before', project.before)"
                      :src="getActiveWebpSrc(project.id, 'before', project.before)"
                      :loading="isPriorityPdfProject(project.id) ? 'eager' : 'lazy'"
                      :decoding="isPriorityPdfProject(project.id) ? 'sync' : 'async'"
                      :fetchpriority="isPriorityPdfProject(project.id) ? 'high' : 'auto'"
                      class="custom-pdf-webp"
                      :alt="`${project.title} Before 第 ${pdfPages[project.id + '-before'] || 1} 頁`"
                    />
                    <div class="pdf-pagination-bar" v-if="shouldRenderPdf(project.id) && getSideTotalPages(project.id, 'before', project.before) > 1">
                      <button 
                        class="jump-btn"
                        title="倒退 5 頁"
                        :disabled="(pdfPages[project.id + '-before'] || 1) <= 1"
                        @click.stop="jumpPrev5Pages(project.id, 'before', project.before)"
                      >◀◀</button>
                      <button 
                        :disabled="(pdfPages[project.id + '-before'] || 1) <= 1"
                        @click.stop="prevPdfPage(project.id, 'before', project.before)"
                      >◀</button>
                      <span class="page-indicator">
                        {{ pdfPages[project.id + '-before'] || 1 }} / {{ getSideTotalPages(project.id, 'before', project.before) }}
                      </span>
                      <button 
                        :disabled="(pdfPages[project.id + '-before'] || 1) >= getSideTotalPages(project.id, 'before', project.before)"
                        @click.stop="nextPdfPage(project.id, 'before', project.before)"
                      >▶</button>
                      <button 
                        class="jump-btn"
                        title="前進 5 頁"
                        :disabled="(pdfPages[project.id + '-before'] || 1) >= getSideTotalPages(project.id, 'before', project.before)"
                        @click.stop="jumpNext5Pages(project.id, 'before', project.before)"
                      >▶▶</button>
                    </div>
                  </div>

                  <!-- 電腦版：維持原生 iframe 預覽 -->
                  <iframe 
                    v-else-if="shouldRenderPdf(project.id)" 
                    :src="formatPdfUrl(getMediaUrl(project.before))"
                    class="doc-preview-frame"
                  ></iframe>

                  <!-- 表層多頁縮圖 (僅電腦版未互動前墊在黑色遮罩底下) -->
                  <div 
                    v-if="!isMobile && !projectStates[project.id]?.isActive && getPreviews(project.before).length > 0"
                    class="preview-images-box"
                  >
                    <img 
                      v-for="(pImg, idx) in getPreviews(project.before)" 
                      :key="idx" 
                      :src="pImg" 
                      class="preview-img" 
                      alt="Preview" 
                    />
                  </div>
                </template>

                <!-- 3. 單張圖片 -->
                <div v-else-if="isImage(project.after)" class="panel-img-box">
                  <img :src="getMediaUrl(project.after)" :alt="project.after?.title || project.title" loading="eager" />
                </div>
              </div>
            </div>

            <!-- 右側：改之後 (After) -->
            <div class="comparison-column">
              <div class="column-header" v-if="project.after?.title || hasBefore(project)">
                <span v-if="project.after?.title" class="custom-title">{{ project.after.title }}</span>
                <span v-if="hasBefore(project)" class="badge badge-after">After 修改後</span>
              </div>

              <div class="comparison-panel after-panel">
                <!-- 1. YouTube 影片 -->
                <div v-if="isYoutube(project.after)" class="video-container">
                  <iframe 
                    :src="getYoutubeEmbedUrl(getMediaUrl(project.after))" 
                    title="YouTube video player" 
                    frameborder="0" 
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
                    allowfullscreen
                    class="media-frame"
                  ></iframe>
                </div>

                <!-- 2. PDF 文件預覽 -->
                <template v-else-if="isPdf(project.after)">
                  <!-- 手機版：全頁高清 WebP 圖片瀏覽器 + 智慧優先全頁預載（零閃爍、零閃退） -->
                  <div v-if="isMobile" class="pdf-render-box">
                    <div
                      v-if="shouldRenderPdf(project.id) && !getActiveWebpSrc(project.id, 'after', project.after)"
                      class="pdf-loading-placeholder"
                    >
                      載入中，請稍後~
                    </div>
                    <img
                      v-if="shouldRenderPdf(project.id) && getActiveWebpSrc(project.id, 'after', project.after)"
                      :src="getActiveWebpSrc(project.id, 'after', project.after)"
                      :loading="isPriorityPdfProject(project.id) ? 'eager' : 'lazy'"
                      :decoding="isPriorityPdfProject(project.id) ? 'sync' : 'async'"
                      :fetchpriority="isPriorityPdfProject(project.id) ? 'high' : 'auto'"
                      class="custom-pdf-webp"
                      :alt="`${project.title} After 第 ${pdfPages[project.id + '-after'] || 1} 頁`"
                    />
                    <div class="pdf-pagination-bar" v-if="shouldRenderPdf(project.id) && getSideTotalPages(project.id, 'after', project.after) > 1">
                      <button 
                        class="jump-btn"
                        title="倒退 5 頁"
                        :disabled="(pdfPages[project.id + '-after'] || 1) <= 1"
                        @click.stop="jumpPrev5Pages(project.id, 'after', project.after)"
                      >◀◀</button>
                      <button 
                        :disabled="(pdfPages[project.id + '-after'] || 1) <= 1"
                        @click.stop="prevPdfPage(project.id, 'after', project.after)"
                      >◀</button>
                      <span class="page-indicator">
                        {{ pdfPages[project.id + '-after'] || 1 }} / {{ getSideTotalPages(project.id, 'after', project.after) }}
                      </span>
                      <button 
                        :disabled="(pdfPages[project.id + '-after'] || 1) >= getSideTotalPages(project.id, 'after', project.after)"
                        @click.stop="nextPdfPage(project.id, 'after', project.after)"
                      >▶</button>
                      <button 
                        class="jump-btn"
                        title="前進 5 頁"
                        :disabled="(pdfPages[project.id + '-after'] || 1) >= getSideTotalPages(project.id, 'after', project.after)"
                        @click.stop="jumpNext5Pages(project.id, 'after', project.after)"
                      >▶▶</button>
                    </div>
                  </div>

                  <!-- 電腦版：維持原生 iframe 預覽 -->
                  <iframe 
                    v-else-if="shouldRenderPdf(project.id)" 
                    :src="formatPdfUrl(getMediaUrl(project.after))"
                    class="doc-preview-frame"
                  ></iframe>

                  <!-- 表層多頁縮圖 (僅電腦版未互動前墊在黑色遮罩底下) -->
                  <div 
                    v-if="!isMobile && !projectStates[project.id]?.isActive && getPreviews(project.before).length > 0"
                    class="preview-images-box"
                  >
                    <img 
                      v-for="(pImg, idx) in getPreviews(project.after)" 
                      :key="idx" 
                      :src="pImg" 
                      class="preview-img" 
                      alt="Preview" 
                    />
                  </div>
                </template>

                <!-- 3. 單張圖片 -->
                <div v-else-if="isImage(project.after)" class="panel-img-box">
                  <img :src="getMediaUrl(project.after)" :alt="project.after?.title || project.title" loading="eager" />
                </div>
              </div>
            </div>

          </div>

          <!-- 手機端雙欄對照：底部圓形小點 + 拉長膠囊指示器 -->
          <div v-if="isMobile && hasBefore(project)" class="carousel-dots-bar">
            <button
              type="button"
              class="carousel-dot"
              :class="{ active: (activeSlideIndex[project.id] || 0) === 0 }"
              aria-label="切換至改造前"
              @click.stop="scrollToComparisonSlide(project.id, 0)"
            ></button>
            <button
              type="button"
              class="carousel-dot"
              :class="{ active: (activeSlideIndex[project.id] || 0) === 1 }"
              aria-label="切換至修改後"
              @click.stop="scrollToComparisonSlide(project.id, 1)"
            ></button>
          </div>

          <!-- 遮罩層：僅電腦版啟用防誤觸與防 iframe 捲動破圖保護 -->
          <template v-if="!isMobile && hasPdfInProject(project)">
            <div 
              v-if="!projectStates[project.id]?.hasInteracted" 
              class="global-dark-overlay initial-overlay"
              @click="handleClickInitial(project.id)"
            >
              <div class="overlay-btn-box">
                <span class="overlay-btn">
                  {{ hasBefore(project) ? '點擊開啟左右對照' : '點擊開啟文件閱覽' }}
                </span>
                <p class="overlay-hint">
                  {{ hasBefore(project) ? '點擊即可自由對照與翻閱兩份簡報' : '點擊即可自由滾動與翻閱文件' }}
                </p>
              </div>
            </div>

            <div 
              v-else-if="!projectStates[project.id]?.isActive" 
              class="global-dark-overlay hover-unlock-overlay"
            ></div>
          </template>

        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import rawProjects from '../data/projects.json'

interface ComparisonSide {
  title?: string
  description?: string
  points?: string[]
  image?: string
  pdfUrl?: string
  url?: string
  file?: string
  previews?: string[]
  pageCount?: number
}

interface ProjectItem {
  id: string
  title: string
  summary?: string
  tags?: string[]
  before?: ComparisonSide
  after: ComparisonSide
}

// 依照 sync-notion.ts 排好的順序（置頂 Order 優先 + 其餘依建立時間由新到舊）渲染
const projects = reactive<ProjectItem[]>(JSON.parse(JSON.stringify(rawProjects)))

// 🌟 在標點與分隔線處補上空格，提供標準斷行分詞點
const formatResponsiveTitle = (title: string) => {
  if (!title) return ''
  return title
    .replace(/，/g, '， ')
    .replace(/、/g, '、 ')
    .replace(/\s*\|\s*/g, ' | ')
}

interface ProjectState {
  isActive: boolean
  hasInteracted: boolean
}

const projectStates = reactive<Record<string, ProjectState>>({})

projects.forEach((proj) => {
  projectStates[proj.id] = {
    isActive: false,
    hasInteracted: false
  }
})

// 即時判斷螢幕寬度（<= 768px 為手機版）
const isMobile = ref(false)
const checkMobile = () => {
  if (typeof window !== 'undefined') {
    isMobile.value = window.innerWidth <= 768 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
  }
}

// ==================== 手機端全頁高清 WebP 瀏覽器與三梯隊智慧預載 ====================
const pdfPages = reactive<Record<string, number>>({})
const pdfTotalPages = reactive<Record<string, number>>({})
// 實際已解碼就緒並顯示在 <img> 的網址（避免慢網下切換時閃白屏）
const activeWebpSrcMap = reactive<Record<string, string>>({})
// 已載入進瀏覽器快取的 WebP 網址集合
const cachedWebpUrls = new Set<string>()
// 每個專案側的預載取消權杖（離開專案時自動停止背景下載）
const preloadAbortTokens = new Map<string, { aborted: boolean }>()

const getWebpPageUrl = (projectId: string, sideName: 'before' | 'after', pageNum: number): string => {
  return `/previews/project-${projectId}-${sideName}-p${pageNum}.webp`
}

const getSideTotalPages = (projectId: string, sideName: 'before' | 'after', side?: ComparisonSide): number => {
  const key = `${projectId}-${sideName}`
  if (pdfTotalPages[key]) return pdfTotalPages[key]
  if (side?.pageCount && side.pageCount > 0) {
    pdfTotalPages[key] = side.pageCount
    return side.pageCount
  }
  return side?.previews?.length || 1
}

const getActiveWebpSrc = (projectId: string, sideName: 'before' | 'after', side?: ComparisonSide): string => {
  const key = `${projectId}-${sideName}`
  if (activeWebpSrcMap[key]) return activeWebpSrcMap[key]
  const currentPage = pdfPages[key] || 1
  if (side?.pageCount && side.pageCount > 0) {
    return getWebpPageUrl(projectId, sideName, currentPage)
  }
  return side?.previews?.[currentPage - 1] || ''
}

// 單張圖片預載並解碼進快取
const preloadSingleWebp = (url: string): Promise<void> => {
  if (!url || cachedWebpUrls.has(url)) return Promise.resolve()
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') {
          await img.decode()
        }
      } catch {
        // 忽略解碼警告
      }
      cachedWebpUrls.add(url)
      resolve()
    }
    img.onerror = () => resolve()
    img.src = url
  })
}

// 依「常用優先順序」在背景預載整份文件的所有 WebP 頁面
const scheduleSmartPreload = async (
  projectId: string,
  sideName: 'before' | 'after',
  side: ComparisonSide | undefined,
  anchorPage: number
) => {
  if (!side || !isPdf(side)) return
  const total = getSideTotalPages(projectId, sideName, side)
  if (total <= 1) return

  const key = `${projectId}-${sideName}`
  const prevToken = preloadAbortTokens.get(key)
  if (prevToken) prevToken.aborted = true
  const token = { aborted: false }
  preloadAbortTokens.set(key, token)

  const orderedPages: number[] = []
  const visited = new Set<number>()
  const pushPage = (p: number) => {
    if (p >= 1 && p <= total && !visited.has(p)) {
      visited.add(p)
      orderedPages.push(p)
    }
  }

  // 第一梯隊：當前頁 + 緊鄰前後頁 + 所有「跳 5 頁」節點（確保單頁翻與連按 ▶▶ 瞬間秒開）
  pushPage(anchorPage)
  pushPage(anchorPage + 1)
  pushPage(anchorPage - 1)
  pushPage(anchorPage + 2)
  for (let step = 5; step < total; step += 5) {
    pushPage(anchorPage + step)
    pushPage(anchorPage - step)
  }

  // 第二梯隊：其餘全部頁面依序補齊
  for (let p = 1; p <= total; p++) {
    pushPage(p)
  }

  // 以 4 個並發通道分批靜默下載，不阻塞主執行緒與目前頁面顯示
  const CONCURRENCY = 4
  let cursor = 0
  const worker = async () => {
    while (!token.aborted && cursor < orderedPages.length) {
      const pageNum = orderedPages[cursor++]
      const url = getWebpPageUrl(projectId, sideName, pageNum)
      await preloadSingleWebp(url)
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
}

// 切換頁碼：已在快取則 0ms 瞬切；未在快取則等新圖解碼完成再更新畫面（零白屏閃爍）
const switchToWebpPage = async (
  projectId: string,
  sideName: 'before' | 'after',
  side: ComparisonSide | undefined,
  targetPage: number
) => {
  const key = `${projectId}-${sideName}`
  pdfPages[key] = targetPage
  const targetUrl = getWebpPageUrl(projectId, sideName, targetPage)

  if (cachedWebpUrls.has(targetUrl) || !activeWebpSrcMap[key]) {
    activeWebpSrcMap[key] = targetUrl
  } else {
    await preloadSingleWebp(targetUrl)
    // 確認使用者在這幾十毫秒內沒有又點到其他頁，才更新畫面
    if (pdfPages[key] === targetPage) {
      activeWebpSrcMap[key] = targetUrl
    }
  }

  // 動態把新頁碼周邊與後續跳 5 頁節點插隊至最優先預載
  scheduleSmartPreload(projectId, sideName, side, targetPage)
}

// 手機端 Before (0) / After (1) 膠囊分頁指示點連動與點擊切換
const activeSlideIndex = reactive<Record<string, number>>({})
const gridRefs = new Map<string, HTMLElement>()

const setGridRef = (id: string, el: any) => {
  if (el) gridRefs.set(id, el as HTMLElement)
  else gridRefs.delete(id)
}

const onComparisonScroll = (id: string, e: Event) => {
  const el = e.target as HTMLElement
  if (!el || el.clientWidth === 0) return
  activeSlideIndex[id] = Math.round(el.scrollLeft / el.clientWidth)
}

const scrollToComparisonSlide = (id: string, index: number) => {
  activeSlideIndex[id] = index
  const el = gridRefs.get(id)
  if (el) {
    el.scrollTo({
      left: index * el.clientWidth,
      behavior: 'smooth'
    })
  }
}

const prevPdfPage = (projectId: string, sideName: 'before' | 'after', side?: ComparisonSide) => {
  const key = `${projectId}-${sideName}`
  const current = pdfPages[key] || 1
  if (current > 1) {
    switchToWebpPage(projectId, sideName, side, current - 1)
  }
}

const nextPdfPage = (projectId: string, sideName: 'before' | 'after', side?: ComparisonSide) => {
  const key = `${projectId}-${sideName}`
  const current = pdfPages[key] || 1
  const total = getSideTotalPages(projectId, sideName, side)
  if (current < total) {
    switchToWebpPage(projectId, sideName, side, current + 1)
  }
}

const jumpPrev5Pages = (projectId: string, sideName: 'before' | 'after', side?: ComparisonSide) => {
  const key = `${projectId}-${sideName}`
  const current = pdfPages[key] || 1
  if (current > 1) {
    switchToWebpPage(projectId, sideName, side, Math.max(1, current - 5))
  }
}

const jumpNext5Pages = (projectId: string, sideName: 'before' | 'after', side?: ComparisonSide) => {
  const key = `${projectId}-${sideName}`
  const current = pdfPages[key] || 1
  const total = getSideTotalPages(projectId, sideName, side)
  if (current < total) {
    switchToWebpPage(projectId, sideName, side, Math.min(total, current + 5))
  }
}

const getMediaUrl = (side?: ComparisonSide): string => {
  if (!side) return ''
  return side.url || side.pdfUrl || side.file || side.image || ''
}

const isYoutube = (side?: ComparisonSide): boolean => {
  const url = getMediaUrl(side)
  return /youtube\.com|youtu\.be/i.test(url)
}

const isPdf = (side?: ComparisonSide): boolean => {
  const url = getMediaUrl(side)
  if (!url || isYoutube(side)) return false
  return /\.pdf($|[?#])/i.test(url)
}

const isImage = (side?: ComparisonSide): boolean => {
  const url = getMediaUrl(side)
  if (!url || isYoutube(side) || isPdf(side)) return false
  return /\.(png|jpe?g|webp|gif|svg)($|[?#])/i.test(url) || Boolean(side?.image)
}

const getYoutubeEmbedUrl = (url: string): string => {
  if (!url) return ''
  let videoId = ''
  if (url.includes('youtu.be/')) {
    videoId = url.split('youtu.be/')[1]?.split(/[?#]/)[0]
  } else if (url.includes('watch?v=')) {
    videoId = url.split('watch?v=')[1]?.split(/[&#]/)[0]
  } else if (url.includes('embed/')) {
    videoId = url.split('embed/')[1]?.split(/[?#]/)[0]
  }
  return videoId ? `https://www.youtube.com/embed/${videoId}?rel=0` : url
}

const hasBefore = (project: ProjectItem): boolean => {
  if (!project.before) return false
  const url = getMediaUrl(project.before)
  const hasPreviews = project.before.previews && project.before.previews.length > 0
  return Boolean(url || hasPreviews || project.before.title)
}

const hasPdfInProject = (project: ProjectItem): boolean => {
  const afterHasPdf = isPdf(project.after)
  const beforeHasPdf = hasBefore(project) && isPdf(project.before)
  return afterHasPdf || beforeHasPdf
}

// 🌟 動態鎖定目前排序最前面的前1個 PDF 專案（日後調整順序會自動跟著更新）
const priorityPdfProjectIds = computed(() => {
  return new Set(
    projects
      .filter((p) => hasPdfInProject(p))
      .slice(0, 1)
      .map((p) => p.id)
  )
})

const isPriorityPdfProject = (id: string): boolean => {
  return priorityPdfProjectIds.value.has(id)
}

const formatPdfUrl = (url?: string) => {
  if (!url) return ''
  return url.includes('#') ? url : `${url}#view=FitH&toolbar=0`
}

// 取得縮圖陣列
const getPreviews = (side?: ComparisonSide): string[] => {
  if (!side) return []
  return side.previews || []
}


// LRU 記憶池管理
const MAX_SAVED_PROJECTS = 5 
const rememberedProjects = ref<string[]>([])
const visiblePrefetchProjects = ref<Set<string>>(new Set())

// 電腦端維持視窗快取與點擊記憶；手機端滑入視窗即直接顯示 WebP 瀏覽器（無需點擊遮罩）
const shouldRenderPdf = (id: string) => {
  return rememberedProjects.value.includes(id) || visiblePrefetchProjects.value.has(id)
}

const initMobileProjectWebp = (id: string) => {
  const proj = projects.find((p) => p.id === id)
  if (!proj) return

  if (hasBefore(proj) && isPdf(proj.before)) {
    const startPage = pdfPages[`${id}-before`] || 1
    pdfPages[`${id}-before`] = startPage
    switchToWebpPage(id, 'before', proj.before, startPage)
  }
  if (isPdf(proj.after)) {
    const startPage = pdfPages[`${id}-after`] || 1
    pdfPages[`${id}-after`] = startPage
    switchToWebpPage(id, 'after', proj.after, startPage)
  }
}

const stopProjectPreload = (id: string) => {
  const beforeToken = preloadAbortTokens.get(`${id}-before`)
  if (beforeToken) beforeToken.aborted = true
  const afterToken = preloadAbortTokens.get(`${id}-after`)
  if (afterToken) afterToken.aborted = true
}

const handleClickInitial = (id: string) => {
  if (!projectStates[id]) return

  if (isMobile.value) {
    Object.keys(projectStates).forEach((projId) => {
      if (projId !== id) {
        projectStates[projId].isActive = false
        projectStates[projId].hasInteracted = false
        stopProjectPreload(projId)
      }
    })
    rememberedProjects.value = [id]
  }

  projectStates[id].isActive = true
  projectStates[id].hasInteracted = true

  if (isMobile.value) {
    initMobileProjectWebp(id)
  }

  visiblePrefetchProjects.value.delete(id)
  const index = rememberedProjects.value.indexOf(id)
  if (index !== -1) {
    rememberedProjects.value.splice(index, 1)
  }
  rememberedProjects.value.push(id)

  if (rememberedProjects.value.length > MAX_SAVED_PROJECTS) {
    const evictedId = rememberedProjects.value.shift()
    if (evictedId && projectStates[evictedId]) {
      projectStates[evictedId].hasInteracted = false
      projectStates[evictedId].isActive = false
    }
  }
}

const handleMouseEnter = (id: string) => {
  if (projectStates[id]?.hasInteracted) {
    projectStates[id].isActive = true
  }
}

const handleMouseLeave = (id: string) => {
  if (projectStates[id]) {
    projectStates[id].isActive = false
  }
}

// 視窗偵測
const cardElements = new Map<string, HTMLElement>()
let observer: IntersectionObserver | null = null
const debounceTimers = new Map<string, any>()

const setCardRef = (id: string, el: any) => {
  if (el) {
    cardElements.set(id, el as HTMLElement)
  } else {
    cardElements.delete(id)
  }
}

onMounted(() => {
  checkMobile()
  window.addEventListener('resize', checkMobile)

  // 1. 一進入網站就立即在背景下載並完成 GPU 像素解碼所有純圖片專案（如 VPPIA Logo）
  projects.forEach((proj) => {
    if (hasBefore(proj) && isImage(proj.before)) {
      preloadSingleWebp(getMediaUrl(proj.before))
    }
    if (isImage(proj.after)) {
      preloadSingleWebp(getMediaUrl(proj.after))
    }
  })

  // 2. 🌟 動態預解碼：進站待機時就將目前排序「前兩個 PDF 專案」的第一張封面圖提前解碼進 GPU
  // 無論日後如何調整 projects.json 順序，都會自動鎖定最前面的兩個 PDF 專案
  const topTwoPdfProjects = projects.filter((p) => hasPdfInProject(p)).slice(0, 2)
  topTwoPdfProjects.forEach((proj) => {
    if (hasBefore(proj) && isPdf(proj.before)) {
      const p1BeforeUrl = getWebpPageUrl(proj.id, 'before', 1)
      preloadSingleWebp(p1BeforeUrl)
      if (isMobile.value) {
        pdfPages[`${proj.id}-before`] = 1
        activeWebpSrcMap[`${proj.id}-before`] = p1BeforeUrl
      }
    }
    if (isPdf(proj.after)) {
      const p1AfterUrl = getWebpPageUrl(proj.id, 'after', 1)
      preloadSingleWebp(p1AfterUrl)
      if (isMobile.value) {
        pdfPages[`${proj.id}-after`] = 1
        activeWebpSrcMap[`${proj.id}-after`] = p1AfterUrl
      }
    }
    if (isMobile.value) {
      visiblePrefetchProjects.value.add(proj.id)
    }
  })

  observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      let targetId = ''
      for (const [id, el] of cardElements.entries()) {
        if (el === entry.target) {
          targetId = id
          break
        }
      }
      if (!targetId) return

      if (entry.isIntersecting) {
        // 卡片距離視窗 400px 時，若有單張圖片（如 Logo 提案）也一併在背景預載並完成 decode()
        const targetProj = projects.find((p) => p.id === targetId)
        if (targetProj) {
          if (hasBefore(targetProj) && isImage(targetProj.before)) {
            preloadSingleWebp(getMediaUrl(targetProj.before))
          }
          if (isImage(targetProj.after)) {
            preloadSingleWebp(getMediaUrl(targetProj.after))
          }
        }

        if (isMobile.value) {
          // 手機端無遮罩：滑入視窗直接顯示並啟動三梯隊全頁 WebP 預載
          visiblePrefetchProjects.value.add(targetId)
          initMobileProjectWebp(targetId)
        } else {
          if (debounceTimers.has(targetId)) {
            clearTimeout(debounceTimers.get(targetId))
          }
          const timer = setTimeout(() => {
            if (!rememberedProjects.value.includes(targetId)) {
              visiblePrefetchProjects.value.add(targetId)
            }
            debounceTimers.delete(targetId)
          }, 300)
          debounceTimers.set(targetId, timer)
        }
      } else {
        if (debounceTimers.has(targetId)) {
          clearTimeout(debounceTimers.get(targetId))
          debounceTimers.delete(targetId)
        }

        if (isMobile.value) {
          // 手機端僅停止背景下載其餘頁面，保留已顯示的當前頁圖片，防止卡片高度塌陷造成上下錯位跳動
          stopProjectPreload(targetId)
        } else if (!rememberedProjects.value.includes(targetId)) {
          visiblePrefetchProjects.value.delete(targetId)
        }
      }
    })
  }, { rootMargin: '400px 0px' })

  cardElements.forEach((el) => observer?.observe(el))
})

onUnmounted(() => {
  window.removeEventListener('resize', checkMobile)
  observer?.disconnect()
  debounceTimers.forEach((timer) => clearTimeout(timer))
  debounceTimers.clear()
  preloadAbortTokens.forEach((token) => { token.aborted = true })
  preloadAbortTokens.clear()
})
</script>

<style scoped>
.portfolio-container {
  max-width: 1080px;
  margin: 0 auto;
  padding: 2rem 1.5rem 4rem;
}

.portfolio-header {
  text-align: center;
  margin: 0.5rem 0 2.5rem;
}

.section-desc {
  color: #1e293b;
  font-size: 1.35rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  line-height: 1.7;
  margin: 0;
}

.projects-list {
  display: flex;
  flex-direction: column;
  gap: 3rem;
}

.project-card {
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 20px;
  padding: 2rem 1.75rem;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.04);
}

.project-meta {
  margin-bottom: 1.5rem;
}

.project-tags {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
  flex-wrap: wrap;
}

.tag {
  background: #e2e8f0;
  color: #475569;
  padding: 0.25rem 0.6rem;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
}

.project-title {
  font-size: 2rem;
  text-align: center;
  font-weight: 700;
  color: #1f2638;
  margin-bottom: 1rem;
}

.project-summary {
  color: #475569;
  font-size: 0.95rem;
  line-height: 1.75;
  text-align: left;
  max-width: 680px;
  margin: 0 auto 1.5rem;
  word-break: break-word;
}

.comparison-wrapper {
  position: relative;
  width: 100%;
}

/* 雙欄對照網格 */
.comparison-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.25rem;
}

.comparison-grid.single-column-grid {
  grid-template-columns: 1fr;
  max-width: 860px;
  margin: 0 auto;
}

.column-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  margin-bottom: 0.5rem;
}

.custom-title {
  font-size: 1rem;
  font-weight: 600;
  color: #1e293b;
}

.badge {
  display: inline-flex;
  align-items: center;
  padding: 0.45rem 1.15rem;
  border-radius: 9999px;
  font-size: 1.2rem;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.badge-before {
  background-color: #ffffff;
  color: #475569;
  border: 1px solid #cbd5e1;
}

.badge-after {
  background-color: #ffffff;
  color: #15803d;
  border: 1px solid #15803d;
}

.comparison-panel {
  border-radius: 12px;
  padding: 1.25rem;
  position: relative;
  display: flex;
  flex-direction: column;
  height: 580px;
  box-sizing: border-box;
  overflow: hidden;
  background: #ffffff;
}

.before-panel {
  background: #ffffff;
  border: 1px solid #e2e8f0;
}

.comparison-grid:not(.single-column-grid) .after-panel {
  background: #f0fdf4;
  border: 1px solid #c8fcdb;
}

.single-column-grid .comparison-panel {
    height: auto !important;
    min-height: unset !important;
    padding: 0.75rem !important;
  }

  /* 單張圖片卡片預留保底高度，避免圖片撐開時產生上下版面推擠錯位 */
  .comparison-panel:has(.panel-img-box) {
    min-height: 260px !important;
  }

/* 電腦端原生向量 PDF iframe */
.doc-preview-frame {
  position: absolute;
  top: 1.25rem;
  left: 1.25rem;
  right: 1.25rem;
  bottom: 1.25rem;
  width: calc(100% - 2.5rem);
  height: calc(100% - 2.5rem);
  border: none;
  display: block;
  background-color: #525659;
  border-radius: 8px;
  z-index: 1;
}

/* 手機端 PDF 自適應渲染容器 */
.pdf-render-box {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;
}

.custom-pdf-webp {
  width: 100%;
  height: auto;
  display: block;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
  border-radius: 6px;
}

/* 翻頁控制器條 */
.pdf-pagination-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 8px 16px;
  background: rgba(18, 50, 71, 0.92);
  color: #ffffff;
  border-radius: 9999px;
  margin-top: 10px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  position: sticky;
  bottom: 8px;
  z-index: 5;
  backdrop-filter: blur(4px);
}

.pdf-pagination-bar button {
  background: #ffffff;
  color: #123247;
  border: none;
  border-radius: 50%;
  width: 36px;
  height: 36px;
  font-size: 0.95rem;
  font-weight: bold;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.15s ease, opacity 0.2s ease, background 0.2s ease;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.pdf-pagination-bar button:active:not(:disabled) {
  transform: scale(0.9);
  background: #e2e8f0;
}

.pdf-pagination-bar button.jump-btn {
  font-size: 0.72rem;
  letter-spacing: -2px;
  background: #f1f5f9;
}

.pdf-pagination-bar button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.pdf-pagination-bar .page-indicator {
  font-size: 0.95rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  padding: 0 6px;
  min-width: 64px;
  text-align: center;
}

/* YouTube 影片容器 */
.video-container {
  width: 100%;
  aspect-ratio: 16 / 9;
  height: auto;
  border-radius: 8px;
  overflow: hidden;
  background-color: #000000;
}

.media-frame {
  width: 100%;
  height: 100%;
  border: none;
  display: block;
}

/* 表層縮圖容器 */
.preview-images-box {
  position: absolute;
  top: 1.25rem;
  left: 1.25rem;
  right: 1.25rem;
  bottom: 1.25rem;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 10px;
  z-index: 2;
  background: inherit;
}

.preview-img {
  width: 100%;
  height: auto;
  display: block;
  border-radius: 6px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
}

/* 圖片容器 */
.panel-img-box {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.panel-img-box img {
  max-width: 100%;
  height: auto;
  max-height: 650px;
  object-fit: contain;
  border-radius: 8px;
  border: none;
}

/* 遮罩樣式 */
.global-dark-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(15, 23, 42, 0.5);
  backdrop-filter: blur(2px);
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
  transition: opacity 0.25s ease, background 0.25s ease;
}

.initial-overlay {
  cursor: pointer;
}

.initial-overlay:hover {
  background: rgba(15, 23, 42, 0.4);
}

.overlay-btn-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
}

.overlay-btn {
  background: #ffffff;
  color: #0f172a;
  padding: 0.75rem 1.6rem;
  border-radius: 9999px;
  font-size: 1.05rem;
  font-weight: 700;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  transition: transform 0.2s ease;
}

.initial-overlay:hover .overlay-btn {
  transform: scale(1.06);
}

.overlay-hint {
  color: rgba(255, 255, 255, 0.9);
  font-size: 0.85rem;
  letter-spacing: 0.02em;
}

.hover-unlock-overlay {
  cursor: default;
}

.fade-in {
  animation: fadeIn 0.3s ease-in;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ==================== 手機端專屬響應式 (RWD) ==================== */
@media (max-width: 768px) {
  .portfolio-container {
    padding: 1.5rem 1rem 3rem !important;
    overflow-x: hidden !important;
  }

  .section-desc {
    font-size: 1.05rem !important;
    padding: 0 0.5rem;
  }

  .project-card {
    padding: 1.5rem 1.15rem !important;
    border-radius: 16px !important;
    overflow: hidden !important;
  }

  .project-title {
    font-size: clamp(1.15rem, 4.2vw, 1.28rem) !important;
    line-height: 1.45 !important;
    /* 🌟 keep-all 配合空格斷行；若後半段長度仍超出卡片，允許 break-word 防止破版右切 */
    word-break: keep-all !important;
    overflow-wrap: break-word !important;
    word-wrap: break-word !important;
    white-space: normal !important;
  }

  .project-summary {
    text-align: left !important;
    line-height: 1.75 !important;
    margin-bottom: 1.25rem !important;
  }

  /* 雙欄轉橫向滑動軌道 */
  .comparison-grid {
    display: flex !important;
    flex-direction: row !important;
    width: 100% !important;
    overflow-x: auto !important;
    overflow-y: hidden !important;
    scroll-snap-type: x mandatory !important;
    -webkit-overflow-scrolling: touch !important;
    gap: 14px !important;
    padding-bottom: 8px !important;
    align-items: stretch !important;
  }

  .comparison-grid::-webkit-scrollbar {
    display: none;
  }

  .comparison-column {
    flex: 0 0 100% !important;
    width: 100% !important;
    max-width: 100% !important;
    scroll-snap-align: start !important;
    box-sizing: border-box !important;
    display: flex !important;
    flex-direction: column !important;
  }

  /* 🌟 核心修正：自適應貼合直式 Word 與橫向 PPT，消除多餘空白 */
  .comparison-panel {
    height: auto !important;
    min-height: 220px !important;
    max-height: 75vh !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
    -webkit-overflow-scrolling: touch !important;
    padding: 0.75rem !important;
    justify-content: flex-start !important;
  }

  .comparison-panel:has(.video-container) {
    height: auto !important;
    min-height: unset !important;
    max-height: none !important;
    overflow: visible !important;
    padding: 0.5rem !important;
  }

  .single-column-grid .comparison-panel {
    height: auto !important;
    min-height: unset !important;
    padding: 0.75rem !important;
  }

  .preview-images-box {
    position: relative !important;
    top: 0 !important;
    left: 0 !important;
    right: 0 !important;
    bottom: auto !important;
    height: auto !important;
    overflow: visible !important;
    display: flex !important;
    flex-direction: column !important;
    gap: 10px !important;
  }
}

/* PDF 載入中提示 */
.pdf-loading-placeholder {
  width: 100%;
  min-height: 220px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #475569;
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: 0.04em;
}

/* 手機端雙欄膠囊分頁指示點 */
.carousel-dots-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 12px;
}

.carousel-dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  border: none;
  padding: 0;
  background-color: #b8c7c4;
  cursor: pointer;
  transition: width 0.25s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.25s ease;
  -webkit-tap-highlight-color: transparent;
}

.carousel-dot.active {
  width: 24px;
  background-color: #52736d;
}
</style>