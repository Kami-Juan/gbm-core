# better-auth behaviour

What `auth.api.*` does beyond what its name says, read from the source of the pinned version (1.7.28). Re-check these when upgrading.

**Assert the effect, not the absence of a throw.** A call that returns can still have failed, so test each security-relevant call by what the database or the next procedure shows.

| Call                 | Behaviour                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `signOut`            | Swallows a failed session delete and reports success. `auth:sign-out` reads the session back before forgetting the token.                  |
| `getSession`         | Writes: renews a session older than `updateAge`, and deletes an expired one. Returns a banned user's session: `resolveSession` refuses it. |
| `changePassword`     | With `revokeOtherSessions`, deletes the current session too and returns the token of its replacement. Keep that token.                     |
| `signInUsername`     | Unknown user and wrong password raise the same error. A banned user is rejected only after the password check, with `BANNED_USER`.         |
| `setUserPassword`    | Changes the password only: existing sessions stay valid, `mustChangePassword` is untouched, and an admin may target themselves.            |
| `banUser`            | Deletes the target's sessions itself. Rejects banning yourself.                                                                            |
| `revokeUserSessions` | Succeeds whether or not the user exists or has sessions.                                                                                   |
| `adminUpdateUser`    | The username plugin validates a new username against the **caller's** id, so resending the target's own username fails as taken.           |

A sign-in in flight can outlive `banUser` or `revokeUserSessions`: it verifies before it inserts the session. `auth:sign-in` and whatever revokes sessions lock the User's row (`auth.helpers.ts`).

Errors better-auth only logs reach pino through `src/main/auth/auth.logger.ts`.

For anything not listed, read `node_modules/better-auth/dist` (`api/routes/`, `plugins/admin/routes.mjs`, `plugins/username/index.mjs`) and add the finding here.
