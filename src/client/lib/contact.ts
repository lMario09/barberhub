const INSTAGRAM_HANDLE_REGEX = /^[A-Za-z0-9._]{1,30}$/

export function whatsappUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 15) return ''
  const fullNumber =
    digits.startsWith('55') && digits.length >= 12 && digits.length <= 13
      ? digits
      : `55${digits}`
  return `https://wa.me/${fullNumber}`
}

export function normalizeInstagramHandle(instagram: string): string {
  const raw = instagram.trim()
  const withoutUrl = raw
    .replace(/^https:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^(www\.)?instagram\.com\//i, '')
  const handle = withoutUrl
    .split(/[?#]/)[0]!
    .replace(/\/+$/, '')
    .replace(/^@+/, '')
    .trim()
  return INSTAGRAM_HANDLE_REGEX.test(handle) ? handle : ''
}

export function instagramUrl(instagram: string): string {
  const handle = normalizeInstagramHandle(instagram)
  if (!handle) return ''
  return `https://instagram.com/${encodeURIComponent(handle)}`
}
