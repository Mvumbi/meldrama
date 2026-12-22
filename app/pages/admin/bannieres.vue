<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'series.view' })

interface Banner {
  id: number; title: string; subtitle: string; image: string | null
  series: { id: number; title: string; slug: string } | null
  order: number; is_active: boolean; starts_at: string | null; ends_at: string | null; visible_now: boolean
}
interface SeriesOption { id: number; title: string }

const api = useApi()
const admin = useAdmin()
const toast = useToast()
const { confirmAction } = useConfirm()
const rows = ref<Banner[]>([])
const seriesList = ref<SeriesOption[]>([])
const error = ref('')
const loading = ref(true)
const canManage = computed(() => admin.can('series.manage'))

async function load() {
  error.value = ''
  loading.value = true
  try {
    rows.value = await api<Banner[]>('admin/banners')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
onMounted(async () => {
  await load()
  try {
    const res = await api<{ results: SeriesOption[] }>('admin/series', { query: { page_size: 100 } })
    seriesList.value = res.results.map((s) => ({ id: s.id, title: s.title }))
  } catch { /* la liste des séries est facultative */ }
})

// ---------------------------------------------------------------- formulaire
const open = ref(false)
const busy = ref(false)
const formError = ref('')
const editingId = ref<number | null>(null)
const form = reactive({ title: '', subtitle: '', series: '' as string | number, order: 0, is_active: true, starts_at: '', ends_at: '' })
const image = ref<Blob | null>(null)
const preview = ref('')

/** ISO → valeur d'un champ datetime-local (heure locale). */
function toLocal(value: string | null) {
  if (!value) return ''
  const d = new Date(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function edit(b?: Banner) {
  editingId.value = b?.id ?? null
  Object.assign(form, {
    title: b?.title || '', subtitle: b?.subtitle || '', series: b?.series?.id || '', order: b?.order ?? rows.value.length,
    is_active: b?.is_active ?? true, starts_at: toLocal(b?.starts_at || null), ends_at: toLocal(b?.ends_at || null),
  })
  image.value = null
  preview.value = b?.image || ''
  formError.value = ''
  open.value = true
}

async function pick(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) { formError.value = 'Choisissez une image (JPEG, PNG ou WebP).'; return }
  try {
    image.value = await shrinkImage(file, 1920, 800)
    preview.value = URL.createObjectURL(image.value)
    formError.value = ''
  } catch {
    formError.value = 'Impossible de lire cette image.'
  }
}

async function save() {
  formError.value = ''
  if (form.title.trim().length < 2) { formError.value = 'Le titre est obligatoire.'; return }
  if (!editingId.value && !image.value) { formError.value = 'Ajoutez une image.'; return }
  const body = new FormData()
  body.append('kind', 'banner')
  if (editingId.value) body.append('id', String(editingId.value))
  body.append('title', form.title.trim())
  body.append('subtitle', form.subtitle.trim())
  body.append('series', String(form.series || ''))
  body.append('order', String(form.order || 0))
  body.append('is_active', form.is_active ? 'true' : 'false')
  body.append('starts_at', form.starts_at ? new Date(form.starts_at).toISOString() : '')
  body.append('ends_at', form.ends_at ? new Date(form.ends_at).toISOString() : '')
  if (image.value) body.append('image', image.value, image.value.type === 'image/webp' ? 'banniere.webp' : 'banniere.jpg')
  busy.value = true
  try {
    const saved = await postForm<Banner>('/api/admin/media-save', body)
    const index = rows.value.findIndex((r) => r.id === saved.id)
    if (index >= 0) rows.value[index] = saved
    else rows.value.push(saved)
    rows.value.sort((a, b) => a.order - b.order || b.id - a.id)
    open.value = false
    toast.show(editingId.value ? 'Bannière modifiée.' : 'Bannière ajoutée.')
  } catch (e) {
    formError.value = (e as Error).message
  } finally {
    busy.value = false
  }
}

async function toggle(b: Banner) {
  const body = new FormData()
  body.append('kind', 'banner')
  body.append('id', String(b.id))
  body.append('is_active', b.is_active ? 'false' : 'true')
  try {
    Object.assign(b, await postForm<Banner>('/api/admin/media-save', body))
  } catch (e) {
    toast.show((e as Error).message, 'error')
  }
}

async function remove(b: Banner) {
  if (!(await confirmAction({
    title: 'Supprimer la bannière ?',
    message: `« ${b.title} » disparaîtra de la page d’accueil.`,
    confirmLabel: 'Supprimer',
    danger: true,
  }))) return
  try {
    await api(`admin/banners/${b.id}`, { method: 'DELETE' })
    rows.value = rows.value.filter((r) => r.id !== b.id)
    toast.show('Bannière supprimée.')
  } catch (e) {
    toast.show((e as Error).message, 'error')
  }
}

function period(b: Banner) {
  if (!b.starts_at && !b.ends_at) return 'Toujours'
  const from = b.starts_at ? dateTime(b.starts_at, false) : '…'
  const to = b.ends_at ? dateTime(b.ends_at, false) : '…'
  return `${from} → ${to}`
}
</script>

<template>
  <div>
    <div class="adm-toolbar">
      <p class="muted grow">Grandes images défilantes en haut de l'accueil (site et application). Un clic ouvre la série liée.</p>
      <button v-if="canManage" type="button" class="btn btn-primary btn-sm" @click="edit()"><AppIcon name="plus" :size="16" /> Nouvelle bannière</button>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />
    <div v-else-if="rows.length" class="grid">
      <article v-for="b in rows" :key="b.id" class="adm-card banner" :class="{ off: !b.visible_now }">
        <div class="img">
          <img v-if="b.image" :src="b.image" :alt="b.title" loading="lazy">
          <span class="state adm-tag" :class="b.visible_now ? 'good' : ''">{{ b.visible_now ? 'En ligne' : (b.is_active ? 'Programmée / terminée' : 'Masquée') }}</span>
        </div>
        <div class="body">
          <b>{{ b.title }}</b>
          <small v-if="b.subtitle" class="adm-sub">{{ b.subtitle }}</small>
          <small class="adm-sub"><AppIcon name="film" :size="13" /> {{ b.series ? b.series.title : 'Aucune série liée' }}</small>
          <small class="adm-sub"><AppIcon name="history" :size="13" /> {{ period(b) }} · ordre {{ b.order }}</small>
        </div>
        <div v-if="canManage" class="foot">
          <button type="button" role="switch" class="adm-switch" :aria-checked="b.is_active" :aria-label="b.is_active ? 'Masquer' : 'Activer'" @click="toggle(b)" />
          <span class="grow" />
          <button type="button" class="btn btn-ghost btn-sm" @click="edit(b)"><AppIcon name="edit" :size="15" /> Modifier</button>
          <button type="button" class="icon-btn danger" aria-label="Supprimer" @click="remove(b)"><AppIcon name="trash" :size="16" /></button>
        </div>
      </article>
    </div>
    <p v-else-if="!loading" class="adm-card adm-empty">Aucune bannière : l'accueil affiche la série mise en avant.</p>

    <AppModal :open="open" :title="editingId ? 'Modifier la bannière' : 'Nouvelle bannière'" @close="open = false">
      <form class="form" @submit.prevent="save">
        <label class="pick" :class="{ has: preview }">
          <img v-if="preview" :src="preview" alt="">
          <span v-else><AppIcon name="image" :size="26" /> Choisir l'image (paysage, ex. 1600 × 600)</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" @change="pick">
        </label>
        <div class="adm-field"><label for="bn-title">Titre *</label><input id="bn-title" v-model="form.title" class="adm-input" maxlength="120"></div>
        <div class="adm-field"><label for="bn-sub">Sous-titre</label><input id="bn-sub" v-model="form.subtitle" class="adm-input" maxlength="200"></div>
        <div class="adm-field">
          <label for="bn-series">Série liée</label>
          <select id="bn-series" v-model="form.series" class="adm-input adm-select">
            <option value="">Aucune</option>
            <option v-for="s in seriesList" :key="s.id" :value="s.id">{{ s.title }}</option>
          </select>
        </div>
        <div class="two">
          <div class="adm-field"><label for="bn-start">Début (facultatif)</label><input id="bn-start" v-model="form.starts_at" class="adm-input" type="datetime-local"></div>
          <div class="adm-field"><label for="bn-end">Fin (facultatif)</label><input id="bn-end" v-model="form.ends_at" class="adm-input" type="datetime-local"></div>
        </div>
        <div class="two">
          <div class="adm-field"><label for="bn-order">Ordre</label><input id="bn-order" v-model.number="form.order" v-numeric="{ max: 3 }" class="adm-input" type="text"></div>
          <label class="check"><input v-model="form.is_active" type="checkbox"> Active</label>
        </div>
        <p v-if="formError" class="adm-error" role="alert">{{ formError }}</p>
        <div class="actions">
          <button type="button" class="btn btn-ghost" @click="open = false">Annuler</button>
          <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy ? 'Envoi…' : 'Enregistrer' }}</button>
        </div>
      </form>
    </AppModal>
  </div>
</template>

<style scoped>
.grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); }
.banner { padding: 0; overflow: hidden; display: flex; flex-direction: column; }
.banner.off .img img { filter: grayscale(.7); opacity: .7; }
.img { position: relative; aspect-ratio: 16 / 6; background: var(--surface-2); }
.img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.state { position: absolute; top: 10px; left: 10px; background: rgba(255, 255, 255, .94); box-shadow: 0 2px 8px rgba(0, 0, 0, .2); }
.body { padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; }
.body .adm-sub { display: inline-flex; align-items: center; gap: 5px; }
.foot { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-top: 1px solid var(--border); margin-top: auto; }
.grow { flex: 1; }
.danger { color: #c62828; }
.form { display: flex; flex-direction: column; gap: 12px; }
.pick { position: relative; display: grid; place-items: center; aspect-ratio: 16 / 6; border: 2px dashed var(--border); border-radius: 12px; cursor: pointer; overflow: hidden; color: var(--muted); font-weight: 650; text-align: center; padding: 8px; }
.pick.has { border-style: solid; padding: 0; }
.pick span { display: inline-flex; align-items: center; gap: 8px; }
.pick img { width: 100%; height: 100%; object-fit: cover; }
.pick input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: end; }
@media (max-width: 480px) { .two { grid-template-columns: 1fr; } }
.check { display: inline-flex; align-items: center; gap: 8px; font-weight: 650; min-height: 44px; }
.actions { display: flex; justify-content: flex-end; gap: 10px; }
</style>
