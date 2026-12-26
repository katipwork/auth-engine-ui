import type { NextConfig } from 'next';

// For development on localhost only: `/v1/` on the origin of the pages, so that the link of an
// email opens with no proxy. Never in production: a rewrite passes on the X-Forwarded-For that a
// client wrote, by which auth-engine counts wrong passwords.
const authEngine =
  process.env.NODE_ENV === 'development' ? process.env['AUTH_ENGINE_DEV_PROXY'] : undefined;

// The browser tests build this application a second time, with Cache Components on, as a new
// application of Next.js has them. It is built beside the first build and not over it.
const cacheComponents = process.env['EXAMPLE_CACHE_COMPONENTS'] === 'true';

const nextConfig: NextConfig = {
  ...(cacheComponents
    ? { cacheComponents: true, partialPrefetching: true, distDir: '.next-cache-components' }
    : {}),
  rewrites: async () =>
    authEngine ? [{ source: '/v1/:path*', destination: `${authEngine}/v1/:path*` }] : [],
  // `next dev` would otherwise write an AGENTS.md in this folder.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
