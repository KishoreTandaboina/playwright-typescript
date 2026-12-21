import type { Locator, Page } from '@playwright/test';
import type { Logger } from '@utils/logger';

/**
 * Base for page objects: navigation, readiness waiting and shared helpers.
 * Page objects encapsulate locators and user interactions only. Assertions belong in the specs, so the same
 * page object serves positive and negative tests (enforced by ESLint: no `expect` import under src/base/pages).
 */
export abstract class BasePage {
  /** Path relative to baseURL. */
  protected abstract readonly path: string;
  /** An element that is visible once the page is ready for interaction. */
  protected abstract readonly readyLocator: Locator;

  constructor(
    readonly page: Page,
    protected readonly log: Logger,
  ) {}

  /** Navigates to the page and waits until it is ready. */
  async open(): Promise<this> {
    this.log.info(`Open ${this.constructor.name} (${this.path})`);
    await this.page.goto(this.path, { waitUntil: 'domcontentloaded' });
    await this.waitForReady();
    return this;
  }

  /** Synchronisation, not verification: waits for the page's ready element (fails with a timeout if it never appears). */
  async waitForReady(): Promise<this> {
    await this.readyLocator.waitFor({ state: 'visible' });
    return this;
  }

  /**
   * Enters a secret without it appearing in step titles (Playwright titles fill() steps `Fill "<value>"`,
   * which reaches the HTML and Allure reports). Uses the native value setter and input/change events,
   * so React/Angular/Vue controlled inputs update their state.
   */
  protected async fillSecret(locator: Locator, value: string): Promise<void> {
    await locator.click();
    const length = await locator.evaluate((el, secret) => {
      const input = el as HTMLInputElement;
      // The prototype's native setter bypasses framework value tracking, so React/Vue see the change.
      const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, 'value');
      // eslint-disable-next-line @typescript-eslint/unbound-method -- invoked with an explicit receiver
      if (descriptor?.set) Reflect.apply(descriptor.set, input, [secret]);
      else input.value = secret;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return input.value.length;
    }, value);
    if (length !== value.length)
      throw new Error('The secret field did not accept the value (length mismatch).');
  }

  /** Returns the numeric value in a text such as "Total: $32.39". */
  protected async money(locator: Locator): Promise<number> {
    const text = (await locator.textContent()) ?? '';
    const match = text.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
    if (!match) throw new Error(`No amount found in '${text}'`);
    return Number(match[0]);
  }
}
