<script setup lang="ts">
import { STATUS_META } from '~/utils/admin'

const props = defineProps<{ status: string; label?: string }>()
const meta = computed(() => STATUS_META[props.status] || { label: props.label || props.status, tone: 'neutral', icon: 'info' })
</script>

<template>
  <span class="adm-tag" :class="meta.tone"><AppIcon :name="meta.icon" :size="12" :stroke="2.6" />{{ label || meta.label }}</span>
</template>
