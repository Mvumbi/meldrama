<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'series.view' })

interface Category { id: number; name: string; slug: string; order: number; is_active: boolean; series_count: number }

const api = useApi()
const admin = useAdmin()
const toast = useToast()
const { confirmAction } = useConfirm()
const rows = ref<Category[]>([])
const error = ref('')
const loading = ref(true)
const newName = ref('')
const busy = ref(false)
const editing = ref<number | null>(null)
const draft = ref('')
const canManage = computed(() => admin.can('series.manage'))

async function load() {
  error.value = ''
  loading.value = true
  try {
    rows.value = await api<Category[]>('admin/categories')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
onMounted(load)

async function create() {
  const name = newName.value.trim()
  if (name.length < 2 || busy.value) return
  busy.value = true
  try {
    const order = rows.value.length ? Math.max(...rows.value.map((r) => r.order)) + 1 : 0
    rows.value.push(await api<Category>('admin/categories', { method: 'POST', body: { name, order } }))
    newName.value = ''
    toast.show('Catégorie ajoutée.')
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = false
  }
}

async function update(c: Category, body: Partial<Category>) {
  try {
    Object.assign(c, await api<Category>(`admin/categories/${c.id}`, { method: 'PATCH', body }))
    return true
  } catch (e) {
    toast.show((e as Error).message, 'error')
    return false
  }
}

function startEdit(c: Category) {
  editing.value = c.id
  draft.value = c.name
}
async function saveName(c: Category) {
  const name = draft.value.trim()
  if (name && name !== c.name && await update(c, { name })) toast.show('Catégorie renommée.')
  editing.value = null
}

/** Monter ou descendre : on échange l'ordre avec la voisine. */
async function move(index: number, delta: -1 | 1) {
  const a = rows.value[index]
  const b = rows.value[index + delta]
  if (!a || !b) return
  const [oa, ob] = [a.order === b.order ? index : a.order, a.order === b.order ? index + delta : b.order]
  rows.value.splice(index, 1)
  rows.value.splice(index + delta, 0, a)
  await Promise.all([update(a, { order: ob }), update(b, { order: oa })])
}

async function remove(c: Category) {
  const text = c.series_count
    ? `Supprimer « ${c.name} » ? ${c.series_count} série(s) perdront cette étiquette (les séries restent).`
    : `Supprimer « ${c.name} » ?`
  if (!(await confirmAction({ title: 'Supprimer la catégorie ?', message: text, confirmLabel: 'Supprimer', danger: true }))) return
  try {
    await api(`admin/categories/${c.id}`, { method: 'DELETE' })
    rows.value = rows.value.filter((r) => r.id !== c.id)
    toast.show('Catégorie supprimée.')
  } catch (e) {
    toast.show((e as Error).message, 'error')
  }
}
</script>

<template>
  <div>
    <p class="intro muted">Les catégories servent de filtres sur le site et dans l'application (Explorer). Une catégorie masquée reste sur ses séries mais n'est plus proposée.</p>

    <form v-if="canManage" class="adm-card add" @submit.prevent="create">
      <input v-model="newName" class="adm-input grow" maxlength="80" placeholder="Nouvelle catégorie, ex. Vengeance" aria-label="Nom de la nouvelle catégorie">
      <button type="submit" class="btn btn-primary btn-sm" :disabled="busy || newName.trim().length < 2">
        <AppIcon name="plus" :size="16" /> Ajouter
      </button>
    </form>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />
    <div v-else class="adm-card adm-section">
      <div class="adm-card-head"><h2>{{ rows.length }} catégorie{{ rows.length > 1 ? 's' : '' }}</h2><p>ordre d'affichage</p></div>
      <ul v-if="rows.length" class="cats">
        <li v-for="(c, i) in rows" :key="c.id" :class="{ off: !c.is_active }">
          <div v-if="canManage" class="order">
            <button type="button" class="icon-btn sm" :disabled="i === 0" aria-label="Monter" @click="move(i, -1)"><AppIcon name="arrow-up" :size="15" /></button>
            <button type="button" class="icon-btn sm" :disabled="i === rows.length - 1" aria-label="Descendre" @click="move(i, 1)"><AppIcon name="arrow-down" :size="15" /></button>
          </div>
          <div class="main">
            <form v-if="editing === c.id" class="rename" @submit.prevent="saveName(c)">
              <input v-model="draft" class="adm-input" maxlength="80" aria-label="Nouveau nom" @keydown.esc="editing = null">
              <button type="submit" class="btn btn-primary btn-sm">OK</button>
            </form>
            <template v-else>
              <b>{{ c.name }}</b>
              <small class="adm-sub">{{ c.series_count }} série{{ c.series_count > 1 ? 's' : '' }} · /{{ c.slug }}</small>
            </template>
          </div>
          <template v-if="canManage">
            <button
              type="button" role="switch" class="adm-switch" :aria-checked="c.is_active"
              :aria-label="c.is_active ? 'Masquer la catégorie' : 'Afficher la catégorie'" :title="c.is_active ? 'Visible' : 'Masquée'"
              @click="update(c, { is_active: !c.is_active })"
            />
            <button type="button" class="icon-btn sm" aria-label="Renommer" @click="startEdit(c)"><AppIcon name="edit" :size="16" /></button>
            <button type="button" class="icon-btn sm danger" aria-label="Supprimer" @click="remove(c)"><AppIcon name="trash" :size="16" /></button>
          </template>
          <span v-else class="adm-tag" :class="c.is_active ? 'good' : ''">{{ c.is_active ? 'Visible' : 'Masquée' }}</span>
        </li>
      </ul>
      <p v-else-if="!loading" class="adm-empty">Aucune catégorie pour l'instant.</p>
    </div>
  </div>
</template>

<style scoped>
.intro { margin-bottom: 14px; max-width: 760px; }
.add { display: flex; gap: 10px; align-items: center; }
.add .grow { flex: 1; min-width: 0; }
.cats { list-style: none; margin: 0; padding: 0; }
.cats li { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--border); }
.cats li:last-child { border-bottom: 0; }
.cats li.off .main b { color: var(--muted); }
.order { display: flex; flex-direction: column; gap: 2px; }
.main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.rename { display: flex; gap: 8px; }
.rename .adm-input { flex: 1; min-width: 0; }
.icon-btn.sm { width: 34px; height: 34px; }
.icon-btn:disabled { opacity: .35; }
.danger { color: #c62828; }
html.theme-dark .danger { color: #ff7b7b; }
</style>
