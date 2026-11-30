import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
    /* config options here */
    reactCompiler: true,
    // The Recruiter dashboard is now the home page
    async redirects() {
        return [{ source: '/dashboard', destination: '/', permanent: false }];
    },
    experimental: {
        optimizePackageImports: ['@chakra-ui/react'],
    },
};

export default nextConfig;
