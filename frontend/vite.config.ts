import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The router plugin generates src/routeTree.gen.ts from src/routes, so it runs before React's.
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), tailwindcss()],
  // "@/..." imports, from the paths in tsconfig.app.json.
  resolve: { tsconfigPaths: true },
  // The browser talks to the dev server only, which passes /api on to the backend: the app and the
  // API share an origin, as they should in production, so the refresh token cookie (SameSite=Strict,
  // path /api/auth) works and CORS does not come into it. The preview server inherits this.
  // API_URL points it at another backend; the end-to-end tests run their own.
  server: { proxy: { '/api': process.env.API_URL ?? 'http://127.0.0.1:8000' } },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    // `pnpm test:coverage`, as CI runs it. Generated code and the tests' own helpers are left out.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/api/**', 'src/routeTree.gen.ts', 'src/test/**', 'src/**/*.test.{ts,tsx}'],
      reporter: ['text-summary', 'text', 'html'],
      skipFull: true,
      // A floor, not a target, as for the backend: raise it as coverage grows so it cannot quietly
      // drop. Below it, `pnpm test:coverage` fails.
      thresholds: { statements: 93, branches: 85, functions: 92, lines: 93 },
    },
  },
});
