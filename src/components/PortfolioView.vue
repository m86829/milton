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
      >
        <!-- 作品基本資訊 -->
        <div class="project-meta">
          <div class="project-tags" v-if="project.tags && project.tags.length">
            <span v-for="tag in project.tags" :key="tag" class="tag">{{ tag }}</span>
          </div>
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
                <!-- 1. YouTube 影片（自動偵測並略過 120px 灰色佔位圖） -->
                <div v-if="isYoutube(project.before)" class="video-container">
                  <iframe
                    v-if="playingVideos[project.id + '-before'] || fallbackToEmbed[project.id + '-before']"
                    :src="playingVideos[project.id + '-before'] ? getYoutubeAutoplayUrl(getMediaUrl(project.before)) : getYoutubeNormalEmbedUrl(getMediaUrl(project.before))"
                    title="YouTube video player"
                    frameborder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowfullscreen
                    class="media-frame"
                  ></iframe>
                  <button
                    v-else
                    type="button"
                    class="yt-lite-cover"
                    :aria-label="`播放 ${project.title} Before 影片`"
                    @click="playYoutubeVideo(project.id, 'before')"
                  >
                    <img
                      :src="getYoutubePosterUrl(getMediaUrl(project.before))"
                      :alt="`${project.title} 影片封面`"
                      class="yt-poster-img"
                      @load="handleYtPosterLoad($event, project.id, 'before', getMediaUrl(project.before))"
                      @error="handleYtPosterFallback(project.id, 'before', getMediaUrl(project.before), $event.target as HTMLImageElement)"
                    />
                    <span class="yt-play-badge" aria-hidden="true">
                      <svg viewBox="0 0 68 48" width="68" height="48">
                        <path class="yt-play-bg" d="M66.52,7.74c-0.78-2.93-2.49-5.41-5.42-6.19C55.79,.13,34,0,34,0S12.21,.13,6.9,1.55 C3.97,2.33,2.27,4.81,1.48,7.74C0.06,13.05,0,24,0,24s0.06,10.95,1.48,16.26c0.78,2.93,2.49,5.41,5.42,6.19 C12.21,47.87,34,48,34,48s21.79-0.13,27.1-1.55c2.93-0.78,4.64-3.26,5.42-6.19C67.94,34.95,68,24,68,24S67.94,13.05,66.52,7.74z" fill="#212121" fill-opacity="0.85"></path>
                        <path d="M 45,24 27,14 27,34" fill="#fff"></path>
                      </svg>
                    </span>
                  </button>
                </div>

                <!-- 2. PDF 文件連續捲動閱讀器（電腦 & 手機統一全頁高清 WebP，同時顯示約 2～2.5 頁） -->
                <div v-else-if="isPdf(project.before)" class="pdf-scroll-container">
                  <img
                    v-for="(pageUrl, pIdx) in getAllWebpPages(project.id, 'before', project.before)"
                    :key="pageUrl"
                    :src="pageUrl"
                    :loading="isPriorityPdfProject(project.id) && pIdx < 3 ? 'eager' : 'lazy'"
                    decoding="async"
                    class="custom-pdf-webp"
                    :alt="`${project.title} Before 第 ${pIdx + 1} 頁`"
                  />
                </div>

                <!-- 3. 單張圖片 -->
                <div v-else-if="isImage(project.before)" class="panel-img-box">
                  <img :src="getMediaUrl(project.before)" :alt="project.before?.title || project.title" loading="eager" />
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
                <!-- 1. YouTube 影片（自動偵測並略過 120px 灰色佔位圖） -->
                <div v-if="isYoutube(project.after)" class="video-container">
                  <iframe
                    v-if="playingVideos[project.id + '-after'] || fallbackToEmbed[project.id + '-after']"
                    :src="playingVideos[project.id + '-after'] ? getYoutubeAutoplayUrl(getMediaUrl(project.after)) : getYoutubeNormalEmbedUrl(getMediaUrl(project.after))"
                    title="YouTube video player"
                    frameborder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowfullscreen
                    class="media-frame"
                  ></iframe>
                  <button
                    v-else
                    type="button"
                    class="yt-lite-cover"
                    :aria-label="`播放 ${project.title} 影片`"
                    @click="playYoutubeVideo(project.id, 'after')"
                  >
                    <img
                      :src="getYoutubePosterUrl(getMediaUrl(project.after))"
                      :alt="`${project.title} 影片封面`"
                      class="yt-poster-img"
                      @load="handleYtPosterLoad($event, project.id, 'after', getMediaUrl(project.after))"
                      @error="handleYtPosterFallback(project.id, 'after', getMediaUrl(project.after), $event.target as HTMLImageElement)"
                    />
                    <span class="yt-play-badge" aria-hidden="true">
                      <svg viewBox="0 0 68 48" width="68" height="48">
                        <path class="yt-play-bg" d="M66.52,7.74c-0.78-2.93-2.49-5.41-5.42-6.19C55.79,.13,34,0,34,0S12.21,.13,6.9,1.55 C3.97,2.33,2.27,4.81,1.48,7.74C0.06,13.05,0,24,0,24s0.06,10.95,1.48,16.26c0.78,2.93,2.49,5.41,5.42,6.19 C12.21,47.87,34,48,34,48s21.79-0.13,27.1-1.55c2.93-0.78,4.64-3.26,5.42-6.19C67.94,34.95,68,24,68,24S67.94,13.05,66.52,7.74z" fill="#212121" fill-opacity="0.85"></path>
                        <path d="M 45,24 27,14 27,34" fill="#fff"></path>
                      </svg>
                    </span>
                  </button>
                </div>

                <!-- 2. PDF 文件連續捲動閱讀器（電腦 & 手機統一全頁高清 WebP，同時顯示約 2～2.5 頁） -->
                <div v-else-if="isPdf(project.after)" class="pdf-scroll-container">
                  <img
                    v-for="(pageUrl, pIdx) in getAllWebpPages(project.id, 'after', project.after)"
                    :key="pageUrl"
                    :src="pageUrl"
                    :loading="isPriorityPdfProject(project.id) && pIdx < 3 ? 'eager' : 'lazy'"
                    decoding="async"
                    class="custom-pdf-webp"
                    :alt="`${project.title} After 第 ${pIdx + 1} 頁`"
                  />
                </div>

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

