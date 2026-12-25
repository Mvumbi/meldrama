<script setup lang="ts">
/** Classement en barres horizontales (une seule couleur : la longueur porte la valeur). */
export interface BarItem { key: string; label: string; value: number; display?: string; sub?: string; prefix?: string; icon?: string; to?: string }

const props = withDefaults(defineProps<{ items: BarItem[]; empty?: string; max?: number }>(), { empty: 'Aucune donnée pour cette période.' })
const top = computed(() => Math.max(1, props.max ?? Math.max(...props.items.map((i) => i.value), 0)))
</script>

<template>
  <ul v-if="items.length" class="bars">
    <li v-for="item in items" :key="item.key" class="bar-row" :title="`${item.label} : ${item.display ?? num(item.value)}`">
      <div class="bar-line">
        <span class="bar-label">
          <span v-if="item.prefix" class="bar-prefix" aria-hidden="true">{{ item.prefix }}</span>
          <AppIcon v-else-if="item.icon" :name="item.icon" :size="16" class="bar-icon" />
          <NuxtLink v-if="item.to" :to="item.to" class="bar-text">{{ item.label }}</NuxtLink>
          <span v-else class="bar-text">{{ item.label }}</span>
          <small v-if="item.sub" class="bar-sub">{{ item.sub }}</small>
        </span>
        <b class="bar-value">{{ item.display ?? num(item.value) }}</b>
      </div>
      <div class="track" aria-hidden="true"><i :style="{ width: `${Math.max(1.5, (item.value / top) * 100)}%` }" /></div>
    </li>
  </ul>
  <p v-else class="adm-empty">{{ empty }}</p>
</template>

<style scoped>
.bars { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.bar-line { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 6px; min-width: 0; }
.bar-label { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; min-width: 0; flex: 1 1 auto; font-size: .92rem; font-weight: 600; }
.bar-prefix { font-size: 1.05rem; line-height: 1; }
.bar-icon { color: var(--muted); flex-shrink: 0; }
.bar-text { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
a.bar-text:hover { color: var(--primary); }
.bar-sub { color: var(--muted); font-weight: 500; font-size: .8rem; }
.bar-value { flex-shrink: 0; font-size: .9rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
.track { height: 8px; border-radius: 4px; background: var(--surface-2); overflow: hidden; }
.track i { display: block; height: 100%; border-radius: 0 4px 4px 0; background: var(--chart-1, #e0262b); transition: width .5s var(--ease); }
</style>
