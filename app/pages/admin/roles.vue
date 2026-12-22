<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'staff.manage' })

interface Role { id: number; name: string; description: string; permissions: string[]; is_system: boolean; members_count: number }
interface Perm { code: string; label: string; group: string }

const api = useApi()
const admin = useAdmin()
const toast = useToast()
const { confirmAction } = useConfirm()
const roles = ref<Role[]>([])
const catalog = ref<Perm[]>([])
const error = ref('')
const loading = ref(true)

async function load() {
  loading.value = true
  error.value = ''
  try {
    ;[roles.value, catalog.value] = await Promise.all([api<Role[]>('admin/roles'), api<Perm[]>('admin/permissions')])
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
onMounted(load)

const groups = computed(() => {
  const out: Record<string, Perm[]> = {}
  for (const p of catalog.value) (out[p.group] ||= []).push(p)
  return out
})
const labelOf = (code: string) => catalog.value.find((p) => p.code === code)?.label || code
const canEdit = computed(() => admin.can('roles.manage'))
/** Anti-escalade (rappel visuel ; Django le vérifie) : on ne donne que ce qu'on possède. */
const grantable = (code: string) => admin.me.value?.is_superuser || admin.can(code)

// ------------------------------------------------------------ Créer / modifier
const editing = ref<Role | null>(null)
const open = ref(false)
const form = reactive({ name: '', description: '', permissions: [] as string[] })
const formErrors = ref<Record<string, string>>({})
const saving = ref(false)

function openForm(role: Role | null) {
  editing.value = role
  Object.assign(form, {
    name: role?.name || '', description: role?.description || '', permissions: [...(role?.permissions || ['dashboard.view'])],
  })
  formErrors.value = {}
  open.value = true
}
function toggleGroup(perms: Perm[], on: boolean) {
  const codes = perms.map((p) => p.code).filter(grantable)
  form.permissions = on ? [...new Set([...form.permissions, ...codes])] : form.permissions.filter((c) => !codes.includes(c))
}

async function save() {
  if (!(await confirmAction({
    title: editing.value ? 'Enregistrer ce rôle ?' : 'Créer ce rôle ?',
    message: editing.value
      ? `${editing.value.members_count} membre(s) avec le rôle « ${editing.value.name} » auront aussitôt ces ${form.permissions.length} permission(s).`
      : `Le rôle « ${form.name.trim()} » aura ${form.permissions.length} permission(s).`,
    confirmLabel: editing.value ? 'Enregistrer' : 'Créer le rôle',
  }))) return
  saving.value = true
  formErrors.value = {}
  try {
    const body = { name: form.name.trim(), description: form.description.trim(), permissions: form.permissions }
    if (editing.value) await api(`admin/roles/${editing.value.id}`, { method: 'PATCH', body })
    else await api('admin/roles', { method: 'POST', body })
    toast.show(editing.value ? 'Rôle mis à jour.' : 'Rôle créé.')
    open.value = false
    await load()
  } catch (e) {
    const err = e as ApiError
    formErrors.value = { ...err.fields, ...(Object.keys(err.fields).length ? {} : { detail: err.message }) }
  } finally {
    saving.value = false
  }
}

const deleting = ref<Role | null>(null)
async function confirmDelete() {
  if (!deleting.value) return
  try {
    await api(`admin/roles/${deleting.value.id}`, { method: 'DELETE', body: {} })
    toast.show('Rôle supprimé.')
    deleting.value = null
    await load()
  } catch (e) {
    toast.show((e as Error).message, 'error')
  }
}
</script>

<template>
  <div>
    <div class="adm-toolbar">
      <p class="muted intro">Un rôle regroupe des permissions. Attribuez-le aux membres depuis la page Équipe.</p>
      <span class="grow" />
      <NuxtLink to="/admin/equipe" class="btn btn-ghost btn-sm"><AppIcon name="shield" :size="16" /> Équipe</NuxtLink>
      <button v-if="canEdit" type="button" class="btn btn-primary btn-sm" @click="openForm(null)">
        <AppIcon name="plus" :size="16" /> Nouveau rôle
      </button>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <div v-else class="role-grid">
      <article v-for="r in roles" :key="r.id" class="adm-card role">
        <header class="role-head">
          <div>
            <h2>{{ r.name }} <span v-if="r.is_system" class="adm-tag info">Système</span></h2>
            <p class="muted">{{ r.description || 'Sans description' }}</p>
          </div>
          <span class="adm-tag"><AppIcon name="users" :size="12" /> {{ r.members_count }}</span>
        </header>
        <ul class="perm-list">
          <li v-for="code in r.permissions" :key="code"><AppIcon name="check" :size="14" :stroke="2.6" /> {{ labelOf(code) }}</li>
        </ul>
        <footer v-if="canEdit" class="role-actions">
          <button type="button" class="btn btn-ghost btn-sm" :disabled="r.is_system && !admin.me.value?.is_superuser" @click="openForm(r)">
            <AppIcon name="edit" :size="15" /> Modifier
          </button>
          <button v-if="!r.is_system" type="button" class="btn btn-ghost btn-sm" :disabled="r.members_count > 0"
            :title="r.members_count > 0 ? 'Rôle encore attribué' : ''" @click="deleting = r">
            <AppIcon name="trash" :size="15" /> Supprimer
          </button>
        </footer>
      </article>
    </div>

    <AppModal :open="open" :title="editing ? `Modifier « ${editing.name} »` : 'Nouveau rôle'" wide @close="open = false">
      <form class="form" @submit.prevent="save">
        <div class="two">
          <div class="adm-field">
            <label for="role-name">Nom du rôle</label>
            <input id="role-name" v-model="form.name" class="adm-input" maxlength="60" required placeholder="ex. Responsable marketing">
            <span v-if="formErrors.name" class="adm-error">{{ formErrors.name }}</span>
          </div>
          <div class="adm-field">
            <label for="role-desc">Description</label>
            <input id="role-desc" v-model="form.description" class="adm-input" maxlength="255" placeholder="À quoi sert ce rôle ?">
          </div>
        </div>
        <fieldset v-for="(perms, group) in groups" :key="group" class="group">
          <legend>
            {{ group }}
            <button type="button" class="link" @click="toggleGroup(perms, !perms.every((p) => form.permissions.includes(p.code)))">
              {{ perms.every((p) => form.permissions.includes(p.code)) ? 'Tout retirer' : 'Tout cocher' }}
            </button>
          </legend>
          <label v-for="p in perms" :key="p.code" class="check" :class="{ off: !grantable(p.code) }">
            <input v-model="form.permissions" type="checkbox" :value="p.code" :disabled="!grantable(p.code)">
            <span>{{ p.label }}<small v-if="!grantable(p.code)" class="adm-sub">Vous n'avez pas cette permission</small></span>
          </label>
        </fieldset>
        <span v-if="formErrors.permissions" class="adm-error">{{ formErrors.permissions }}</span>
        <p v-if="formErrors.detail" class="adm-error">{{ formErrors.detail }}</p>
        <div class="actions">
          <button type="button" class="btn btn-ghost" @click="open = false">Annuler</button>
          <button type="submit" class="btn btn-primary" :disabled="saving || !form.permissions.length">
            {{ saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Créer le rôle' }}
          </button>
        </div>
      </form>
    </AppModal>

    <AppModal :open="!!deleting" title="Supprimer ce rôle ?" @close="deleting = null">
      <p class="muted">Le rôle « {{ deleting?.name }} » sera supprimé définitivement.</p>
      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="deleting = null">Annuler</button>
        <button type="button" class="btn btn-primary" @click="confirmDelete">Supprimer</button>
      </div>
    </AppModal>
  </div>
</template>

<style scoped>
.intro { flex: 1 1 320px; font-size: .92rem; margin: 0; }
.role-grid { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 820px) { .role-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (min-width: 1300px) { .role-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.role { display: flex; flex-direction: column; gap: 12px; }
.role-head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
.role-head h2 { font-size: 1.1rem; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.role-head p { font-size: .88rem; margin-top: 4px; }
.perm-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; flex: 1; font-size: .9rem; }
.perm-list li { display: flex; gap: 8px; align-items: flex-start; }
.perm-list svg { color: #1e8e4f; flex-shrink: 0; margin-top: 3px; }
.role-actions { display: flex; gap: 8px; padding-top: 10px; border-top: 1px solid var(--border); }
.form { display: flex; flex-direction: column; gap: 16px; }
.two { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 640px) { .two { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.group { border: 1px solid var(--border); border-radius: 14px; padding: 10px 14px 12px; margin: 0; display: flex; flex-direction: column; gap: 8px; }
.group legend { font-weight: 750; padding: 0 6px; display: flex; gap: 10px; align-items: center; }
.link { border: 0; background: none; color: var(--primary); font: inherit; font-size: .82rem; font-weight: 650; cursor: pointer; padding: 0; }
.check { display: flex; gap: 10px; align-items: flex-start; font-size: .93rem; cursor: pointer; }
.check input { margin-top: 3px; accent-color: var(--primary); width: 16px; height: 16px; }
.check.off { opacity: .55; cursor: not-allowed; }
.actions { display: flex; justify-content: flex-end; gap: 10px; }
</style>