const projects = reactive<ProjectItem[]>(JSON.parse(JSON.stringify(rawProjects)))

const formatResponsiveTitle = (title: string) => {
  if (!title) return ''
  return title
    .replace(/，/g, '， ')
    .replace(/、/g, '、 ')
    .replace(/\s*\|\s*/g, ' | ')
}

// 即時判斷螢幕寬度（<= 768px 為手機版）
const isMobile = ref(false)
const checkMobile = () => {
  if (typeof window !== 'undefined') {
    isMobile.value = window.innerWidth <= 768 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
  }
}

// ==================== 全裝置統一：產生完整高清 WebP 頁面清單 ====================
const getWebpPageUrl = (projectId: string, sideName: 'before' | 'after', pageNum: number): string => {
  return `/previews/project-${projectId}-${sideName}-p${pageNum}.webp`
}

const getAllWebpPages = (projectId: string, sideName: 'before' | 'after', side?: ComparisonSide): string[] => {
  if (!side) return []
  const total = side.pageCount && side.pageCount > 0 ? side.pageCount : (side.previews?.length || 0)
  if (total > 0) {
    return Array.from({ length: total }, (_, idx) => getWebpPageUrl(projectId, sideName, idx + 1))
  }
  return side.previews || []
}

// 單張圖片靜默預載解碼
const cachedWebpUrls = new Set<string>()
const preloadSingleWebp = (url: string): Promise<void> => {
  if (!url || cachedWebpUrls.has(url)) return Promise.resolve()
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') await img.decode()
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

// ==================== YouTube 高畫質封面模式（自動過濾 120px 灰色假封面） ====================
const playingVideos = reactive<Record<string, boolean>>({})
const fallbackToEmbed = reactive<Record<string, boolean>>({})

const extractYoutubeId = (url: string): string => {
  if (!url) return ''
  if (url.includes('youtu.be/')) {
    return url.split('youtu.be/')[1]?.split(/[?#]/)[0] || ''
  }
  if (url.includes('watch?v=')) {
    return url.split('watch?v=')[1]?.split(/[&#]/)[0] || ''
  }
  if (url.includes('embed/')) {
    return url.split('embed/')[1]?.split(/[?#]/)[0] || ''
  }
  return ''
}

const getYoutubePosterUrl = (url: string): string => {
  const videoId = extractYoutubeId(url)
  return videoId ? `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg` : ''
}

const handleYtPosterFallback = (projectId: string, side: 'before' | 'after', url: string, img: HTMLImageElement | null) => {
  const videoId = extractYoutubeId(url)
  if (!videoId || !img) return
  if (img.src.includes('maxresdefault.jpg')) {
    img.src = `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`
  } else if (img.src.includes('sddefault.jpg')) {
    img.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
  } else {
    // 若連 hqdefault 也無有效大圖，直接切換為原生 YouTube 播放器
    fallbackToEmbed[`${projectId}-${side}`] = true
  }
}

// YouTube 缺少對應解析度封面時會回傳 120x90 灰色占位圖，於 @load 偵測尺寸並自動降級
const handleYtPosterLoad = (e: Event, projectId: string, side: 'before' | 'after', url: string) => {
  const img = e.target as HTMLImageElement
  if (img && img.naturalWidth <= 120) {
    handleYtPosterFallback(projectId, side, url, img)
  }
}

const getYoutubeNormalEmbedUrl = (url: string): string => {
  const videoId = extractYoutubeId(url)
  return videoId ? `https://www.youtube.com/embed/${videoId}?rel=0` : url
}

const getYoutubeAutoplayUrl = (url: string): string => {
  const videoId = extractYoutubeId(url)
  return videoId ? `https://www.youtube.com/embed/${videoId}?rel=0&autoplay=1` : url
}

const playYoutubeVideo = (projectId: string, side: 'before' | 'after') => {
  playingVideos[`${projectId}-${side}`] = true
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

const cardElements = new Map<string, HTMLElement>()
let observer: IntersectionObserver | null = null

const setCardRef = (id: string, el: any) => {
  if (el) cardElements.set(id, el as HTMLElement)
  else cardElements.delete(id)
}

onMounted(() => {
  checkMobile()
  window.addEventListener('resize', checkMobile)

  // 進站預解碼純圖片專案與前兩個 PDF 專案的前 3 頁（確保首屏 2～2.5 頁瞬間銳利顯示）
  projects.forEach((proj) => {
    if (hasBefore(proj) && isImage(proj.before)) preloadSingleWebp(getMediaUrl(proj.before))
    if (isImage(proj.after)) preloadSingleWebp(getMediaUrl(proj.after))
  })

  const topTwoPdfProjects = projects.filter((p) => hasPdfInProject(p)).slice(0, 2)
  topTwoPdfProjects.forEach((proj) => {
    if (hasBefore(proj) && isPdf(proj.before)) {
      getAllWebpPages(proj.id, 'before', proj.before).slice(0, 3).forEach(preloadSingleWebp)
    }
    if (isPdf(proj.after)) {
      getAllWebpPages(proj.id, 'after', proj.after).slice(0, 3).forEach(preloadSingleWebp)
    }
  })

  observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return
      let targetId = ''
      for (const [id, el] of cardElements.entries()) {
        if (el === entry.target) {
          targetId = id
          break
        }
      }
      const targetProj = projects.find((p) => p.id === targetId)
      if (!targetProj) return

      if (hasBefore(targetProj) && isPdf(targetProj.before)) {
        getAllWebpPages(targetProj.id, 'before', targetProj.before).slice(0, 3).forEach(preloadSingleWebp)
      }
      if (isPdf(targetProj.after)) {
        getAllWebpPages(targetProj.id, 'after', targetProj.after).slice(0, 3).forEach(preloadSingleWebp)
      }
    })
  }, { rootMargin: '400px 0px' })

  cardElements.forEach((el) => observer?.observe(el))
})

onUnmounted(() => {
  window.removeEventListener('resize', checkMobile)
  observer?.disconnect()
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

/* 電腦版面板：高度設定為可同時看見約 2～2.5 頁高清 WebP 文件 */
.comparison-panel {
  border-radius: 12px;
  padding: 1rem;
  position: relative;
  display: flex;
  flex-direction: column;
  height: 720px;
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

.single-column-grid .comparison-panel:has(.pdf-scroll-container) {
  height: 860px;
}

.single-column-grid .comparison-panel:not(:has(.pdf-scroll-container)) {
  height: auto !important;
  min-height: unset !important;
  padding: 0.75rem !important;
}

.comparison-panel:has(.panel-img-box) {
  min-height: 260px !important;
}

/* PDF 連續捲動容器（模擬真實 PDF 閱讀器垂直排列，上下捲動只影響頁數） */
.pdf-scroll-container {
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x pan-y;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-right: 4px;
  box-sizing: border-box;
}

.custom-pdf-webp {
  width: 100%;
  height: auto;
  display: block;
  flex-shrink: 0;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.08);
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #ffffff;
}

/* YouTube 影片容器與高畫質封面模式 */
.video-container {
  width: 100%;
  aspect-ratio: 16 / 9;
  height: auto;
  border-radius: 8px;
  overflow: hidden;
  background-color: #000000;
  position: relative;
}

.media-frame {
  width: 100%;
  height: 100%;
  border: none;
  display: block;
}

.yt-lite-cover {
  position: relative;
  width: 100%;
  height: 100%;
  padding: 0;
  border: none;
  background: #000000;
  cursor: pointer;
  display: block;
  overflow: hidden;
}

.yt-poster-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.3s ease, filter 0.3s ease;
}

.yt-lite-cover:hover .yt-poster-img {
  transform: scale(1.02);
  filter: brightness(0.92);
}

.yt-play-badge {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
  transition: transform 0.2s ease;
}

.yt-lite-cover:hover .yt-play-badge .yt-play-bg {
  fill: #ff0000;
  fill-opacity: 1;
}

.yt-lite-cover:hover .yt-play-badge {
  transform: translate(-50%, -50%) scale(1.08);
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

  /* 手機端左右橫向滑動切換 Before / After */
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

  /* 手機端 PDF 框框高度設為 560px，剛好同時看到約 2～2.5 頁 */
  .comparison-panel:has(.pdf-scroll-container),
  .single-column-grid .comparison-panel:has(.pdf-scroll-container) {
    height: 560px !important;
    max-height: 75dvh !important;
    padding: 0.65rem !important;
    overflow: hidden !important;
  }

  .comparison-panel:has(.video-container) {
    height: auto !important;
    min-height: unset !important;
    max-height: none !important;
    overflow: visible !important;
    padding: 0.5rem !important;
  }

  .single-column-grid .comparison-panel:not(:has(.pdf-scroll-container)) {
    height: auto !important;
    min-height: unset !important;
    padding: 0.75rem !important;
  }

  .pdf-scroll-container {
    gap: 10px !important;
    padding-right: 2px !important;
  }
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