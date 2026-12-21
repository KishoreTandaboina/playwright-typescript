import { z } from 'zod';
import { ApiClient } from '@api/api-client';

const HealthSchema = z.looseObject({ status: z.string() });
export type SurveysHealth = z.infer<typeof HealthSchema>;

/**
 * Surveys domain API client: one method per business operation, typed with zod schemas. Use it to check the API
 * and to seed and clean up data for UI tests (faster and less flaky than doing it through the UI).
 */
export class SurveysApi {
  constructor(private readonly api: ApiClient) {}

  /** The service's health endpoint; change the path to the app's real one. */
  async health(): Promise<SurveysHealth> {
    const { body } = await this.api.get('health', { expectStatus: 200 });
    return ApiClient.parse(HealthSchema, body, 'surveys health');
  }
}
