// PROTOTYPE (#27): the account menu: Display Name and Role, change password, theme and
// sign-out. Throwaway.
import { KeyRound, LogOut, Moon, Sun } from 'lucide-react'
import { type ReactElement, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'

import type { ThemeId } from './format'
import { PasswordForm } from './password-form'
import { roleLabel, useProto } from './store'

const THEME_OPTIONS: { id: ThemeId; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'dark', label: 'Oscuro', icon: Moon }
]

const itemClass = 'h-10 cursor-pointer gap-2.5 rounded-xl text-[15px]'

export function AccountMenu({ trigger }: { trigger: ReactElement }) {
  const { api, session, theme, setTheme, signOut, notify, onSessionError } = useProto()
  const [changing, setChanging] = useState(false)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64 rounded-2xl p-2">
          <DropdownMenuLabel className="px-3 py-2">
            <p className="truncate text-[15px]">{session.name}</p>
            <p className="truncate text-xs font-normal text-muted-foreground">
              {roleLabel(session)}
            </p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem className={itemClass} onSelect={() => setChanging(true)}>
            <KeyRound aria-hidden="true" />
            Cambiar contraseña
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="px-3 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Tema
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            onValueChange={(value) => setTheme(value as ThemeId)}
            value={theme}
          >
            {THEME_OPTIONS.map(({ id, label, icon: Icon }) => (
              <DropdownMenuRadioItem
                className={itemClass}
                key={id}
                // The menu stays open: it is the preview of the theme being picked.
                onSelect={(event) => event.preventDefault()}
                value={id}
              >
                <Icon aria-hidden="true" />
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem className={itemClass} onSelect={() => void signOut()}>
            <LogOut aria-hidden="true" />
            Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog onOpenChange={setChanging} open={changing}>
        <DialogContent className="max-w-md rounded-2xl p-7">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Cambiar contraseña</DialogTitle>
            <DialogDescription>
              Al cambiarla se cierran tus sesiones en otros equipos.
            </DialogDescription>
          </DialogHeader>
          <PasswordForm
            api={api}
            currentLabel="Contraseña actual"
            layout="inline"
            onChanged={() => {
              setChanging(false)
              notify('Contraseña cambiada. Se cerraron tus otras sesiones.')
            }}
            onSessionError={(error) => {
              setChanging(false)
              onSessionError(error)
            }}
            secondary={
              <Button
                className="h-12 rounded-2xl px-5 text-base"
                onClick={() => setChanging(false)}
                type="button"
                variant="outline"
              >
                Cancelar
              </Button>
            }
            submitLabel="Cambiar contraseña"
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
