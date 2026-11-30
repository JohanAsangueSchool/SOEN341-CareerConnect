import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests only; the browser acceptance tests in tests/*.spec.ts run on Playwright
export default defineConfig({
    resolve: {
        alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    test: {
        include: ['tests/unit/**/*.test.ts'],
        environment: 'node',
    },
});
