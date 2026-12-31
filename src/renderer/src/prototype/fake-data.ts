// PROTOTYPE (#26, #27, #28): made-up Clients, Projects, personas and sign-in accounts. Throwaway.
import type { SessionUser } from '@shared/contracts/auth.contract'
import type { ClientDetail } from '@shared/contracts/clients.contract'
import type { ProjectDetail, ProjectStatus } from '@shared/contracts/projects.contract'
import { type Permission, PERMISSIONS } from '@shared/permissions'

export type PersonaId =
  'admin' | 'arquitecto' | 'proyectos' | 'lectura' | 'sin-clientes' | 'sin-permisos'

function persona(
  id: string,
  name: string,
  roleName: string,
  permissions: readonly Permission[],
  isAdmin = false
): SessionUser {
  return {
    id,
    username: id,
    name,
    isAdmin,
    role: { id: `role-${id}`, name: roleName, isSystem: isAdmin },
    permissions: [...permissions],
    mustChangePassword: false
  }
}

export const PERSONAS: Record<PersonaId, { label: string; user: SessionUser }> = {
  admin: {
    label: 'Admin',
    user: persona('admin', 'Gabriela Montes', 'Admin', PERMISSIONS, true)
  },
  arquitecto: {
    label: 'Arquitecto',
    user: persona('mrivas', 'Mariana Rivas', 'Arquitecto', [
      'clients:read',
      'clients:create',
      'clients:update',
      'projects:read',
      'projects:create',
      'projects:update'
    ])
  },
  // Creates Projects but cannot create Clients: the Client picker has no "Crear cliente".
  proyectos: {
    label: 'Crea proyectos, no clientes',
    user: persona('lmarin', 'Luis Marín', 'Proyectos', [
      'clients:read',
      'projects:read',
      'projects:create',
      'projects:update'
    ])
  },
  lectura: {
    label: 'Solo lectura',
    user: persona('jortega', 'Julián Ortega', 'Consulta', ['clients:read', 'projects:read'])
  },
  'sin-clientes': {
    label: 'Solo lectura sin clientes',
    user: persona('psalas', 'Paola Salas', 'Obra', ['projects:read'])
  },
  'sin-permisos': {
    label: 'Role sin Permissions',
    user: persona('nuevo', 'Diego Herrera', 'Pendiente', [])
  }
}

// Every account starts with this password.
export const DEMO_PASSWORD = 'demo1234'

// Not a persona: a deactivated User cannot sign in, and is told the same as a wrong password.
export const DEACTIVATED_USERNAME = 'baja'

// What the sign-in screen offers to fill in. Prototype only.
export const DEMO_ACCOUNTS = [
  ...Object.values(PERSONAS).map(({ label, user }) => ({ username: user.username, label })),
  { username: DEACTIVATED_USERNAME, label: 'Usuario desactivado' }
]

const CLIENT_NAMES = [
  'Grupo Almendros',
  'Familia Cárdenas',
  'Clínica San Rafael',
  'Colegio Monteverde',
  'Inmobiliaria Puerto Norte',
  'Café La Estación',
  'Ayuntamiento de Valle Claro',
  'Ñandú Estudios'
]

export const FAKE_CLIENTS: ClientDetail[] = CLIENT_NAMES.map((name, index) => ({
  id: `client-${index + 1}`,
  name,
  contactName: null,
  contactEmail: null,
  contactPhone: null,
  notes: null,
  createdAt: new Date(Date.UTC(2025, 0, index + 1)).toISOString(),
  updatedAt: new Date(Date.UTC(2025, 0, index + 1)).toISOString()
}))

const PROJECT_NAMES = [
  'Casa Álamos',
  'Ampliación de consultorios',
  'Biblioteca y aulas de primaria',
  'Torre Puerto Norte, lobby',
  'Remodelación de sucursal centro',
  'Parque lineal del río',
  'Casa Cárdenas en la playa',
  'Laboratorio de análisis clínicos',
  'Gimnasio techado',
  'Locales comerciales La Ceiba',
  'Terraza y barra de café',
  'Mercado municipal',
  'Foro de grabación',
  'Departamentos Jacarandas',
  'Sala de urgencias',
  'Comedor escolar',
  'Oficinas de ventas',
  'Restauración de la casona',
  'Bodega y patio de maniobras'
]

const STREETS = [
  'Av. de los Laureles',
  'Calle 58',
  'Paseo del Puerto',
  'Calz. Monteverde',
  'Privada Las Palmas',
  'Av. Independencia'
]

const DESCRIPTIONS = [
  'Proyecto ejecutivo y supervisión de obra. Incluye planos estructurales, instalaciones y acabados.',
  'Anteproyecto con dos alternativas de distribución. El cliente pide privilegiar la ventilación cruzada y la luz natural en las áreas comunes.',
  null,
  'Levantamiento, permisos municipales y catálogo de conceptos.'
]

const STATUS_CYCLE: ProjectStatus[] = [
  'active',
  'draft',
  'active',
  'completed',
  'on_hold',
  'active',
  'draft',
  'cancelled',
  'completed'
]

const CREATORS = [
  { id: 'admin', name: 'Gabriela Montes' },
  { id: 'mrivas', name: 'Mariana Rivas' }
]

function day(offset: number): string {
  return new Date(Date.UTC(2025, 5, 1 + offset)).toISOString().slice(0, 10)
}

function pick<T>(items: readonly T[], index: number): T {
  return items[index % items.length] as T
}

export const FAKE_PROJECTS: ProjectDetail[] = Array.from({ length: 47 }, (_, index) => {
  const client = pick(FAKE_CLIENTS, index * 3)
  const status = pick(STATUS_CYCLE, index)
  const round = Math.floor(index / PROJECT_NAMES.length)
  const createdAt = new Date(Date.UTC(2025, 4, 1 + index * 11, 16)).toISOString()

  return {
    id: `project-${String(index + 1).padStart(3, '0')}`,
    name: `${pick(PROJECT_NAMES, index)}${round === 0 ? '' : `, etapa ${round + 1}`}`,
    client: { id: client.id, name: client.name },
    address: `${pick(STREETS, index * 5)} ${120 + index * 7}, Col. Centro`,
    description: pick(DESCRIPTIONS, index),
    status,
    startDate: status === 'draft' && index % 2 === 0 ? null : day(index * 11),
    endDate: status === 'draft' || index % 5 === 0 ? null : day(index * 11 + 180),
    createdBy: pick(CREATORS, index),
    createdAt,
    updatedAt: createdAt
  }
})
