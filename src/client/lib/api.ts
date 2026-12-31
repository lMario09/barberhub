import { clearToken, getToken } from './auth-storage'

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

export const SESSION_EXPIRED_STORAGE_KEY = 'barberhub:session-expired'

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

type ApiOptions = Omit<RequestInit, 'body'> & {
  body?: unknown
  /** Envia o token salvo, quando existir. Padrão: true. */
  auth?: boolean
}

/**
 * Cliente HTTP único da aplicação. Não existe fallback para dados locais/mock:
 * se a API falhar, o erro é propagado para a interface.
 */
export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { body, auth = true, headers: customHeaders, ...init } = options
  const headers = new Headers(customHeaders)

  if (auth) {
    const token = getToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }

  let payload: BodyInit | undefined
  if (body instanceof FormData) {
    // O navegador define o Content-Type (multipart/form-data com boundary).
    payload = body
  } else if (body !== undefined) {
    headers.set('Content-Type', 'application/json')
    payload = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: 'omit',
      ...init,
      headers,
      body: payload,
    })
  } catch {
    throw new ApiError(
      'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
      0,
    )
  }

  if (response.status === 204) return undefined as T

  let data: unknown = null
  const text = await response.text()
  if (text) {
    try {
      data = JSON.parse(text) as unknown
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    const errorPayload = (
      typeof data === 'object' && data !== null ? data : {}
    ) as { error?: string; code?: string }

    const shouldEndSession =
      auth && (response.status === 401 || errorPayload.code === 'ACCOUNT_DISABLED')

    if (shouldEndSession && getToken()) {
      clearToken()
      try {
        window.sessionStorage.setItem(SESSION_EXPIRED_STORAGE_KEY, '1')
      } catch {
        // sessionStorage pode estar indisponível; o redirecionamento continua funcionando.
      }
      window.dispatchEvent(new Event('auth:unauthorized'))
    }

    throw new ApiError(
      typeof errorPayload.error === 'string'
        ? errorPayload.error
        : 'Não foi possível concluir a operação. Tente novamente.',
      response.status,
      errorPayload.code,
    )
  }

  return data as T
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return 'Ocorreu um erro inesperado. Tente novamente.'
}
