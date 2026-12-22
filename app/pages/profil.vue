<script setup lang="ts">
import type { User } from '~/utils/types'

const auth = useAuth()
const api = useApi()
const toast = useToast()
const library = useLibrary()
const { isDark, toggle } = useTheme()
const { confirmAction } = useConfirm()
const push = usePush()

const editOpen = ref(false)
const passwordOpen = ref(false)
const form = reactive({ full_name: '', phone: '' })
const pwd = reactive({ old: '', next: '', confirm: '' })
const errors = ref<Record<string, string>>({})
const busy = ref(false)

onMounted(async () => {
  if (!auth.ready.value) await auth.refresh()
  if (!auth.isLoggedIn.value) navigateTo('/connexion?redirect=/profil', { replace: true })
  push.init()
})

// Notifications des nouvelles séries
const pushLabel = computed(() => ({
  loading: 'Vérification…',
  unsupported: push.isIosBrowser()
    ? 'Sur iPhone : ajoute MelDrama à l’écran d’accueil pour les recevoir.'
    : 'Ton navigateur ne prend pas en charge les notifications.',
  disabled: 'Bientôt disponible.',
  denied: 'Bloquées dans ton navigateur (à autoriser dans les réglages du site).',
  off: 'Désactivées',
  on: 'Activées : tu seras prévenu à chaque nouvelle série.',
}[push.state.value]))
async function togglePush() {
  if (push.state.value === 'on') {
    if (!(await confirmAction({
      title: 'Désactiver les notifications ?',
      message: 'Tu ne seras plus prévenu quand une nouvelle série sort.',
      confirmLabel: 'Désactiver',
    }))) return
    await push.disable()
    toast.show('Notifications désactivées.')
  } else if (push.state.value === 'off') {
    if (await push.enable()) toast.show('Notifications activées.', 'success')
    else if ((push.state.value as PushState) === 'denied') toast.show('Notifications bloquées dans ton navigateur.', 'error')
  }
}

function openEdit() {
  form.full_name = auth.user.value?.full_name || ''
  form.phone = auth.user.value?.phone || ''
  errors.value = {}
  editOpen.value = true
}
async function saveProfile() {
  busy.value = true
  errors.value = {}
  try {
    const user = await api<User>('auth/me', { method: 'PATCH', body: { full_name: form.full_name.trim(), phone: form.phone.trim() } })
    auth.setUser(user)
    editOpen.value = false
    toast.show('Profil mis à jour.', 'success')
  } catch (e) {
    const err = e as ApiError
    errors.value = { ...err.fields, global: Object.keys(err.fields).length ? '' : err.message }
  } finally {
    busy.value = false
  }
}
async function changePassword() {
  errors.value = {}
  if (pwd.next !== pwd.confirm) {
    errors.value = { confirm: 'Les deux mots de passe ne correspondent pas.' }
    return
  }
  if (!(await confirmAction({
    title: 'Changer ton mot de passe ?',
    message: 'Tes autres appareils seront déconnectés. Tu resteras connecté sur celui-ci.',
    confirmLabel: 'Changer le mot de passe',
  }))) return
  busy.value = true
  try {
    await api('auth/password-change', { method: 'POST', body: { old_password: pwd.old, new_password: pwd.next } })
    Object.assign(pwd, { old: '', next: '', confirm: '' })
    passwordOpen.value = false
    toast.show('Mot de passe modifié. Tes autres appareils ont été déconnectés.', 'success')
  } catch (e) {
    const err = e as ApiError
    errors.value = { ...err.fields, global: Object.keys(err.fields).length ? '' : err.message }
  } finally {
    busy.value = false
  }
}
async function logout() {
  if (!(await confirmAction({
    title: 'Se déconnecter ?',
    message: 'Tu devras te reconnecter pour regarder les épisodes réservés aux abonnés.',
    confirmLabel: 'Se déconnecter',
  }))) return
  await auth.logout()
  toast.show('Tu es déconnecté.')
  navigateTo('/')
}

const initials = computed(() => (auth.user.value?.full_name || auth.user.value?.email || 'M').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join(''))
useSeoMeta({ title: 'Mon profil', robots: 'noindex' })
</script>

