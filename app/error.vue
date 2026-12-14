<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const notFound = computed(() => props.error.statusCode === 404)
const forbidden = computed(() => props.error.statusCode === 403)
const { isDark } = useTheme()
useSeoMeta({ robots: 'noindex, nofollow' })
useHead({ htmlAttrs: { class: computed(() => (isDark.value ? 'theme-dark' : 'theme-light')) }, title: notFound.value ? 'Page introuvable' : forbidden.value ? 'Accès refusé' : 'Erreur' })
</script>

<template>
  <div class="error-page">
    <BrandLogo :size="56" />
    <p class="code">{{ error.statusCode }}</p>
    <h1>{{ notFound ? 'Cette page n’existe pas' : forbidden ? 'Accès refusé' : 'Une erreur est survenue' }}</h1>
    <p class="muted">
      {{ notFound ? 'La série a peut-être été retirée ou le lien est incorrect.'
        : forbidden ? (error.statusMessage || 'Cette page est réservée.') : 'Réessaie dans un instant.' }}
    </p>
    <button type="button" class="btn btn-primary" @click="clearError({ redirect: '/' })">Retour à l’accueil</button>
  </div>
</template>

<style scoped>
.error-page { min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 24px; text-align: center; }
.code { font-size: clamp(4rem, 12vw, 7rem); font-weight: 900; line-height: 1; background: var(--brand-gradient); -webkit-background-clip: text; background-clip: text; color: transparent; }
</style>
