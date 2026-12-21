import { AppDataSchema } from '@models/app.types';

/**
 * Retirement Benefits test data (tests/data/<env>/retirement.json): the app's personas plus any static data its tests need.
 * Add fields with .extend({ ... }); data shared with the other apps belongs in tests/data/<env>/shared/clients.json.
 */
export const RetirementDataSchema = AppDataSchema;