<template>
  <div class="page container narrow">
    <ClientOnly>
      <template v-if="auth.user.value">
        <section v-reveal="{ selector: '.r', stagger: 0.06 }" class="head">
          <div class="r avatar" :class="{ premium: auth.isSubscribed.value }">{{ initials }}</div>
          <div class="r who">
            <h1>{{ auth.user.value.full_name || 'Mon profil' }}</h1>
            <p class="muted email">{{ auth.user.value.email }}</p>
            <span v-if="auth.user.value.auth_providers?.includes('google')" class="linked"><GoogleMark /> Compte relié à Google</span>
          </div>
        </section>

        <div class="card sub" :class="{ on: auth.isSubscribed.value }">
          <AppIcon name="crown" :size="22" />
          <div class="grow">
            <b>{{ auth.isSubscribed.value ? 'Premium actif' : 'Pas d’abonnement' }}</b>
            <p class="muted small">{{ auth.isSubscribed.value ? `Jusqu’au ${formatDate(auth.user.value.subscription.end_at, true)}` : 'Les 2 premiers épisodes de chaque série sont gratuits.' }}</p>
          </div>
          <NuxtLink to="/premium" class="btn btn-sm" :class="auth.isSubscribed.value ? 'btn-ghost' : 'btn-primary'">{{ auth.isSubscribed.value ? 'Prolonger' : 'S’abonner' }}</NuxtLink>
        </div>

        <div class="stats">
          <div class="card stat"><b>{{ library.history.value.length }}</b><span class="muted">regardées</span></div>
          <div class="card stat"><b>{{ library.favorites.value.length }}</b><span class="muted">favoris</span></div>
          <div class="card stat"><b>{{ library.items.value.filter((i) => i.completed).length }}</b><span class="muted">terminées</span></div>
        </div>

        <div class="card menu">
          <NuxtLink v-if="auth.user.value?.has_dashboard" to="/admin" class="menu-item"><AppIcon name="chart" :size="20" /> Tableau de bord <AppIcon name="chevron-right" :size="18" class="end" /></NuxtLink>
          <button type="button" class="menu-item" @click="openEdit"><AppIcon name="edit" :size="20" /> Modifier mon profil <AppIcon name="chevron-right" :size="18" class="end" /></button>
          <button v-if="auth.user.value.has_password !== false" type="button" class="menu-item" @click="errors = {}; passwordOpen = true"><AppIcon name="key" :size="20" /> Changer mon mot de passe <AppIcon name="chevron-right" :size="18" class="end" /></button>
          <!-- Compte créé avec Google : pas encore de mot de passe, on en définit un avec un code reçu par email. -->
          <NuxtLink v-else to="/mot-de-passe-oublie" class="menu-item"><AppIcon name="key" :size="20" /> Définir un mot de passe <AppIcon name="chevron-right" :size="18" class="end" /></NuxtLink>
          <button type="button" class="menu-item" @click="toggle"><AppIcon :name="isDark ? 'sun' : 'moon'" :size="20" /> {{ isDark ? 'Passer en mode clair' : 'Passer en mode sombre' }}</button>
          <button
            v-if="push.state.value !== 'disabled'" type="button" class="menu-item" role="switch"
            :aria-checked="push.state.value === 'on'" :disabled="push.busy.value || !['on', 'off'].includes(push.state.value)"
            @click="togglePush"
          >
            <AppIcon name="bell" :size="20" />
            <span class="grow-label">Notifications des nouvelles séries<small>{{ pushLabel }}</small></span>
            <span v-if="['on', 'off'].includes(push.state.value)" class="switch" :class="{ on: push.state.value === 'on' }" aria-hidden="true"><i /></span>
          </button>
          <NuxtLink to="/confidentialite" class="menu-item"><AppIcon name="shield" :size="20" /> Confidentialité <AppIcon name="chevron-right" :size="18" class="end" /></NuxtLink>
          <NuxtLink to="/conditions" class="menu-item"><AppIcon name="info" :size="20" /> Conditions d’utilisation <AppIcon name="chevron-right" :size="18" class="end" /></NuxtLink>
          <button type="button" class="menu-item danger" @click="logout"><AppIcon name="logout" :size="20" /> Se déconnecter</button>
        </div>
      </template>
      <div v-else class="center pad"><BrandLoader :size="64" /></div>
    </ClientOnly>

    <AppModal :open="editOpen" title="Modifier mon profil" @close="editOpen = false">
      <form class="stack" novalidate @submit.prevent="saveProfile">
        <div class="field">
          <label for="p-name">Nom complet</label>
          <input id="p-name" v-model="form.full_name" class="input" maxlength="150" autocomplete="name">
          <p v-if="errors.full_name" class="field-error">{{ errors.full_name }}</p>
        </div>
        <div class="field">
          <label for="p-phone">Téléphone</label>
          <input id="p-phone" v-model="form.phone" v-numeric="{ max: 15, plus: true }" class="input" type="tel" autocomplete="tel" placeholder="+242061234567">
          <p v-if="!errors.phone" class="field-help">Avec l’indicatif du pays, chiffres uniquement.</p>
          <p v-if="errors.phone" class="field-error">{{ errors.phone }}</p>
        </div>
        <p v-if="errors.global" class="alert alert-error">{{ errors.global }}</p>
        <button class="btn btn-primary btn-block" :disabled="busy">Enregistrer</button>
      </form>
    </AppModal>

    <AppModal :open="passwordOpen" title="Changer mon mot de passe" @close="passwordOpen = false">
      <form class="stack" novalidate @submit.prevent="changePassword">
        <div class="field">
          <label for="pw-old">Mot de passe actuel</label>
          <PasswordInput id="pw-old" v-model="pwd.old" autocomplete="current-password" :invalid="Boolean(errors.old_password)" />
          <p v-if="errors.old_password" class="field-error">{{ errors.old_password }}</p>
        </div>
        <div class="field">
          <label for="pw-new">Nouveau mot de passe</label>
          <PasswordInput id="pw-new" v-model="pwd.next" autocomplete="new-password" :minlength="8" :invalid="Boolean(errors.new_password)" />
          <p v-if="errors.new_password" class="field-error">{{ errors.new_password }}</p>
          <p v-else class="field-help">Au moins 8 caractères, pas uniquement des chiffres.</p>
        </div>
        <div class="field">
          <label for="pw-confirm">Confirmer</label>
          <PasswordInput id="pw-confirm" v-model="pwd.confirm" autocomplete="new-password" :invalid="Boolean(errors.confirm)" />
          <p v-if="errors.confirm" class="field-error">{{ errors.confirm }}</p>
        </div>
        <p v-if="errors.global" class="alert alert-error">{{ errors.global }}</p>
        <button class="btn btn-primary btn-block" :disabled="busy">Modifier</button>
      </form>
    </AppModal>
  </div>
