import { Download, RotateCcw, Share } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useMoneyText, usePrivacy } from '../../context/privacyContext'
import { t, useT } from '../../i18n'
import { dayMonth, monthName, monthWord, weekdayName, weekdayShort } from '../../lib/dates'
import { downloadFile } from '../../lib/download'
import { count, currencySymbol, eur, eurSigned, eurWhole } from '../../lib/format'
import Mascot from '../Mascot'
import Engraving from './Engraving'
import {
  FIELD_MAX,
  drawCoins,
  drawDays,
  drawExtremes,
  drawField,
  drawFriends,
  drawMonths,
  drawRhythm,
  drawSeal,
  drawVersus,
  drawWeek,
  drawYear,
} from './engrave'
import { INKS } from './inks'
import { noteFile } from './note'

// Cada história recebe o ano (lib/yearWrap.js) e a sua tinta, e mostra uma só ideia: uma frase, um desenho
// e, se fizer falta, os números por baixo.

const NAME_MAX = 28
const clip = (name) => {
  const letters = [...name]
  return letters.length > NAME_MAX ? `${letters.slice(0, NAME_MAX - 1).join('').trimEnd()}…` : name
}
// "20 a 28 de setembro", ou "28 de agosto a 3 de setembro".
const dayRange = (from, to) => {
  const start = from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : dayMonth(from)
  return t('yr.days.range', { from: start, to: dayMonth(to) })
}
const monthLetters = () => Array.from({ length: 12 }, (_, i) => monthName(i + 1)[0])

const Title = ({ children }) => <h1 className="yr-title display">{children}</h1>
const Big = ({ children }) => <span className="yr-engraved">{children}</span>
const Lead = ({ children }) => <p className="yr-lead">{children}</p>

function Plot({ draw, label, adds, className = '', children }) {
  return (
    <div className={`yr-plot ${className}`}>
      <Engraving draw={draw} label={label} adds={adds} />
      {children}
    </div>
  )
}

