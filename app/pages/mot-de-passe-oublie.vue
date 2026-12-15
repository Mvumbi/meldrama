<script setup lang="ts">
// Page sans en-tête, pied de page ni menu du bas.
definePageMeta({ layout: 'auth' })

const api = useApi()
const toast = useToast()
const step = ref<1 | 2 | 3>(1)
const email = ref('')
const code = ref('')
const password = ref('')
const confirm = ref('')
const error = ref('')
const info = ref('')
const busy = ref(false)

async function run(action: () => Promise<void>) {
  if (busy.value) return
  error.value = ''
  busy.value = true
  try {
    await action()
  } catch (e) {
    error.value = (e as ApiError).message
  } finally {
    busy.value = false
  }
}

const sendCode = () => run(async () => {
  if (!email.value.trim()) throw new ApiError('Renseigne ton email.')
  const res = await api<{ detail: string }>('auth/password/reset', { method: 'POST', body: { email: email.value.trim().toLowerCase() } })
  info.value = res.detail
  step.value = 2
})
const verify = () => run(async () => {
  if (!/^\d{6}$/.test(code.value.trim())) throw new ApiError('Le code contient 6 chiffres.')
  await api('auth/password/reset/verify', { method: 'POST', body: { email: email.value.trim().toLowerCase(), code: code.value.trim() } })
  step.value = 3
})
const confirmReset = () => run(async () => {
  if (password.value.length < 8) throw new ApiError('Au moins 8 caractères.')
  if (password.value !== confirm.value) throw new ApiError('Les deux mots de passe ne correspondent pas.')
  const res = await api<{ detail: string }>('auth/password/reset/confirm', {
    method: 'POST',
    body: { email: email.value.trim().toLowerCase(), code: code.value.trim(), new_password: password.value },
  })
  toast.show(res.detail, 'success')
  password.value = ''
  confirm.value = ''
  await navigateTo('/connexion')
})
useSeoMeta({ title: 'Mot de passe oublié', robots: 'noindex' })
</script>

<template>
  <AuthCard title="Mot de passe oublié" :subtitle="step === 1 ? 'Reçois un code à 6 chiffres par email.' : step === 2 ? 'Saisis le code reçu par email.' : 'Choisis ton nouveau mot de passe.'">
    <div class="steps" aria-hidden="true"><i v-for="n in 3" :key="n" :class="{ on: n <= step }" /></div>

    <form v-if="step === 1" class="stack" novalidate @submit.prevent="sendCode">
      <div class="field">
        <label for="email">Email</label>
        <input id="email" v-model="email" class="input" type="email" autocomplete="email" maxlength="254" required>
      </div>
      <p v-if="error" class="alert alert-error">{{ error }}</p>
      <button class="btn btn-primary btn-block" :disabled="busy">Recevoir le code</button>
    </form>

    <form v-else-if="step === 2" class="stack" novalidate @submit.prevent="verify">
      <p v-if="info" class="alert alert-info">{{ info }}</p>
      <div class="field">
        <label for="code">Code à 6 chiffres</label>
        <input id="code" v-model="code" class="input code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\d{6}" required>
      </div>
      <p v-if="error" class="alert alert-error">{{ error }}</p>
      <button class="btn btn-primary btn-block" :disabled="busy">Vérifier</button>
      <button type="button" class="btn btn-ghost btn-block" :disabled="busy" @click="sendCode">Renvoyer un code</button>
    </form>

    <form v-else class="stack" novalidate @submit.prevent="confirmReset">
      <div class="field">
        <label for="new">Nouveau mot de passe</label>
        <PasswordInput id="new" v-model="password" autocomplete="new-password" />
      </div>
      <div class="field">
        <label for="confirm">Confirmer</label>
        <PasswordInput id="confirm" v-model="confirm" autocomplete="new-password" />
      </div>
      <p v-if="error" class="alert alert-error">{{ error }}</p>
      <button class="btn btn-primary btn-block" :disabled="busy">Réinitialiser</button>
    </form>

    <NuxtLink to="/connexion" class="back muted">Retour à la connexion</NuxtLink>
  </AuthCard>
</template>

<style scoped>
.steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.steps i { height: 4px; border-radius: 4px; background: var(--border); }
.steps i.on { background: var(--primary); }
.code { letter-spacing: .5em; text-align: center; font-size: 1.3rem; font-weight: 800; }
.back { font-size: .9rem; font-weight: 600; padding-top: 16px; border-top: 1px solid var(--border); }
</style>
