import type { MonthlyReport } from '../types'

/** Baixa um CSV simples (separado por ponto e vírgula, compatível com Excel pt-BR). */
export function downloadMonthlyReportCsv(report: MonthlyReport): void {
  const totalBrl = (report.totalRevenueCents / 100).toFixed(2).replace('.', ',')
  const csv = `\uFEFFmes;total_de_cortes;valor_total_brl\r\n${report.month};${report.totalHaircuts};${totalBrl}\r\n`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `relatorio-${report.month}.csv`
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
