import { type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export type SortOption = 'name,asc' | 'name,desc' | 'price,asc' | 'price,desc';

/** Product catalogue: search, sort and the product grid. */
export class HomePage extends BasePage {
  protected readonly path = '/';

  readonly searchInput: Locator;
  readonly searchButton: Locator;
  readonly searchResetButton: Locator;
  readonly searchCaption: Locator;
  readonly searchResultCount: Locator;
  readonly sortSelect: Locator;
  readonly productCards: Locator;
  readonly productNames: Locator;
  readonly productPrices: Locator;
  readonly noResults: Locator;

  constructor(page: Page) {
    super(page);
    this.searchInput = page.getByTestId('search-query');
    this.searchButton = page.getByTestId('search-submit');
    this.searchResetButton = page.getByTestId('search-reset');
    this.searchCaption = page.getByTestId('search-caption');
    this.searchResultCount = page.getByTestId('search-result-count');
    this.sortSelect = page.getByTestId('sort');
    this.productCards = page.locator('a[data-test^="product-"]');
    this.productNames = this.productCards.getByTestId('product-name');
    this.productPrices = this.productCards.getByTestId('product-price');
    this.noResults = page.getByTestId('no-results');
  }

  /**
   * Waits for the initial catalogue to render. Without this, a search can be submitted while the
   * initial product request is still in flight; its late response then overwrites the search results.
   */
  override async goto(): Promise<void> {
    await super.goto();
    await this.productCards.first().waitFor();
  }

  async search(term: string): Promise<void> {
    // Search is sent as HTTP QUERY /products/search with the term in the JSON body.
    const searchResponse = this.page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === '/products/search' &&
        r.request().postDataJSON()?.q === term &&
        r.ok(),
    );
    await this.searchInput.fill(term);
    await this.searchButton.click();
    await searchResponse;
    await this.page.getByTestId('search-term').filter({ hasText: term }).waitFor();
  }

  /** The catalogue is fetched with the HTTP QUERY method (filters in the body), not GET. */
  async sortBy(option: SortOption): Promise<void> {
    const response = this.page.waitForResponse(
      (r) => r.request().method() === 'QUERY' && new URL(r.url()).pathname === '/products' && r.ok(),
    );
    await this.sortSelect.selectOption(option);
    await response;
  }

  async openProduct(name: string): Promise<void> {
    await this.productCards.filter({ has: this.page.getByTestId('product-name').getByText(name, { exact: true }) }).click();
    await this.page.waitForURL('**/product/**');
  }

  async getProductNames(): Promise<string[]> {
    return (await this.productNames.allInnerTexts()).map((n) => n.trim());
  }

  async getProductPrices(): Promise<number[]> {
    return (await this.productPrices.allInnerTexts()).map((p) => Number(p.replace(/[^0-9.]/g, '')));
  }
}
