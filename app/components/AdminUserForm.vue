<script setup lang="ts">
/**
 * Formulaire de compte client du tableau de bord (création ou modification).
 * Les valeurs sont revalidées par l'API : email unique, nom sans code, téléphone international,
 * mot de passe conforme aux règles de sécurité.
 */
export interface UserFormValue {
  email: string
  full_name: string
  phone: string
  password: string
  email_verified: boolean
}

const props = defineProps<{
  mode: 'create' | 'edit'
  initial?: Partial<UserFormValue>
  errors?: Record<string, string>
  busy?: boolean
  hasPassword?: boolean
}>()
const emit = defineEmits<{ submit: [value: Partial<UserFormValue>]; cancel: [] }>()

const form = reactive<UserFormValue>({
  email: props.initial?.email || '',
  full_name: props.initial?.full_name || '',
  phone: props.initial?.phone || '',
  password: '',
  email_verified: props.initial?.email_verified ?? true,
})
const localErrors = ref<Record<string, string>>({})
const shown = computed(() => ({ ...localErrors.value, ...(props.errors || {}) }))

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
function submit() {
  const errs: Record<string, string> = {}
  const email = form.email.trim().toLowerCase()
  if (!EMAIL_RE.test(email)) errs.email = 'Adresse email invalide.'
  const phone = form.phone.trim()
  if (phone && !/^\+\d{8,15}$/.test(phone)) errs.phone = 'Format international : + suivi de 8 à 15 chiffres (ex. +242061234567).'
  if (form.password && form.password.length < 8) errs.password = 'Au moins 8 caractères.'
  localErrors.value = errs
  if (Object.keys(errs).length) return

  const value: Partial<UserFormValue> = {
    email,
    full_name: form.full_name.trim().replace(/\s+/g, ' '),
    phone,
    email_verified: form.email_verified,
  }
  if (form.password) value.password = form.password
  if (props.mode === 'edit' && props.initial) {
    // Seuls les champs modifiés sont envoyés.
    for (const key of ['email', 'full_name', 'phone', 'email_verified'] as const) {
      if (value[key] === (props.initial[key] ?? (key === 'email_verified' ? true : ''))) delete value[key]
    }
  }
  emit('submit', value)
}
</script>

<template>
  <form class="user-form" novalidate @submit.prevent="submit">
    <div class="adm-field">
      <label for="uf-email">Adresse email *</label>
      <input id="uf-email" v-model="form.email" class="adm-input" :class="{ invalid: shown.email }" type="email" inputmode="email" autocomplete="off" maxlength="254" required>
      <p v-if="shown.email" class="field-error">{{ shown.email }}</p>
    </div>
    <div class="adm-field">
      <label for="uf-name">Nom complet</label>
      <input id="uf-name" v-model="form.full_name" class="adm-input" :class="{ invalid: shown.full_name }" autocomplete="off" maxlength="150">
      <p v-if="shown.full_name" class="field-error">{{ shown.full_name }}</p>
    </div>
    <div class="adm-field">
      <label for="uf-phone">Téléphone</label>
      <input
        id="uf-phone" v-model="form.phone" v-numeric="{ max: 15, plus: true }" class="adm-input" :class="{ invalid: shown.phone }"
        type="tel" placeholder="+242061234567"
      >
      <p v-if="shown.phone" class="field-error">{{ shown.phone }}</p>
      <p v-else class="field-help">Avec l’indicatif du pays, chiffres uniquement (15 au maximum).</p>
    </div>
    <div class="adm-field">
      <label for="uf-password">{{ mode === 'create' ? 'Mot de passe (facultatif)' : 'Nouveau mot de passe (facultatif)' }}</label>
      <PasswordInput id="uf-password" v-model="form.password" autocomplete="new-password" :invalid="Boolean(shown.password)" />
      <p v-if="shown.password" class="field-error">{{ shown.password }}</p>
      <p v-else class="field-help">
        <template v-if="mode === 'create'">Vide : la personne définira son mot de passe avec « Mot de passe oublié ».</template>
        <template v-else>Vide : inchangé{{ hasPassword === false ? ' (compte sans mot de passe, créé avec Google)' : '' }}. Un nouveau mot de passe déconnecte tous ses appareils.</template>
      </p>
    </div>
    <label class="check">
      <input v-model="form.email_verified" type="checkbox"> Adresse email confirmée
    </label>
    <p v-if="shown.detail" class="alert alert-error">{{ shown.detail }}</p>
    <div class="actions">
      <button type="button" class="btn btn-ghost" @click="emit('cancel')">Annuler</button>
      <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy ? 'Enregistrement…' : mode === 'create' ? 'Créer le compte' : 'Enregistrer' }}</button>
    </div>
  </form>
</template>

<style scoped>
.user-form { display: flex; flex-direction: column; gap: 14px; }
.check { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: .92rem; }
.actions { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
.field-error { color: var(--primary); font-size: .8rem; margin: 0; }
.field-help { margin: 0; font-size: .8rem; }
.invalid { border-color: var(--primary) !important; }
</style>
