import { X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import Mascot from '../components/Mascot'
import StoryPlayer from '../components/year/StoryPlayer'
import * as Stories from '../components/year/stories'
import '../components/year/year.css'
import { useT } from '../i18n'
import { today } from '../lib/dates'
import { errorText } from '../lib/errorText'
import { readSaved, writeSaved } from '../lib/savedState'
import { loadYear } from '../lib/yearData'
import { markYearSeen } from '../lib/yearInvite'
import { yearStories } from '../lib/yearWrap'

const STORIES = {
  intro: { ink: 'navy', seconds: 8, Story: Stories.Intro },
  days: { ink: 'grey', seconds: 11, Story: Stories.Days },
  money: { ink: 'green', seconds: 10, Story: Stories.InOut },
  guess: { ink: 'blue', seconds: 9, Story: Stories.Guess },
  repeats: { ink: 'red', seconds: 10, Story: Stories.Repeats },
  unit: { ink: 'orange', seconds: 9, Story: Stories.Unit },
  months: { ink: 'ochre', seconds: 10, Story: Stories.Months },
  rhythm: { ink: 'blue', seconds: 9, Story: Stories.Rhythm },
  week: { ink: 'purple', seconds: 9, Story: Stories.Week },
  extremes: { ink: 'red', seconds: 9, Story: Stories.Extremes },
  friends: { ink: 'green', seconds: 9, Story: Stories.Friends },
  versus: { ink: 'grey', seconds: 11, Story: Stories.Versus },
  raccoon: { ink: 'purple', seconds: 9, Story: Stories.Raccoon },
  note: { ink: 'navy', seconds: null, Story: Stories.Note },
}

// Ecrã sem histórias: a carregar, sem registos que cheguem ou sem ligação.
function Plain({ motion, title, text, action, onAction, onClose }) {
  const t = useT()
  return (
    <div className="yr yr-plain" role={motion === 'load' ? 'status' : undefined}>
      <button type="button" onClick={onClose} aria-label={t('common.close')} className="yr-close pressable">
        <X size={22} aria-hidden="true" />
      </button>
      <Mascot size={150} motion={motion} />
      {title && <h1 className="display">{title}</h1>}
      <p>{text}</p>
      {action && (
        <button type="button" onClick={onAction} className="yr-main">
          {action}
        </button>
      )}
    </div>
  )
}

function YearStory({ year }) {
  const t = useT()
  const navigate = useNavigate()
  const { key } = useLocation()
  const [wrap, setWrap] = useState(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState(null) // a resposta à pergunta; '' se avançou sem responder
  const [round, setRound] = useState(0)
  const title = t('yr.title', { year })

  const load = useCallback(() => {
    const saved = `year.${year}`
    loadYear(year)
      .then((data) => {
        setWrap(data)
        writeSaved(saved, data)
      })
      // Sem ligação, fica o que se viu da última vez.
      .catch((err) => (readSaved(saved) ? setWrap(readSaved(saved)) : setError(errorText(err))))
  }, [year])
  useEffect(load, [load])

  useEffect(() => {
    markYearSeen(year)
    document.title = `${title} · Stingy`
  }, [year, title])

  const close = useCallback(() => {
    if (key === 'default') navigate('/', { replace: true })
    else navigate(-1)
  }, [key, navigate])

  function retry() {
    setError('')
    load()
  }

  const again = useCallback(() => {
    setPicked(null)
    setRound((n) => n + 1)
  }, [])

  const stories = useMemo(() => {
    if (!wrap) return []
    return yearStories(wrap).map((id) => {
      const { ink, seconds, Story } = STORIES[id]
      if (id !== 'guess') return { id, ink, seconds, content: <Story wrap={wrap} ink={ink} onAgain={again} /> }
      const waiting = picked === null
      return {
        id,
        ink,
        seconds: waiting ? null : seconds,
        onNext: waiting ? () => setPicked('') : null,
        content: <Story wrap={wrap} picked={picked} onPick={setPicked} />,
      }
    })
  }, [wrap, picked, again])

  if (error) return <Plain motion="oops" text={error} action={t('common.retry')} onAction={retry} onClose={close} />
  if (!wrap) return <Plain motion="load" text={t('yr.loading', { year })} onClose={close} />
  if (stories.length === 0) {
    return <Plain motion="idle" title={t('yr.few.title', { year })} text={t('yr.few.body')} action={t('common.back')} onAction={close} onClose={close} />
  }
  return <StoryPlayer key={round} title={title} stories={stories} onClose={close} />
}

export default function YearStoryPage() {
  const { year } = useParams()
  const current = Number(today().slice(0, 4))
  const valid = /^20\d\d$/.test(year) && Number(year) <= current
  if (!valid) return <Navigate to={`/ano/${current}`} replace />
  return <YearStory key={year} year={Number(year)} />
}
