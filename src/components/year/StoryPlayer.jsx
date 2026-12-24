import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../../i18n'
import PrivacyToggle from '../PrivacyToggle'
import Engraving from './Engraving'
import { INKS } from './inks'
import { drawWaves } from './rosette'

const SWIPE = 48
const HOLD_MS = 350

// Pinta a barra de estado do telemóvel com a cor da história; ao sair volta ao que estava.
function useBarColor(color) {
  const before = useRef(null)
  useEffect(() => {
    const metas = [...document.querySelectorAll('meta[name="theme-color"]')]
    before.current ??= metas.map((meta) => meta.content)
    for (const meta of metas) meta.content = color
  }, [color])
  useEffect(
    () => () => {
      document.querySelectorAll('meta[name="theme-color"]').forEach((meta, i) => {
        meta.content = before.current?.[i] ?? meta.content
      })
    },
    [],
  )
}

// Leitor de histórias em ecrã inteiro. Cada história é `{ id, ink, seconds, content, onNext }`: sem
// `seconds` espera por quem a vê, e `onNext` troca o avançar por outra coisa (mostrar a resposta).
// Tocar à direita avança e à esquerda recua, arrastar também, para baixo fecha, e manter premido para o
// tempo. O tempo é a própria animação da barra de cima: parar a barra é parar a história.
export default function StoryPlayer({ title, stories, onClose }) {
  const t = useT()
  // `under`: a cor da história de onde se vem, que fica por baixo enquanto a nova se imprime.
  const [{ index, back, under }, setPlace] = useState({ index: 0, back: false, under: null })
  const [paused, setPaused] = useState(false)
  const [held, setHeld] = useState(false)
  const [scrolls, setScrolls] = useState(false)
  const touch = useRef(null)
  const body = useRef(null)
  const story = stories[index]
  const { ink, line, pale } = INKS[story.ink]
  const last = stories.length - 1
  const paper = useMemo(() => (ctx, w, h) => drawWaves(ctx, w, h, { color: line, seed: index }), [line, index])
  useBarColor(ink)

  const go = useCallback((to) => setPlace((now) => ({ index: to, back: to < now.index, under: INKS[stories[now.index].ink].ink })), [stories])
  const next = useCallback(() => {
    if (story.onNext) story.onNext()
    else if (index < last) go(index + 1)
  }, [story, index, last, go])
  const previous = useCallback(() => index > 0 && go(index - 1), [go, index])

  useEffect(() => {
    const onKey = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'ArrowRight') next()
      else if (event.key === 'ArrowLeft') previous()
      else if (event.key === 'Escape') onClose()
      else if (event.key === ' ' && !event.target.closest?.('button, a')) setPaused((now) => !now)
      else return
      event.preventDefault()
    }
    const onHide = () => document.hidden && setPaused(true)
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [next, previous, onClose])

  // Num ecrã baixo ou com letra grande a história pode não caber: aí arrastar na vertical desliza-a, em
  // vez de fechar.
  useLayoutEffect(() => {
    const el = body.current
    const check = () => setScrolls(el.scrollHeight > el.clientHeight + 2)
    check()
    const observer = new ResizeObserver(check)
    observer.observe(el)
    return () => observer.disconnect()
  }, [index])

  function onPointerDown(event) {
    touch.current = null
    if (!event.isPrimary || event.target.closest('button, a')) return
    touch.current = { x: event.clientX, y: event.clientY, at: event.timeStamp, done: false }
    setHeld(true)
  }

  function onPointerUp(event) {
    setHeld(false)
    const from = touch.current
    if (!from || !event.isPrimary) return
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y]
    from.done = event.timeStamp - from.at > HOLD_MS || Math.hypot(dx, dy) > SWIPE / 3
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? next : previous)()
    else if (!scrolls && dy > SWIPE * 1.5) onClose()
  }

  function onClick(event) {
    if (event.target.closest('button, a') || touch.current?.done) return
    const { left, width } = event.currentTarget.getBoundingClientRect()
    if (event.clientX - left < width / 3) previous()
    else next()
  }

  const stopped = paused || held
  const Toggle = paused ? Play : Pause

  return (
    <div className="yr" style={{ '--ink': ink, '--line': line, '--pale': pale }}>
      <div className="yr-stage" style={{ background: under ?? ink }}>
        <header className="yr-top">
          <div className="yr-steps" aria-hidden="true">
            {stories.map(({ id }, i) => (
              <span key={id} className={i < index ? 'yr-done' : ''}>
                {i === index && story.seconds && (
                  <i
                    style={{ animationDuration: `${story.seconds}s`, animationPlayState: stopped ? 'paused' : 'running' }}
                    onAnimationEnd={next}
                  />
                )}
              </span>
            ))}
          </div>
          <div className="yr-bar">
            <p className="display">{title}</p>
            <button
              type="button"
              onClick={() => setPaused(!paused)}
              aria-label={t(paused ? 'yr.player.play' : 'yr.player.pause')}
              className="yr-pause pressable"
            >
              <Toggle size={20} aria-hidden="true" />
            </button>
            <PrivacyToggle />
            <button type="button" onClick={onClose} aria-label={t('common.close')} className="pressable">
              <X size={22} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div
          className={`yr-touch ${scrolls ? 'yr-scrolls' : ''}`}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setHeld(false)}
          onClick={onClick}
          aria-live="polite"
        >
          <div key={story.id} className={`yr-story ${back ? 'yr-back' : ''}`}>
            <Engraving draw={paper} still className="yr-paper" />
            <div ref={body} className="yr-body">
              <p className="sr-only">{t('yr.player.step', { n: index + 1, total: stories.length })}</p>
              {story.content}
            </div>
          </div>
        </div>
      </div>

      {/* No telemóvel toca-se nos lados do ecrã; com rato, teclado ou leitor de ecrã há botões. */}
      <button type="button" className="yr-side yr-previous" onClick={previous} disabled={index === 0} aria-label={t('yr.player.previous')}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <button type="button" className="yr-side yr-next" onClick={next} disabled={index === last} aria-label={t('yr.player.next')}>
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  )
}
