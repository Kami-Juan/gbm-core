// PROTOTYPE (#26), throwaway: never merge into main.
//
// Question: what structure should the app shell, the Projects list and the Project detail
// have? Three variants, switched with `?variant=A|B|C` or the floating bar. `?persona=`
// and `?scenario=` compare Roles and force states.
import type { SessionUser } from '@shared/contracts/auth.contract'
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'

import { createFakeApi, type ProtoApi, type ScenarioId, SCENARIOS } from './fake-api'
import { type PersonaId, PERSONAS } from './fake-data'
import { type ToneId, TONES, type VariantId, VARIANTS } from './format'
import { PrototypeBar, type Selection } from './prototype-bar'
import {
  ForbiddenContext,
  INITIAL_LIST,
  type ListState,
  ProtoContext,
  type Route,
  visibleModules
} from './store'
import { VariantA } from './variant-a'
import { VariantB } from './variant-b'
import { VariantC } from './variant-c'

const COMPONENTS: Record<VariantId, () => React.JSX.Element> = {
  A: VariantA,
  B: VariantB,
  C: VariantC
}

function readSelection(): Selection {
  const params = new URLSearchParams(window.location.search)
  const read = <T extends string>(name: string, known: object, fallback: T): T => {
    const value = params.get(name)

    return value !== null && Object.hasOwn(known, value) ? (value as T) : fallback
  }

  return {
    variant: read<VariantId>('variant', VARIANTS, 'A'),
    persona: read<PersonaId>('persona', PERSONAS, 'admin'),
    scenario: read<ScenarioId>('scenario', SCENARIOS, 'normal'),
    tone: read<ToneId>('tone', TONES, 'light')
  }
}

export function PrototypeApp() {
  const [selection, setSelection] = useState(readSelection)
  const { variant, persona, scenario, tone } = selection

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.look = variant === 'A' ? 'a' : ''
    root.classList.toggle('dark', variant !== 'A' || tone === 'dark')
  }, [variant, tone])

  useEffect(() => {
    window.history.replaceState(null, '', `?${new URLSearchParams(selection)}`)
  }, [selection])

  return (
    <>
      {/* A new persona or scenario is a fresh start; a new variant keeps the list state. */}
      <Session
        key={`${persona}:${scenario}`}
        persona={persona}
        scenario={scenario}
        variant={variant}
      />
      <PrototypeBar
        onChange={(changes) => setSelection((current) => ({ ...current, ...changes }))}
        selection={selection}
      />
    </>
  )
}

function Session({ persona, scenario, variant }: Omit<Selection, 'tone'>) {
  const api = useMemo<ProtoApi>(() => createFakeApi(persona, scenario), [persona, scenario])
  const [session, setSession] = useState<SessionUser | null>(null)
  const [route, setRoute] = useState<Route>({ module: 'projects', projectId: null })
  const [list, setListState] = useState<ListState>(() => ({
    ...INITIAL_LIST,
    // "No results" only means something with a search or filter in place.
    search: scenario === 'no-results' ? 'zigurat' : ''
  }))
  const [notice, setNotice] = useState<{ message: string; id: number } | null>(null)

  const notify = useCallback((message: string) => {
    setNotice((current) => ({ message, id: (current?.id ?? 0) + 1 }))
  }, [])

  const reload = useCallback(async () => {
    const result = await api.auth.getSession()

    if (result.ok && result.data) {
      setSession(result.data)
    }
  }, [api])

  const onForbidden = useCallback(() => {
    notify('Ya no tienes permiso. Actualizamos lo que puedes ver.')
    void reload()
  }, [notify, reload])

  useEffect(() => {
    let current = true

    void api.auth.getSession().then((result) => {
      if (current && result.ok) {
        setSession(result.data)
      }
    })

    return () => {
      current = false
    }
  }, [api])

  useEffect(() => {
    if (!notice) {
      return
    }

    const timer = setTimeout(() => setNotice(null), 4000)

    return () => clearTimeout(timer)
  }, [notice])

  if (!session) {
    return null
  }

  const modules = visibleModules(session)
  const Variant = COMPONENTS[variant]

  return (
    <ForbiddenContext value={onForbidden}>
      <ProtoContext
        value={{
          api,
          session,
          // Without `projects:read`, the first readable module.
          route: modules.includes(route.module)
            ? route
            : { module: modules[0] ?? 'projects', projectId: null },
          navigate: (changes) => setRoute((current) => ({ ...current, ...changes })),
          list,
          setList: (changes) => setListState((current) => ({ ...current, page: 1, ...changes })),
          notify
        }}
      >
        <Variant />
      </ProtoContext>
      <div aria-live="polite" className="fixed top-[4.5rem] right-3 z-[90]" role="status">
        {notice && (
          <p className="max-w-xs rounded-md border bg-popover px-4 py-3 text-sm">
            {notice.message}
          </p>
        )}
      </div>
    </ForbiddenContext>
  )
}
