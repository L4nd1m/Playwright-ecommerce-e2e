import { expect, test } from '../../src/fixtures/test';

/**
 * Visual regression: compares screenshots against committed baselines.
 * Baselines are OS-specific (font rendering differs), so they are generated per platform.
 * Update them with: npm run visual:update
 */
test.describe('Visual regression', { tag: '@visual' }, () => {
  test.beforeEach(async ({ page }) => {
    // Hide floating widgets that are not part of the pages under test.
    await page.addInitScript(() => {
      const style = document.createElement('style');
      style.textContent = '[data-test="chat-toggle"], [data-test="live-activity-toggle"] { display: none !important; }';
      document.addEventListener('DOMContentLoaded', () => document.head.appendChild(style));
    });
  });

  test('login page', async ({ page, loginPage }) => {
    await loginPage.goto();
    await expect(loginPage.submitButton).toBeVisible();

    await expect(page).toHaveScreenshot('login-page.png', { fullPage: true });
  });

  test('login form with validation errors', async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.submitButton.click();
    await expect(loginPage.errors.first()).toBeVisible();

    await expect(page.getByTestId('login-form')).toHaveScreenshot('login-form-errors.png');
  });

  test('product detail page', async ({ page, productPage }) => {
    await page.goto('/');
    await page.getByTestId('search-query').fill('Combination Pliers');
    await page.getByTestId('search-submit').click();
    await page.locator('a[data-test^="product-"]').first().click();
    await expect(productPage.name).toHaveText('Combination Pliers');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('product-detail.png', {
      // Related products are random, so they are masked.
      mask: [page.locator('.card-deck, [data-test="related-products"]')],
    });
  });

  test('search results grid', async ({ page, homePage }) => {
    await homePage.goto();
    await homePage.search('pliers');
    await expect(homePage.productCards).toHaveCount(4);
    await page.waitForLoadState('networkidle');

    await expect(page.getByTestId('search_completed')).toHaveScreenshot('search-results-pliers.png');
  });
});
