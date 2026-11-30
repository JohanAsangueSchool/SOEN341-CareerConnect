import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The AI evaluation (`npm run test:ai-eval`) calls the real Gemini API, so it
// is kept apart from the unit tests. It reads GEMINI_API_KEY from App/.env
// locally, like the Playwright config; in CI it comes from a secret.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
    resolve: {
        // The same aliases as vitest.config.mts.
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
            'server-only': fileURLToPath(new URL('./tests/unit/server-only.ts', import.meta.url)),
        },
    },
    test: {
        include: ['tests/ai-eval/**/*.eval.ts'],
        environment: 'node',
        // Up to three free-tier models, 25 s each, per case.
        testTimeout: 90_000,
        // One request at a time, to stay inside the free tier's rate limit.
        fileParallelism: false,
    },
});
