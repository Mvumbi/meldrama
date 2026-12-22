<script setup lang="ts">
defineProps<{ id: string; autocomplete: string; invalid?: boolean; placeholder?: string; minlength?: number }>()
const model = defineModel<string>({ required: true })
const visible = ref(false)
</script>

<template>
  <div class="pw" :class="{ invalid }">
    <input
      :id="id" v-model="model" :type="visible ? 'text' : 'password'" :autocomplete="autocomplete"
      :placeholder="placeholder" :minlength="minlength" maxlength="128" required
      autocapitalize="off" autocorrect="off" spellcheck="false"
    >
    <button
      type="button" class="toggle" :aria-pressed="visible"
      :aria-label="visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
      :title="visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
      @click="visible = !visible"
    >
      <AppIcon :name="visible ? 'eye-off' : 'eye'" :size="20" />
    </button>
  </div>
</template>

<style scoped>
.pw { display: flex; align-items: center; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.pw:focus-within { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(224, 38, 43, .2); }
.pw.invalid { border-color: var(--primary); }
.pw input { flex: 1; min-width: 0; min-height: 48px; border: 0; background: transparent; color: var(--text); font: inherit; padding: 0 4px 0 14px; outline: none; }
.toggle {
  display: grid; place-items: center; width: 44px; height: 44px; margin-right: 2px; flex: none;
  background: none; border: 0; border-radius: 10px; color: var(--muted); cursor: pointer;
  transition: color .15s, background .15s;
}
.toggle:hover { color: var(--text); background: var(--surface-2, rgba(127, 127, 127, .1)); }
.toggle:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
</style>
