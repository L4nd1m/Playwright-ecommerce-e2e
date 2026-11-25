import { expect, test } from '../../src/fixtures/test';
import { readCsv } from '../../src/utils/csv';

type SearchRow = { term: string; expectedCount: string; mustContain: string };
const scenarios = readCsv<SearchRow>('search-scenarios.csv');

test.describe('Product search', () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.goto();
    await expect(homePage.productCards.first()).toBeVisible();
  });

  for (const row of scenarios) {
    test(`search for "${row.term}" returns ${row.expectedCount} products`, { tag: '@search' }, async ({ homePage }) => {
      await homePage.search(row.term);

      await expect(homePage.searchCaption).toContainText(row.term);
      await expect(homePage.productCards).toHaveCount(Number(row.expectedCount));
      expect(await homePage.getProductNames()).toContain(row.mustContain);
      for (const name of await homePage.getProductNames()) {
        expect(name.toLowerCase()).toContain(row.term.toLowerCase());
      }
    });
  }

  test('search with no matches shows an empty state', { tag: '@search' }, async ({ homePage }) => {
    await homePage.search('xyz-no-such-product');

    await expect(homePage.productCards).toHaveCount(0);
    await expect(homePage.noResults).toBeVisible();
  });

  test('reset clears the search and restores the catalogue', { tag: '@search' }, async ({ homePage }) => {
    const fullCatalogue = await homePage.getProductNames();
    await homePage.search('pliers');
    await expect(homePage.productCards).toHaveCount(4);

    await homePage.searchResetButton.click();

    await expect(homePage.searchCaption).toBeHidden();
    await expect(homePage.productNames).toHaveText(fullCatalogue);
  });

  test('sort by price ascending orders the products', { tag: ['@smoke', '@search'] }, async ({ homePage }) => {
    await homePage.sortBy('price,asc');

    const prices = await homePage.getProductPrices();
    expect(prices.length).toBeGreaterThan(1);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  test('sort by name descending orders the products', { tag: '@search' }, async ({ homePage }) => {
    await homePage.sortBy('name,desc');

    const names = await homePage.getProductNames();
    expect(names).toEqual([...names].sort((a, b) => b.localeCompare(a)));
  });
});
