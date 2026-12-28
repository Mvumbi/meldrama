/**
 * Données structurées (JSON-LD) à placer dans une balise <script type="application/ld+json">.
 *
 * JSON.stringify seul ne suffit pas : un titre ou un résumé contenant « </script> » fermerait la balise
 * et injecterait du HTML dans la page. Les caractères <, >, & et les séparateurs de ligne Unicode sont
 * donc écrits sous forme d'échappements JSON (\u003c…) : le contenu reste identique pour Google.
 */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
