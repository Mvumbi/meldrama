<!--
  Choix de la période : raccourcis (aujourd'hui, 7 j, 30 j, 90 j, 12 mois) ou dates précises.
  La période est partagée entre les pages du tableau de bord (useAdmin).
-->
<script setup lang="ts">
import { PERIODS } from '~/utils/admin'

const days = defineModel<number>({ required: true })
const admin = useAdmin()
const range = admin.range
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const today = new Date().toISOString().slice(0, 10)
const draft = reactive({ start: '', end: today })
const err = ref('')

function preset(d: number) {
  range.value = null
  days.value = d
}
function toggle() {
  open.value = !open.value
  if (open.value) {
    const start = new Date(Date.now() - (days.value - 1) * 86400000).toISOString().slice(0, 10)
    draft.start = range.value?.start || start
    draft.end = range.value?.end || today
    err.value = ''
  }
}
function apply() {
  if (!draft.start || !draft.end) { err.value = 'Choisis les deux dates.'; return }
  if (draft.start > draft.end) { err.value = 'La date de début doit précéder la date de fin.'; return }
  const span = (new Date(draft.end).getTime() - new Date(draft.start).getTime()) / 86400000
  if (span > 730) { err.value = 'Deux ans au maximum.'; return }
  range.value = { start: draft.start, end: draft.end }
  open.value = false
}
const label = computed(() => {
  if (!range.value) return 'Dates'
  const f = (v: string) => new Date(`${v}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
  return `${f(range.value.start)} – ${f(range.value.end)}`
})
function onDoc(e: MouseEvent) { if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false }
onMounted(() => document.addEventListener('click', onDoc))
onBeforeUnmount(() => document.removeEventListener('click', onDoc))
</script>

<template>
  <div ref="root" class="period-wrap">
    <div class="period" role="radiogroup" aria-label="Période">
      <button
        v-for="p in PERIODS"
        :key="p.days"
        type="button"
        role="radio"
        :aria-checked="!range && days === p.days"
        :class="{ on: !range && days === p.days }"
        @click="preset(p.days)"
      >
        {{ p.label }}
      </button>
      <button type="button" class="custom" :class="{ on: range }" :aria-expanded="open" @click.stop="toggle">
        <AppIcon name="filter" :size="14" /> {{ label }}
      </button>
    </div>
    <form v-if="open" class="pop" @submit.prevent="apply">
      <label>Du<input v-model="draft.start" type="date" class="adm-input" :max="today"></label>
      <label>Au<input v-model="draft.end" type="date" class="adm-input" :max="today"></label>
      <p v-if="err" class="err" role="alert">{{ err }}</p>
      <div class="actions">
        <button type="button" class="btn btn-ghost btn-sm" @click="open = false">Annuler</button>
        <button type="submit" class="btn btn-primary btn-sm">Appliquer</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.period-wrap { position: relative; max-width: 100%; }
.period { display: inline-flex; padding: 4px; gap: 3px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); max-width: 100%; overflow-x: auto; scrollbar-width: none; }
.period::-webkit-scrollbar { display: none; }
.period button { min-height: 2.35rem; padding: 0 .85rem; border: 0; border-radius: 9px; background: transparent; color: var(--muted); font: inherit; font-size: .88rem; font-weight: 650; cursor: pointer; white-space: nowrap; }
.period button:hover { color: var(--text); }
.period button.on { background: var(--text); color: var(--bg); }
.custom { display: inline-flex; align-items: center; gap: 6px; }
.pop {
  position: absolute; top: calc(100% + 6px); left: 0; z-index: 50; width: 280px; display: grid; gap: 10px; padding: 14px;
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 16px 40px rgba(0, 0, 0, .2);
}
.pop label { display: grid; gap: 4px; font-size: .8rem; font-weight: 650; color: var(--muted); }
.err { color: var(--primary); font-size: .8rem; }
.actions { display: flex; justify-content: flex-end; gap: 8px; }
@media (max-width: 760px) {
  .pop { left: 0; right: 0; width: auto; }
  /* Téléphone : la barre prend toute la largeur, les choix se partagent l'espace (défilement si besoin). */
  .period-wrap { width: 100%; }
  .period { display: flex; flex-wrap: wrap; width: 100%; overflow: visible; }
  .period button { flex: 1 1 auto; padding: 0 .7rem; }
}
</style>
