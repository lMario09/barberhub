import { api } from './api'
import type { BarbershopProfile, CatalogItem } from '../types'

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export const ACCEPTED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
] as const

export const IMAGE_ACCEPT_ATTRIBUTE = '.png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml'

export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type as (typeof ACCEPTED_IMAGE_TYPES)[number])) {
    return 'Formato inválido. Envie uma imagem PNG, JPG, WEBP ou SVG.'
  }
  if (file.size === 0) {
    return 'O arquivo selecionado está vazio.'
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'A imagem deve ter no máximo 5 MB.'
  }
  return null
}

export interface UploadResponse {
  url: string
  path: string
  profile?: BarbershopProfile
  product?: CatalogItem
}

export async function uploadImage(
  endpoint: string,
  file: File,
  fields?: Record<string, string>,
): Promise<UploadResponse> {
  const formData = new FormData()
  formData.append('file', file)
  if (fields) {
    for (const [key, value] of Object.entries(fields)) {
      formData.append(key, value)
    }
  }
  return api<UploadResponse>(endpoint, { method: 'POST', body: formData })
}
