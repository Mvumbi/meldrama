/**
 * Obfuscation du code de MelDrama envoyé au navigateur (build de production uniquement).
 *
 * - Seul NOTRE code est transformé (pages, composants, composables) : les bibliothèques (Vue, hls.js…)
 *   sont déjà publiques et restent rapides.
 * - Réglages prudents : noms renommés, textes cachés dans un tableau encodé, code compacté, sans
 *   « auto-défense » ni boucles anti-débogage (elles cassent le site ou le ralentissent).
 * - Désactivable sans toucher au code : NUXT_OBFUSCATE=false.
 *
 * La vraie sécurité reste côté serveur (droits vérifiés par Django) : l'obfuscation rend seulement la
 * lecture et la copie du code du site beaucoup plus difficiles.
 */
import JavaScriptObfuscator from 'javascript-obfuscator'
import type { Plugin } from 'vite'

const OPTIONS = {
  compact: true,
  simplify: true,
  identifierNamesGenerator: 'hexadecimal',
  renameGlobals: false,
  stringArray: true,
  stringArrayEncoding: ['base64'],
  stringArrayThreshold: 0.6,
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayIndexShift: true,
  splitStrings: false,
  numbersToExpressions: false,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  selfDefending: false,
  debugProtection: false,
  disableConsoleOutput: true,
  transformObjectKeys: false,
  unicodeEscapeSequence: false,
  sourceMap: false,
  target: 'browser',
  // Repères remplacés par Vite après coup (noms des fichiers de chaque page, imports) : ne pas les cacher.
  reservedStrings: ['!~\\{[^}]*\\}~', '\\.(m?js|css)$', '^/?_nuxt/', '^\\./', '^\\.\\./'],
} as const

const isOwnCode = (id: string) => !id.includes('node_modules') && !id.startsWith('\0') && /[/\\]app[/\\]/.test(id)

export function obfuscatePlugin(): Plugin {
  return {
    name: 'meldrama-obfuscate',
    apply: 'build',
    enforce: 'post',
    renderChunk(code, chunk) {
      // Uniquement les morceaux qui contiennent du code de l'application (jamais le code serveur).
      if (!chunk.moduleIds.some(isOwnCode)) return null
      const result = JavaScriptObfuscator.obfuscate(code, OPTIONS as never)
      return { code: result.getObfuscatedCode(), map: null }
    },
  }
}
