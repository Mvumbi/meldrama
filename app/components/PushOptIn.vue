<script setup lang="ts">
// Encart discret « Être prévenu des nouvelles séries » (accueil). Rien n'est demandé au navigateur
// tant que le visiteur ne clique pas : la demande d'autorisation suit toujours un geste de sa part.
const push = usePush()
const toast = useToast()
const dismissed = ref(true)
const KEY = 'md_push_optin_dismissed'
const DAYS = 30

onMounted(async () => {
  try {
    const at = Number(localStorage.getItem(KEY) || 0)
    dismissed.value = Boolean(at && Date.now() - at < DAYS * 86_400_000)
  } catch { dismissed.value = false }
  if (!dismissed.value) await push.init()
})

const visible = computed(() => !dismissed.value && push.state.value === 'off' && !push.isIosBrowser())

function dismiss() {
  dismissed.value = true
  try { localStorage.setItem(KEY, String(Date.now())) } catch { /* navigation privée */ }
}

async function enable() {
  if (await push.enable()) {
    toast.show('C’est noté : tu seras prévenu à chaque nouvelle série.', 'success')
  } else if (push.state.value === 'denied') {
    toast.show('Notifications bloquées dans ton navigateur. Tu peux les autoriser dans les réglages du site.', 'error')
  }
}
</script>

<template>
  <Transition name="optin">
    <aside v-if="visible" class="optin card" aria-label="Notifications des nouvelles séries">
      <span class="bell" aria-hidden="true"><AppIcon name="bell" :size="22" /></span>
      <div class="txt">
        <p class="t">Ne rate aucune nouvelle série</p>
        <p class="s">Reçois une notification dès qu’une série sort sur MelDrama.</p>
      </div>
      <div class="acts">
        <button type="button" class="btn btn-primary btn-sm" :disabled="push.busy.value" @click="enable">
          {{ push.busy.value ? 'Activation…' : 'Activer' }}
        </button>
        <button type="button" class="icon-btn" aria-label="Plus tard" title="Plus tard" @click="dismiss">
          <AppIcon name="close" :size="18" />
        </button>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.optin { display: flex; align-items: center; gap: 14px; padding: 14px 16px; margin: 18px 0 6px; }
.bell { width: 44px; height: 44px; flex: none; border-radius: 14px; display: grid; place-items: center; color: #fff; background: var(--brand-gradient); }
.txt { flex: 1; min-width: 0; }
.t { margin: 0; font-weight: 750; }
.s { margin: 2px 0 0; color: var(--muted); font-size: .88rem; }
.acts { display: flex; align-items: center; gap: 6px; flex: none; }
@media (max-width: 520px) {
  .optin { flex-wrap: wrap; }
  .acts { width: 100%; justify-content: flex-end; }
}
.optin-enter-active, .optin-leave-active { transition: opacity .3s var(--ease), transform .3s var(--ease); }
.optin-enter-from, .optin-leave-to { opacity: 0; transform: translateY(8px); }
</style>
