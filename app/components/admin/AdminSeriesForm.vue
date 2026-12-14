<script setup lang="ts">
/**
 * Formulaire de série (création et modification) : titre, résumé, catégories, affiches, publication.
 * Les images sont réduites et converties en WebP dans le navigateur avant l'envoi :
 * envoi rapide même sur une petite connexion, et jamais plus de quelques centaines de Ko.
 */
interface Category { id: number; name: string; is_active: boolean }
export interface SeriesFormValue {
  id: number; title: string; synopsis: string; is_published: boolean
  cover_vertical: string | null; cover_horizontal: string | null; categories: Array<{ id: number; name: string }>
}

const props = defineProps<{ series?: SeriesFormValue | null }>()
const emit = defineEmits<{ saved: [series: SeriesFormValue & Record<string, unknown>]; cancel: [] }>()
const api = useApi()

const editing = computed(() => Boolean(props.series?.id))
const categories = ref<Category[]>([])
const form = reactive({
  title: props.series?.title ?? '',
  synopsis: props.series?.synopsis ?? '',
  is_published: props.series?.is_published ?? false,
  categories: new Set<number>(props.series?.categories.map((c) => c.id) ?? []),
})
const covers = reactive<{ vertical: Blob | null; horizontal: Blob | null }>({ vertical: null, horizontal: null })
const previews = reactive({ vertical: props.series?.cover_vertical ?? '', horizontal: props.series?.cover_horizontal ?? '' })
const removeHorizontal = ref(false)
const busy = ref(false)
const preparing = ref('')
const errors = ref<Record<string, string>>({})
const message = ref('')

onMounted(async () => {
  try {
    categories.value = await api<Category[]>('admin/categories')
  } catch { /* le formulaire reste utilisable sans catégories */ }
})

// Une erreur disparaît dès que le champ concerné est corrigé.
watch(() => form.title, () => { if (errors.value.title) errors.value = { ...errors.value, title: '' } })
watch(() => form.synopsis, () => { if (errors.value.synopsis) errors.value = { ...errors.value, synopsis: '' } })

const urls: string[] = []
onBeforeUnmount(() => urls.forEach((u) => URL.revokeObjectURL(u)))

/** Redimensionne l'image (sans l'agrandir) et la convertit en WebP, ou JPEG si le navigateur ne sait pas faire de WebP. */
async function shrink(file: File, maxW: number, maxH: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxW / bitmap.width, maxH / bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const encode = (type: string) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, 0.85))
  const webp = await encode('image/webp')
  if (webp && webp.type === 'image/webp') return webp
  const jpeg = await encode('image/jpeg')
  if (!jpeg) throw new Error('Image illisible.')
  return jpeg
}

async function pick(kind: 'vertical' | 'horizontal', event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const key = kind === 'vertical' ? 'cover_vertical' : 'cover_horizontal'
  errors.value = { ...errors.value, [key]: '' }
  if (!file.type.startsWith('image/')) { errors.value[key] = 'Choisissez une image (JPEG, PNG ou WebP).'; return }
  preparing.value = kind
  try {
    const blob = kind === 'vertical' ? await shrink(file, 900, 1350) : await shrink(file, 1600, 900)
    covers[kind] = blob
    const url = URL.createObjectURL(blob)
    urls.push(url)
    previews[kind] = url
    if (kind === 'horizontal') removeHorizontal.value = false
  } catch {
    errors.value[key] = 'Impossible de lire cette image.'
  } finally {
    preparing.value = ''
  }
}

function clearHorizontal() {
  covers.horizontal = null
  previews.horizontal = ''
  removeHorizontal.value = true
}

function toggleCategory(id: number) {
  if (form.categories.has(id)) form.categories.delete(id)
  else form.categories.add(id)
}

