import type { BrowserContext, Page } from '@playwright/test';
import { test as base, expect, SIGNED_OUT, storageStatePath } from '@fixtures';
import type { AppHeader } from '@components/app-header.component';
import type { BasePage } from '@pages/base.page';
import type { SignInPage } from '@pages/sign-in.page';
import type { Logger } from '@utils/logger';
import { HealthWealthHomePage } from './health-wealth/pages/home.page';
import { HealthWealthSignInPage } from './health-wealth/pages/sign-in.page';
import { RetirementHomePage } from './retirement/pages/home.page';
import { RetirementSignInPage } from './retirement/pages/sign-in.page';
import { ScopingHomePage } from './scoping/pages/home.page';
import { ScopingSignInPage } from './scoping/pages/sign-in.page';
import { SurveysHomePage } from './surveys/pages/home.page';
import { SurveysSignInPage } from './surveys/pages/sign-in.page';

type HomePage = BasePage & { header: AppHeader };

/** Page objects of each app that cross-app journeys use. Add an app here when a journey needs it. */
const APPS = {
  'health-wealth': { home: HealthWealthHomePage, signIn: HealthWealthSignInPage },
  retirement: { home: RetirementHomePage, signIn: RetirementSignInPage },
  scoping: { home: ScopingHomePage, signIn: ScopingSignInPage },
  surveys: { home: SurveysHomePage, signIn: SurveysSignInPage },
} satisfies Record<
  string,
  { home: new (page: Page, log: Logger) => HomePage; signIn: new (page: Page, log: Logger) => SignInPage }
>;

export type CrossAppId = keyof typeof APPS;

export interface AppSession {
  page: Page;
  home: HomePage;
  signIn: SignInPage;
}

interface CrossAppFixtures {
  /**
   * Opens an app in its own browser context, signed in as the persona (the session saved by the app's setup
   * project) or signed out with null. Skips the test when the app is disabled in the environment file.
   */
  openApp: (app: CrossAppId, persona: string | null) => Promise<AppSession>;
}

/** Test API for tests/cross-app: journeys that span several of the client's applications. */
export const test = base.extend<CrossAppFixtures>({
  openApp: async ({ browser, env, log }, use, testInfo) => {
    const contexts: BrowserContext[] = [];
    await use(async (app, persona) => {
      const settings = env.apps[app];
      testInfo.skip(!settings?.enabled, `App '${app}' is disabled in config/environments/${env.name}.json.`);
      const context = await browser.newContext({
        baseURL: settings?.baseUrl,
        storageState: persona ? storageStatePath(app, persona) : SIGNED_OUT,
        ignoreHTTPSErrors: env.ignoreHTTPSErrors,
        locale: env.locale,
        timezoneId: env.timezoneId,
      });
      contexts.push(context);
      const page = await context.newPage();
      const appLog = log.child({ app });
      return { page, home: new APPS[app].home(page, appLog), signIn: new APPS[app].signIn(page, appLog) };
    });
    for (const context of contexts) await context.close();
  },
});

export { expect };
