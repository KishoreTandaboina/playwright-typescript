import { AppHeader } from '@components/app-header.component';
import { BasePage } from '@pages/base.page';

/** Retirement Benefits home page (the landing page after sign-in). Locators and actions only: assertions live in the specs. */
export class RetirementHomePage extends BasePage {
  protected readonly path = '/';
  /** Header shared by the client's apps: signed-in user, client name, sign-out. */
  readonly header = new AppHeader(this.page, this.page.getByRole('banner'), this.log);
  readonly heading = this.page.getByRole('heading', { level: 1 });
  readonly mainNavigation = this.page.getByRole('navigation', { name: /main/i });
  protected readonly readyLocator = this.heading;
}
