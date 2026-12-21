import { z } from 'zod';

const SECRET_NAME = /^[A-Z][A-Z0-9_]{1,63}$/;
export const PERSONA_ID = /^[a-z][a-z0-9-]{1,30}$/;

/**
 * An end user of one application (member, admin, adviser, ...). The password is never stored in test data: the
 * persona names the secret that holds it.
 */
export const PersonaSchema = z.strictObject({
  username: z.string().min(1),
  displayName: z.string().min(1),
  passwordSecret: z.string().regex(SECRET_NAME, 'secret names are UPPER_SNAKE_CASE'),
  /** The shared client (tests/data/<env>/shared/clients.json) this user belongs to, if any. */
  clientId: z.string().optional(),
  /** The scheme member this user is (shared client data), for member-facing apps. */
  memberNumber: z.string().optional(),
});

/**
 * Base shape of every app's data file, tests/data/<env>/<app>.json. Each app extends it with its own fields in
 * src/apps/<app>/<app>.types.ts.
 */
export const AppDataSchema = z.strictObject({
  _help: z.string().optional(),
  personas: z.record(z.string().regex(PERSONA_ID), PersonaSchema).refine((p) => Object.keys(p).length > 0, {
    message: 'define at least one persona',
  }),
});

/** A persona's sign-in details, as given by the account fixture. The password is read from its secret only when called. */
export interface Account {
  persona: string;
  username: string;
  displayName: string;
  clientId?: string;
  memberNumber?: string;
  password: () => string;
}
