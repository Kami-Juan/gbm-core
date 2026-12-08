import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const foundations = [
  'Electron 45 sobre electron-vite 6',
  'React 19 con TypeScript estricto',
  'Tailwind CSS 4 y componentes shadcn/ui',
  'PostgreSQL 16 aislado en Docker Compose'
]

export default function App() {
  const [verified, setVerified] = useState(false)
  const { platform, versions } = window.api.runtime

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center gap-10 px-8 py-12">
        <header className="space-y-3">
          <p className="text-xs font-medium tracking-[0.24em] text-muted-foreground uppercase">
            GBM Core
          </p>
          <h1 className="text-4xl font-semibold tracking-tight">Base técnica lista</h1>
          <p className="max-w-2xl text-muted-foreground">
            Este shell demuestra que Electron, React, Tailwind y shadcn/ui están conectados. Las
            pantallas del producto llegan en la siguiente fase.
          </p>
        </header>

        <Card className="max-w-2xl shadow-sm">
          <CardHeader>
            <CardTitle>Fundaciones</CardTitle>
            <CardDescription>Las piezas que sostienen los próximos módulos.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <ul className="space-y-3 text-sm">
              {foundations.map((foundation) => (
                <li className="flex items-start gap-3" key={foundation}>
                  <span aria-hidden="true" className="mt-1.5 size-1.5 rounded-full bg-primary" />
                  <span>{foundation}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-4">
              <Button onClick={() => setVerified((current) => !current)} type="button">
                {verified ? 'UI verificada' : 'Verificar UI'}
              </Button>
              <span aria-live="polite" className="text-sm text-muted-foreground" role="status">
                {verified ? 'React actualizó el estado correctamente.' : 'Pulsa para probar React.'}
              </span>
            </div>
          </CardContent>
        </Card>

        <footer className="text-xs text-muted-foreground">
          Electron {versions.electron} · Chromium {versions.chrome} · Node {versions.node} ·{' '}
          {platform}
        </footer>
      </div>
    </main>
  )
}
