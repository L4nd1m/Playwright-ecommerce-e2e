import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export interface BillingAddress {
  country: string; // ISO code, e.g. "NL"
  postalCode: string; // must match the country's postcode format
  houseNumber: string;
}

/** Response of GET /postcode-lookup. */
export interface AddressLookupResult {
  street: string;
  house_number: string;
  city: string;
  state: string;
  country: string;
  postcode: string;
}

export type PaymentDetails =
  | { method: 'cash-on-delivery' }
  | { method: 'buy-now-pay-later'; installments: '3' | '6' | '9' | '12' }
  | { method: 'gift-card'; giftCardNumber: string; validationCode: string };

const toNumber = (price: string): number => Number(price.replace(/[^0-9.]/g, ''));

/**
 * The checkout is a 4-step wizard on a single URL:
 * 1. Cart  ->  2. Sign in (skipped when already logged in)  ->  3. Billing address  ->  4. Payment
 */
export class CheckoutPage extends BasePage {
  protected readonly path = '/checkout';

  // Step 1: cart
  readonly cartRows: Locator;
  readonly cartTotal: Locator;
  readonly subtotal: Locator;
  /** Only rendered when more than 50% of the products in the cart are eco-friendly. */
  readonly ecoDiscount: Locator;
  readonly proceedFromCart: Locator;
  readonly continueShopping: Locator;
  // Step 2: sign in
  readonly proceedFromSignIn: Locator;
  // Step 3: billing address
  readonly country: Locator;
  readonly postalCode: Locator;
  readonly houseNumber: Locator;
  readonly street: Locator;
  readonly city: Locator;
  readonly state: Locator;
  readonly proceedFromAddress: Locator;
  // Step 4: payment
  readonly paymentMethod: Locator;
  readonly installments: Locator;
  readonly giftCardNumber: Locator;
  readonly giftCardValidationCode: Locator;
  readonly confirmButton: Locator;
  readonly paymentSuccessMessage: Locator;
  readonly orderConfirmation: Locator;

  constructor(page: Page) {
    super(page);
    this.cartRows = page.locator('tbody tr').filter({ has: page.getByTestId('product-title') });
    this.cartTotal = page.getByTestId('cart-total');
    this.subtotal = page.locator('tr').filter({ hasText: 'Subtotal' }).locator('td').filter({ hasText: '$' });
    this.ecoDiscount = page.locator('tr').filter({ hasText: 'Eco-Friendly Discount' }).locator('td').filter({ hasText: '$' });
    this.proceedFromCart = page.getByTestId('proceed-1');
    this.continueShopping = page.getByTestId('continue-shopping');
    this.proceedFromSignIn = page.getByTestId('proceed-2');
    this.country = page.getByTestId('country');
    this.postalCode = page.getByTestId('postal_code');
    this.houseNumber = page.getByTestId('house_number');
    this.street = page.getByTestId('street');
    this.city = page.getByTestId('city');
    this.state = page.getByTestId('state');
    this.proceedFromAddress = page.getByTestId('proceed-3');
    this.paymentMethod = page.getByTestId('payment-method');
    this.installments = page.getByTestId('monthly_installments');
    this.giftCardNumber = page.getByTestId('gift_card_number');
    this.giftCardValidationCode = page.getByTestId('validation_code');
    this.confirmButton = page.getByTestId('finish');
    this.paymentSuccessMessage = page.getByTestId('payment-success-message');
    this.orderConfirmation = page.locator('#order-confirmation');
  }

  cartRow(productName: string): Locator {
    return this.cartRows.filter({ has: this.page.getByTestId('product-title').getByText(productName) });
  }

  async getCartTotal(): Promise<number> {
    return toNumber(await this.cartTotal.innerText());
  }

  /** Unit price charged in the cart (may differ from the product page, e.g. eco discount). */
  async getCartUnitPrice(productName: string): Promise<number> {
    return toNumber(await this.cartRow(productName).getByTestId('product-price').innerText());
  }

  async getLinePrices(): Promise<number[]> {
    return (await this.cartRows.getByTestId('line-price').allInnerTexts()).map(toNumber);
  }

  async getSubtotal(): Promise<number> {
    return toNumber(await this.subtotal.innerText());
  }

  /** Eco-friendly discount amount, or 0 when the discount does not apply. */
  async getEcoDiscount(): Promise<number> {
    await this.cartTotal.waitFor();
    return (await this.ecoDiscount.count()) > 0 ? toNumber(await this.ecoDiscount.innerText()) : 0;
  }

  async setQuantity(productName: string, quantity: number): Promise<void> {
    const input = this.cartRow(productName).getByTestId('product-quantity');
    await input.fill(String(quantity));
    await input.press('Tab'); // the cart updates on change/blur
  }

  async removeProduct(productName: string): Promise<void> {
    await this.cartRow(productName).locator('.btn-danger').click();
  }

  async proceedToSignIn(): Promise<void> {
    await this.proceedFromCart.click();
  }

  async proceedToAddress(): Promise<void> {
    await this.proceedFromSignIn.click();
    await this.street.waitFor();
  }

  /**
   * Fills the billing address the way a user does: country + postal code + house number,
   * then lets the app's postcode lookup fill in street, city and state.
   *
   * Why not type city/state ourselves? The API validates (POST /invoices -> 422) that city and state
   * match what the postcode lookup returns for that country + postcode. The lookup also fires on a
   * 300 ms debounce and overwrites those fields, so typing them races with it. Waiting for the lookup
   * and asserting the fields were filled is both deterministic and closer to real usage.
   */
  async fillBillingAddress(address: BillingAddress): Promise<AddressLookupResult> {
    const lookup = this.page.waitForResponse((r) => {
      const url = new URL(r.url());
      return (
        url.pathname === '/postcode-lookup' &&
        url.searchParams.get('postcode') === address.postalCode &&
        url.searchParams.get('house_number') === address.houseNumber &&
        r.ok()
      );
    });

    await this.country.selectOption(address.country);
    await this.postalCode.fill(address.postalCode);
    await this.houseNumber.fill(address.houseNumber);

    const result = (await (await lookup).json()) as AddressLookupResult;
    await expect(this.city).toHaveValue(result.city);
    await expect(this.state).toHaveValue(result.state);
    return result;
  }

  async proceedToPayment(): Promise<void> {
    await this.proceedFromAddress.click();
    await this.paymentMethod.waitFor();
  }

  async fillPayment(payment: PaymentDetails): Promise<void> {
    await this.paymentMethod.selectOption(payment.method);
    switch (payment.method) {
      case 'buy-now-pay-later':
        await this.installments.selectOption(payment.installments);
        break;
      case 'gift-card':
        await this.giftCardNumber.fill(payment.giftCardNumber);
        await this.giftCardValidationCode.fill(payment.validationCode);
        break;
    }
  }

  /**
   * First click validates the payment (POST /payment/check), second click places the order (POST /invoices).
   * The app silently swallows a failed /invoices call, so the response is checked here to give a clear error.
   */
  async confirmOrder(): Promise<string> {
    await this.confirmButton.click();
    await this.paymentSuccessMessage.waitFor();

    const invoiceResponse = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/invoices' && r.request().method() === 'POST',
    );
    await this.confirmButton.click();
    const response = await invoiceResponse;
    if (!response.ok()) {
      throw new Error(`POST /invoices failed with ${response.status()}: ${(await response.text()).slice(0, 300)}`);
    }

    await this.orderConfirmation.waitFor();
    return (await this.orderConfirmation.locator('span').innerText()).trim();
  }
}
