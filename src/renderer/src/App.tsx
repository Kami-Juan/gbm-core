import { TooltipProvider } from '@/components/ui/tooltip'

import { PrototypeApp } from './prototype/prototype-app'

// PROTOTYPE (#26): this branch shows the prototype instead of the app.
export default function App() {
  return (
    <TooltipProvider>
      <PrototypeApp />
    </TooltipProvider>
  )
}
