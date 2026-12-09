import { is } from 'drizzle-orm'
import { PgTable } from 'drizzle-orm/pg-core'

import * as schema from './schema'

// Every table the schema exports, so nobody keeps a second list by hand.
export const tables = Object.values(schema).filter((entry) => is(entry, PgTable))
