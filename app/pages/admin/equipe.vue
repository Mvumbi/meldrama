<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'staff.manage' })

interface Member {
  user_id: number; email: string; full_name: string; is_superuser: boolean
  role: { id: number; name: string } | null; is_active: boolean; added_at: string | null; added_by: string
  last_login: string | null; temporary_password?: string; created_account?: boolean
}
interface Role { id: number; name: string; description: string; permissions: string[]; members_count: number }

const api = useApi()
const admin = useAdmin()
const toast = useToast()
const { confirmAction } = useConfirm()
const members = ref<Member[]>([])
const roles = ref<Role[]>([])
const loading = ref(true)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    ;[members.value, roles.value] = await Promise.all([api<Member[]>('admin/staff'), api<Role[]>('admin/roles')])
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
onMounted(load)

// ------------------------------------------------------------ Ajouter une personne
const addOpen = ref(false)
const form = reactive({ email: '', full_name: '', role_id: '' as number | '', password: '', customPassword: false })
const formErrors = ref<Record<string, string>>({})
const saving = ref(false)
const created = ref<Member | null>(null)

function openAdd() {
  // Aucun rôle présélectionné : on choisit toujours en connaissance de cause.
  Object.assign(form, { email: '', full_name: '', role_id: '', password: '', customPassword: false })
  formErrors.value = {}
  addOpen.value = true
}

async function submitAdd() {
  const roleName = roles.value.find((r) => String(r.id) === String(form.role_id))?.name || 'choisi'
  if (!(await confirmAction({
    title: 'Ajouter ce membre à l’équipe ?',
    message: `${form.email.trim()} aura accès au tableau de bord avec le rôle « ${roleName} ».`,
    confirmLabel: 'Ajouter',
  }))) return
  saving.value = true
  formErrors.value = {}
  try {
    const res = await api<Member>('admin/staff', {
      method: 'POST',
      body: {
        email: form.email.trim(), full_name: form.full_name.trim(), role_id: form.role_id,
        ...(form.customPassword && form.password ? { password: form.password } : {}),
      },
    })
    addOpen.value = false
    created.value = res
    await load()
  } catch (e) {
    const err = e as ApiError
    formErrors.value = { ...err.fields, ...(Object.keys(err.fields).length ? {} : { detail: err.message }) }
  } finally {
    saving.value = false
  }
}

async function copyPassword() {
  if (!created.value?.temporary_password) return
  try {
    await navigator.clipboard.writeText(created.value.temporary_password)
    toast.show('Mot de passe copié.')
  } catch {
    toast.show('Copie impossible : sélectionnez le mot de passe à la main.', 'error')
  }
}

// ------------------------------------------------------------ Modifier / retirer
const busy = ref<number | null>(null)
async function changeRole(m: Member, roleId: number) {
  const roleName = roles.value.find((r) => r.id === roleId)?.name || 'choisi'
  if (!(await confirmAction({
    title: 'Changer le rôle ?',
    message: `${m.full_name || m.email} aura désormais les permissions du rôle « ${roleName} ».`,
    confirmLabel: 'Changer le rôle',
  }))) {
    await load() // remet la liste déroulante sur le rôle actuel
    return
  }
  busy.value = m.user_id
  try {
    await api(`admin/staff/${m.user_id}`, { method: 'PATCH', body: { role_id: roleId } })
    toast.show(`Rôle de ${m.full_name || m.email} mis à jour.`)
    await load()
  } catch (e) {
    toast.show((e as Error).message, 'error')
    await load()
  } finally {
    busy.value = null
  }
}
async function toggleActive(m: Member) {
  if (!(await confirmAction(m.is_active
    ? { title: 'Suspendre l’accès ?', message: `${m.full_name || m.email} ne pourra plus ouvrir le tableau de bord.`, confirmLabel: 'Suspendre', danger: true }
    : { title: 'Rétablir l’accès ?', message: `${m.full_name || m.email} retrouvera l’accès au tableau de bord.`, confirmLabel: 'Rétablir' }))) return
  busy.value = m.user_id
  try {
    await api(`admin/staff/${m.user_id}`, { method: 'PATCH', body: { is_active: !m.is_active } })
    toast.show(m.is_active ? 'Accès suspendu.' : 'Accès rétabli.')
    await load()
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = null
  }
}
const removing = ref<Member | null>(null)
async function confirmRemove() {
  const m = removing.value
  if (!m) return
  busy.value = m.user_id
  try {
    await api(`admin/staff/${m.user_id}`, { method: 'DELETE', body: {} })
    toast.show(`${m.full_name || m.email} ne fait plus partie de l'équipe.`)
    removing.value = null
    await load()
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = null
  }
}
const isMe = (m: Member) => m.user_id === admin.me.value?.id
</script>

