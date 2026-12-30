// PROTOTYPE (#26): the floating bar that switches variant, persona, scenario and, in A, the
// content tone. It inverts against the page, so it is not read as part of the design.
import { ChevronLeft, ChevronRight, FlaskConical, Minus } from 'lucide-react'
import { useEffect, useState } from 'react'

import { cn } from '@/lib/utils'

import { type ScenarioId, SCENARIOS } from './fake-api'
import { type PersonaId, PERSONAS } from './fake-data'
import { type ToneId, TONES, type VariantId, VARIANTS } from './format'

export type Selection = {
  variant: VariantId
  persona: PersonaId
  scenario: ScenarioId
  tone: ToneId
}

const VARIANT_IDS = Object.keys(VARIANTS) as VariantId[]

// Arrow keys belong to these when they have the focus.
const OWNS_ARROWS =
  'input, textarea, select, [contenteditable], [role=listbox], [role=menu], [role=combobox], ul'

const buttonClass =
  'flex size-7 cursor-pointer items-center justify-center rounded-full hover:bg-slate-500/30'

const selectClass = 'h-7 cursor-pointer rounded-md border border-slate-500/50 bg-inherit px-1.5'

export function PrototypeBar({
  selection,
  onChange
}: {
  selection: Selection
  onChange: (changes: Partial<Selection>) => void
}) {
  const [open, setOpen] = useState(true)
  const { variant, persona, scenario, tone } = selection
  const onLightPage = variant === 'A' && tone === 'light'

  function step(offset: number) {
    const next = VARIANT_IDS.indexOf(variant) + offset + VARIANT_IDS.length
    onChange({ variant: VARIANT_IDS[next % VARIANT_IDS.length] as VariantId })
  }

  useEffect(() => {
    function cycle(event: KeyboardEvent) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
        return
      }

      if (event.defaultPrevented || (event.target as Element).closest(OWNS_ARROWS)) {
        return
      }

      step(event.key === 'ArrowRight' ? 1 : -1)
    }

    window.addEventListener('keydown', cycle)

    return () => window.removeEventListener('keydown', cycle)
  })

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
          <button
            aria-label="Variante anterior"
            className={buttonClass}
            onClick={() => step(-1)}
            type="button"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <span className="min-w-48 text-center font-semibold" role="status">
            {variant} · {VARIANTS[variant]}
          </span>
          <button
            aria-label="Variante siguiente"
            className={buttonClass}
            onClick={() => step(1)}
            type="button"
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
          <span aria-hidden="true" className="h-5 w-px bg-slate-300" />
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
          {variant === 'A' && (
            <select
              aria-label="Tono del contenido"
              className={selectClass}
              onChange={(event) => onChange({ tone: event.target.value as ToneId })}
              value={tone}
            >
              {Object.entries(TONES).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          )}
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
