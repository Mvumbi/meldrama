<script setup lang="ts">
import { PERIODS } from '~/utils/admin'

const days = defineModel<number>({ required: true })
</script>

<template>
  <div class="period" role="radiogroup" aria-label="Période">
    <button
      v-for="p in PERIODS"
      :key="p.days"
      type="button"
      role="radio"
      :aria-checked="days === p.days"
      :class="{ on: days === p.days }"
      @click="days = p.days"
    >
      {{ p.label }}
    </button>
  </div>
</template>

<style scoped>
.period { display: inline-flex; padding: 3px; gap: 2px; border-radius: 10px; background: var(--surface); border: 1px solid var(--border); max-width: 100%; overflow-x: auto; }
button { min-height: 30px; padding: 0 12px; border: 0; border-radius: 9px; background: transparent; color: var(--muted); font: inherit; font-size: .85rem; font-weight: 650; cursor: pointer; white-space: nowrap; }
button:hover { color: var(--text); }
button.on { background: var(--text); color: var(--bg); }
</style>
