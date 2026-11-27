export interface Toast { id: number; message: string; tone: 'info' | 'success' | 'error' }

export function useToast() {
  const toasts = useState<Toast[]>('md-toasts', () => [])
  function show(message: string, tone: Toast['tone'] = 'info') {
    const id = Date.now() + Math.random()
    toasts.value = [...toasts.value.slice(-2), { id, message, tone }]
    setTimeout(() => { toasts.value = toasts.value.filter((t) => t.id !== id) }, 4200)
  }
  return { toasts, show }
}
