# E2E E-Commerce Automation Suite

End-to-end test automation for a full online-shop journey: **login → search → cart → checkout → payment**,
built with **Playwright + TypeScript**, the **Page Object Model**, **CSV data-driven tests** and **visual regression**.

The application under test is [Practice Software Testing – Toolshop](https://github.com/testsmith-io/practice-software-testing),
an open-source demo shop (Angular UI + Laravel API) that runs locally with Docker, so the suite has no dependency
on a shared public environment.

## What is covered

| Area | Spec | Highlights |
|---|---|---|
| Authentication | `tests/e2e/login.spec.ts` | 6 data-driven scenarios from CSV (valid, wrong password, unknown user, empty and malformed fields) + sign-out |
| Search & sort | `tests/e2e/search.spec.ts` | Data-driven search terms with expected counts, empty state, reset, sort by price and name |
| Cart | `tests/e2e/cart.spec.ts` | Badge and totals, multi-item sum, quantity change, removal, **eco-discount business rule incl. the 50% boundary** |
| Checkout & payment | `tests/e2e/checkout.spec.ts` | 4 full journeys from CSV (cash on delivery, buy-now-pay-later 3x/12x, gift card) across NL/BR/DE/US addresses; disabled confirm; server-side address validation (422) |
| Visual regression | `tests/visual/visual.spec.ts` | Screenshot comparison of login page, form errors, product detail (dynamic area masked) and search grid |

**31 tests**. The full suite passed 5 consecutive times (`--repeat-each=5`, 156/156) before this was published.

## Architecture

```
├── docker-compose.yml          # application under test (UI :4200, API :8091)
├── playwright.config.ts        # projects: setup → chromium (authenticated), visual
├── src/
│   ├── pages/                  # Page Object Model
│   │   ├── BasePage.ts         #   shared navigation + header component
│   │   ├── components/Header.ts
│   │   ├── LoginPage.ts  AccountPage.ts  HomePage.ts  ProductPage.ts  CheckoutPage.ts
│   ├── fixtures/test.ts        # custom `test` that injects page objects as fixtures
│   └── utils/                  # CSV reader, typed env config
├── test-data/                  # CSV files that drive the data-driven tests
└── tests/
    ├── auth.setup.ts           # logs in once, saves storageState for all e2e tests
    ├── e2e/                    # functional specs
    └── visual/                 # screenshot specs + committed baselines
```

Design choices:

- **Page objects expose locators and intent-level actions** (`addToCart(2)`, `confirmOrder()`); assertions stay in the specs.
- **Fixtures instead of `new Page(page)`** in every test (`async ({ homePage, checkoutPage }) => …`).
- **`data-test` attributes** as the selector strategy (`testIdAttribute: 'data-test'`), with role/text locators only for content.
- **Log in once** through a `setup` project and reuse the session via `storageState`; login specs opt out to start logged out.
- **Wait for the network, not for time.** No `waitForTimeout` anywhere. Actions that trigger API calls wait for that specific response.
- **Tags** (`@smoke`, `@auth`, `@search`, `@cart`, `@checkout`, `@visual`) so CI can run subsets (`npm run test:smoke`).

## Findings while building the suite

Making the suite stable meant understanding the application, not adding retries. These are the issues found and how they were handled:

1. **Silent order failure.** The UI swallows errors from `POST /invoices`: the order is not created and the user gets no message.
   `CheckoutPage.confirmOrder()` now asserts on that response, so a failure reports the API's real error instead of a generic timeout.
2. **Address auto-fill race → intermittent 422.** Entering country + postcode + house number triggers a debounced `GET /postcode-lookup`
   that overwrites street/city/state. The API then validates city/state against its own lookup. Typing city/state by hand raced with the
   auto-fill and failed in about 1 of 20 runs. Fix: test the way a user does (enter the postcode, wait for the lookup, assert the auto-filled
   values). A separate negative test changes the lookup response with `page.route` to prove the API rejects a mismatched city.
3. **Stale catalogue overwrites search results.** Searching before the initial product list finished loading let the late response replace
   the results ("Searched for: saw", but 45 products). `HomePage.goto()` waits for the grid and `search()` waits for its own response.
4. **Undocumented business rule.** Prices on the product page and in the cart differ for eco products. The API's `InvoiceService` applies
   **5% off when more than 50% of the products are eco-friendly**. This is now covered, including the exactly-50% boundary (no discount).
5. The catalogue and search use the HTTP **`QUERY`** method with a JSON body, not `GET`, so the network waits match on method and body.

## Running locally

Prerequisites: Node.js 20+, Docker.

```bash
npm install
npx playwright install chromium
cp .env.example .env

npm run app:up          # starts the shop and seeds the database (first run pulls images)
npm test                # whole suite
npm run test:smoke      # @smoke subset
npm run test:visual     # screenshot comparison only
npm run test:ui         # Playwright UI mode
npm run report          # open the last HTML report
npm run app:down        # stop and remove the shop
```

### Visual baselines

Screenshot baselines depend on the OS because fonts render differently. The committed baselines are `*-win32.png`.
To create them for your platform, run `npm run visual:update` and review the images before committing.

## Test data

Data-driven specs read `test-data/*.csv`. Adding a row adds a test, with no code change:

```csv
case,searchTerm,product,quantity,country,postalCode,houseNumber,paymentMethod,installments,giftCardNumber,validationCode
cash on delivery - Netherlands,pliers,Combination Pliers,1,NL,1012AB,10,cash-on-delivery,,,
```

Accounts are the demo users seeded by the application itself (see `.env.example`). The suite uses no real personal or payment data.

## Roadmap

- [ ] GitHub Actions pipeline: `@smoke` on pull requests, full suite on `main`, Allure report
- [ ] API + UI hybrid checks (verify cart/invoice state through the API)
- [ ] Flaky-test tracking and reporting
