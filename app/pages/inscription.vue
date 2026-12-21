<script setup lang="ts">
// Page sans en-tête, pied de page ni menu du bas.
definePageMeta({ layout: 'auth' })

const auth = useAuth()
const route = useRoute()
const redirect = computed(() => safeRedirect(route.query.redirect))
const form = reactive({ name: '', email: '', password: '', confirm: '' })
// Champ piège anti-robots : invisible et jamais rempli par un humain.
const website = ref('')
const errors = ref<Record<string, string>>({})
const busy = ref(false)

// Étape 2 : code de confirmation envoyé par email (aussi après une connexion avec une adresse non confirmée).
const pendingEmail = useState<string>('md-verify-email', () => '')
const step = ref<'form' | 'code'>(route.query.etape === 'code' && pendingEmail.value ? 'code' : 'form')
const code = ref('')
const info = ref('')
const cooldown = ref(0)
let tick: ReturnType<typeof setInterval> | undefined

const checks = computed(() => [
  { ok: form.password.length >= 8, label: '8 caractères minimum' },
  { ok: /\D/.test(form.password), label: 'Pas uniquement des chiffres' },
  { ok: form.password.length > 0 && form.password === form.confirm, label: 'Les deux mots de passe sont identiques' },
])

function startCooldown(seconds = 60) {
  cooldown.value = seconds
  clearInterval(tick)
  tick = setInterval(() => { if (--cooldown.value <= 0) clearInterval(tick) }, 1000)
}

async function submit() {
  if (busy.value) return
  errors.value = {}
  if (!form.email.trim()) errors.value.email = 'Renseigne ton email.'
  if (form.password.length < 8) errors.value.password = 'Au moins 8 caractères.'
  if (form.password !== form.confirm) errors.value.confirm = 'Les deux mots de passe ne correspondent pas.'
  if (Object.keys(errors.value).length) return
  busy.value = true
  try {
    const result = await auth.register(form.email, form.password, form.name, website.value)
    form.password = ''
    form.confirm = ''
    if (result.verificationRequired) {
      pendingEmail.value = result.email
      step.value = 'code'
      info.value = ''
      startCooldown()
      return
    }
    await navigateTo(redirect.value, { replace: true })
  } catch (e) {
    const err = e as ApiError
    errors.value = { ...err.fields, global: Object.keys(err.fields).length ? '' : err.message }
  } finally {
    busy.value = false
  }
}

async function verify() {
  if (busy.value) return
  errors.value = {}
  const value = code.value.replace(/\D/g, '')
  if (value.length !== 6) { errors.value.code = 'Saisis le code à 6 chiffres reçu par email.'; return }
  busy.value = true
  let success = false
  try {
    await auth.verifyEmail(pendingEmail.value, value)
    // On quitte la page directement, sans vider le formulaire à l'écran.
    success = true
    await navigateTo(redirect.value, { replace: true })
  } catch (e) {
    errors.value = { code: (e as ApiError).message }
  } finally {
    if (!success) busy.value = false
  }
}

async function resend() {
  if (cooldown.value > 0 || !pendingEmail.value) return
  errors.value = {}
  try {
    await auth.resendCode(pendingEmail.value)
    info.value = 'Nouveau code envoyé. Pense à regarder dans tes spams.'
    startCooldown()
  } catch (e) {
    errors.value = { code: (e as ApiError).message }
  }
}

function changeEmail() {
  step.value = 'form'
  form.email = pendingEmail.value
  code.value = ''
  errors.value = {}
}

onMounted(() => { if (step.value === 'code') startCooldown(30) })

/** Inscription (ou connexion) avec Google : adresse déjà confirmée par Google, pas de code à saisir. */
async function onGoogle() {
  errors.value = {}
  await navigateTo(redirect.value, { replace: true })
}
onBeforeUnmount(() => clearInterval(tick))
useSeoMeta({ title: 'Créer un compte', robots: 'noindex' })
</script>

