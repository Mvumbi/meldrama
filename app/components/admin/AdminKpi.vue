<script setup lang="ts">
const props = defineProps<{
  label: string
  value: string
  icon: string
  sub?: string
  /** Évolution en % vs la période précédente */
  change?: number | null
  /** Une baisse est-elle une bonne nouvelle ? (ex. taux d'échec) */
  inverse?: boolean
}>()

const tone = computed(() => {
  if (props.change === null || props.change === undefined || props.change === 0) return 'flat'
  const up = props.change > 0
  return (props.inverse ? !up : up) ? 'up' : 'down'
})
</script>

<template>
  <div class="kpi">
    <div class="kpi-top">
      <span class="kpi-label">{{ label }}</span>
      <span class="kpi-icon"><AppIcon :name="icon" :size="18" /></span>
    </div>
    <b class="kpi-value">{{ value }}</b>
    <div class="kpi-foot">
      <span v-if="change !== undefined && change !== null" class="chg" :class="tone">
        <AppIcon v-if="tone !== 'flat'" :name="change! > 0 ? 'arrow-up' : 'arrow-down'" :size="13" :stroke="2.5" />
        {{ change! > 0 ? '+' : '' }}{{ String(change).replace('.', ',') }} %
      </span>
      <span v-else-if="change === null" class="chg flat">nouveau</span>
      <span v-if="sub" class="kpi-sub">{{ sub }}</span>
    </div>
  </div>
</template>

<style scoped>
.kpi { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: clamp(12px, 1.3vw, 16px); display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.kpi-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; min-width: 0; }
.kpi-label { min-width: 0; color: var(--muted); font-size: .88rem; font-weight: 650; line-height: 1.3; overflow-wrap: anywhere; }
.kpi-icon { width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; color: var(--primary); background: color-mix(in srgb, var(--primary) 11%, transparent); flex-shrink: 0; }
.kpi-value { font-size: clamp(1.25rem, .8vw + .95rem, 1.55rem); font-weight: 800; letter-spacing: -.02em; line-height: 1.15; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.kpi-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-height: 20px; }
.chg { display: inline-flex; align-items: center; gap: 2px; font-size: .8rem; font-weight: 700; padding: 1px 7px; border-radius: 999px; }
.chg.up { color: #1b7f47; background: color-mix(in srgb, #1e8e4f 13%, transparent); }
.chg.down { color: #b42323; background: color-mix(in srgb, #c62828 12%, transparent); }
.chg.flat { color: var(--muted); background: var(--surface-2); }
html.theme-dark .chg.up { color: #5ad08e; }
html.theme-dark .chg.down { color: #ff7b7b; }
.kpi-sub { min-width: 0; color: var(--muted); font-size: .8rem; line-height: 1.35; overflow-wrap: anywhere; }
@media (max-width: 400px) {
  .kpi-icon { width: 26px; height: 26px; border-radius: 8px; }
}
</style>