<template>
  <div>
    <div class="adm-toolbar">
      <p class="muted intro">Les membres de l'équipe accèdent au tableau de bord selon leur rôle. Chaque action est enregistrée dans le journal.</p>
      <span class="grow" />
      <NuxtLink to="/admin/roles" class="btn btn-ghost btn-sm"><AppIcon name="key" :size="16" /> Gérer les rôles</NuxtLink>
      <button type="button" class="btn btn-primary btn-sm" :disabled="!roles.length" @click="openAdd">
        <AppIcon name="plus" :size="16" /> Ajouter une personne
      </button>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <div v-else class="adm-card">
      <div class="adm-card-head"><h2>{{ num(members.length) }} membre{{ members.length > 1 ? 's' : '' }}</h2></div>
      <div v-if="members.length" class="adm-table-wrap">
        <table class="adm-table cards">
          <thead><tr><th>Personne</th><th>Rôle</th><th>Ajouté</th><th>Dernière connexion</th><th>Accès</th><th /></tr></thead>
          <tbody>
            <tr v-for="m in members" :key="m.user_id">
              <td class="cell-main clip">
                <b>{{ m.full_name || m.email }}</b>
                <small class="adm-sub">{{ m.full_name ? m.email : '' }}<template v-if="isMe(m)"> (vous)</template></small>
              </td>
              <td data-label="Rôle" class="cell-wide">
                <span v-if="m.is_superuser" class="adm-tag info"><AppIcon name="shield" :size="12" /> Super administrateur</span>
                <select
                  v-else
                  class="adm-input adm-select role-select"
                  :value="m.role?.id"
                  :disabled="isMe(m) || busy === m.user_id"
                  :aria-label="`Rôle de ${m.full_name || m.email}`"
                  @change="changeRole(m, Number(($event.target as HTMLSelectElement).value))"
                >
                  <option v-for="r in roles" :key="r.id" :value="r.id">{{ r.name }}</option>
                </select>
              </td>
              <td data-label="Ajouté" class="nowrap">{{ dateTime(m.added_at, false) }}<small v-if="m.added_by" class="adm-sub">par {{ m.added_by }}</small></td>
              <td data-label="Dernière connexion" class="nowrap">{{ m.last_login ? dateTime(m.last_login) : 'Jamais' }}</td>
              <td data-label="Accès">
                <button
                  v-if="!m.is_superuser" type="button" role="switch" class="adm-switch" :aria-checked="m.is_active"
                  :aria-label="m.is_active ? 'Suspendre l’accès' : 'Rétablir l’accès'" :disabled="isMe(m) || busy === m.user_id"
                  @click="toggleActive(m)"
                />
                <span v-else class="adm-tag good">Toujours</span>
              </td>
              <td class="cell-corner">
                <button
                  v-if="!m.is_superuser && !isMe(m)" type="button" class="icon-btn small" :aria-label="`Retirer ${m.email} de l'équipe`"
                  title="Retirer de l'équipe" @click="removing = m"
                >
                  <AppIcon name="trash" :size="16" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else-if="!loading" class="adm-empty">Personne dans l'équipe pour le moment.</p>
    </div>

    <!-- Ajouter une personne -->
    <AppModal :open="addOpen" title="Ajouter une personne à l'équipe" @close="addOpen = false">
      <form class="form" @submit.prevent="submitAdd">
        <p class="muted small">Si l'adresse correspond déjà à un compte MelDrama, ce compte reçoit simplement le rôle choisi.</p>
        <div class="adm-field">
          <label for="st-email">Adresse email</label>
          <input id="st-email" v-model="form.email" type="email" class="adm-input" required autocomplete="off">
          <span v-if="formErrors.email" class="adm-error">{{ formErrors.email }}</span>
        </div>
        <div class="adm-field">
          <label for="st-name">Nom complet</label>
          <input id="st-name" v-model="form.full_name" type="text" class="adm-input" maxlength="150" autocomplete="off">
        </div>
        <div class="adm-field">
          <label for="st-role">Rôle</label>
          <select id="st-role" v-model="form.role_id" class="adm-input adm-select" required>
            <option value="" disabled>Choisir un rôle…</option>
            <option v-for="r in roles" :key="r.id" :value="r.id">{{ r.name }}</option>
          </select>
          <small class="muted small">{{ roles.find((r) => r.id === form.role_id)?.description }}</small>
          <span v-if="formErrors.role_id" class="adm-error">{{ formErrors.role_id }}</span>
        </div>
        <label class="check">
          <input v-model="form.customPassword" type="checkbox">
          <span>Choisir moi-même le mot de passe (sinon, un mot de passe sûr est généré)</span>
        </label>
        <div v-if="form.customPassword" class="adm-field">
          <label for="st-pwd">Mot de passe</label>
          <PasswordInput id="st-pwd" v-model="form.password" autocomplete="new-password" />
          <span v-if="formErrors.password" class="adm-error">{{ formErrors.password }}</span>
        </div>
        <p v-if="formErrors.detail" class="adm-error">{{ formErrors.detail }}</p>
        <div class="actions">
          <button type="button" class="btn btn-ghost" @click="addOpen = false">Annuler</button>
          <button type="submit" class="btn btn-primary" :disabled="saving">{{ saving ? 'Ajout…' : 'Ajouter' }}</button>
        </div>
      </form>
    </AppModal>

    <!-- Confirmation + mot de passe temporaire (affiché une seule fois) -->
    <AppModal :open="!!created" title="Personne ajoutée" @close="created = null">
      <template v-if="created">
        <p><b>{{ created.full_name || created.email }}</b> a maintenant le rôle <b>{{ created.role?.name }}</b>.</p>
        <template v-if="created.temporary_password">
          <p class="muted small">Voici son mot de passe temporaire. Il ne sera plus jamais affiché : transmettez-le de façon sûre
            et demandez-lui de le changer dès sa première connexion (Profil → Mot de passe).</p>
          <div class="pwd">
            <code>{{ created.temporary_password }}</code>
            <button type="button" class="btn btn-ghost btn-sm" @click="copyPassword"><AppIcon name="link" :size="15" /> Copier</button>
          </div>
        </template>
        <p v-else-if="created.created_account === false" class="muted small">Le compte existait déjà : la personne se connecte avec son mot de passe habituel.</p>
        <p v-else class="muted small">La personne se connecte avec le mot de passe que vous avez choisi.</p>
        <div class="actions"><button type="button" class="btn btn-primary" @click="created = null">Terminé</button></div>
      </template>
    </AppModal>

    <AppModal :open="!!removing" title="Retirer de l'équipe ?" @close="removing = null">
      <p v-if="removing" class="muted">
        {{ removing.full_name || removing.email }} n'aura plus accès au tableau de bord. Son compte MelDrama reste actif.
      </p>
      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="removing = null">Annuler</button>
        <button type="button" class="btn btn-primary" :disabled="busy !== null" @click="confirmRemove">Retirer</button>
      </div>
    </AppModal>
  </div>
</template>

<style scoped>
.intro { flex: 1 1 320px; font-size: .92rem; margin: 0; }
.nowrap { white-space: nowrap; }
.role-select { min-height: 38px; font-size: .9rem; min-width: 170px; }
.icon-btn.small { width: 34px; height: 34px; }
.form { display: flex; flex-direction: column; gap: 14px; }
.small { font-size: .86rem; }
.check { display: flex; gap: 10px; align-items: flex-start; font-size: .92rem; cursor: pointer; }
.check input { margin-top: 3px; accent-color: var(--primary); }
.actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
.pwd { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 10px; padding: 12px; border-radius: 12px; background: var(--surface-2); }
.pwd code { flex: 1; font-size: 1.05rem; font-weight: 700; letter-spacing: .04em; overflow-wrap: anywhere; user-select: all; }
</style>
