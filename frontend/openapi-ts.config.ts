import { defineConfig } from '@hey-api/openapi-ts';

// Generates src/api from the backend's schema; `pnpm generate:api` exports the schema first.
export default defineConfig({
  input: './openapi.json',
  output: 'src/api',
  plugins: ['@hey-api/client-fetch', 'zod', '@tanstack/react-query'],
});