// `mark` liga a linha ao desenho: 'full' o que lá está cheio, 'ring' o que é só contorno.
function Facts({ rows }) {
  return (
    <dl className="yr-facts">
      {rows.filter(Boolean).map(({ mark, label, value }) => (
        <div key={label}>
          {mark && <i className={`yr-mark yr-mark-${mark}`} aria-hidden="true" />}
          <dt>{label}</dt>
          <dd className="amount">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Intro({ wrap, ink }) {
  const t = useT()
  const draw = useMemo(() => drawYear(wrap.months.map((m) => m.amount), INKS[ink]), [wrap, ink])
  const n = count(wrap.records)
  return (
    <>
      <Plot draw={draw} adds className="yr-medal yr-bleed">
        <Mascot motion="cheer" />
      </Plot>
      <Title>
        {t('yr.intro.title')} <Big>{wrap.year}</Big>
      </Title>
      <Lead>{wrap.name ? t('yr.intro.records', { name: clip(wrap.name), n }) : t('yr.intro.recordsPlain', { n })}</Lead>
      {wrap.until && <p className="yr-small">{t('yr.intro.open', { date: dayMonth(wrap.until) })}</p>}
      <p className="yr-small">{t('yr.intro.hint')}</p>
    </>
  )
}

export function Days({ wrap, ink }) {
  const t = useT()
  const money = useMoneyText()
  const { days, year } = wrap
  const draw = useMemo(() => drawDays(days, monthLetters(), INKS[ink]), [days, ink])
  return (
    <>
      <Title>
        <Big>{days.quiet}</Big> {t('yr.days.title', { days: days.count })}
      </Title>
      <Plot draw={draw} label={t('yr.days.chart', { year })} />
      <Facts
        rows={[
          days.top && { mark: 'full', label: t('yr.days.top', { date: dayMonth(days.top.date) }), value: money(days.top.spent) },
          days.pause && {
            mark: 'ring',
            label: t('yr.days.pause', { dates: dayRange(days.pause.from, days.pause.to) }),
            value: t('yr.days.n', { n: days.pause.days }),
          },
        ]}
      />
    </>
  )
}

export function InOut({ wrap, ink }) {
  const t = useT()
  const money = useMoneyText()
  const { income, expense, savings, net, kept } = wrap.totals
  const over = kept < 0
  const spent = ((income - kept) / income) * 10
  const draw = useMemo(() => drawCoins(spent, currencySymbol(), INKS[ink]), [spent, ink])
  // É uma proporção, não um montante: fica à vista também com os valores tapados.
  const value = eur(over ? spent : 10 - spent)
  return (
    <>
      <Title>{t(over ? 'yr.money.over' : 'yr.money.kept', { ten: eurWhole(10), value })}</Title>
      <Plot draw={draw} />
      <Facts
        rows={[
          { label: t('list.incomes'), value: money(income) },
          { label: t('list.expenses'), value: money(expense) },
          { label: t(net < 0 ? 'yr.money.short' : 'r.saved'), value: money(Math.abs(net)) },
        ]}
      />
      {savings > 0 && <p className="yr-small">{t('bal.savings', { value: money(savings) })}</p>}
    </>
  )
}

// Baralha sempre da mesma maneira no mesmo ano, para a ordem não denunciar a resposta nem mudar ao voltar.
const shuffled = (list, year) => {
  const key = ({ name }) => [...name].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) % 9973, year)
  return [...list].sort((a, b) => key(a) - key(b))
}

const CLOSE = 0.1
export function Guess({ wrap, picked, onPick }) {
  const t = useT()
  const money = useMoneyText()
  const [top, second] = wrap.ranking
  const options = useMemo(() => shuffled(wrap.ranking.slice(0, 4), wrap.year), [wrap])
  const gap = top.amount - second.amount
  const right = picked === top.name
  return (
    <>
      <Title>{picked === null ? t('yr.guess.ask') : t(right ? 'yr.guess.right' : 'yr.guess.wrong', { name: clip(top.name) })}</Title>
      {picked !== null && (
        <Lead>
          {gap < top.amount * CLOSE
            ? t('yr.guess.close', { value: money(gap), second: clip(second.name) })
            : t('yr.guess.share', { pct: Math.round(top.share * 100) })}
        </Lead>
      )}
      <ul className="yr-options">
        {options.map(({ name, amount }) => (
          <li key={name}>
            <button
              type="button"
              disabled={picked !== null}
              onClick={() => onPick(name)}
              className={picked === null ? '' : name === top.name ? 'yr-top-option' : name === picked ? 'yr-picked' : ''}
            >
              {picked !== null && <i style={{ width: `${(amount / top.amount) * 100}%` }} aria-hidden="true" />}
              <span>{name}</span>
              {picked !== null && <b className="amount">{money(amount)}</b>}
            </button>
          </li>
        ))}
      </ul>
      <Mascot key={String(picked)} size={132} motion={picked === null ? 'idle' : right ? 'cheer' : 'none'} className="yr-friend" />
    </>
  )
}

// Contagem em riscos, de cinco em cinco.
function Tally({ n }) {
  const groups = Math.ceil(n / 5)
  const strokes = Array.from({ length: n }, (_, i) => {
    const x = Math.floor(i / 5) * 30
    return i % 5 === 4 ? `M${x - 2} 19L${x + 22} 5` : `M${x + 2 + (i % 5) * 5.4} 2V22`
  })
  return (
    <svg viewBox={`-2 0 ${groups * 30} 24`} preserveAspectRatio="xMinYMid meet" className="yr-tally" aria-hidden="true">
      <path d={strokes.join('')} />
    </svg>
  )
}

export function Repeats({ wrap }) {
  const t = useT()
  const money = useMoneyText()
  return (
    <>
      <Title>{t('yr.repeats.title', { name: clip(wrap.repeats[0].name) })}</Title>
      <ol className="yr-repeats">
        {wrap.repeats.map(({ name, count: n, total }) => (
          <li key={name}>
            <p>
              <span>{name}</span>
              <b className="amount">{t('yr.repeats.times', { n })}</b>
            </p>
            <p>
              <Tally n={n} />
              <small className="amount">{money(total)}</small>
            </p>
          </li>
        ))}
      </ol>
    </>
  )
}

export function Unit({ wrap, ink }) {
  const t = useT()
  const money = useMoneyText()
  const { name, units, perDay, price } = wrap.unit
  const draw = useMemo(() => drawField(units, perDay ?? 0, INKS[ink]), [units, perDay, ink])
  return (
    <>
      <Title>
        <Big>{count(units)}</Big> {t('yr.unit.title', { name: clip(name) })}
      </Title>
      <Plot draw={draw} />
      {perDay >= 1 && <Lead>{t('yr.unit.perDay', { n: perDay, price: money(price) })}</Lead>}
      {perDay >= 1 && units <= FIELD_MAX && <p className="yr-small">{t('yr.unit.dots')}</p>}
    </>
  )
}

export function Months({ wrap, ink }) {
  const t = useT()
  const money = useMoneyText()
  const { top, light } = wrap.peaks
  const draw = useMemo(() => drawMonths(wrap.months, monthLetters(), top.month, INKS[ink]), [wrap, top, ink])
  const value = money(top.amount)
  return (
    <>
      <Title>{t('yr.months.title', { month: monthName(top.month) })}</Title>
      <Lead>
        {top.reason ? t('yr.months.reason', { value, name: clip(top.reason.name), amount: money(top.reason.amount) }) : t('yr.months.plain', { value })}
      </Lead>
      <Plot draw={draw} label={t('yr.months.chart')} />
      {light && <Lead>{t('yr.months.light', { month: monthWord(light.month), value: money(light.amount) })}</Lead>}
    </>
  )
}

export function Rhythm({ wrap, ink }) {
  const t = useT()
  const { half, months } = wrap.rhythm
  const halfLabel = t('yr.rhythm.half')
  const draw = useMemo(() => drawRhythm(wrap.rhythm, halfLabel, INKS[ink]), [wrap, halfLabel, ink])
  return (
    <>
      <Title>{t('yr.rhythm.title', { day: half })}</Title>
      <Plot draw={draw} label={t('yr.rhythm.chart')} />
      <Lead>{t('yr.rhythm.body', { n: months })}</Lead>
    </>
  )
}

export function Week({ wrap, ink }) {
  const t = useT()
  const money = useMoneyText()
  const { averages, top, low } = wrap.week
  const draw = useMemo(
    () => drawWeek(averages, averages.map((d) => weekdayShort(d.weekday)), top.weekday, INKS[ink]),
    [averages, top, ink],
  )
  const row = ({ weekday, average }) => ({ label: t('yr.week.average', { day: t(`yr.on.${weekday}`) }), value: money(average) })
  return (
    <>
      <Title>{t('yr.week.title', { day: t(`yr.on.${top.weekday}`) })}</Title>
      <Plot draw={draw} adds label={t('yr.week.chart')} className="yr-bleed" />
      <Facts rows={[row(top), row(low)]} />
    </>
  )
}

export function Extremes({ wrap, ink }) {
  const t = useT()
  const money = useMoneyText()
  const { biggest, smallest, times } = wrap.extremes
  const draw = useMemo(() => drawExtremes(biggest.amount / smallest.amount, currencySymbol(), INKS[ink]), [biggest, smallest, ink])
  const row = (mark, { name, amount, date }) => ({ mark, label: t('yr.extremes.item', { name: clip(name), date: dayMonth(date) }), value: money(amount) })
  return (
    <>
      <Title>{t('yr.extremes.title', { n: count(times) })}</Title>
      <Plot draw={draw} />
      <Facts rows={[row('ring', biggest), row('full', smallest)]} />
    </>
  )
}

export function Friends({ wrap, ink }) {
  const t = useT()
  const money = useMoneyText()
  const { people, advanced, advancedTo, back, paidForMe } = wrap.friends
  const draw = useMemo(() => drawFriends(people, INKS[ink]), [people, ink])
  const left = advanced - back
  const [most] = people
  const names = people.map((p) => p.name).filter(Boolean).join(', ')
  return (
    <>
      <Title>
        {advanced === 0
          ? t('yr.friends.titleReceived', { value: money(paidForMe) })
          : advancedTo.length === 1
            ? t('yr.friends.titleOne', { value: money(advanced), name: clip(advancedTo[0] ?? '?') })
            : t('yr.friends.title', { value: money(advanced), n: advancedTo.length })}
      </Title>
      {advanced > 0 && <Lead>{left < 0.005 ? t('yr.friends.back') : t('yr.friends.left', { value: money(left) })}</Lead>}
      <Plot draw={draw} label={names} className="yr-medal yr-hub">
        <Mascot motion="none" />
      </Plot>
      {people.length > 1 && most.count > 1 && <Lead>{t('yr.friends.most', { name: clip(most.name ?? '?'), n: most.count })}</Lead>}
      {advanced > 0 && paidForMe > 0 && <Facts rows={[{ label: t('yr.friends.received'), value: money(paidForMe) }]} />}
    </>
  )
}

export function Versus({ wrap, ink }) {
  const t = useT()
  const { hidden } = usePrivacy()
  const money = useMoneyText()
  const { versus, year } = wrap
  const { before, after, pct, from, to, until, months, together, up, down } = versus
  const amounts = [money(before), money(after)]
  const [older, newer] = amounts
  const draw = useMemo(() => drawVersus(versus, [year - 1, year].map(String), [older, newer], INKS[ink]), [versus, year, older, newer, ink])
  const signed = (value) => (hidden ? money(value) : eurSigned(value))
  const last = { year: year - 1 }
  return (
    <>
      <Title>
        {pct === 0 ? (
          t('yr.versus.same', last)
        ) : (
          <>
            <Big>{Math.abs(pct)}%</Big> {t(pct > 0 ? 'yr.versus.more' : 'yr.versus.less', last)}
          </>
        )}
      </Title>
      {(months < 12 || until) && (
        <Lead>{together ? t('yr.versus.range', { from: monthWord(from), to: until ? dayMonth(until) : monthWord(to) }) : t('yr.versus.some', { n: months })}</Lead>
      )}
      <Plot draw={draw} label={t('yr.versus.chart', { before: older, after: newer, last: year - 1, year })} />
      <Facts
        rows={[
          up && { label: t('yr.versus.up', { name: clip(up.name) }), value: signed(up.diff) },
          down && { label: t('yr.versus.down', { name: clip(down.name) }), value: signed(down.diff) },
        ]}
      />
    </>
  )
}

// As frases do guaxinim, com os números de quem o tem. `part`: 'why' (a quem vê) ou 'note' (a que se partilha).
function useKindText({ kind, vars }) {
  const t = useT()
  return (part) => t(`yr.kind.${kind}.${part}`, { ...vars, name: clip(vars.name ?? ''), small: eurWhole(5) })
}

export function Raccoon({ wrap, ink }) {
  const t = useT()
  const text = useKindText(wrap.raccoon)
  const { kind } = wrap.raccoon
  const draw = useMemo(() => drawSeal(kind, INKS[ink]), [kind, ink])
  return (
    <>
      <Lead>{t('yr.raccoon.lead')}</Lead>
      <Title>{t(`yr.kind.${kind}`)}</Title>
      <Lead>{text('why')}</Lead>
      <Plot draw={draw} adds className="yr-medal yr-bleed">
        <Mascot motion="idle" />
      </Plot>
    </>
  )
}

export function Note({ wrap, onAgain }) {
  const t = useT()
  const text = useKindText(wrap.raccoon)
  const { year, records, ranking, peaks, week, days, raccoon } = wrap
  const [image, setImage] = useState(null) // { url, file } | { failed }

  const reason = text('note')
  const note = useMemo(() => {
    const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1)
    return {
      year: String(year),
      serial: t('yr.note.serial', { n: records, year }),
      months: wrap.months.map((m) => m.amount),
      letters: monthLetters(),
      title: t(`yr.kind.${raccoon.kind}`),
      reason,
      facts: [
        ranking.length > 1 && [t('yr.note.category'), ranking[0].name],
        peaks && [t('yr.note.month'), monthName(peaks.top.month)],
        week && [t('yr.note.weekday'), capital(weekdayName(week.top.weekday))],
        raccoon.kind !== 'quiet' && days.quiet > 0 && [t('yr.note.quiet'), String(days.quiet)],
      ]
        .filter(Boolean)
        .slice(0, 3),
    }
  }, [t, wrap, reason, year, records, ranking, peaks, week, days, raccoon])

  // Feita logo ao abrir: o iPhone só deixa partilhar um ficheiro que já exista quando se toca no botão.
  useEffect(() => {
    let url = null
    let gone = false
    noteFile(note, `stingy-${year}.png`)
      .then((file) => {
        if (gone) return
        url = URL.createObjectURL(file)
        setImage({ url, file })
      })
      .catch(() => !gone && setImage({ failed: true }))
    return () => {
      gone = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [note, year])

  const file = image?.file
  // Enquanto a imagem não está feita, o botão já diz o que o aparelho deve deixar fazer.
  const canShare = file ? Boolean(navigator.canShare?.({ files: [file] })) : Boolean(navigator.canShare)
  async function send() {
    if (!canShare) return downloadFile(file.name, file, file.type)
    try {
      await navigator.share({ files: [file] })
    } catch (err) {
      // Fechar a folha de partilha não é um erro.
      if (err.name !== 'AbortError') downloadFile(file.name, file, file.type)
    }
  }

  const alt = [t('yr.note.title', { year }), note.title, reason, ...note.facts.map((fact) => fact.join(': '))].join('. ')
  const Icon = canShare ? Share : Download
  return (
    <>
      <h1 className="yr-title display yr-note-title">{t('yr.note.title', { year })}</h1>
      <div className="yr-note">
        {image?.failed ? <Lead>{t('yr.note.failed')}</Lead> : image && <img src={image.url} alt={alt} width="1080" height="1920" />}
      </div>
      <p className="yr-small">{t('yr.note.body')}</p>
      <div className="yr-actions">
        <button type="button" onClick={send} disabled={!file} className="yr-main">
          <Icon size={18} aria-hidden="true" /> {t(canShare ? 'yr.note.share' : 'yr.note.save')}
        </button>
        <button type="button" onClick={onAgain}>
          <RotateCcw size={18} aria-hidden="true" /> {t('yr.note.again')}
        </button>
      </div>
    </>
  )
}
