export const USERNAME_PATTERN = /^[a-z0-9._]{3,30}$/

/** Never assignable to a User. The Seeded Admin's own comes from the seed. */
export const RESERVED_USERNAMES: readonly string[] = ['admin', 'root', 'system', 'seed', 'support']
