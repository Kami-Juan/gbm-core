import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import type { Router } from '../../platform/router'
import {
  appWithPermissions,
  appWithRole,
  database,
  forbidden,
  invalidField,
  seedDatabase,
  seededRoleId,
  signIn,
  startApp,
  succeedOn,
  timestamp
} from '../test-app'

let admin: Router
let clientId: string

beforeEach(async () => {
  await seedDatabase()
  admin = startApp()
  await signIn(admin, 'admin')
  ;({ id: clientId } = await succeed('clients:create', { name: 'Constructora Norte' }))
})

afterAll(() => database.close())

const succeed = <T = { id: string }>(channel: string, input?: unknown) =>
  succeedOn<T>(admin, channel, input)

const newProject = (changes: Record<string, unknown> = {}) => ({
  name: 'Casa Ruiz',
  clientId,
  address: 'Calle 60 #100, Mérida',
  description: 'Casa de dos plantas.',
  status: 'active',
  startDate: '2026-01-15',
  endDate: '2026-09-30',
  ...changes
})

describe('projects:create', () => {
  it('creates a Project that projects:get returns with its Client and creator', async () => {
    const { clientId: _clientId, ...fields } = newProject()

    const result = await admin.dispatch('projects:create', newProject())

    expect(result).toStrictEqual({
      ok: true,
      data: {
        id: expect.any(String),
        ...fields,
        client: { id: clientId, name: 'Constructora Norte' },
        createdBy: { id: expect.any(String), name: 'Administrador' },
        createdAt: timestamp,
        updatedAt: timestamp
      }
    })
    const { id } = (result as { data: { id: string } }).data
    await expect(admin.dispatch('projects:get', { id })).resolves.toStrictEqual(result)
  })
})

describe('project Client', () => {
  it('refuses a Client that does not exist', async () => {
    await expect(
      admin.dispatch('projects:create', newProject({ clientId: 'missing' }))
    ).resolves.toMatchObject(invalidField('clientId'))
  })

  it('refuses an archived Client', async () => {
    await succeed('clients:delete', { id: clientId })

    await expect(admin.dispatch('projects:create', newProject())).resolves.toMatchObject(
      invalidField('clientId')
    )
  })
})

describe('project fields', () => {
  it('starts as draft, with the optional ones empty', async () => {
    await expect(
      admin.dispatch('projects:create', {
        name: 'Bodega',
        clientId,
        address: 'Periférico km 5',
        description: '  ',
        startDate: '',
        endDate: null
      })
    ).resolves.toMatchObject({
      ok: true,
      data: { status: 'draft', description: null, startDate: null, endDate: null }
    })
  })

  it('accepts a Project that ends the day it starts', async () => {
    await expect(
      admin.dispatch(
        'projects:create',
        newProject({ startDate: '2026-03-01', endDate: '2026-03-01' })
      )
    ).resolves.toMatchObject({ ok: true })
  })

  it.each([
    ['name', '  '],
    ['name', 'x'.repeat(161)],
    ['address', '  '],
    ['address', 'x'.repeat(241)],
    ['description', 'x'.repeat(2001)],
    ['status', 'on_hold'],
    ['startDate', '2026-02-30'],
    // PostgreSQL has no year zero.
    ['startDate', '0000-01-01'],
    ['endDate', '30/09/2026'],
    // Before the start date.
    ['endDate', '2026-01-14'],
    ['createdBy', 'someone']
  ])('rejects an invalid %s (%j)', async (field, value) => {
    await expect(
      admin.dispatch('projects:create', newProject({ [field]: value }))
    ).resolves.toMatchObject(invalidField(field))
  })
})

type Detail = { id: string; updatedAt: string }

const notFound = { ok: false, error: { code: 'not_found', message: expect.any(String) } }

