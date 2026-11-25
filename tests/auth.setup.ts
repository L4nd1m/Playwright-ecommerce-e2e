import fs from 'fs';
import path from 'path';
import { STORAGE_STATE } from '../playwright.config';
import { expect, test as setup } from '../src/fixtures/test';
import { env } from '../src/utils/env';

setup('authenticate as customer', async ({ page, loginPage, accountPage }) => {
  await loginPage.goto();
  await loginPage.login(env.customer.email, env.customer.password);
  await expect(accountPage.title).toHaveText('My account');

  fs.mkdirSync(path.dirname(STORAGE_STATE), { recursive: true });
  await page.context().storageState({ path: STORAGE_STATE });
});
