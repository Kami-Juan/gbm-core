// PROTOTYPE (#26, #27), throwaway: never merge into main.
//
// Question (#27): how do sign-in, the forced password change, an ended session and the
// account menu look and behave? `?persona=` and `?scenario=` force states; `?theme=` forces
// the theme, which the account menu otherwise sets and the browser remembers.
import type { SessionUser } from '@shared/contracts/auth.contract'
import type { Err } from '@shared/contracts/common.contract'
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'

import { createFakeApi, type ProtoApi, type ScenarioId, SCENARIOS } from './fake-api'
import { type PersonaId, PERSONAS } from './fake-data'
import { type ThemeId, THEMES } from './format'
import { PrototypeBar } from './prototype-bar'
import { ForcedPasswordScreen, SignInScreen } from './session-screens'
import {
  INITIAL_LIST,
  INITIAL_ROUTE,
  type ListState,
  ProtoContext,
  type Route,
  SessionErrorContext,
  visibleModules
} from './store'
import { VariantA } from './variant-a'

const THEME_KEY = 'gbm-theme'

type Selection = {
  persona: PersonaId
  scenario: ScenarioId
  theme: ThemeId
}

function readStoredTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_KEY)
  } catch {
    return null
  }
}

function readSelection(): Selection {
  const params = new URLSearchParams(window.location.search)
  const read = <T extends string>(name: string, known: object, fallback: T): T => {
    const value = params.get(name)

    return value !== null && Object.hasOwn(known, value) ? (value as T) : fallback
  }
  const stored = readStoredTheme()

  return {
    persona: read<PersonaId>('persona', PERSONAS, 'admin'),
    scenario: read<ScenarioId>('scenario', SCENARIOS, 'normal'),
    // The URL forces it; otherwise the choice made on this computer; otherwise light.
    theme: read<ThemeId>(
      'theme',
      THEMES,
      stored !== null && Object.hasOwn(THEMES, stored) ? (stored as ThemeId) : 'light'
    )
  }
}

type Controls = { signedIn: boolean; endSession: () => void }

export function PrototypeApp() {
  const [selection, setSelection] = useState(readSelection)
  const [controls, setControls] = useState<Controls>({ signedIn: false, endSession: () => {} })
  const { persona, scenario, theme } = selection

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.look = 'a'
    root.classList.toggle('dark', theme === 'dark')
  }, [theme])

  useEffect(() => {
    window.history.replaceState(null, '', `?${new URLSearchParams(selection)}`)

    try {
      window.localStorage.setItem(THEME_KEY, theme)
    } catch {
      // The theme is just not remembered.
    }
  }, [selection, theme])

  return (
    <>
      {/* A new persona or scenario is a fresh start; the theme is the computer's, not the session's. */}
      <Session
        key={`${persona}:${scenario}`}
        onControls={setControls}
        persona={persona}
        scenario={scenario}
        setTheme={(next) => setSelection((current) => ({ ...current, theme: next }))}
        theme={theme}
      />
      <PrototypeBar
        onChange={(changes) => setSelection((current) => ({ ...current, ...changes }))}
        onEndSession={controls.endSession}
        persona={persona}
        scenario={scenario}
        signedIn={controls.signedIn}
        theme={theme}
      />
    </>
  )
}

type Auth =
  | { status: 'loading' }
  // `ended`: the session died while the User was using the app. `returningUserId` says whose.
  | { status: 'signed-out'; ended: boolean; returningUserId: string | null }
  | { status: 'signed-in'; user: SessionUser }

function endedFor(user: SessionUser): Auth {
  return { status: 'signed-out', ended: true, returningUserId: user.id }
}

function initialList(scenario: ScenarioId): ListState {
  // "No results" only means something with a search or filter in place.
  return { ...INITIAL_LIST, search: scenario === 'no-results' ? 'zigurat' : '' }
}

