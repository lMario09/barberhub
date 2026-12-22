import type { ScheduleItem } from '../types'

export interface WeekDay {
  value: number
  label: string
  shortLabel: string
}

/** 0 = domingo ... 6 = sábado. Exibição segue de segunda a domingo. */
export const WEEK_DAYS: readonly WeekDay[] = [
  { value: 1, label: 'Segunda-feira', shortLabel: 'Segunda' },
  { value: 2, label: 'Terça-feira', shortLabel: 'Terça' },
  { value: 3, label: 'Quarta-feira', shortLabel: 'Quarta' },
  { value: 4, label: 'Quinta-feira', shortLabel: 'Quinta' },
  { value: 5, label: 'Sexta-feira', shortLabel: 'Sexta' },
  { value: 6, label: 'Sábado', shortLabel: 'Sábado' },
  { value: 0, label: 'Domingo', shortLabel: 'Domingo' },
]

export function findSchedule(
  schedules: ScheduleItem[],
  dayOfWeek: number,
): ScheduleItem | undefined {
  return schedules.find((schedule) => schedule.dayOfWeek === dayOfWeek)
}
