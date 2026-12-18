<script setup lang="ts">
import { siFacebook, siInstagram, siTelegram, siTiktok, siWhatsapp, siX } from 'simple-icons'
import type { SeriesSummary } from '~/utils/types'

// Partage d'un lien vers la série (jamais la vidéo elle-même).
const props = defineProps<{ series: SeriesSummary }>()
const config = useRuntimeConfig()
const toast = useToast()

const url = computed(() => `${config.public.siteUrl.replace(/\/$/, '')}/serie/${props.series.slug}`)
const text = computed(() => `Regarde « ${props.series.title} » sur MelDrama : les premiers épisodes sont gratuits !`)

const targets = computed(() => {
  const u = encodeURIComponent(url.value)
  const t = encodeURIComponent(text.value)
  return [
    // Logos officiels des marques (bibliothèque Simple Icons, libre de droits), couleurs de chaque marque.
    { key: 'whatsapp', label: 'WhatsApp', logo: siWhatsapp.path, color: `#${siWhatsapp.hex}`, href: `https://wa.me/?text=${t}%20${u}` },
    { key: 'facebook', label: 'Facebook', logo: siFacebook.path, color: `#${siFacebook.hex}`, href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { key: 'x', label: 'X', logo: siX.path, color: '#000000', href: `https://x.com/intent/post?text=${t}&url=${u}` },
    { key: 'telegram', label: 'Telegram', logo: siTelegram.path, color: `#${siTelegram.hex}`, href: `https://t.me/share/url?url=${u}&text=${t}` },
    { key: 'mail', label: 'E-mail', logo: '', color: '#6B7280', href: `mailto:?subject=${encodeURIComponent(props.series.title)}&body=${t}%0A${u}` },
  ]
})

const canNativeShare = ref(false)
onMounted(() => { canNativeShare.value = typeof navigator !== 'undefined' && 'share' in navigator })

async function copy() {
  try {
    await navigator.clipboard.writeText(url.value)
    toast.show('Lien copié. Colle-le où tu veux (TikTok, Instagram…).', 'success')
  } catch {
    toast.show('Impossible de copier le lien.', 'error')
  }
}
/**
 * Instagram et TikTok n'ont pas de lien de partage web : sur téléphone on ouvre la feuille de partage
 * du système (où l'appli apparaît) ; sinon on copie le lien et on ouvre le réseau pour le coller.
 */
const APPS = {
  instagram: { label: 'Instagram', logo: siInstagram.path, url: 'https://www.instagram.com/' },
  tiktok: { label: 'TikTok', logo: siTiktok.path, url: 'https://www.tiktok.com/' },
} as const
async function shareTo(app: keyof typeof APPS) {
  const target = APPS[app]
  const mobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  if (mobile && canNativeShare.value) {
    try {
      await navigator.share({ title: props.series.title, text: text.value, url: url.value })
      return
    } catch { /* annulé : on passe à la copie */ }
  }
  try {
    await navigator.clipboard.writeText(`${text.value} ${url.value}`)
    toast.show(`Lien copié : colle-le dans ta story, ton message ou ta bio ${target.label}.`, 'success')
  } catch {
    toast.show('Impossible de copier le lien.', 'error')
  }
  window.open(target.url, '_blank', 'noopener,noreferrer')
}

async function nativeShare() {
  try { await navigator.share({ title: props.series.title, text: text.value, url: url.value }) } catch { /* annulé */ }
}
</script>

<template>
  <div class="share">
    <a
      v-for="t in targets"
      :key="t.key"
      :href="t.href"
      target="_blank"
      rel="noopener noreferrer nofollow"
      class="target"
      :aria-label="`Partager sur ${t.label}`"
    >
      <span class="circle" :class="t.key" :style="{ background: t.color }">
        <svg v-if="t.logo" class="brand" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path :d="t.logo" /></svg>
        <AppIcon v-else name="mail" :size="20" />
      </span>
      <span class="label">{{ t.label }}</span>
    </a>
    <button v-for="(app, key) in APPS" :key="key" type="button" class="target" :aria-label="`Partager sur ${app.label}`" @click="shareTo(key)">
      <span class="circle" :class="key">
        <svg class="brand" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path :d="app.logo" /></svg>
      </span>
      <span class="label">{{ app.label }}</span>
    </button>
    <button type="button" class="target" @click="copy">
      <span class="circle neutral"><AppIcon name="link" :size="20" /></span>
      <span class="label">Copier</span>
    </button>
    <button v-if="canNativeShare" type="button" class="target" @click="nativeShare">
      <span class="circle neutral"><AppIcon name="share" :size="20" /></span>
      <span class="label">Plus</span>
    </button>
  </div>
</template>

<style scoped>
.share { display: flex; flex-wrap: wrap; gap: 14px; padding-bottom: 4px; }
.target { display: flex; flex-direction: column; align-items: center; gap: 6px; background: none; border: 0; cursor: pointer; padding: 0; flex-shrink: 0; }
.circle { width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; color: #fff; transition: transform .18s var(--ease); }
.brand { width: 22px; height: 22px; fill: currentColor; }
.circle.x { box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .18); }
.circle.instagram { background: radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285aeb 90%); }
.circle.tiktok { background: #000; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .18), 2px 2px 0 #25f4ee, -2px -2px 0 #fe2c55; }
.circle.neutral { background: var(--surface-2); color: var(--text); border: 1px solid var(--border); }
.target:hover .circle { transform: translateY(-2px); }
.label { font-size: .75rem; font-weight: 600; color: var(--muted); }
@media (max-width: 420px) { .share { gap: 10px 8px; } .target { width: 48px; } .circle { width: 42px; height: 42px; } .brand { width: 20px; height: 20px; } .label { font-size: .68rem; } }
</style>
