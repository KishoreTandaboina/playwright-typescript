import { fakerEN_GB as faker } from '@faker-js/faker';

/**
 * Generates realistic, unique, obviously-fake test data. Set E2E_DATA_SEED to reproduce a run's data exactly
 * (the seed used is printed in each test's log). Never use real customer data in tests.
 */
export function seedTestData(seed = Number(process.env.E2E_DATA_SEED) || Date.now() % 1_000_000): number {
  faker.seed(seed);
  return seed;
}

export interface Person {
  firstName: string;
  lastName: string;
  /** ISO date, YYYY-MM-DD. */
  dateOfBirth: string;
  /** example.test is reserved for testing (RFC 2606), so no real mailbox is ever contacted. */
  email: string;
  phone: string;
}

export interface Address {
  line1: string;
  line2: string;
  city: string;
  postcode: string;
  country: string;
}

export const dataGenerator = {
  /** A unique, readable id for records the tests create, so parallel runs never collide. */
  uniqueId(prefix = 'e2e'): string {
    return `${prefix}-${(process.env.E2E_RUN_ID ?? 'local').toLowerCase()}-${faker.string.alphanumeric(6).toLowerCase()}`;
  },

  person(overrides: Partial<Person> & { minAge?: number; maxAge?: number } = {}): Person {
    const { minAge = 21, maxAge = 64, ...rest } = overrides;
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    return {
      firstName,
      lastName,
      dateOfBirth: faker.date.birthdate({ mode: 'age', min: minAge, max: maxAge }).toISOString().slice(0, 10),
      email: `${dataGenerator.uniqueId(firstName.toLowerCase())}@example.test`,
      phone: `07${faker.string.numeric(9)}`,
      ...rest,
    };
  },

  address(overrides: Partial<Address> = {}): Address {
    return {
      line1: faker.location.streetAddress(),
      line2: '',
      city: faker.location.city(),
      postcode: faker.location.zipCode(),
      country: 'GB',
      ...overrides,
    };
  },

  /** A fake member / policy / survey reference with a recognisable test prefix, e.g. TST-MBR-48213907. */
  reference(kind: 'MBR' | 'POL' | 'SCH' | 'SRV' | 'CLM' = 'MBR'): string {
    return `TST-${kind}-${faker.string.numeric(8)}`;
  },

  /** A money amount with two decimals, e.g. for contributions, premiums or claims. */
  amount(min = 10, max = 5000): number {
    return Number(faker.finance.amount({ min, max, dec: 2 }));
  },

  /** A percentage (e.g. a pension contribution rate), with up to one decimal. */
  percentage(min = 1, max = 15): number {
    return Math.round(faker.number.float({ min, max }) * 10) / 10;
  },

  /** A free-text answer for survey or scoping questions, marked as automated. */
  freeText(sentences = 2): string {
    return `Automated test answer (${dataGenerator.uniqueId('txt')}). ${faker.lorem.sentences(sentences)}`;
  },

  /** Picks one of the given options, e.g. a survey rating or scoping choice. */
  pick<T>(options: readonly T[]): T {
    return faker.helpers.arrayElement(options);
  },
};

export type DataGenerator = typeof dataGenerator;
