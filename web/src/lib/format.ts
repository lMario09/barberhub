const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

export const MAX_PRICE_CENTS = 99_999_999

export function formatPrice(cents: number): string {
  return currencyFormatter.format(cents / 100)
}

/** Formata centavos para um campo de texto editável, ex.: 3550 -> "35,50". */
export function formatPriceInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}

/**
 * Converte texto em reais para centavos. Aceita "35", "35,5", "35,50",
 * "35.50", "1.234,56" e "1.234". Retorna null quando inválido.
 */
export function parsePriceToCents(value: string): number | null {
  let normalized = value
    .replace(/R\$/gi, '')
    .replace(/\s/g, '')
    .trim()

  if (!normalized) return null

  if (normalized.includes(',')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '')
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null

  const [reaisPart = '0', centsPart = ''] = normalized.split('.')
  const reais = Number(reaisPart)
  const cents = Number(centsPart.padEnd(2, '0'))

  if (!Number.isSafeInteger(reais) || !Number.isSafeInteger(cents)) return null

  const total = reais * 100 + cents
  if (total > MAX_PRICE_CENTS) return null
  return total
}

export function formatDate(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return '—'
  return dateFormatter.format(date)
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/** Gera slug no mesmo formato aceito pela API (espelho para pré-visualização). */
export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')
}
