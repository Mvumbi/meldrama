/**
 * Plan du site pour les moteurs de recherche (https://meldrama.com/sitemap.xml).
 * Liste les pages publiques, toutes les catégories et toutes les séries (avec leur affiche).
 * Généré à partir de l'API Django, gardé en mémoire 1 heure.
 */
import type { Category, Page, SeriesSummary } from '~~/app/utils/types'

const TTL_MS = 60 * 60 * 1000
let cached: { xml: string; expires: number } | null = null

function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'Cache-Control', 'public, max-age=3600, s-maxage=3600')
  if (cached && cached.expires > Date.now()) return cached.xml

  const site = useRuntimeConfig(event).public.siteUrl.replace(/\/+$/, '')
  const urls: string[] = []
  const add = (path: string, priority: string, changefreq: string, image?: { loc: string; title: string } | null) => {
    const img = image
      ? `<image:image><image:loc>${esc(image.loc)}</image:loc><image:title>${esc(image.title)}</image:title></image:image>`
      : ''
    urls.push(`<url><loc>${esc(site + path)}</loc><changefreq>${changefreq}</changefreq><priority>${priority}</priority>${img}</url>`)
  }

  // Pages publiques fixes
  add('/', '1.0', 'daily')
  add('/explorer', '0.8', 'daily')
  add('/premium', '0.6', 'monthly')
  add('/application', '0.6', 'monthly')
  add('/confidentialite', '0.3', 'yearly')
  add('/conditions', '0.3', 'yearly')

  try {
    // Catégories
    const cats = await callDjango<Category[] | Page<Category>>(event, '/api/catalog/categories/', { auth: false })
    const categories = cats.status === 200 ? (Array.isArray(cats.data) ? cats.data : cats.data.results) : []
    for (const c of categories) add(`/categorie/${encodeURIComponent(c.slug)}`, '0.7', 'weekly')

    // Séries (toutes les pages de résultats, 100 par page, 50 pages maximum)
    for (let page = 1; page <= 50; page++) {
      const res = await callDjango<Page<SeriesSummary>>(event, '/api/catalog/series/', {
        auth: false,
        query: { page: String(page), page_size: '100' },
      })
      if (res.status !== 200) break
      for (const s of res.data.results) {
        const cover = s.cover_vertical || s.cover_horizontal
        add(`/serie/${encodeURIComponent(s.slug)}`, '0.9', 'weekly', cover ? { loc: cover, title: s.title } : null)
      }
      if (!res.data.next) break
    }
  } catch {
    // API indisponible : on renvoie au moins les pages fixes.
  }

  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
    + urls.join('\n')
    + '\n</urlset>\n'
  cached = { xml, expires: Date.now() + TTL_MS }
  return xml
})
