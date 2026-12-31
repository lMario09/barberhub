import { Link } from 'react-router-dom'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('Página não encontrada')

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col items-center px-4 py-20 text-center sm:px-6 sm:py-28">
      <p className="eyebrow">Erro 404</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        Página não encontrada
      </h1>
      <p className="mt-3 max-w-md text-base leading-relaxed text-subtle">
        O endereço acessado não existe ou foi movido.
      </p>
      <Link to="/" className="btn btn-primary mt-7">
        Voltar ao início
      </Link>
    </div>
  )
}
