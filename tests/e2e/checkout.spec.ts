import { type PaymentDetails } from '../../src/pages/CheckoutPage';
import { expect, test } from '../../src/fixtures/test';
import { readCsv } from '../../src/utils/csv';

type CheckoutRow = {
  case: string;
  searchTerm: string;
  product: string;
  quantity: string;
  country: string;
  postalCode: string;
  houseNumber: string;
  paymentMethod: string;
  installments: string;
  giftCardNumber: string;
  validationCode: string;
};

function toPayment(row: CheckoutRow): PaymentDetails {
  switch (row.paymentMethod) {
    case 'cash-on-delivery':
      return { method: 'cash-on-delivery' };
    case 'buy-now-pay-later':
      return { method: 'buy-now-pay-later', installments: row.installments as '3' | '6' | '9' | '12' };
    case 'gift-card':
      return { method: 'gift-card', giftCardNumber: row.giftCardNumber, validationCode: row.validationCode };
    default:
      throw new Error(`Unsupported payment method in CSV: "${row.paymentMethod}"`);
  }
}

const scenarios = readCsv<CheckoutRow>('checkout-scenarios.csv');

test.describe('Checkout: full purchase journey', () => {
  for (const [index, row] of scenarios.entries()) {
    // The first scenario is the happy path that runs on every PR.
    const tags = index === 0 ? ['@smoke', '@checkout'] : ['@checkout'];

    test(`${row.case}`, { tag: tags }, async ({ homePage, productPage, checkoutPage }) => {
      const quantity = Number(row.quantity);

      await test.step('search and open the product', async () => {
        await homePage.goto();
        await homePage.search(row.searchTerm);
        await homePage.openProduct(row.product);
        await expect(productPage.name).toContainText(row.product);
      });

      await test.step(`add ${quantity} to the cart`, async () => {
        await productPage.addToCart(quantity);
        await expect(productPage.header.cartQuantity).toHaveText(String(quantity));
      });

      await test.step('review the cart', async () => {
        await productPage.header.openCart();
        await expect(checkoutPage.cartRow(row.product)).toBeVisible();
        const cartUnitPrice = await checkoutPage.getCartUnitPrice(row.product);
        const ecoDiscount = await checkoutPage.getEcoDiscount();
        expect(await checkoutPage.getCartTotal()).toBeCloseTo(cartUnitPrice * quantity - ecoDiscount, 2);
        await checkoutPage.proceedToSignIn();
        await checkoutPage.proceedToAddress(); // already signed in via storageState
      });

      await test.step('fill in the billing address (city/state come from the postcode lookup)', async () => {
        await checkoutPage.fillBillingAddress({
          country: row.country,
          postalCode: row.postalCode,
          houseNumber: row.houseNumber,
        });
        await checkoutPage.proceedToPayment();
      });

      await test.step(`pay with ${row.paymentMethod}`, async () => {
        await checkoutPage.fillPayment(toPayment(row));
        const invoiceNumber = await checkoutPage.confirmOrder();
        expect(invoiceNumber).toMatch(/^INV-\d+$/);
        test.info().annotations.push({ type: 'invoice', description: invoiceNumber });
      });
    });
  }

  test.describe('validation', () => {
    test.beforeEach(async ({ homePage, productPage, checkoutPage }) => {
      await homePage.goto();
      await homePage.search('pliers');
      await homePage.openProduct('Combination Pliers');
      await productPage.addToCart(1);
      await productPage.header.openCart();
      await checkoutPage.proceedToSignIn();
      await checkoutPage.proceedToAddress();
    });

    test('payment cannot be confirmed without choosing a method', { tag: '@checkout' }, async ({ checkoutPage }) => {
      await checkoutPage.fillBillingAddress({ country: 'NL', postalCode: '1012AB', houseNumber: '10' });
      await checkoutPage.proceedToPayment();

      await expect(checkoutPage.confirmButton).toBeDisabled();
    });

    test('order is rejected when the city does not match the postcode', { tag: '@checkout' }, async ({ page, checkoutPage }) => {
      // Tamper with the lookup response the browser sees, so the UI fills a wrong city.
      // The API re-validates against its own (untampered) lookup and must reject the order.
      await page.route('**/postcode-lookup?**', async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, json: { ...(await response.json()), city: 'Some Other City' } });
      });
      await checkoutPage.fillBillingAddress({ country: 'NL', postalCode: '1012AB', houseNumber: '10' });
      await expect(checkoutPage.city).toHaveValue('Some Other City');
      await checkoutPage.proceedToPayment();
      await checkoutPage.fillPayment({ method: 'cash-on-delivery' });

      await checkoutPage.confirmButton.click();
      await expect(checkoutPage.paymentSuccessMessage).toBeVisible();
      const invoice = page.waitForResponse((r) => new URL(r.url()).pathname === '/invoices' && r.request().method() === 'POST');
      await checkoutPage.confirmButton.click();

      const response = await invoice;
      expect(response.status()).toBe(422);
      expect((await response.json()).billing_country[0]).toContain('city does not belong to the selected country');
      await expect(checkoutPage.orderConfirmation).toBeHidden();

      // A debounced duplicate lookup may still be in flight; don't let its handler outlive the test.
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    });
  });
});
