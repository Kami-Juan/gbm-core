// PROTOTYPE (#27): the password fields and the change-password form, shared by the forced
// change screen and the account menu dialog. Throwaway.
import type { Err } from '@shared/contracts/common.contract'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { type ReactNode, type Ref, useId, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

import type { ProtoApi } from './fake-api'
import { InlineAlert } from './parts'

export const FIELD_CLASS = 'h-11 rounded-xl px-3.5 text-[15px]'

// A password with a way to see it: without a second field, a typo is the only safeguard.
export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  hint,
  error,
  inputRef
}: {
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: 'current-password' | 'new-password'
  hint?: string
  error?: string
  inputRef?: Ref<HTMLInputElement>
}) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className="space-y-2">
      <Label className="text-[15px]" htmlFor={id}>
        {label}
      </Label>
      <div className="relative">
        <Input
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          autoComplete={autoComplete}
          className={cn(FIELD_CLASS, 'pr-11')}
          id={id}
          onChange={(event) => onChange(event.target.value)}
          ref={inputRef}
          type={visible ? 'text' : 'password'}
          value={value}
        />
        <button
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
          className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
          onClick={() => setVisible((current) => !current)}
          type="button"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="size-4" />
          ) : (
            <Eye aria-hidden="true" className="size-4" />
          )}
        </button>
      </div>
      {error ? (
        <p className="text-sm text-error" id={`${id}-error`}>
          {error}
        </p>
      ) : (
        hint && (
          <p className="text-sm text-muted-foreground" id={`${id}-hint`}>
            {hint}
          </p>
        )
      )}
    </div>
  )
}

export function ReferenceLine({ error }: { error: Err['error'] }) {
  return (
    error.requestId && (
      <p>
        Referencia: <code className="text-xs select-all">{error.requestId}</code>
      </p>
    )
  )
}

function fieldErrors(details: unknown): Record<string, string[] | undefined> {
  const fields = (details as { fields?: Record<string, string[]> } | undefined)?.fields

  return fields ?? {}
}

export function PasswordForm({
  api,
  currentLabel,
  submitLabel,
  layout,
  secondary,
  onChanged,
  onSessionError
}: {
  api: ProtoApi
  currentLabel: string
  submitLabel: string
  // `stacked`: full-width submit with the secondary action under it. `inline`: a dialog footer.
  layout: 'stacked' | 'inline'
  secondary: ReactNode
  onChanged: () => void
  onSessionError: (error: Err['error']) => void
}) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [fields, setFields] = useState<Record<string, string[] | undefined>>({})
  const [failure, setFailure] = useState<Err['error'] | null>(null)
  const [pending, setPending] = useState(false)
  const currentRef = useRef<HTMLInputElement>(null)
  const newRef = useRef<HTMLInputElement>(null)

  async function submit() {
    setPending(true)
    setFailure(null)
    setFields({})

    const result = await api.auth.changePassword({ currentPassword, newPassword })

    setPending(false)

    if (result.ok) {
      onChanged()

      return
    }

    const { error } = result

    if (error.code === 'unauthorized') {
      onSessionError(error)
    } else if (
      error.code === 'validation_error' &&
      Object.keys(fieldErrors(error.details)).length
    ) {
      const invalid = fieldErrors(error.details)

      setFields(invalid)
      // The data stays; the cursor goes to the first field that needs a change.
      ;(invalid.currentPassword ? currentRef : newRef).current?.focus()
    } else {
      setFailure(error)
    }
  }

  const submitButton = (
    <Button
      className={cn(
        'h-12 rounded-2xl px-6 text-base font-semibold shadow-lg shadow-primary/30',
        layout === 'stacked' && 'w-full'
      )}
      disabled={pending}
      type="submit"
    >
      {pending && <Loader2 aria-hidden="true" className="animate-spin" />}
      {pending ? 'Guardando…' : submitLabel}
    </Button>
  )

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      {failure && (
        <InlineAlert tone="error" title="No se pudo cambiar la contraseña">
          <p>{failure.message}</p>
          <ReferenceLine error={failure} />
        </InlineAlert>
      )}
      <PasswordField
        autoComplete="current-password"
        error={fields.currentPassword?.[0]}
        inputRef={currentRef}
        label={currentLabel}
        onChange={setCurrentPassword}
        value={currentPassword}
      />
      <PasswordField
        autoComplete="new-password"
        error={fields.newPassword?.[0]}
        hint="Entre 8 y 128 caracteres, distinta de la actual."
        inputRef={newRef}
        label="Nueva contraseña"
        onChange={setNewPassword}
        value={newPassword}
      />
      {layout === 'stacked' ? (
        <div className="space-y-2 pt-1">
          {submitButton}
          {secondary}
        </div>
      ) : (
        <div className="flex items-center justify-end gap-2 pt-1">
          {secondary}
          {submitButton}
        </div>
      )}
    </form>
  )
}