describe('projects:update', () => {
  it('changes only what it is given', async () => {
    const before = await succeed<Detail>('projects:create', newProject())

    const after = await succeed<Detail>('projects:update', {
      id: before.id,
      name: 'Casa Ruiz II',
      description: null
    })

    expect(after).toStrictEqual({
      ...before,
      name: 'Casa Ruiz II',
      description: null,
      updatedAt: expect.any(String)
    })
    expect(Date.parse(after.updatedAt)).toBeGreaterThan(Date.parse(before.updatedAt))
    await expect(succeed('projects:get', { id: before.id })).resolves.toStrictEqual(after)
  })

  it('moves a Project to another Client', async () => {
    const { id } = await succeed('projects:create', newProject())
    const other = await succeed('clients:create', { name: 'Otro' })

    await expect(
      admin.dispatch('projects:update', { id, clientId: other.id })
    ).resolves.toMatchObject({ ok: true, data: { client: { id: other.id, name: 'Otro' } } })
  })

  it('refuses to move it to an archived or missing Client', async () => {
    const { id } = await succeed('projects:create', newProject())
    const other = await succeed('clients:create', { name: 'Otro' })
    await succeed('clients:delete', { id: other.id })

    for (const target of [other.id, 'missing']) {
      await expect(
        admin.dispatch('projects:update', { id, clientId: target })
      ).resolves.toMatchObject(invalidField('clientId'))
    }
  })

  it.each([{ endDate: '2026-01-14' }, { startDate: '2026-10-01' }])(
    'refuses %j against the date it keeps',
    async (change) => {
      const { id } = await succeed('projects:create', newProject())

      await expect(admin.dispatch('projects:update', { id, ...change })).resolves.toMatchObject(
        invalidField('endDate')
      )
    }
  )

  it.each([
    ['_', {}],
    ['name', { name: null }],
    ['clientId', { clientId: null }],
    ['status', { status: 'archived' }]
  ])('rejects an invalid %s', async (field, changes) => {
    const { id } = await succeed('projects:create', newProject())

    await expect(admin.dispatch('projects:update', { id, ...changes })).resolves.toMatchObject(
      invalidField(field)
    )
  })

  it('answers not_found for a Project that does not exist', async () => {
    await expect(
      admin.dispatch('projects:update', { id: 'missing', name: 'x' })
    ).resolves.toMatchObject(notFound)
  })
})

const ALLOWED = {
  draft: ['active', 'cancelled'],
  active: ['on_hold', 'completed', 'cancelled'],
  on_hold: ['active', 'cancelled'],
  completed: [],
  cancelled: []
} as const

// The shortest way to each status from a new Project.
const PATH_TO = {
  draft: [],
  active: ['active'],
  on_hold: ['active', 'on_hold'],
  completed: ['active', 'completed'],
  cancelled: ['cancelled']
} as const

const statuses = Object.keys(ALLOWED) as (keyof typeof ALLOWED)[]

const transitions = statuses.flatMap((from) =>
  statuses
    .filter((to) => to !== from)
    .map((to) => ({ from, to, allowed: (ALLOWED[from] as readonly string[]).includes(to) }))
)

async function projectIn(status: keyof typeof PATH_TO): Promise<Detail> {
  let project = await succeed<Detail>('projects:create', newProject({ status: 'draft' }))

  for (const next of PATH_TO[status]) {
    project = await succeed<Detail>('projects:update', { id: project.id, status: next })
  }

  return project
}

