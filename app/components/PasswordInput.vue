<script setup lang="ts">
defineProps<{ id: string; autocomplete: string; invalid?: boolean; placeholder?: string }>()
const model = defineModel<string>({ required: true })
const visible = ref(false)
</script>

<template>
  <div class="pw" :class="{ invalid }">
    <input :id="id" v-model="model" :type="visible ? 'text' : 'password'" :autocomplete="autocomplete" :placeholder="placeholder" maxlength="128" required>
    <button type="button" class="toggle" :aria-label="visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'" @click="visible = !visible">
      {{ visible ? 'Masquer' : 'Afficher' }}
    </button>
  </div>
</template>

<style scoped>
.pw { display: flex; align-items: center; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.pw:focus-within { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(224, 38, 43, .2); }
.pw.invalid { border-color: var(--primary); }
.pw input { flex: 1; min-width: 0; min-height: 48px; border: 0; background: transparent; color: var(--text); font: inherit; padding: 0 14px; outline: none; }
.toggle { background: none; border: 0; color: var(--muted); font-weight: 700; font-size: .8rem; padding: 0 14px; cursor: pointer; }
</style>
