import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The route guards that run before every page (lib/supabase/proxy.ts), and the
// Supabase client factories. @supabase/ssr is replaced, so no request is sent.

type Cookie = { name: string; value: string; options?: object };
type CookieAdapter = {
    getAll: () => Cookie[];
    setAll: (cookies: Cookie[], headers?: Record<string, string>) => void;
};

const ssr = vi.hoisted(() => ({
    user: null as { id: string } | null,
    accountType: null as string | null,
    adapter: null as CookieAdapter | null,
    // Cookies Supabase refreshes while reading the session, if any
    refresh: null as Cookie[] | null,
    createServerClient: vi.fn(),
    createBrowserClient: vi.fn(() => ({ kind: 'browser' })),
}));

vi.mock('@supabase/ssr', () => ({
    createBrowserClient: ssr.createBrowserClient,
    createServerClient: ssr.createServerClient.mockImplementation(
        (_url: string, _key: string, { cookies }: { cookies: CookieAdapter }) => {
            ssr.adapter = cookies;
            return {
                auth: {
                    getUser: async () => {
                        if (ssr.refresh)
                            cookies.setAll(ssr.refresh, { 'cache-control': 'no-store' });
                        return { data: { user: ssr.user } };
                    },
                },
                from: () => {
                    const query = {
                        select: () => query,
                        eq: () => query,
                        single: async () => ({
                            data: ssr.accountType ? { account_type: ssr.accountType } : null,
                        }),
                    };
                    return query;
                },
            };
        },
    ),
}));

const cookieStore = vi.hoisted(() => ({
    getAll: vi.fn(() => [{ name: 'sb', value: '1' }]),
    set: vi.fn(),
}));
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

// A real client opens a realtime socket, which older Node versions lack
const supabaseJs = vi.hoisted(() => ({ createClient: vi.fn(() => ({ kind: 'admin' })) }));
vi.mock('@supabase/supabase-js', () => supabaseJs);

const { updateSession } = await import('@/lib/supabase/proxy');
const { proxy, config } = await import('@/proxy');

function request(path: string) {
    return new NextRequest(new URL(path, 'http://localhost:3000'));
}

/** Where the guard sends the visitor, or null when the page is allowed. */
async function destination(path: string) {
    const response = await updateSession(request(path));
    const location = response.headers.get('location');
    return location ? new URL(location).pathname : null;
}

function signedInAs(accountType: string | null) {
    ssr.user = { id: 'u-1' };
    ssr.accountType = accountType;
}

beforeEach(() => {
    ssr.user = null;
    ssr.accountType = null;
    ssr.refresh = null;
});

describe('signed out', () => {
    it.each(['/', '/jobs', '/resumes', '/applications/a-1/resume', '/candidates'])(
        'sends %s to the sign-in page',
        async (path) => {
            expect(await destination(path)).toBe('/signin');
        },
    );

    it.each(['/signin', '/signup'])('lets a visitor open %s', async (path) => {
        expect(await destination(path)).toBeNull();
    });
});

describe('signed in', () => {
    it.each(['/signin', '/signup'])('sends a signed-in user from %s to home', async (path) => {
        signedInAs('Worker');
        expect(await destination(path)).toBe('/');
    });

    it.each([
        '/',
        '/jobs',
        '/jobs/j-1',
        '/applications',
        '/resumes',
        '/resumes/edit',
        '/saved-jobs',
        '/notifications',
    ])('lets a Worker open %s', async (path) => {
        signedInAs('Worker');
        expect(await destination(path)).toBeNull();
    });

    it.each([
        ['/jobs/edit', '/jobs'],
        ['/jobs/edit?id=j-1', '/jobs'],
        ['/dashboard', '/'],
        ['/candidates', '/'],
        ['/candidates/favorites', '/'],
    ])('keeps a Worker out of %s, sending them to %s', async (path, to) => {
        signedInAs('Worker');
        expect(await destination(path)).toBe(to);
    });

    it.each(['/', '/jobs', '/jobs/edit', '/dashboard', '/candidates', '/applications/a-1/resume'])(
        'lets a Recruiter open %s',
        async (path) => {
            signedInAs('Recruiter');
            expect(await destination(path)).toBeNull();
        },
    );

    it.each(['/resumes', '/resumes/edit', '/saved-jobs'])(
        'keeps a Recruiter out of the Worker page %s',
        async (path) => {
            signedInAs('Recruiter');
            expect(await destination(path)).toBe('/');
        },
    );

    it('treats a user whose profile cannot be read as neither role', async () => {
        signedInAs(null);
        expect(await destination('/resumes')).toBe('/');
        expect(await destination('/jobs/edit')).toBe('/jobs');
        expect(await destination('/candidates')).toBe('/');
        expect(await destination('/jobs')).toBeNull();
    });
});

