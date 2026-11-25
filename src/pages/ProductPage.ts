import { type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export class ProductPage extends BasePage {
  protected readonly path = '/product';

  /** Product title; eco-friendly products also contain an "ECO" badge inside it. */
  readonly name: Locator;
  readonly ecoBadge: Locator;
  readonly unitPrice: Locator;
  readonly quantityInput: Locator;
  readonly increaseQuantityButton: Locator;
  readonly decreaseQuantityButton: Locator;
  readonly addToCartButton: Locator;
  readonly toast: Locator;

  constructor(page: Page) {
    super(page);
    this.name = page.getByTestId('product-name');
    this.ecoBadge = this.name.getByText('ECO', { exact: true });
    this.unitPrice = page.getByTestId('unit-price');
    this.quantityInput = page.getByTestId('quantity');
    this.increaseQuantityButton = page.getByTestId('increase-quantity');
    this.decreaseQuantityButton = page.getByTestId('decrease-quantity');
    this.addToCartButton = page.getByTestId('add-to-cart');
    this.toast = page.getByRole('alert');
  }

  async gotoProduct(id: string): Promise<void> {
    await this.page.goto(`${this.path}/${id}`);
  }

  async getUnitPrice(): Promise<number> {
    return Number((await this.unitPrice.innerText()).replace(/[^0-9.]/g, ''));
  }

  async setQuantity(quantity: number): Promise<void> {
    await this.quantityInput.fill(String(quantity));
  }

  /** Adds the current product and waits until the cart API call succeeds. */
  async addToCart(quantity = 1): Promise<void> {
    await this.setQuantity(quantity);
    const cartResponse = this.page.waitForResponse(
      (r) => /\/carts\/[^/]+$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST' && r.ok(),
    );
    await this.addToCartButton.click();
    await cartResponse;
  }
}
