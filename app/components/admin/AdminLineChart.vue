<script setup lang="ts">
/**
 * Courbe d'une seule série (le titre de la carte la nomme : pas de légende).
 * Trait de 2 px, aire à 10 %, grille fine, point de fin avec anneau, survol avec repère + info-bulle,
 * et tableau équivalent pour les lecteurs d'écran.
 */
import type { Point } from '~/utils/admin'

const props = withDefaults(defineProps<{
  points: Point[]
  label: string
  granularity?: 'day' | 'month'
  format?: (value: number) => string
  height?: number
}>(), { granularity: 'day', height: 220 })

const fmt = (v: number) => (props.format ? props.format(v) : num(v))
const box = ref<HTMLElement | null>(null)
const width = ref(600)
let observer: ResizeObserver | null = null
onMounted(() => {
  if (!box.value) return
  width.value = box.value.clientWidth || 600
  observer = new ResizeObserver(([entry]) => { width.value = Math.max(240, Math.round(entry!.contentRect.width)) })
  observer.observe(box.value)
})
onBeforeUnmount(() => observer?.disconnect())

const PAD = { top: 14, right: 14, bottom: 26, left: 48 }
const innerW = computed(() => width.value - PAD.left - PAD.right)
const innerH = computed(() => props.height - PAD.top - PAD.bottom)

/** Graduations « rondes » (1, 2, 5 × 10ⁿ). */
const ticks = computed(() => {
  const max = Math.max(0, ...props.points.map((p) => p.value))
  if (max === 0) return [0, 1]
  const rough = max / 4
  const pow = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= rough) || pow * 10
  const top = Math.ceil(max / step) * step
  const out: number[] = []
  for (let v = 0; v <= top + 1e-9; v += step) out.push(Math.round(v))
  return out
})
const yMax = computed(() => ticks.value[ticks.value.length - 1] || 1)
const x = (i: number) => PAD.left + (props.points.length <= 1 ? innerW.value / 2 : (i / (props.points.length - 1)) * innerW.value)
const y = (v: number) => PAD.top + innerH.value - (v / yMax.value) * innerH.value

const linePath = computed(() => props.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(''))
const areaPath = computed(() => props.points.length
  ? `${linePath.value}L${x(props.points.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`
  : '')

/** 4 à 6 dates sur l'axe horizontal, sans chevauchement. */
const xLabels = computed(() => {
  const count = props.points.length
  if (!count) return []
  const slots = Math.max(2, Math.min(6, Math.floor(innerW.value / 90)))
  const step = Math.max(1, Math.ceil((count - 1) / (slots - 1)))
  const idx: number[] = []
  for (let i = 0; i < count; i += step) idx.push(i)
  if (idx[idx.length - 1] !== count - 1 && count - 1 - idx[idx.length - 1]! < step / 2) idx.pop()
  if (idx[idx.length - 1] !== count - 1) idx.push(count - 1)
  return idx.map((i) => ({ i, x: x(i), text: shortDate(props.points[i]!.date, props.granularity) }))
})

const hover = ref<number | null>(null)
function onMove(event: PointerEvent) {
  if (!props.points.length) return
  const rect = (event.currentTarget as SVGElement).getBoundingClientRect()
  const rel = ((event.clientX - rect.left) / rect.width) * width.value - PAD.left
  const i = Math.round((rel / innerW.value) * (props.points.length - 1))
  hover.value = Math.min(props.points.length - 1, Math.max(0, i))
}
const tip = computed(() => {
  if (hover.value === null) return null
  const p = props.points[hover.value]!
  const left = x(hover.value)
  return {
    left: Math.min(Math.max(left, 70), width.value - 70),
    top: y(p.value),
    date: shortDate(p.date, props.granularity),
    value: fmt(p.value),
  }
})
const last = computed(() => props.points.length ? props.points.length - 1 : null)
const total = computed(() => props.points.reduce((s, p) => s + p.value, 0))
</script>

<template>
  <div ref="box" class="chart">
    <svg
      :viewBox="`0 0 ${width} ${height}`"
      :height="height"
      width="100%"
      role="img"
      :aria-label="`${label} : ${fmt(total)} sur la période`"
      @pointermove="onMove"
      @pointerleave="hover = null"
    >
      <g class="grid">
        <g v-for="t in ticks" :key="t">
          <line :x1="PAD.left" :x2="width - PAD.right" :y1="y(t)" :y2="y(t)" />
          <text :x="PAD.left - 8" :y="y(t) + 4" text-anchor="end">{{ t >= 10000 ? compact(t) : num(t) }}</text>
        </g>
        <text v-for="l in xLabels" :key="l.i" :x="l.x" :y="height - 6" text-anchor="middle">{{ l.text }}</text>
      </g>
      <path v-if="areaPath" :d="areaPath" class="area" />
      <path v-if="linePath" :d="linePath" class="line" />
      <g v-if="tip && hover !== null">
        <line class="cross" :x1="x(hover)" :x2="x(hover)" :y1="PAD.top" :y2="y(0)" />
        <circle :cx="x(hover)" :cy="y(points[hover]!.value)" r="5" class="dot" />
      </g>
      <circle v-else-if="last !== null" :cx="x(last)" :cy="y(points[last]!.value)" r="4.5" class="dot" />
      <!-- Zone de survol plus grande que le tracé -->
      <rect :x="PAD.left - 10" :y="0" :width="innerW + 20" :height="height" fill="transparent" />
    </svg>
    <div v-if="tip" class="tip" :style="{ left: `${tip.left}px`, top: `${tip.top}px` }">
      <small>{{ tip.date }}</small>
      <b>{{ tip.value }}</b>
    </div>
    <table class="sr-only">
      <caption>{{ label }}</caption>
      <tr v-for="p in points" :key="p.date"><td>{{ shortDate(p.date, granularity) }}</td><td>{{ fmt(p.value) }}</td></tr>
    </table>
  </div>
</template>

<style scoped>
.chart { position: relative; width: 100%; user-select: none; }
svg { display: block; overflow: visible; touch-action: pan-y; }
.grid line { stroke: var(--border); stroke-width: 1; }
.grid text { fill: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.area { fill: var(--chart-1, #e0262b); opacity: .1; }
.line { fill: none; stroke: var(--chart-1, #e0262b); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.dot { fill: var(--chart-1, #e0262b); stroke: var(--surface); stroke-width: 2; }
.cross { stroke: var(--muted); stroke-width: 1; opacity: .6; }
.tip {
  position: absolute; transform: translate(-50%, calc(-100% - 12px)); pointer-events: none; z-index: 2;
  display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 6px 10px; border-radius: 10px;
  background: var(--text); color: var(--bg); white-space: nowrap; box-shadow: 0 6px 18px rgba(0, 0, 0, .2);
}
.tip small { font-size: .72rem; opacity: .8; }
.tip b { font-size: .9rem; font-variant-numeric: tabular-nums; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
