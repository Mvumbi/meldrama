/**
 * GSAP : animations d'apparition (directive v-reveal) et utilitaires.
 * Côté serveur, la directive ne fait rien ; les animations respectent « réduire les animations ».
 */
import type { Directive } from 'vue'

export default defineNuxtPlugin(async (nuxtApp) => {
  const reveal: Directive<HTMLElement, { stagger?: number; y?: number; selector?: string } | undefined> = {
    getSSRProps: () => ({}),
  }

  if (import.meta.client) {
    const { gsap } = await import('gsap')
    const { ScrollTrigger } = await import('gsap/ScrollTrigger')
    gsap.registerPlugin(ScrollTrigger)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    reveal.mounted = (el, binding) => {
      if (reduced) return
      const opts = binding.value || {}
      const targets = opts.selector ? el.querySelectorAll(opts.selector) : [el]
      if (!targets.length) return
      gsap.from(targets, {
        autoAlpha: 0,
        y: opts.y ?? 24,
        duration: 0.7,
        ease: 'power3.out',
        stagger: opts.stagger ?? 0.06,
        clearProps: 'transform,opacity,visibility',
        scrollTrigger: { trigger: el, start: 'top 92%', once: true },
      })
    }
    nuxtApp.provide('gsap', gsap)
  }

  nuxtApp.vueApp.directive('reveal', reveal)
})