async function submit() {
  errors.value = {}
  message.value = ''
  if (!form.title.trim()) { errors.value.title = 'Le titre est obligatoire.'; return }
  if (!editing.value && !covers.vertical) { errors.value.cover_vertical = 'L\'affiche verticale est obligatoire.'; return }

  const body = new FormData()
  if (props.series?.id) body.append('id', String(props.series.id))
  body.append('title', form.title.trim())
  body.append('synopsis', form.synopsis.trim())
  body.append('is_published', form.is_published ? 'true' : 'false')
  body.append('categories_sent', '1')
  for (const id of form.categories) body.append('categories', String(id))
  const ext = (b: Blob) => (b.type === 'image/webp' ? 'webp' : 'jpg')
  if (covers.vertical) body.append('cover_vertical', covers.vertical, `affiche.${ext(covers.vertical)}`)
  if (covers.horizontal) body.append('cover_horizontal', covers.horizontal, `banniere.${ext(covers.horizontal)}`)
  if (removeHorizontal.value && !covers.horizontal) body.append('remove_cover_horizontal', 'true')

  busy.value = true
  try {
    const saved = await $fetch<SeriesFormValue & Record<string, unknown>>('/api/admin/series-save', {
      method: 'POST', body, credentials: 'same-origin', timeout: 60_000,
    })
    emit('saved', saved)
  } catch (e) {
    const err = e as { status?: number; data?: { detail?: string; errors?: Record<string, string>; statusMessage?: string; message?: string } }
    errors.value = err.data?.errors || {}
    message.value = err.data?.detail || err.data?.statusMessage || err.data?.message
      || (err.status === 403 ? 'Accès refusé.' : err.status === 429 ? 'Trop de tentatives, patientez un peu.' : 'Enregistrement impossible. Réessayez.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="sf" novalidate @submit.prevent="submit">
    <div class="sf-grid">
      <div class="sf-main">
        <label class="adm-field">
          <span class="lbl">Titre *</span>
          <input v-model="form.title" class="adm-input" maxlength="150" required placeholder="Ex. Le secret du PDG">
          <span v-if="errors.title" class="adm-error">{{ errors.title }}</span>
        </label>
        <label class="adm-field">
          <span class="lbl">Résumé</span>
          <textarea v-model="form.synopsis" class="adm-input area" rows="5" maxlength="5000" placeholder="L'histoire en quelques lignes" />
          <span v-if="errors.synopsis" class="adm-error">{{ errors.synopsis }}</span>
        </label>
        <fieldset class="adm-field cats">
          <legend class="lbl">Catégories</legend>
          <div class="chips">
            <button
              v-for="c in categories" :key="c.id" type="button" class="chip-sm" :class="{ on: form.categories.has(c.id) }"
              :aria-pressed="form.categories.has(c.id)" @click="toggleCategory(c.id)"
            >
              <AppIcon v-if="form.categories.has(c.id)" name="check" :size="13" /> {{ c.name }}
            </button>
            <span v-if="!categories.length" class="muted small">Aucune catégorie : créez-en dans l'administration Django.</span>
          </div>
          <span v-if="errors.categories" class="adm-error">{{ errors.categories }}</span>
        </fieldset>
        <div class="publish">
          <button
            type="button" role="switch" class="adm-switch" :aria-checked="form.is_published"
            aria-label="Publier la série" @click="form.is_published = !form.is_published"
          />
          <span>
            <b>{{ form.is_published ? 'Publiée' : 'Brouillon' }}</b>
            <small class="adm-sub">Publiez quand les premiers épisodes sont prêts.</small>
          </span>
        </div>
      </div>

      <div class="sf-images">
        <div class="adm-field">
          <span class="lbl">Affiche verticale *</span>
          <label class="drop v" :class="{ has: previews.vertical }">
            <img v-if="previews.vertical" :src="previews.vertical" alt="Aperçu de l'affiche">
            <span v-else class="drop-hint"><AppIcon name="plus" :size="18" />Format 2:3<br>ex. 720 × 1080</span>
            <span v-if="preparing === 'vertical'" class="drop-busy">Préparation…</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" class="file" @change="pick('vertical', $event)">
          </label>
          <span v-if="errors.cover_vertical" class="adm-error">{{ errors.cover_vertical }}</span>
        </div>
        <div class="adm-field">
          <span class="lbl">Image horizontale</span>
          <label class="drop h" :class="{ has: previews.horizontal }">
            <img v-if="previews.horizontal" :src="previews.horizontal" alt="Aperçu de l'image horizontale">
            <span v-else class="drop-hint"><AppIcon name="plus" :size="18" />Format 16:9 · facultatif</span>
            <span v-if="preparing === 'horizontal'" class="drop-busy">Préparation…</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" class="file" @change="pick('horizontal', $event)">
          </label>
          <button v-if="previews.horizontal" type="button" class="link" @click="clearHorizontal">Retirer l'image</button>
          <span v-if="errors.cover_horizontal" class="adm-error">{{ errors.cover_horizontal }}</span>
        </div>
      </div>
    </div>

    <p v-if="message" class="adm-error msg" role="alert">{{ message }}</p>
    <div class="sf-actions">
      <button type="button" class="btn btn-ghost btn-sm" @click="emit('cancel')">Annuler</button>
      <button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !!preparing">
        {{ busy ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Créer la série' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.sf { display: flex; flex-direction: column; gap: 16px; }
.sf-grid { display: grid; gap: 18px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 760px) { .sf-grid { grid-template-columns: minmax(0, 1fr) 260px; } }
.sf-main, .sf-images { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.lbl { font-size: .85rem; font-weight: 650; color: var(--muted); }
.area { padding: 10px 12px; min-height: 110px; resize: vertical; line-height: 1.5; }
.cats { border: 0; padding: 0; margin: 0; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.chip-sm {
  display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 12px; border-radius: 999px;
  border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: .85rem; font-weight: 600; cursor: pointer;
}
.chip-sm.on { border-color: var(--primary); background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--primary); }
.publish { display: flex; align-items: center; gap: 10px; }
.drop {
  position: relative; display: grid; place-items: center; overflow: hidden; border-radius: 12px; cursor: pointer;
  border: 2px dashed var(--border); background: var(--surface-2); color: var(--muted); transition: border-color .2s;
}
.drop:hover { border-color: var(--primary); }
.drop.has { border-style: solid; }
.drop.v { aspect-ratio: 2 / 3; max-width: 200px; }
.drop.h { aspect-ratio: 16 / 9; }
.drop img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.drop-hint { display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; font-size: .8rem; line-height: 1.35; padding: 8px; }
.drop-busy { position: absolute; inset: auto 0 0; padding: 6px; background: rgba(0, 0, 0, .6); color: #fff; font-size: .78rem; text-align: center; }
.file { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.link { align-self: flex-start; background: none; border: 0; padding: 0; color: var(--primary); font: inherit; font-size: .82rem; font-weight: 600; cursor: pointer; }
.small { font-size: .82rem; }
.msg { margin: 0; }
.sf-actions { display: flex; justify-content: flex-end; gap: 8px; }
</style>
