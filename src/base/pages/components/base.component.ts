import type { Locator, Page } from '@playwright/test';
import type { Logger } from '@utils/logger';

/**
 * Base for reusable UI components (header, menus, modals, tables) that appear on several pages.
 * Components are scoped to a root locator and, like pages, expose locators and actions but no assertions.
 */
export abstract class BaseComponent {
  constructor(
    protected readonly page: Page,
    readonly root: Locator,
    protected readonly log: Logger,
  ) {}
}