<template>
  <!-- Passage doux entre le formulaire et la saisie du code (aucun changement brusque). -->
  <Transition name="auth-step" mode="out-in">
  <AuthCard v-if="step === 'code'" key="code" title="Confirme ton adresse" :subtitle="`Nous avons envoyé un code à 6 chiffres à ${pendingEmail}.`">
    <form class="stack" novalidate @submit.prevent="verify">
      <div class="field">
        <label for="code">Code de confirmation</label>
        <input
          id="code" v-model="code" v-numeric="{ max: 6 }" class="input code" :class="{ invalid: errors.code }"
          autocomplete="one-time-code" maxlength="6" pattern="\d{6}" required autofocus
        >
        <p v-if="errors.code" class="field-error">{{ errors.code }}</p>
        <p v-else-if="info" class="field-help">{{ info }}</p>
        <p v-else class="field-help">Le code est valable 30 minutes. Pense à regarder dans tes spams.</p>
      </div>
      <button class="btn btn-primary btn-block" :disabled="busy">{{ busy ? 'Vérification…' : 'Confirmer et continuer' }}</button>
      <button type="button" class="btn btn-ghost btn-block" :disabled="cooldown > 0" @click="resend">
        {{ cooldown > 0 ? `Renvoyer le code (${cooldown} s)` : 'Renvoyer le code' }}
      </button>
    </form>
    <p class="muted switch">Mauvaise adresse ? <button type="button" class="link-btn" @click="changeEmail">Modifier l’email</button></p>
  </AuthCard>

  <AuthCard v-else key="form" title="Créer un compte" subtitle="L’inscription est gratuite. L’abonnement est facultatif.">
    <form class="stack" novalidate @submit.prevent="submit">
      <!-- Piège anti-robots : invisible pour les personnes et les lecteurs d'écran. -->
      <div class="hp" aria-hidden="true">
        <label for="website">Site web</label>
        <input id="website" v-model="website" type="text" name="website" tabindex="-1" autocomplete="off">
      </div>
      <div class="field">
        <label for="name">Nom (facultatif)</label>
        <input id="name" v-model="form.name" class="input" autocomplete="name" maxlength="150">
      </div>
      <div class="field">
        <label for="email">Email</label>
        <input id="email" v-model="form.email" class="input" :class="{ invalid: errors.email }" type="email" autocomplete="email" inputmode="email" maxlength="254" required>
        <p v-if="errors.email" class="field-error">{{ errors.email }}</p>
      </div>
      <div class="field">
        <label for="password">Mot de passe</label>
        <PasswordInput id="password" v-model="form.password" autocomplete="new-password" :invalid="Boolean(errors.password)" />
        <p v-if="errors.password" class="field-error">{{ errors.password }}</p>
      </div>
      <div class="field">
        <label for="confirm">Confirmer le mot de passe</label>
        <PasswordInput id="confirm" v-model="form.confirm" autocomplete="new-password" :invalid="Boolean(errors.confirm)" />
        <p v-if="errors.confirm" class="field-error">{{ errors.confirm }}</p>
      </div>
      <ul class="checks">
        <li v-for="c in checks" :key="c.label" :class="{ ok: c.ok }"><AppIcon :name="c.ok ? 'check' : 'info'" :size="14" /> {{ c.label }}</li>
      </ul>
      <p v-if="errors.global" class="alert alert-error" role="alert">{{ errors.global }}</p>
      <button class="btn btn-primary btn-block" :disabled="busy">{{ busy ? 'Création…' : 'Créer mon compte' }}</button>
    </form>
    <GoogleButton context="signup" @success="onGoogle" @error="(m) => (errors = { global: m })" />
    <p class="muted switch">Déjà un compte ? <NuxtLink :to="{ path: '/connexion', query: route.query.redirect ? { redirect: redirect } : {} }">Se connecter</NuxtLink></p>
    <p class="legal-note">En continuant, tu acceptes nos <NuxtLink to="/conditions">conditions d’utilisation</NuxtLink> et notre <NuxtLink to="/confidentialite">politique de confidentialité</NuxtLink>.</p>
  </AuthCard>
  </Transition>
</template>

<style scoped>
.checks { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; font-size: .82rem; color: var(--faint); }
.checks li { display: flex; align-items: center; gap: 6px; }
.checks li.ok { color: #3fb950; }
.switch { font-size: .92rem; }
.hp { position: absolute; left: -10000px; top: auto; width: 1px; height: 1px; overflow: hidden; }
.code { letter-spacing: .5em; text-align: center; font-size: 1.3rem; font-weight: 800; }
.link-btn { background: none; border: 0; padding: 0; font: inherit; color: var(--primary); font-weight: 700; cursor: pointer; }
.switch a { color: var(--primary); font-weight: 700; }
.legal-note { font-size: .78rem; color: var(--faint); text-align: center; line-height: 1.5; margin: 0; }
.legal-note a { color: var(--muted); text-decoration: underline; }
</style>
