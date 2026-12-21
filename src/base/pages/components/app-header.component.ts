import { BaseComponent } from './base.component';

/**
 * Header shared by the client's applications: who is signed in, for which client, and sign-out. Each app's pages
 * create it with the header's root, e.g. new AppHeader(page, page.getByRole('banner'), log).
 */
export class AppHeader extends BaseComponent {
  /** Name of the signed-in user. */
  readonly userName = this.root.getByTestId('user-name');
  /** Name of the client (employer) the signed-in user belongs to. */
  readonly clientName = this.root.getByTestId('client-name');
  readonly signOutButton = this.root.getByRole('button', { name: /sign out|log out/i });

  async signOut(): Promise<void> {
    this.log.info('Sign out');
    await this.signOutButton.click();
  }
}
