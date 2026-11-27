<script setup lang="ts">
import type { Category } from '~/utils/types'

defineProps<{ categories: Category[]; modelValue?: string; asLinks?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <div class="chips" role="list">
    <template v-if="asLinks">
      <NuxtLink v-for="c in categories" :key="c.id" :to="`/categorie/${c.slug}`" class="chip" role="listitem">{{ c.name }}</NuxtLink>
    </template>
    <template v-else>
      <button type="button" class="chip" :class="{ active: !modelValue }" @click="emit('update:modelValue', '')">Tout</button>
      <button
        v-for="c in categories"
        :key="c.id"
        type="button"
        class="chip"
        :class="{ active: modelValue === c.slug }"
        @click="emit('update:modelValue', c.slug)"
      >{{ c.name }}</button>
    </template>
  </div>
</template>

<style scoped>
.chips { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding-bottom: 4px; margin-inline: calc(var(--pad) * -1); padding-inline: var(--pad); }
.chips::-webkit-scrollbar { display: none; }
</style>