describe('Project Status', () => {
  it.each(transitions.filter(({ allowed }) => allowed))(
    'goes from $from to $to',
    async ({ from, to }) => {
      const { id } = await projectIn(from)

      await expect(admin.dispatch('projects:update', { id, status: to })).resolves.toMatchObject({
        ok: true,
        data: { status: to }
      })
    }
  )

  it.each(transitions.filter(({ allowed }) => !allowed))(
    'does not go from $from to $to, changing nothing',
    async ({ from, to }) => {
      const before = await projectIn(from)

      await expect(
        admin.dispatch('projects:update', { id: before.id, status: to, name: 'Otro' })
      ).resolves.toMatchObject({
        ok: false,
        error: {
          code: 'conflict',
          reason: 'invalid_status_transition',
          message: expect.any(String)
        }
      })
      await expect(succeed('projects:get', { id: before.id })).resolves.toStrictEqual(before)
    }
  )

  it.each(statuses)('accepts %s again, changing nothing', async (status) => {
    const before = await projectIn(status)

    await expect(succeed('projects:update', { id: before.id, status })).resolves.toStrictEqual(
      before
    )
  })

  it('leaves a completed Project open to other edits', async () => {
    const { id } = await projectIn('completed')

    await expect(
      admin.dispatch('projects:update', { id, description: 'Entregada.' })
    ).resolves.toMatchObject({ ok: true })
  })
})

describe('projects:delete', () => {
  it('archives a Project, which then cannot be opened, edited or archived', async () => {
    const { id } = await succeed('projects:create', newProject())

    await expect(admin.dispatch('projects:delete', { id })).resolves.toStrictEqual({
      ok: true,
      data: undefined
    })

    for (const [channel, input] of [
      ['projects:get', { id }],
      ['projects:update', { id, name: 'x' }],
      ['projects:delete', { id }]
    ] as const) {
      await expect(admin.dispatch(channel, input), channel).resolves.toMatchObject(notFound)
    }
    await expect(succeed('projects:list', {})).resolves.toMatchObject({ items: [], total: 0 })
  })
})

describe('archiving a Client with Projects', () => {
  const hasProjects = { ok: false, error: { code: 'conflict', reason: 'client_has_projects' } }

  it('is blocked until every Project is archived', async () => {
    const first = await succeed('projects:create', newProject())
    const second = await succeed('projects:create', newProject({ status: 'draft' }))
    await succeed('projects:update', { id: second.id, status: 'cancelled' })

    await expect(admin.dispatch('clients:delete', { id: clientId })).resolves.toMatchObject(
      hasProjects
    )
    await succeed('projects:delete', { id: first.id })
    await expect(admin.dispatch('clients:delete', { id: clientId })).resolves.toMatchObject(
      hasProjects
    )
    await succeed('projects:delete', { id: second.id })

    await expect(admin.dispatch('clients:delete', { id: clientId })).resolves.toMatchObject({
      ok: true
    })
  })

  it('lets only one of it and a simultaneous new Project succeed', async () => {
    const [created, archived] = await Promise.all([
      admin.dispatch('projects:create', newProject()),
      admin.dispatch('clients:delete', { id: clientId })
    ])

    expect([created.ok, archived.ok].filter(Boolean)).toHaveLength(1)
  })
})

type Page = { items: { name: string }[]; total: number }

const names = async (input: Record<string, unknown> = {}) =>
  (await succeed<Page>('projects:list', input)).items.map((item) => item.name)

