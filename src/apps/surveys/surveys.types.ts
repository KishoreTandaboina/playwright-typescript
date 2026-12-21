import { AppDataSchema } from '@models/app.types';

/**
 * Surveys test data (tests/data/<env>/surveys.json): the app's personas plus any static data its tests need.
 * Add fields with .extend({ ... }); data shared with the other apps belongs in tests/data/<env>/shared/clients.json.
 */
export const SurveysDataSchema = AppDataSchema;
