import type { SupabaseClient } from '@supabase/supabase-js';
import { vi } from 'vitest';

// A small stand-in for the Supabase client, for unit tests of the API wrappers.
// Every query builder call is recorded, and awaiting a query gives the result
// set for its table. Not a test file itself (see vitest.config.mts).

export type Result = {
    data?: unknown;
    error?: { message: string; code?: string } | null;
    status?: number;
    count?: number | null;
};

export type Call = { table: string; method: string; args: unknown[] };

const BUILDER_METHODS = [
    'select',
    'insert',
    'update',
    'delete',
    'eq',
    'neq',
    'in',
    'or',
    'order',
    'limit',
    'single',
    'maybeSingle',
] as const;

export function mockSupabase({
    userId = 'user-1',
    userEmail = 'user@example.test',
    auth = {},
    tables = {},
    rpc = {},
    storage = {},
}: {
    userId?: string | null;
    userEmail?: string;
    auth?: { signIn?: Result; signUp?: Result; updateUser?: Result };
    tables?: Record<string, Result | Result[]>;
    rpc?: Record<string, Result>;
    storage?: {
        upload?: Result;
        remove?: Result;
        createSignedUrls?: Result;
        download?: Result;
        publicUrl?: string;
    };
} = {}) {
    const calls: Call[] = [];
    const used: Record<string, number> = {};

    // A table given a list of results answers each query on it in turn
    function nextResult(table: string): Result {
        const configured = tables[table] ?? {};
        if (!Array.isArray(configured)) return configured;
        const index = used[table] ?? 0;
        used[table] = index + 1;
        return configured[Math.min(index, configured.length - 1)] ?? {};
    }

    function builder(table: string) {
        const query: Record<string, unknown> = {};
        for (const method of BUILDER_METHODS) {
            query[method] = (...args: unknown[]) => {
                calls.push({ table, method, args });
                return query;
            };
        }
        query.then = (
            resolve: (value: unknown) => unknown,
            reject: (reason: unknown) => unknown,
        ) => {
            const {
                data = null,
                error = null,
                status = error ? 400 : 200,
                count = null,
            } = nextResult(table);
            return Promise.resolve({ data, error, status, count }).then(resolve, reject);
        };
        return query;
    }

    const bucket = {
        upload: vi.fn(async () => ({ data: {}, error: null, ...storage.upload })),
        remove: vi.fn(async () => ({ data: [], error: null, ...storage.remove })),
        createSignedUrls: vi.fn(async () => ({
            data: [],
            error: null,
            ...storage.createSignedUrls,
        })),
        download: vi.fn(async () => ({ data: null, error: null, ...storage.download })),
        getPublicUrl: vi.fn((path: string) => ({
            data: { publicUrl: storage.publicUrl ?? `https://example.test/${path}` },
        })),
    };

    const client = {
        auth: {
            getClaims: vi.fn(async () =>
                userId
                    ? { data: { claims: { sub: userId } }, error: null }
                    : { data: null, error: null },
            ),
            getUser: vi.fn(async () => ({
                data: { user: userId ? { id: userId, email: userEmail } : null },
                error: null,
            })),
            signInWithPassword: vi.fn(async () => ({ data: {}, error: null, ...auth.signIn })),
            signUp: vi.fn(async () => ({ data: {}, error: null, ...auth.signUp })),
            updateUser: vi.fn(async () => ({ data: {}, error: null, ...auth.updateUser })),
        },
        from: vi.fn((table: string) => builder(table)),
        rpc: vi.fn(async (name: string) => {
            const { data = null, error = null, status = error ? 400 : 200 } = rpc[name] ?? {};
            return { data, error, status };
        }),
        storage: { from: vi.fn(() => bucket) },
    };

    /** The recorded calls for one table, as [method, ...args]. */
    function callsOn(table: string) {
        return calls.filter((call) => call.table === table).map((c) => [c.method, ...c.args]);
    }

    return { client: client as unknown as SupabaseClient, raw: client, bucket, calls, callsOn };
}
