/**
 * GSAP : animations d'apparition (directive v-reveal) et utilitaires.
 *
 * Performance : GSAP est chargé en arrière-plan, SANS bloquer l'affichage de la page.
 * - Le contenu visible au premier affichage apparaît immédiatement (pas d'attente).
 * - Le contenu plus bas s'anime à son arrivée à l'écran, une fois GSAP chargé.
 * Côté serveur, la directive ne fait rien ; les animations respectent « réduire les animations ».
 *
 * Utilisation dans un composant : `const nuxtApp = useNuxtApp()` puis `nuxtApp.$gsap` au moment
 * de l'animation (undefined tant que GSAP n'est pas encore chargé : l'animation est alors ignorée).
 */
import type { Directive } from 'vue'

type Gsap = typeof import('gsap').gsap

declare module '#app' {
  interface NuxtApp { $gsap?: Gsap }
}

export default defineNuxtPlugin((nuxtApp) => {
  const reveal: Directive<HTMLElement, { stagger?: number; y?: number; selector?: string } | undefined> = {
    getSSRProps: () => ({}),
  }

  if (import.meta.client) {
    let gsap: Gsap | undefined
    Object.defineProperty(nuxtApp, '$gsap', { get: () => gsap, configurable: true })

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ready = (async () => {
      const [{ gsap: g }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')])
      g.registerPlugin(ScrollTrigger)
      gsap = g
      return g
    })()

    function animate(g: Gsap, el: HTMLElement, opts: { stagger?: number; y?: number; selector?: string }) {
      const targets = opts.selector ? el.querySelectorAll(opts.selector) : [el]
      if (!targets.length) return
      g.from(targets, {
        autoAlpha: 0,
        y: opts.y ?? 24,
        duration: 0.7,
        ease: 'power3.out',
        stagger: opts.stagger ?? 0.06,
        clearProps: 'transform,opacity,visibility',
        scrollTrigger: { trigger: el, start: 'top 92%', once: true },
      })
    }

    reveal.mounted = (el, binding) => {
      if (reduced) return
      const opts = binding.value || {}
      if (gsap) {
        animate(gsap, el, opts)
        return
      }
      // GSAP pas encore prêt : on n'anime que ce qui est encore hors de l'écran à son arrivée.
      ready.then((g) => {
        if (!el.isConnected) return
        if (el.getBoundingClientRect().top < window.innerHeight) return
        animate(g, el, opts)
      }).catch(() => { /* animations ignorées */ })
    }
  }

  nuxtApp.vueApp.directive('reveal', reveal)
})
