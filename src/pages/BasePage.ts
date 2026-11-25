import { type Page } from '@playwright/test';
import { Header } from './components/Header';

/** Common behaviour for every page object: navigation and the shared header. */
export abstract class BasePage {
  readonly header: Header;

  /** Path relative to baseURL, e.g. "/auth/login". */
  protected abstract readonly path: string;

  constructor(protected readonly page: Page) {
    this.header = new Header(page);
  }

  async goto(): Promise<void> {
    await this.page.goto(this.path);
  }
}
