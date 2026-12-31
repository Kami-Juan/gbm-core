// PROTOTYPE (#27): sign-in and the forced password change. Both sit on the same frame as
// the shell, so the theme reads the same before and after signing in. Throwaway.
import type { SessionUser } from '@shared/contracts/auth.contract'
import type { Err } from '@shared/contracts/common.contract'
import { DraftingCompass, Loader2 } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import type { ProtoApi } from './fake-api'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './fake-data'
import { InlineAlert } from './parts'
import { FIELD_CLASS, PasswordField, PasswordForm, ReferenceLine } from './password-form'

function Screen({ children, below }: { children: ReactNode; below?: ReactNode }) {
  return (
    <div className="chrome-surface flex min-h-svh flex-col items-center overflow-y-auto px-6 pt-[12svh] pb-24 text-chrome-foreground">
      <div className="mb-8 flex items-center gap-3">
        <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <DraftingCompass aria-hidden="true" className="size-5" />
        </span>
        <span className="text-lg font-bold tracking-tight">GBM Core</span>
      </div>
      <main className="w-full max-w-sm rounded-2xl border bg-card p-7 text-card-foreground shadow-2xl">
        {children}
      </main>
      {below}
    </div>
  )
}

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="mb-6 space-y-1.5">
      <h1 className="text-[28px] font-bold tracking-tight">{title}</h1>
      <p className="text-[15px] text-muted-foreground">{children}</p>
    </header>
  )
}

// Prototype only: the accounts the fake main process knows, one click to fill them in.
function DemoAccounts({ onPick }: { onPick: (username: string) => void }) {
  return (
    <aside
      aria-label="Cuentas de prueba del prototipo"
      className="mt-6 w-full max-w-sm rounded-2xl border border-dashed border-white/25 p-4 text-xs text-chrome-muted"
    >
      <p className="mb-2 font-semibold tracking-wide uppercase">
        Prototipo · contraseña{' '}
        <code className="text-chrome-foreground normal-case">{DEMO_PASSWORD}</code>
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {DEMO_ACCOUNTS.map(({ username, label }) => (
          <li key={username}>
            <button
              className="cursor-pointer rounded-full bg-white/10 px-2.5 py-1 text-chrome-foreground hover:bg-white/20"
              onClick={() => onPick(username)}
              title={label}
              type="button"
            >
              {username} · {label}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  )
}

export function SignInScreen({
  api,
  ended,
  onSignedIn
}: {
  api: ProtoApi
  // The session ended while the User was using the app.
  ended: boolean
  onSignedIn: (user: SessionUser) => void
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [failure, setFailure] = useState<Err['error'] | null>(null)
  const [pending, setPending] = useState(false)
  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    usernameRef.current?.focus()
  }, [])

  async function submit() {
    setPending(true)
    setFailure(null)

    const result = await api.auth.signIn({ username, password })

    setPending(false)

    if (result.ok) {
      onSignedIn(result.data)

      return
    }

    setFailure(result.error)

    // A wrong password is retyped; the username stays.
    if (result.error.reason === 'invalid_credentials') {
      setPassword('')
      passwordRef.current?.focus()
    }
  }

  const invalid = failure?.reason === 'invalid_credentials'

  return (
    <Screen
      below={
        <DemoAccounts
          onPick={(picked) => {
            setUsername(picked)
            setPassword(DEMO_PASSWORD)
            setFailure(null)
          }}
        />
      }
    >
      <Heading title="Inicia sesión">Escribe tu usuario y tu contraseña.</Heading>
      <form
        className="space-y-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {ended && !failure && (
          <InlineAlert tone="info" title="Tu sesión terminó">
            Inicia sesión de nuevo para seguir. Lo que no guardaste se perdió.
          </InlineAlert>
        )}
        {failure && (
          <InlineAlert tone="error" title={invalid ? failure.message : 'No se pudo iniciar sesión'}>
            {!invalid && (
              <>
                <p>{failure.message}</p>
                <ReferenceLine error={failure} />
              </>
            )}
          </InlineAlert>
        )}
        <div className="space-y-2">
          <Label className="text-[15px]" htmlFor="username">
            Usuario
          </Label>
          <Input
            aria-invalid={invalid ? true : undefined}
            autoCapitalize="none"
            autoComplete="username"
            autoCorrect="off"
            className={FIELD_CLASS}
            id="username"
            onChange={(event) => setUsername(event.target.value)}
            ref={usernameRef}
            spellCheck={false}
            value={username}
          />
        </div>
        <PasswordField
          autoComplete="current-password"
          inputRef={passwordRef}
          label="Contraseña"
          onChange={setPassword}
          value={password}
        />
        <Button
          className="h-12 w-full rounded-2xl text-base font-semibold shadow-lg shadow-primary/30"
          disabled={pending}
          type="submit"
        >
          {pending && <Loader2 aria-hidden="true" className="animate-spin" />}
          {pending ? 'Iniciando sesión…' : failure && !invalid ? 'Reintentar' : 'Iniciar sesión'}
        </Button>
      </form>
    </Screen>
  )
}

// The only way out of a pending password change besides signing out.
export function ForcedPasswordScreen({
  api,
  session,
  onChanged,
  onSignOut,
  onSessionError
}: {
  api: ProtoApi
  session: SessionUser
  onChanged: () => void
  onSignOut: () => void
  onSessionError: (error: Err['error']) => void
}) {
  return (
    <Screen>
      <Heading title="Cambia tu contraseña">
        Hola, {session.name}. Tu contraseña es temporal: escríbela y elige una nueva para continuar.
      </Heading>
      <PasswordForm
        api={api}
        currentLabel="Contraseña temporal"
        layout="stacked"
        onChanged={onChanged}
        onSessionError={onSessionError}
        secondary={
          <Button
            className="h-11 w-full rounded-2xl text-[15px]"
            onClick={onSignOut}
            type="button"
            variant="ghost"
          >
            Cerrar sesión
          </Button>
        }
        submitLabel="Cambiar contraseña"
      />
    </Screen>
  )
}