describe('session cookies', () => {
    it('reads the cookies of the request', async () => {
        const req = request('/signin');
        req.cookies.set('sb-token', 'abc');

        await updateSession(req);

        expect(ssr.adapter!.getAll()).toEqual([
            expect.objectContaining({ name: 'sb-token', value: 'abc' }),
        ]);
    });

    it('passes refreshed session cookies and headers on to the response', async () => {
        signedInAs('Worker');
        ssr.refresh = [{ name: 'sb-token', value: 'new', options: { path: '/' } }];

        const response = await updateSession(request('/jobs'));

        expect(response.cookies.get('sb-token')?.value).toBe('new');
        expect(response.headers.get('cache-control')).toBe('no-store');
    });

    it('the proxy runs the same guard', async () => {
        const response = await proxy(request('/jobs'));

        expect(new URL(response.headers.get('location')!).pathname).toBe('/signin');
    });

    it('the proxy skips static files and images', () => {
        const matcher = new RegExp(`^${config.matcher[0]}$`);

        expect(matcher.test('/jobs')).toBe(true);
        expect(matcher.test('/_next/static/chunk.js')).toBe(false);
        expect(matcher.test('/favicon.ico')).toBe(false);
        expect(matcher.test('/logo.png')).toBe(false);
    });
});

describe('client factories', () => {
    beforeEach(() => {
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.test');
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'publishable');
        vi.stubEnv('SUPABASE_SECRET_KEY', 'secret');
    });

    it('the browser client uses the public URL and key', async () => {
        const { createClientSupabase } = await import('@/lib/supabase/client');

        createClientSupabase();

        expect(ssr.createBrowserClient).toHaveBeenCalledWith(
            'https://project.supabase.test',
            'publishable',
        );
    });

    it('the server client reads and writes the request cookies', async () => {
        const { createServerSupabase } = await import('@/lib/supabase/server');

        await createServerSupabase();

        expect(ssr.adapter!.getAll()).toEqual([{ name: 'sb', value: '1' }]);
        ssr.adapter!.setAll([{ name: 'sb', value: '2', options: { path: '/' } }]);
        expect(cookieStore.set).toHaveBeenCalledWith('sb', '2', { path: '/' });
    });

    it('the server client ignores cookie writes where Next.js does not allow them', async () => {
        const { createServerSupabase } = await import('@/lib/supabase/server');
        cookieStore.set.mockImplementationOnce(() => {
            throw new Error('Cookies can only be modified in a Server Action');
        });

        await createServerSupabase();

        expect(() => ssr.adapter!.setAll([{ name: 'sb', value: '3' }])).not.toThrow();
    });

    it('the admin client uses the secret key and keeps no session', async () => {
        const { createAdminSupabase } = await import('@/lib/supabase/admin');

        expect(createAdminSupabase()).toEqual({ kind: 'admin' });
        expect(supabaseJs.createClient).toHaveBeenCalledWith(
            'https://project.supabase.test',
            'secret',
            { auth: { autoRefreshToken: false, persistSession: false } },
        );
    });
});
