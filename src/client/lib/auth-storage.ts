const TOKEN_STORAGE_KEY = 'barbearia.auth.token'

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
  } catch {
    // Sem armazenamento disponível: a sessão vale apenas enquanto a aba estiver aberta.
  }
}

export function clearToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // Ignora ambientes sem localStorage.
  }
}
