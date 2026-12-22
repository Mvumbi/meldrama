<script setup lang="ts">
// Boîte de confirmation unique de l'application (voir useConfirm).
const { current, settle } = useConfirm()
const typed = ref('')
const option = ref(false)
const confirmBtn = ref<HTMLButtonElement | null>(null)
const typedInput = ref<HTMLInputElement | null>(null)

watch(() => current.value?.id, async (id) => {
  if (!id) return
  typed.value = ''
  option.value = Boolean(current.value?.option?.value)
  await nextTick()
  // Focus sur le champ à recopier, sinon sur « Annuler » pour les actions dangereuses (Entrée ne valide pas par erreur).
  if (current.value?.requireText) typedInput.value?.focus()
  else if (!current.value?.danger) confirmBtn.value?.focus()
})

const canConfirm = computed(() => {
  const need = current.value?.requireText
  return !need || typed.value.trim() === need
})

function confirm() {
  if (canConfirm.value) settle({ option: option.value })
}
</script>

<template>
  <AppModal :open="Boolean(current)" :title="current?.title" @close="settle(null)">
    <form v-if="current" class="cf" @submit.prevent="confirm">
      <div v-if="current.danger" class="cf-icon" aria-hidden="true"><AppIcon name="alert" :size="26" /></div>
      <p v-if="current.message" class="cf-msg">{{ current.message }}</p>
      <ul v-if="current.details?.length" class="cf-details">
        <li v-for="line in current.details" :key="line">{{ line }}</li>
      </ul>
      <label v-if="current.requireText" class="cf-type">
        <span>Pour confirmer, tape <b>{{ current.requireText }}</b></span>
        <input ref="typedInput" v-model="typed" class="input" autocomplete="off" spellcheck="false" maxlength="200">
      </label>
      <label v-if="current.option" class="cf-option">
        <input v-model="option" type="checkbox">
        <span>
          {{ current.option.label }}
          <small v-if="current.option.hint">{{ current.option.hint }}</small>
        </span>
      </label>
      <div class="cf-actions">
        <button type="button" class="btn btn-ghost" @click="settle(null)">{{ current.cancelLabel || 'Annuler' }}</button>
        <button
          ref="confirmBtn" type="submit" class="btn" :class="current.danger ? 'btn-danger' : 'btn-primary'"
          :disabled="!canConfirm"
        >
          {{ current.confirmLabel || 'Confirmer' }}
        </button>
      </div>
    </form>
  </AppModal>
</template>

<style scoped>
.cf { display: flex; flex-direction: column; gap: 14px; }
.cf-icon { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; background: rgba(224, 38, 43, .12); color: var(--primary); }
.cf-msg { margin: 0; color: var(--muted); line-height: 1.55; }
.cf-details { margin: 0; padding: 12px 14px 12px 30px; border-radius: 12px; background: var(--surface-2); font-size: .9rem; line-height: 1.6; }
.cf-type { display: flex; flex-direction: column; gap: 8px; font-size: .9rem; color: var(--muted); }
.cf-type b { color: var(--text); word-break: break-word; }
.cf-option { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border: 1px solid var(--border); border-radius: 12px; cursor: pointer; }
.cf-option input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--primary); flex: none; }
.cf-option small { display: block; color: var(--muted); font-size: .8rem; margin-top: 2px; }
.cf-actions { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; margin-top: 4px; }
.cf-actions .btn { min-width: 120px; }
.btn-danger { background: var(--primary); color: #fff; border: 0; }
.btn-danger:disabled, .btn-primary:disabled { opacity: .5; cursor: not-allowed; }
</style>
