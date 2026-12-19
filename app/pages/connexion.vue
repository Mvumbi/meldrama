<script setup lang="ts">
// Page sans en-tête, pied de page ni menu du bas.
definePageMeta({ layout: 'auth' })

const auth = useAuth()
const route = useRoute()
const redirect = computed(() => safeRedirect(route.query.redirect))
const email = ref('')
const password = ref('')
const error = ref('')
// Compte verrouillé après des échecs répétés : déblocage par « Mot de passe oublié ».
const lockedHard = ref(false)
const busy = ref(false)
const lockedUntil = ref(0)
const now = ref(Date.now())
let tick: ReturnType<typeof setInterval> | undefined

const lockedSeconds = computed(() => Math.max(0, Math.ceil((lockedUntil.value - now.value) / 1000)))

async function submit() {
  if (busy.value || lockedSeconds.value) return
  error.value = ''
  if (!email.value.trim() || !password.value) {
    error.value = 'Renseigne ton email et ton mot de passe.'
    return
  }
  busy.value = true
  let success = false
  try {
    await auth.login(email.value, password.value)
    // Pas de vidage des champs : la page change directement (aucun effet de formulaire qui se vide).
    success = true
    await navigateTo(redirect.value, { replace: true })
  } catch (e) {
    const err = e as ApiError
    if (err.code === 'EMAIL_NOT_VERIFIED') {
      // Mot de passe correct, adresse pas encore confirmée : un code vient d'être envoyé.
      useState<string>('md-verify-email').value = email.value.trim().toLowerCase()
      password.value = ''
      await navigateTo({ path: '/inscription', query: { etape: 'code', ...(route.query.redirect ? { redirect: redirect.value } : {}) } })
      return
    }
    error.value = err.message
    lockedHard.value = err.code === 'ACCOUNT_LOCKED_HARD'
    if (err.status === 429 && err.retryAfter) {
      lockedUntil.value = Date.now() + err.retryAfter * 1000
      clearInterval(tick)
      tick = setInterval(() => { now.value = Date.now(); if (!lockedSeconds.value) clearInterval(tick) }, 1000)
    }
  } finally {
    if (!success) busy.value = false
  }
}
onMounted(() => { if (auth.isLoggedIn.value) navigateTo(redirect.value, { replace: true }) })

/** Connexion avec Google réussie (compte existant ou créé à l'instant). */
async function onGoogle() {
  error.value = ''
  await navigateTo(redirect.value, { replace: true })
}
onBeforeUnmount(() => clearInterval(tick))
useSeoMeta({ title: 'Connexion', robots: 'noindex' })
</script>

<template>
  <AuthCard title="Connexion" subtitle="Connecte-toi pour reprendre tes séries là où tu les as laissées.">
    <form class="stack" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="email">Email</label>
        <input id="email" v-model="email" class="input" type="email" autocomplete="email" inputmode="email" maxlength="254" required>
      </div>
      <div class="field">
        <label for="password">Mot de passe</label>
        <PasswordInput id="password" v-model="password" autocomplete="current-password" />
      </div>
      <NuxtLink to="/mot-de-passe-oublie" class="forgot">Mot de passe oublié ?</NuxtLink>
      <p v-if="error" class="alert alert-error" role="alert">
        {{ error }}<template v-if="lockedSeconds"> ({{ Math.ceil(lockedSeconds / 60) }} min)</template>
      </p>
      <NuxtLink v-if="lockedHard" to="/mot-de-passe-oublie" class="btn btn-ghost btn-block">Débloquer mon compte</NuxtLink>
      <button class="btn btn-primary btn-block" :disabled="busy || lockedSeconds > 0">{{ busy ? 'Connexion…' : 'Se connecter' }}</button>
    </form>
    <GoogleButton context="signin" @success="onGoogle" @error="(m) => (error = m)" />
    <p class="muted switch">Pas encore de compte ? <NuxtLink :to="{ path: '/inscription', query: route.query.redirect ? { redirect: redirect } : {} }">Créer un compte</NuxtLink></p>
    <p class="legal-note">En continuant, tu acceptes nos <NuxtLink to="/conditions">conditions d’utilisation</NuxtLink> et notre <NuxtLink to="/confidentialite">politique de confidentialité</NuxtLink>.</p>
  </AuthCard>
</template>

<style scoped>
.forgot { align-self: flex-end; font-size: .85rem; font-weight: 600; color: var(--muted); }
.switch { font-size: .92rem; }
.switch a { color: var(--primary); font-weight: 700; }
.legal-note { font-size: .78rem; color: var(--faint); text-align: center; line-height: 1.5; margin: 0; }
.legal-note a { color: var(--muted); text-decoration: underline; }
</style>
