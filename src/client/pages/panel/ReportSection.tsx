import { BarChart3, Download, RefreshCw, Scissors } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alert } from '../../components/Alert'
import { SectionLoader } from '../../components/Loading'
import { api, getErrorMessage } from '../../lib/api'
import { formatMonthLabel, todayInBusinessTimezone } from '../../lib/datetime'
import { formatPrice } from '../../lib/format'
import { downloadMonthlyReportCsv } from '../../lib/report'
import type { MonthlyReport } from '../../types'

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/

export function ReportSection() {
  const [month, setMonth] = useState(() => todayInBusinessTimezone().slice(0, 7))
  const [report, setReport] = useState<MonthlyReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const isValidMonth = MONTH_REGEX.test(month)

  useEffect(() => {
    if (!isValidMonth) return

    let cancelled = false

    api<{ report: MonthlyReport }>(
      `/api/barbershop/reports/monthly?month=${encodeURIComponent(month)}`,
    )
      .then((data) => {
        if (cancelled) return
        setReport(data.report)
        setError(null)
      })
      .catch((fetchError: unknown) => {
        if (cancelled) return
        setReport(null)
        setError(getErrorMessage(fetchError))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [month, isValidMonth, reloadKey])

  function handleMonthChange(nextMonth: string) {
    setMonth(nextMonth)
    setReport(null)
    setError(null)
    setLoading(MONTH_REGEX.test(nextMonth))
  }

  function retry() {
    setReport(null)
    setError(null)
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-ink">Relatório mensal</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-subtle">
          Consulte a quantidade de cortes e o valor total registrado em cada mês.
        </p>
      </div>

      <div className="card p-5 sm:p-6">
        <label htmlFor="report-month" className="label">
          Mês
        </label>
        <input
          id="report-month"
          name="month"
          type="month"
          className="input max-w-xs font-mono tabular-nums"
          value={month}
          onChange={(event) => handleMonthChange(event.target.value)}
        />
        <p className="mt-2 text-xs text-subtle">
          Os valores consideram os cortes registrados na data em que foram realizados.
        </p>
      </div>

      {!isValidMonth && (
        <div className="card px-5 py-8 text-center text-sm text-subtle">
          Selecione um mês para consultar o relatório.
        </div>
      )}

      {isValidMonth && loading && <SectionLoader label="Carregando relatório..." />}

      {isValidMonth && !loading && error && (
        <div className="card space-y-4 p-5 sm:p-6">
          <Alert variant="error">{error}</Alert>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            <RefreshCw size={15} aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}

      {isValidMonth && !loading && !error && report && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="card p-5 sm:p-6">
              <div className="flex items-center gap-2 text-subtle">
                <BarChart3 size={16} aria-hidden="true" />
                <p className="eyebrow">Cortes no mês</p>
              </div>
              <p className="mt-3 font-mono text-3xl font-semibold tracking-tight tabular-nums text-ink">
                {report.totalHaircuts}
              </p>
              <p className="mt-2 text-sm text-subtle">{formatMonthLabel(report.month)}</p>
            </div>

            <div className="card p-5 sm:p-6">
              <p className="eyebrow">Valor total</p>
              <p className="mt-3 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink sm:text-3xl">
                {formatPrice(report.totalRevenueCents)}
              </p>
              <p className="mt-2 text-sm text-subtle">{formatMonthLabel(report.month)}</p>
            </div>
          </div>

          {report.totalHaircuts === 0 && (
            <div className="card flex flex-col items-center gap-2 px-5 py-8 text-center sm:px-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-subtle">
                <Scissors size={18} aria-hidden="true" />
              </span>
              <p className="mt-2 text-sm font-medium text-ink">
                Nenhum corte registrado em {formatMonthLabel(report.month)}
              </p>
              <p className="max-w-md text-sm leading-relaxed text-subtle">
                Registre cortes na aba Cortes ou conclua agendamentos para acompanhar os
                resultados do mês.
              </p>
            </div>
          )}

          {report.totalHaircuts > 0 && (
            <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div>
                <p className="text-sm font-medium text-ink">Exportar relatório</p>
                <p className="mt-1 text-sm text-subtle">
                  Baixe um arquivo CSV simples com o total de cortes e o valor do mês.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary self-start sm:self-auto"
                onClick={() => downloadMonthlyReportCsv(report)}
              >
                <Download size={15} aria-hidden="true" />
                Exportar CSV
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
