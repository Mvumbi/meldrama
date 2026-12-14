<script setup lang="ts">
const props = defineProps<{ count: number; pageSize: number }>()
const page = defineModel<number>({ required: true })
const pages = computed(() => Math.max(1, Math.ceil(props.count / props.pageSize)))
</script>

<template>
  <div v-if="count > pageSize" class="adm-pager">
    <span>Page {{ page }} sur {{ pages }} · {{ num(count) }} résultat{{ count > 1 ? 's' : '' }}</span>
    <div>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="page <= 1" @click="page--">
        <AppIcon name="chevron-left" :size="16" /> Précédent
      </button>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="page >= pages" @click="page++">
        Suivant <AppIcon name="chevron-right" :size="16" />
      </button>
    </div>
  </div>
</template>
