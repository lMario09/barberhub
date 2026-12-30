export function whatsappUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  const fullNumber =
    digits.startsWith('55') && digits.length >= 12 && digits.length <= 13
      ? digits
      : `55${digits}`
  return `https://wa.me/${fullNumber}`
}

export function normalizeInstagramHandle(instagram: string): string {
  return instagram.trim().replace(/^@+/, '')
}

export function instagramUrl(instagram: string): string {
  const handle = normalizeInstagramHandle(instagram)
  if (!handle) return ''
  return `https://instagram.com/${encodeURIComponent(handle)}`
}
