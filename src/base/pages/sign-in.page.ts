import type { Account } from '@models/app.types';
import { BasePage } from './base.page';

/**
 * Base for each app's sign-in page. Every app has its own login page and users, but the steps are the same:
 * enter the username, enter the password (as a secret), submit. Apps override the locators that differ.
 */
export abstract class SignInPage extends BasePage {
  protected readonly path: string = '/';
  readonly username = this.page.getByLabel(/user ?name|email/i);
  readonly password = this.page.getByLabel(/password/i);
  readonly submit = this.page.getByRole('button', { name: /sign in|log in|login/i });
  /** Error shown after a failed sign-in. */
  readonly error = this.page.getByRole('alert');
  protected readonly readyLocator = this.submit;

  async signIn(account: Account): Promise<void> {
    this.log.info(`Sign in as ${account.persona} (${account.username})`);
    await this.username.fill(account.username);
    await this.fillSecret(this.password, account.password());
    await this.submit.click();
  }

  /** Attempts a sign-in with a generated wrong password (never a real secret). */
  async signInWithWrongPassword(username: string, wrongPassword: string): Promise<void> {
    this.log.info(`Sign in as ${username} with a wrong password`);
    await this.username.fill(username);
    await this.fillSecret(this.password, wrongPassword);
    await this.submit.click();
  }
}
