/** Typed access to environment variables, with defaults that match the local docker-compose setup. */
export const env = {
  baseUrl: process.env.BASE_URL ?? 'http://localhost:4200',
  apiUrl: process.env.API_URL ?? 'http://localhost:8091',
  customer: {
    email: process.env.CUSTOMER_EMAIL ?? 'customer@practicesoftwaretesting.com',
    password: process.env.CUSTOMER_PASSWORD ?? 'welcome01',
  },
};
