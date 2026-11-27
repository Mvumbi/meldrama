<script setup lang="ts">
// Page sans en-tête, pied de page ni menu du bas.
definePageMeta({ layout: 'auth' })

const auth = useAuth()
const route = useRoute()
const redirect = computed(() => safeRedirect(route.query.redirect))
const form = reactive({ name: '', email: '', password: '', confirm: '' })
const errors = ref<Record<string, string>>({})
const busy = ref(false)

const checks = computed(() => [
  { ok: form.password.length >= 8, label: '8 caractères minimum' },
  { ok: /\D/.test(form.password), label: 'Pas uniquement des chiffres' },
  { ok: form.password.length > 0 && form.password === form.confirm, label: 'Les deux mots de passe sont identiques' },
])

async function submit() {
  if (busy.value) return
  errors.value = {}
  if (!form.email.trim()) errors.value.email = 'Renseigne ton email.'
  if (form.password.length < 8) errors.value.password = 'Au moins 8 caractères.'
  if (form.password !== form.confirm) errors.value.confirm = 'Les deux mots de passe ne correspondent pas.'
  if (Object.keys(errors.value).length) return
  busy.value = true
  try {
    await auth.register(form.email, form.password, form.name)
    form.password = ''
    form.confirm = ''
    await navigateTo(redirect.value, { replace: true })
  } catch (e) {
    const err = e as ApiError
    errors.value = { ...err.fields, global: Object.keys(err.fields).length ? '' : err.message }
  } finally {
    busy.value = false
  }
}
useSeoMeta({ title: 'Créer un compte', robots: 'noindex' })
</script>

<template>
  <AuthCard title="Crée ton compte" subtitle="Gratuit. Abonne-toi seulement si tu veux tout débloquer.">
    <form class="stack" novalidate @submit.prevent="submit">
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
    <p class="muted switch">Déjà un compte ? <NuxtLink :to="{ path: '/connexion', query: route.query.redirect ? { redirect: redirect } : {} }">Se connecter</NuxtLink></p>
  </AuthCard>
</template>

<style scoped>
.checks { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; font-size: .82rem; color: var(--faint); }
.checks li { display: flex; align-items: center; gap: 6px; }
.checks li.ok { color: #3fb950; }
.switch { text-align: center; font-size: .92rem; }
.switch a { color: var(--primary); font-weight: 700; }
</style>