describe('projects:list', () => {
  let otherClientId: string

  // Creation order differs from name, status and start date order.
  beforeEach(async () => {
    ;({ id: otherClientId } = await succeed('clients:create', { name: 'Otro' }))
    const create = (name: string, changes: Record<string, unknown>) =>
      succeed('projects:create', {
        name,
        clientId,
        address: 'Calle 1',
        status: 'active',
        ...changes
      })

    await create('Delta', { startDate: '2026-02-01', address: 'Avenida Colón' })
    await create('alfa', { startDate: '2026-03-01', status: 'draft', clientId: otherClientId })
    await create('Charlie', { startDate: '2026-01-01', description: 'Remodelación 100%' })
  })

  it('lists summaries, newest first, 20 per page', async () => {
    const page = await succeed<Page>('projects:list', {})

    expect(page).toMatchObject({ page: 1, pageSize: 20, total: 3, totalPages: 1 })
    expect(page.items.map((item) => item.name)).toEqual(['Charlie', 'alfa', 'Delta'])
    expect(page.items[2]).toStrictEqual({
      id: expect.any(String),
      name: 'Delta',
      client: { id: clientId, name: 'Constructora Norte' },
      status: 'active',
      startDate: '2026-02-01',
      endDate: null,
      createdAt: timestamp
    })
  })

  it.each([
    ['name', 'asc', ['alfa', 'Charlie', 'Delta']],
    ['name', 'desc', ['Delta', 'Charlie', 'alfa']],
    // Life cycle order, and the id (creation order) settles ties.
    ['status', 'asc', ['alfa', 'Delta', 'Charlie']],
    ['startDate', 'asc', ['Charlie', 'Delta', 'alfa']],
    ['createdAt', 'asc', ['Delta', 'alfa', 'Charlie']]
  ])('sorts by %s %s', async (sortBy, sortDirection, expected) => {
    await expect(names({ sortBy, sortDirection })).resolves.toEqual(expected)
  })

  it.each([
    ['HARL', ['Charlie']],
    ['colón', ['Delta']],
    ['remodela', ['Charlie']],
    // `%` is text, not a wildcard.
    ['%', ['Charlie']],
    // The Client's name is not searched.
    ['constructora', []]
  ])('searches name, address and description for %s', async (search, expected) => {
    await expect(names({ search })).resolves.toEqual(expected)
  })

  it('filters by Client and Project Status, together too', async () => {
    await expect(names({ clientId })).resolves.toEqual(['Charlie', 'Delta'])
    await expect(names({ status: 'draft' })).resolves.toEqual(['alfa'])
    await expect(succeed('projects:list', { clientId, status: 'draft' })).resolves.toMatchObject({
      items: [],
      total: 0
    })
  })

  it('paginates', async () => {
    await expect(succeed('projects:list', { page: 2, pageSize: 2 })).resolves.toMatchObject({
      items: [{ name: 'Delta' }],
      page: 2,
      total: 3,
      totalPages: 2
    })
  })

  it.each([
    ['sortBy', 'address'],
    ['status', 'archived'],
    ['pageSize', 101]
  ])('rejects an invalid %s', async (field, value) => {
    await expect(admin.dispatch('projects:list', { [field]: value })).resolves.toMatchObject(
      invalidField(field)
    )
  })
})

describe('project Permissions', () => {
  const attempts = (id: string) =>
    [
      ['projects:read', 'projects:list', {}],
      ['projects:read', 'projects:get', { id }],
      ['projects:create', 'projects:create', newProject()],
      ['projects:update', 'projects:update', { id, name: 'Nuevo nombre' }],
      ['projects:delete', 'projects:delete', { id }]
    ] as const

  it.each(['projects:read', 'projects:create', 'projects:update', 'projects:delete'])(
    '%s allows only its own calls',
    async (granted) => {
      const { id } = await succeed('projects:create', newProject())
      const app = await appWithPermissions(admin, [granted])

      for (const [permission, channel, input] of attempts(id)) {
        await expect(app.dispatch(channel, input), channel).resolves.toMatchObject(
          permission === granted ? { ok: true } : forbidden
        )
      }
    }
  )

  it('lets the seeded User Role read but not write', async () => {
    const { id } = await succeed('projects:create', newProject())
    const app = await appWithRole(admin, await seededRoleId('User'))

    for (const [permission, channel, input] of attempts(id)) {
      await expect(app.dispatch(channel, input), channel).resolves.toMatchObject(
        permission === 'projects:read' ? { ok: true } : forbidden
      )
    }
  })

  it('refuses every call without a session', async () => {
    const { id } = await succeed('projects:create', newProject())
    const stranger = startApp()

    for (const [, channel, input] of attempts(id)) {
      await expect(stranger.dispatch(channel, input), channel).resolves.toMatchObject({
        error: { code: 'unauthorized' }
      })
    }
  })
})
