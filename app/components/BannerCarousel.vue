<script setup lang="ts">
import type { Banner } from '~/utils/types'

const props = defineProps<{ banners: Banner[] }>()
const index = ref(0)
const root = ref<HTMLElement | null>(null)
const nuxtApp = useNuxtApp()
let timer: ReturnType<typeof setInterval> | undefined
let touchX = 0

const current = computed(() => props.banners[index.value])

function animateIn() {
  if (!import.meta.client || !nuxtApp.$gsap || !root.value) return
  const gsap = nuxtApp.$gsap as typeof import('gsap').gsap
  const slide = root.value.querySelector('.slide.active')
  if (!slide) return
  gsap.fromTo(slide.querySelector('img'), { scale: 1.12 }, { scale: 1, duration: 6.5, ease: 'none' })
  gsap.from(slide.querySelectorAll('.reveal'), { y: 26, autoAlpha: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out' })
}

function go(i: number) {
  if (!props.banners.length) return
  index.value = (i + props.banners.length) % props.banners.length
  restart()
  nextTick(animateIn)
}
function restart() {
  if (timer) clearInterval(timer)
  if (props.banners.length > 1) timer = setInterval(() => go(index.value + 1), 6500)
}
function onTouchStart(e: TouchEvent) { touchX = e.touches[0]?.clientX ?? 0 }
function onTouchEnd(e: TouchEvent) {
  const dx = (e.changedTouches[0]?.clientX ?? 0) - touchX
  if (Math.abs(dx) > 50) go(index.value + (dx < 0 ? 1 : -1))
}

onMounted(() => {
  restart()
  nextTick(animateIn)
})
onBeforeUnmount(() => timer && clearInterval(timer))
</script>

<template>
  <section v-if="banners.length" ref="root" class="hero" aria-roledescription="carrousel" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd">
    <div
      v-for="(banner, i) in banners"
      :key="banner.id"
      class="slide"
      :class="{ active: i === index }"
      :aria-hidden="i !== index"
    >
      <img v-if="banner.image" :src="banner.image" alt="" :loading="i === 0 ? 'eager' : 'lazy'" fetchpriority="high">
      <div class="shade" />
      <div class="container content">
        <span class="badge badge-new reveal">À la une</span>
        <h2 class="reveal hero-title">{{ banner.title }}</h2>
        <p v-if="banner.subtitle" class="reveal subtitle">{{ banner.subtitle }}</p>
        <div class="reveal row wrap">
          <NuxtLink v-if="banner.series_slug" :to="`/regarder/${banner.series_slug}/1`" class="btn btn-primary" :tabindex="i === index ? 0 : -1">
            <AppIcon name="play" :size="18" /> Regarder
          </NuxtLink>
          <NuxtLink v-if="banner.series_slug" :to="`/serie/${banner.series_slug}`" class="btn btn-ghost glass" :tabindex="i === index ? 0 : -1">
            Détails
          </NuxtLink>
        </div>
      </div>
    </div>
    <div v-if="banners.length > 1" class="dots container">
      <button
        v-for="(b, i) in banners"
        :key="b.id"
        type="button"
        class="dot"
        :class="{ active: i === index }"
        :aria-label="`Afficher : ${b.title}`"
        @click="go(i)"
      />
    </div>
    <span class="sr-only" aria-live="polite">{{ current?.title }}</span>
  </section>
</template>

<style scoped>
.hero { position: relative; height: clamp(440px, 72vh, 720px); overflow: hidden; background: #000; }
.slide { position: absolute; inset: 0; opacity: 0; visibility: hidden; transition: opacity .8s var(--ease), visibility .8s; }
.slide.active { opacity: 1; visibility: visible; }
.slide img { width: 100%; height: 100%; object-fit: cover; }
.shade {
  position: absolute; inset: 0;
  background:
    linear-gradient(to top, var(--bg) 0%, color-mix(in srgb, var(--bg) 40%, transparent) 38%, transparent 70%),
    linear-gradient(to right, rgba(0, 0, 0, .65), transparent 65%);
}
.content { position: absolute; inset: auto 0 clamp(56px, 9vh, 96px); display: flex; flex-direction: column; gap: 14px; align-items: flex-start; color: #fff; }
.hero-title { font-size: clamp(1.7rem, 3vw + 1rem, 3.2rem); font-weight: 850; max-width: 16ch; text-shadow: 0 4px 30px rgba(0, 0, 0, .5); }
.subtitle { max-width: 52ch; color: rgba(255, 255, 255, .85); font-size: clamp(.95rem, .4vw + .85rem, 1.1rem); }
.glass { background: rgba(255, 255, 255, .14); border-color: rgba(255, 255, 255, .2); color: #fff; backdrop-filter: blur(8px); }
.dots { position: absolute; left: 0; right: 0; bottom: 24px; display: flex; gap: 8px; }
.dot { width: 8px; height: 8px; border-radius: 999px; border: 0; background: rgba(255, 255, 255, .45); cursor: pointer; padding: 0; transition: width .3s var(--ease), background .3s; }
.dot.active { width: 28px; background: #fff; }
</style>