function Session({
  persona,
  scenario,
  theme,
  setTheme,
  onControls
}: Selection & {
  setTheme: (theme: ThemeId) => void
  onControls: (controls: Controls) => void
}) {
  const api = useMemo<ProtoApi>(() => createFakeApi(persona, scenario), [persona, scenario])
  const [auth, setAuth] = useState<Auth>({ status: 'loading' })
  const [route, setRoute] = useState<Route>(INITIAL_ROUTE)
  const [list, setListState] = useState<ListState>(() => initialList(scenario))
  const [notice, setNotice] = useState<{ message: string; id: number } | null>(null)

  const notify = useCallback((message: string) => {
    setNotice((current) => ({ message, id: (current?.id ?? 0) + 1 }))
  }, [])

  const reload = useCallback(async () => {
    const result = await api.auth.getSession()

    if (!result.ok) {
      return
    }

    // Only a signed-in screen asks: a null session there means it ended under the User.
    setAuth((current) =>
      current.status !== 'signed-in'
        ? current
        : result.data
          ? { status: 'signed-in', user: result.data }
          : endedFor(current.user)
    )
  }, [api])

  const onSessionError = useCallback(
    (error: Err['error']) => {
      if (error.code === 'unauthorized') {
        setAuth((current) => (current.status === 'signed-in' ? endedFor(current.user) : current))

        return
      }

      // The pending password change is not a loss: the session reload shows its screen.
      if (error.reason !== 'password_change_required') {
        notify('Ya no tienes permiso. Actualizamos lo que puedes ver.')
      }

      void reload()
    },
    [notify, reload]
  )

  const signOut = useCallback(async () => {
    // A session that already ended is just as signed out.
    await api.auth.signOut()
    setAuth({ status: 'signed-out', ended: false, returningUserId: null })
  }, [api])

  const endSession = useCallback(() => {
    api.proto.endSession()
    void reload()
  }, [api, reload])

  useEffect(() => {
    let current = true

    void api.auth.getSession().then((result) => {
      if (current && result.ok) {
        setAuth(
          result.data
            ? { status: 'signed-in', user: result.data }
            : { status: 'signed-out', ended: false, returningUserId: null }
        )
      }
    })

    return () => {
      current = false
    }
  }, [api])

  const signedIn = auth.status === 'signed-in'

  useEffect(() => {
    onControls({ signedIn, endSession })
  }, [onControls, signedIn, endSession])

  useEffect(() => {
    if (!notice) {
      return
    }

    const timer = setTimeout(() => setNotice(null), 4000)

    return () => clearTimeout(timer)
  }, [notice])

  function onSignedIn(user: SessionUser) {
    // The same User comes back to where the session ended; anyone else starts in Projects.
    const returning = auth.status === 'signed-out' && auth.returningUserId === user.id

    if (!returning) {
      setRoute(INITIAL_ROUTE)
      setListState(initialList(scenario))
    }

    setAuth({ status: 'signed-in', user })
  }

  return (
    <>
      {auth.status === 'signed-out' && (
        <SignInScreen api={api} ended={auth.ended} onSignedIn={onSignedIn} />
      )}
      {auth.status === 'signed-in' && auth.user.mustChangePassword && (
        <ForcedPasswordScreen
          api={api}
          onChanged={() => {
            notify('Contraseña cambiada.')
            void reload()
          }}
          onSessionError={onSessionError}
          onSignOut={() => void signOut()}
          session={auth.user}
        />
      )}
      {auth.status === 'signed-in' && !auth.user.mustChangePassword && (
        <SessionErrorContext value={onSessionError}>
          <ProtoContext
            value={{
              api,
              session: auth.user,
              // Without `projects:read`, the first readable module.
              route: visibleModules(auth.user).includes(route.module)
                ? route
                : { module: visibleModules(auth.user)[0] ?? 'projects', projectId: null },
              navigate: (changes) => setRoute((current) => ({ ...current, ...changes })),
              list,
              setList: (changes) =>
                setListState((current) => ({ ...current, page: 1, ...changes })),
              notify,
              theme,
              setTheme,
              signOut,
              reload,
              onSessionError
            }}
          >
            <VariantA />
          </ProtoContext>
        </SessionErrorContext>
      )}
      <div aria-live="polite" className="fixed top-[4.5rem] right-3 z-[90]" role="status">
        {notice && (
          <p className="max-w-xs rounded-md border bg-popover px-4 py-3 text-sm">
            {notice.message}
          </p>
        )}
      </div>
    </>
  )
}
