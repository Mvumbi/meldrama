/**
 * Directive v-numeric : champ réservé aux chiffres.
 * - Ouvre le clavier numérique sur téléphone (inputmode).
 * - Retire tout caractère non autorisé pendant la saisie et le collage.
 * - Limite le nombre de chiffres ([max]).
 *
 * Exemples :
 *   v-numeric="{ max: 3 }"               → entier, 3 chiffres au plus (clavier numérique)
 *   v-numeric="{ max: 8, decimal: true }" → nombre à virgule (la virgule devient un point)
 *   v-numeric="{ max: 15, plus: true }"   → téléphone international (+ autorisé en tête)
 *   v-numeric="{ max: 60, list: true }"   → liste de nombres séparés par des virgules (préfixes)
 *
 * Le serveur revalide toujours les valeurs : cette directive sert le confort et limite les erreurs.
 */
interface NumericOptions { max?: number; decimal?: boolean; plus?: boolean; list?: boolean }
type NumericInput = HTMLInputElement & { __numeric?: NumericOptions; __numericBusy?: boolean }

function inputModeFor(o: NumericOptions) {
  if (o.decimal) return 'decimal'
  if (o.plus) return 'tel'
  return 'numeric'
}

export function sanitizeNumeric(raw: string, o: NumericOptions = {}): string {
  const max = o.max ?? 15
  if (o.list) {
    return raw.replace(/[^\d,\s]/g, '').replace(/\s{2,}/g, ' ').replace(/,{2,}/g, ',').slice(0, max)
  }
  if (o.decimal) {
    let value = raw.replace(',', '.').replace(/[^\d.]/g, '')
    const dot = value.indexOf('.')
    if (dot !== -1) value = value.slice(0, dot + 1) + value.slice(dot + 1).replace(/\./g, '')
    const [int = '', dec] = value.split('.')
    const intPart = int.slice(0, max)
    return dec === undefined ? intPart : `${intPart}.${dec.slice(0, 4)}`
  }
  const plus = Boolean(o.plus) && raw.trimStart().startsWith('+')
  const digits = raw.replace(/\D/g, '').slice(0, max)
  return plus ? `+${digits}` : digits
}

function findInput(el: HTMLElement): NumericInput | null {
  if (el instanceof HTMLInputElement) return el as NumericInput
  return el.querySelector('input') as NumericInput | null
}

function apply(input: NumericInput, o: NumericOptions) {
  input.__numeric = o
  input.setAttribute('inputmode', inputModeFor(o))
  if (input.type === 'number') input.type = 'text' // « number » accepte « e », « - » et ignore maxlength
  input.setAttribute('autocomplete', input.getAttribute('autocomplete') || 'off')
  // Marge pour le « + » et les séparateurs ; la limite réelle porte sur les chiffres.
  input.maxLength = (o.max ?? 15) + (o.decimal ? 5 : 0) + (o.plus ? 1 : 0)
}

function onInput(event: Event) {
  const input = event.target as NumericInput
  if (input.__numericBusy || !input.__numeric) return
  const clean = sanitizeNumeric(input.value, input.__numeric)
  if (clean === input.value) return
  input.value = clean
  // Nouvel événement pour que v-model reçoive la valeur nettoyée.
  input.__numericBusy = true
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.__numericBusy = false
}

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.directive<HTMLElement, NumericOptions | undefined>('numeric', {
    mounted(el, binding) {
      const input = findInput(el)
      if (!input) return
      apply(input, binding.value || {})
      input.addEventListener('input', onInput)
    },
    updated(el, binding) {
      const input = findInput(el)
      if (input) apply(input, binding.value || {})
    },
    beforeUnmount(el) {
      findInput(el)?.removeEventListener('input', onInput)
    },
    getSSRProps(binding) {
      const o = binding.value || {}
      return { inputmode: inputModeFor(o) }
    },
  })
})
