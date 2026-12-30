export const BUSINESS_TIMEZONE = 'America/Sao_Paulo'

const businessDateTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const monthFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

function getBusinessParts(now: Date) {
  const parts = businessDateTimeFormatter.formatToParts(now)
  const map: Record<string, string> = {}
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value
  }
  return {
    year: map.year ?? '2000',
    month: map.month ?? '01',
    day: map.day ?? '01',
    hour: map.hour ?? '00',
    minute: map.minute ?? '00',
  }
}

/** Data de hoje (YYYY-MM-DD) no fuso da barbearia. */
export function todayInBusinessTimezone(now = new Date()): string {
  const { year, month, day } = getBusinessParts(now)
  return `${year}-${month}-${day}`
}

/** Valor inicial para inputs datetime-local (YYYY-MM-DDTHH:MM) no fuso da barbearia. */
export function nowInBusinessTimezoneInput(now = new Date()): string {
  const { year, month, day, hour, minute } = getBusinessParts(now)
  return `${year}-${month}-${day}T${hour}:${minute}`
}

/** Formata uma data local (YYYY-MM-DD) para DD/MM/AAAA. */
export function formatDateBR(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return date
  return `${match[3]}/${match[2]}/${match[1]}`
}

/** Formata YYYY-MM como "dezembro de 2026". */
export function formatMonthLabel(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return month
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1, 12))
  return monthFormatter.format(date)
}
