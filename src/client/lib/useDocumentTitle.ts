import { useEffect } from 'react'

const BASE_TITLE = 'BarberHub'

/** Atualiza o título da aba/documento para cada tela. */
export function useDocumentTitle(title: string | null | undefined): void {
  useEffect(() => {
    document.title = title ? `${title} — ${BASE_TITLE}` : BASE_TITLE
    return () => {
      document.title = BASE_TITLE
    }
  }, [title])
}
