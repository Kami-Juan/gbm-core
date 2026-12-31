// PROTOTYPE (#26, #27): the floating bar that switches persona and scenario and ends the
// session on demand. It inverts against the page, so it is not read as part of the design.
import { FlaskConical, Minus, TimerOff } from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/lib/utils'

import { type ScenarioId, SCENARIOS } from './fake-api'
import { type PersonaId, PERSONAS } from './fake-data'
import type { ThemeId } from './format'

const buttonClass =
  'flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 hover:bg-slate-500/30 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'

const selectClass = 'h-7 cursor-pointer rounded-md border border-slate-500/50 bg-inherit px-1.5'

export function PrototypeBar({
  persona,
  scenario,
  theme,
  signedIn,
  onChange,
  onEndSession
}: {
  persona: PersonaId
  scenario: ScenarioId
  theme: ThemeId
  signedIn: boolean
  onChange: (changes: { persona?: PersonaId; scenario?: ScenarioId }) => void
  onEndSession: () => void
}) {
  const [open, setOpen] = useState(true)
  // Signed out, the page behind the bar is the dark frame in both themes.
  const onLightPage = theme === 'light' && signedIn

  return (
    // Radix switches pointer events off on the body while a menu is open.
    <div
      className={cn(
        'pointer-events-auto fixed bottom-3 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 rounded-full border px-2 py-1.5 text-xs whitespace-nowrap shadow-2xl',
        onLightPage
          ? 'border-slate-700 bg-slate-900 text-white'
          : 'border-slate-300 bg-white text-slate-900'
      )}
    >
      {!open ? (
        <button
          aria-label="Mostrar barra del prototipo"
          className={buttonClass}
          onClick={() => setOpen(true)}
          type="button"
        >
          <FlaskConical aria-hidden="true" className="size-4" />
        </button>
      ) : (
        <>
          <select
            aria-label="Persona"
            className={selectClass}
            onChange={(event) => onChange({ persona: event.target.value as PersonaId })}
            value={persona}
          >
            {Object.entries(PERSONAS).map(([id, { label }]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Escenario"
            className={selectClass}
            onChange={(event) => onChange({ scenario: event.target.value as ScenarioId })}
            value={scenario}
          >
            {Object.entries(SCENARIOS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <span aria-hidden="true" className="h-5 w-px bg-slate-500/40" />
          <button
            className={buttonClass}
            disabled={!signedIn}
            onClick={onEndSession}
            title="La sesión termina en el servidor; la pantalla lo descubre al preguntar."
            type="button"
          >
            <TimerOff aria-hidden="true" className="size-4" />
            Terminar sesión
          </button>
          <button
            aria-label="Ocultar barra del prototipo"
            className={buttonClass}
            onClick={() => setOpen(false)}
            type="button"
          >
            <Minus aria-hidden="true" className="size-4" />
          </button>
        </>
      )}
    </div>
  )
}
