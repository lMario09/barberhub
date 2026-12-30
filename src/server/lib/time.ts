/**
 * Fuso horário usado para interpretar horários de atendimento, agendamentos e
 * registros de cortes. Datas/horas trafegam na API como data local (YYYY-MM-DD)
 * + hora local (HH:MM) e são convertidas para TIMESTAMPTZ no banco.
 */
export const BUSINESS_TIMEZONE = 'America/Sao_Paulo';

/** Duração de cada horário de atendimento e passo entre horários disponíveis. */
export const SLOT_INTERVAL_MINUTES = 30;

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const LOCAL_DATETIME_REGEX = /^(\d{4}-\d{2}-\d{2})[T ]([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

export function isValidDateString(value: string): boolean {
  const match = DATE_REGEX.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1) return false;

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

export function isValidMonthString(value: string): boolean {
  return MONTH_REGEX.test(value);
}

/** Converte "HH:MM" em minutos desde a meia-noite. */
export function timeToMinutes(time: string): number {
  const [hours = '0', minutes = '0'] = time.split(':');
  return Number(hours) * 60 + Number(minutes);
}

export function minutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Gera os horários de início disponíveis entre o início e o fim do expediente. */
export function generateSlots(startTime: string, endTime: string): string[] {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  const slots: string[] = [];

  for (let current = start; current + SLOT_INTERVAL_MINUTES <= end; current += SLOT_INTERVAL_MINUTES) {
    slots.push(minutesToTime(current));
  }

  return slots;
}

/**
 * Aceita "YYYY-MM-DDTHH:MM" (ou com segundos) e devolve data, hora e o valor
 * pronto para `timestamp` do PostgreSQL (sem fuso; interpretado como horário local).
 */
export function parseLocalDateTime(
  value: string,
): { date: string; time: string; timestamp: string } | null {
  const match = LOCAL_DATETIME_REGEX.exec(value.trim());
  if (!match) return null;

  const date = match[1]!;
  const time = `${match[2]}:${match[3]}`;
  if (!isValidDateString(date)) return null;

  return { date, time, timestamp: `${date} ${time}:00` };
}
