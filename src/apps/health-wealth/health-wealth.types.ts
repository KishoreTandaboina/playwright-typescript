import { AppDataSchema } from '@models/app.types';

/**
 * Health and Wealth test data (tests/data/<env>/health-wealth.json): the app's personas plus any static data its tests need.
 * Add fields with .extend({ ... }); data shared with the other apps belongs in tests/data/<env>/shared/clients.json.
 */
export const HealthWealthDataSchema = AppDataSchema;
