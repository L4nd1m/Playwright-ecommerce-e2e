import { expect, test } from '../../src/fixtures/test';

test.describe('Shopping cart', () => {
  test('adding a product updates the cart badge and the cart page', { tag: ['@smoke', '@cart'] }, async ({ homePage, productPage, checkoutPage }) => {
    await homePage.goto();
    await homePage.search('pliers');
    await homePage.openProduct('Combination Pliers');
    const unitPrice = await productPage.getUnitPrice();

    await productPage.addToCart(2);

    await expect(productPage.header.cartQuantity).toHaveText('2');
    await productPage.header.openCart();
    await expect(checkoutPage.cartRows).toHaveCount(1);
    expect(await checkoutPage.getCartTotal()).toBeCloseTo(unitPrice * 2, 2);
  });

  test('cart total is the sum of all line items', { tag: '@cart' }, async ({ homePage, productPage, checkoutPage }) => {
    const items = [
      { term: 'pliers', name: 'Slip Joint Pliers', qty: 1 },
      { term: 'hammer', name: 'Claw Hammer', qty: 3 },
    ];

    for (const item of items) {
      await homePage.goto();
      await homePage.search(item.term);
      await homePage.openProduct(item.name);
      await productPage.addToCart(item.qty);
    }

    await productPage.header.openCart();
    await expect(checkoutPage.cartRows.getByTestId('product-title')).toContainText(items.map((i) => i.name));

    const linePrices = await checkoutPage.getLinePrices();
    const sum = linePrices.reduce((total, price) => total + price, 0);
    const ecoDiscount = await checkoutPage.getEcoDiscount();
    expect(await checkoutPage.getCartTotal()).toBeCloseTo(sum - ecoDiscount, 2);
  });

  test('changing the quantity in the cart recalculates the total', { tag: '@cart' }, async ({ homePage, productPage, checkoutPage }) => {
    await homePage.goto();
    await homePage.search('pliers');
    await homePage.openProduct('Slip Joint Pliers');
    await productPage.addToCart(1);
    await productPage.header.openCart();
    const unitPrice = await checkoutPage.getCartUnitPrice('Slip Joint Pliers');

    await checkoutPage.setQuantity('Slip Joint Pliers', 4);

    await expect(checkoutPage.cartTotal).toHaveText(`$${(unitPrice * 4).toFixed(2)}`);
  });

  // Business rule (API InvoiceService): 5% eco discount when MORE than 50% of the products are eco-friendly.
  test.describe('eco-friendly discount', () => {
    test('applies 5% when all products are eco-friendly', { tag: '@cart' }, async ({ homePage, productPage, checkoutPage }) => {
      await homePage.goto();
      await homePage.search('saw');
      await homePage.openProduct('Wood Saw');
      await expect(productPage.ecoBadge).toBeVisible();
      await productPage.addToCart(1);
      await productPage.header.openCart();

      const subtotal = await checkoutPage.getSubtotal();
      await expect(checkoutPage.ecoDiscount).toHaveText(`- $${(subtotal * 0.05).toFixed(2)}`);
      expect(await checkoutPage.getCartTotal()).toBeCloseTo(subtotal * 0.95, 2);
    });

    test('does not apply when exactly 50% of products are eco-friendly', { tag: '@cart' }, async ({ homePage, productPage, checkoutPage }) => {
      for (const { term, name, eco } of [
        { term: 'saw', name: 'Wood Saw', eco: true },
        { term: 'pliers', name: 'Combination Pliers', eco: false },
      ]) {
        await homePage.goto();
        await homePage.search(term);
        await homePage.openProduct(name);
        await expect(productPage.ecoBadge).toHaveCount(eco ? 1 : 0);
        await productPage.addToCart(1);
      }
      await productPage.header.openCart();
      await expect(checkoutPage.cartRows).toHaveCount(2);

      await expect(checkoutPage.ecoDiscount).toHaveCount(0);
      const sum = (await checkoutPage.getLinePrices()).reduce((a, b) => a + b, 0);
      expect(await checkoutPage.getCartTotal()).toBeCloseTo(sum, 2);
    });
  });

  test('removing the only product empties the cart', { tag: '@cart' }, async ({ homePage, productPage, checkoutPage }) => {
    await homePage.goto();
    await homePage.search('pliers');
    await homePage.openProduct('Pliers');
    await productPage.addToCart(1);
    await productPage.header.openCart();

    await checkoutPage.removeProduct('Pliers');

    await expect(checkoutPage.cartRows).toHaveCount(0);
    await expect(checkoutPage.proceedFromCart).toBeHidden();
  });
});
