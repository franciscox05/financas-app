import { t } from '../i18n'
import { monthName, today } from '../lib/dates'
import Field from './ui/Field'
import { inputClass } from './ui/styles'

const YEARS_BACK = 5

// Mês (1 a 12) e ano, lado a lado, para as ferramentas que trabalham um mês de cada vez.
export default function MonthYearFields({ month, year, onMonth, onYear, disabled }) {
  const thisYear = Number(today().slice(0, 4))
  const years = Array.from({ length: YEARS_BACK + 1 }, (_, i) => thisYear - i)
  if (!years.includes(year)) years.push(year)
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field id="tool-month" label={t('rc.month')}>
        <select id="tool-month" value={month} disabled={disabled} onChange={(e) => onMonth(Number(e.target.value))} className={inputClass}>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i} value={i + 1}>
              {monthName(i + 1)}
            </option>
          ))}
        </select>
      </Field>
      <Field id="tool-year" label={t('rc.year')}>
        <select id="tool-year" value={year} disabled={disabled} onChange={(e) => onYear(Number(e.target.value))} className={inputClass}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </Field>
    </div>
  )
}
