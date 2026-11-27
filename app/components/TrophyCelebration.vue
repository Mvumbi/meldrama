<script setup lang="ts">
// Animation de champion (GSAP) quand une série est terminée jusqu'au dernier épisode.
const props = defineProps<{ open: boolean; title: string; episodes: number }>()
const emit = defineEmits<{ discover: []; replay: []; close: [] }>()
const root = ref<HTMLElement | null>(null)
const nuxtApp = useNuxtApp()
const COLORS = ['#e0262b', '#ff8a00', '#f5b400', '#ffffff', '#ff5a1f']

watch(() => props.open, async (open) => {
  if (!open || !import.meta.client || !nuxtApp.$gsap) return
  await nextTick()
  const gsap = nuxtApp.$gsap as typeof import('gsap').gsap
  const el = root.value
  if (!el) return
  const tl = gsap.timeline()
  tl.from(el.querySelector('.rays'), { scale: 0, rotate: -90, autoAlpha: 0, duration: 0.9, ease: 'back.out(1.6)' })
    .from(el.querySelector('.cup'), { y: 80, scale: 0.3, autoAlpha: 0, duration: 0.8, ease: 'elastic.out(1, 0.55)' }, '-=0.6')
    .from(el.querySelectorAll('.reveal'), { y: 20, autoAlpha: 0, stagger: 0.08, duration: 0.5, ease: 'power3.out' }, '-=0.3')
  gsap.to(el.querySelector('.rays'), { rotate: 360, duration: 24, repeat: -1, ease: 'none' })
  el.querySelectorAll<HTMLElement>('.confetti').forEach((piece) => {
    gsap.fromTo(piece,
      { x: 0, y: 0, rotate: 0, autoAlpha: 1 },
      {
        x: gsap.utils.random(-260, 260), y: gsap.utils.random(-320, -80), rotate: gsap.utils.random(-540, 540),
        duration: gsap.utils.random(1.2, 2), ease: 'power2.out',
        onComplete: () => { gsap.to(piece, { y: '+=420', autoAlpha: 0, duration: 1.6, ease: 'power1.in' }) },
      })
  })
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" ref="root" class="overlay" role="dialog" aria-modal="true" aria-label="Série terminée">
      <div class="burst">
        <div class="rays" />
        <span v-for="i in 36" :key="i" class="confetti" :style="{ background: COLORS[i % COLORS.length], width: `${6 + (i % 3) * 3}px` }" />
        <div class="cup"><AppIcon name="trophy" :size="72" :stroke="1.6" /></div>
      </div>
      <p class="badge badge-gold reveal">Champion</p>
      <h2 class="reveal">Série terminée !</h2>
      <p class="reveal sub">Tu as regardé les {{ episodes }} épisodes de « {{ title }} ».</p>
      <div class="reveal actions">
        <button type="button" class="btn btn-primary" @click="emit('discover')"><AppIcon name="sparkles" :size="18" /> Découvrir d’autres séries</button>
        <button type="button" class="btn btn-ghost glass" @click="emit('replay')"><AppIcon name="refresh" :size="18" /> Revoir</button>
        <button type="button" class="btn btn-ghost glass" @click="emit('close')">Fermer</button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed; inset: 0; z-index: 150; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
  padding: 24px; text-align: center; color: #fff; background: radial-gradient(circle at 50% 38%, rgba(245, 180, 0, .25), rgba(0, 0, 0, .92) 60%);
}
.burst { position: relative; width: min(56vw, 260px); aspect-ratio: 1; display: grid; place-items: center; }
.rays { position: absolute; inset: 0; border-radius: 50%; background: repeating-conic-gradient(rgba(245, 180, 0, .35) 0 10deg, transparent 10deg 22deg); mask: radial-gradient(circle, #000 30%, transparent 70%); }
.cup { position: relative; width: 58%; aspect-ratio: 1; border-radius: 50%; display: grid; place-items: center; background: var(--gold-gradient); color: #1b1200; box-shadow: 0 0 60px rgba(245, 180, 0, .6); }
.confetti { position: absolute; left: 50%; top: 50%; height: 12px; border-radius: 2px; }
.sub { color: rgba(255, 255, 255, .8); max-width: 40ch; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; margin-top: 8px; }
.glass { background: rgba(255, 255, 255, .12); border-color: rgba(255, 255, 255, .2); color: #fff; }
</style>
