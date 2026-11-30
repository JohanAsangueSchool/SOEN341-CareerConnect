import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests only; the browser acceptance tests in tests/*.spec.ts run on Playwright
export default defineConfig({
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
            // `server-only` throws outside a React Server Component bundle; the
            // server modules are tested directly in Node, so it is a no-op here.
            'server-only': fileURLToPath(new URL('./tests/unit/server-only.ts', import.meta.url)),
        },
    },
    test: {
        include: ['tests/unit/**/*.test.ts'],
        environment: 'node',
        // `npm run test:coverage`: a summary in the log and an HTML report in coverage/.
        coverage: {
            provider: 'v8',
            include: ['src/**/*.{ts,tsx}'],
            reporter: ['text-summary', 'html'],
        },
    },
});
