import { expect, test } from '../../src/fixtures/test';
import { readCsv } from '../../src/utils/csv';

type LoginRow = { case: string; email: string; password: string; expected: string };
const scenarios = readCsv<LoginRow>('login-scenarios.csv');

test.describe('Login', () => {
  // These tests exercise the login form itself, so they start logged out.
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const row of scenarios) {
    const tags = row.expected === 'success' ? ['@smoke', '@auth'] : ['@auth'];

    test(`${row.case}`, { tag: tags }, async ({ loginPage, accountPage }) => {
      await loginPage.goto();
      await loginPage.login(row.email, row.password);

      if (row.expected === 'success') {
        await expect(accountPage.title).toHaveText('My account');
        await expect(accountPage.header.userMenu).toBeVisible();
      } else {
        await expect(loginPage.errorMessage(row.expected)).toBeVisible();
        await expect(loginPage.header.signInLink).toBeVisible();
      }
    });
  }

  test('user can sign out', { tag: '@auth' }, async ({ page, loginPage, accountPage }) => {
    await loginPage.goto();
    await loginPage.login('customer3@practicesoftwaretesting.com', 'pass123');
    await expect(accountPage.title).toHaveText('My account');

    await accountPage.header.signOut();

    await expect(page).toHaveURL(/\/auth\/login/);
    await expect(loginPage.header.signInLink).toBeVisible();
  });
});