</template>

<style scoped>
.narrow { max-width: 820px; }
.head { display: flex; align-items: center; gap: 16px; margin-bottom: 22px; }
.who { min-width: 0; }
.who h1 { font-size: clamp(1.35rem, 2vw + .9rem, 2.2rem); overflow-wrap: anywhere; }
.email { overflow-wrap: anywhere; }
.avatar { width: 72px; height: 72px; border-radius: 50%; display: grid; place-items: center; font-size: 1.5rem; font-weight: 850; background: var(--surface-2); border: 3px solid var(--border); flex-shrink: 0; }
.avatar.premium { border-color: var(--gold); }
.sub { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 14px; padding: 16px; }
.sub .grow { flex: 1 1 180px; min-width: 0; }
.sub.on { border-color: rgba(245, 180, 0, .5); }
.sub.on > :first-child { color: var(--gold); }
.small { font-size: .85rem; }
.stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 14px 0; }
.stat { padding: 14px; display: flex; flex-direction: column; align-items: center; gap: 2px; }
.stat b { font-size: 1.4rem; }
.stat span { font-size: .8rem; }
.menu { display: flex; flex-direction: column; overflow: hidden; }
.menu-item { display: flex; align-items: center; gap: 12px; padding: 16px; background: none; border: 0; border-bottom: 1px solid var(--border); text-align: left; font-weight: 600; cursor: pointer; }
.menu-item:last-child { border-bottom: 0; }
.menu-item:hover { background: var(--surface-2); }
.menu-item .end { margin-left: auto; color: var(--faint); }
.danger { color: #ff5a5f; }
.menu-item:disabled { cursor: default; }
.grow-label { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.grow-label small { font-weight: 500; font-size: .8rem; color: var(--muted); }
.switch { width: 42px; height: 24px; flex: none; border-radius: 999px; background: var(--border); position: relative; transition: background .2s; }
.switch i { position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform .2s var(--ease); box-shadow: 0 1px 3px rgba(0, 0, 0, .25); }
.switch.on { background: var(--primary); }
.switch.on i { transform: translateX(18px); }
.pad { padding: 60px 0; }
@media (max-width: 420px) {
  .head { gap: 12px; }
  .avatar { width: 56px; height: 56px; font-size: 1.15rem; }
  .sub .btn { flex: 1 1 100%; }
  .stat { padding: 12px 6px; }
  .stat b { font-size: 1.2rem; }
  .menu-item { padding: 14px; }
}
.spinner { width: 34px; height: 34px; border-radius: 50%; border: 3px solid var(--border); border-top-color: var(--primary); animation: spin .8s linear infinite; display: inline-block; }
@keyframes spin { to { transform: rotate(360deg); } }
.linked { display: inline-flex; align-items: center; gap: 6px; margin-top: 6px; padding: 3px 10px; border-radius: 999px; border: 1px solid var(--border); font-size: .78rem; font-weight: 650; color: var(--muted); }
.linked :deep(svg) { width: 14px; height: 14px; }
</style>
