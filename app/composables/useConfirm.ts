/**
 * Confirmation avant une action sensible (suppression, tarifs, comptes, paiement…).
 *
 *   if (!(await confirmAction({ title: 'Supprimer ?', message: '…', danger: true }))) return
 *
 * Options :
 * - requireText : l'utilisateur doit recopier ce texte exact (actions irréversibles) ;
 * - option : case à cocher facultative (ex. « Prévenir les abonnés ») — sa valeur est renvoyée par ask().
 */
export interface ConfirmOptions {
  title: string
  message?: string
  details?: string[]
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  requireText?: string
  option?: { label: string; hint?: string; value?: boolean }
}

interface ConfirmRequest extends ConfirmOptions { id: number; resolve: (value: { option: boolean } | null) => void }

export function useConfirm() {
  const current = useState<ConfirmRequest | null>('md-confirm', () => null)

  /** Renvoie null si l'utilisateur annule, sinon { option } (valeur de la case à cocher). */
  function ask(options: ConfirmOptions): Promise<{ option: boolean } | null> {
    if (!import.meta.client) return Promise.resolve(null)
    current.value?.resolve(null) // une seule demande à la fois
    return new Promise((resolve) => {
      current.value = { ...options, id: Date.now(), resolve }
    })
  }

  async function confirmAction(options: ConfirmOptions): Promise<boolean> {
    return (await ask(options)) !== null
  }

  function settle(value: { option: boolean } | null) {
    const request = current.value
    current.value = null
    request?.resolve(value)
  }

  return { current, ask, confirmAction, settle }
}
