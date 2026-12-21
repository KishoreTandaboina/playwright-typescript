import { AppDataSchema } from '@models/app.types';

/**
 * Scoping test data (tests/data/<env>/scoping.json): the app's personas plus any static data its tests need.
 * Add fields with .extend({ ... }); data shared with the other apps belongs in tests/data/<env>/shared/clients.json.
 */
export const ScopingDataSchema = AppDataSchema;
