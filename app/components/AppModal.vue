<script setup lang="ts">
const props = withDefaults(defineProps<{ open: boolean; title?: string; wide?: boolean; closable?: boolean }>(), { closable: true })
const emit = defineEmits<{ close: [] }>()
const panel = ref<HTMLElement | null>(null)
let lastFocus: Element | null = null

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.closable) emit('close')
}

watch(() => props.open, async (open) => {
  if (!import.meta.client) return
  if (open) {
    lastFocus = document.activeElement
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    await nextTick()
    panel.value?.focus()
  } else {
    document.body.style.overflow = ''
    window.removeEventListener('keydown', onKey)
    ;(lastFocus as HTMLElement | null)?.focus?.()
  }
})
onBeforeUnmount(() => {
  if (import.meta.client) {
    document.body.style.overflow = ''
    window.removeEventListener('keydown', onKey)
  }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="open" class="backdrop" @click.self="closable && emit('close')">
        <div ref="panel" class="panel" :class="{ wide }" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1">
          <header v-if="title || closable" class="panel-head">
            <h2 v-if="title">{{ title }}</h2>
            <button v-if="closable" type="button" class="icon-btn" aria-label="Fermer" @click="emit('close')">
              <AppIcon name="close" :size="20" />
            </button>
          </header>
          <div class="panel-body"><slot /></div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed; inset: 0; z-index: 120; background: rgba(0, 0, 0, .62); backdrop-filter: blur(6px);
  display: flex; align-items: flex-end; justify-content: center;
}
.panel {
  width: 100%; max-height: 92dvh; overflow: auto; background: var(--surface); color: var(--text);
  border-radius: 24px 24px 0 0; border: 1px solid var(--border); outline: none;
  padding-bottom: env(safe-area-inset-bottom);
}
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 20px 6px; }
.panel-body { padding: 8px 20px 24px; }
@media (min-width: 640px) {
  .backdrop { align-items: center; padding: 24px; }
  .panel { max-width: 540px; border-radius: 24px; }
  .panel.wide { max-width: 700px; }
}
.modal-enter-active, .modal-leave-active { transition: opacity .22s var(--ease); }
.modal-enter-active .panel, .modal-leave-active .panel { transition: transform .28s var(--ease); }
.modal-enter-from, .modal-leave-to { opacity: 0; }
.modal-enter-from .panel, .modal-leave-to .panel { transform: translateY(40px); }
</style>
