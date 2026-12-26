import type { NextConfig } from 'next';

// For development on localhost only: `/v1/` on the origin of the pages, so that the link of an
// email opens with no proxy. Never in production: a rewrite passes on the X-Forwarded-For that a
// client wrote, by which auth-engine counts wrong passwords.
const authEngine =
  process.env.NODE_ENV === 'development' ? process.env['AUTH_ENGINE_DEV_PROXY'] : undefined;

const nextConfig: NextConfig = {
  rewrites: async () =>
    authEngine ? [{ source: '/v1/:path*', destination: `${authEngine}/v1/:path*` }] : [],
  // `next dev` would otherwise write an AGENTS.md in this folder.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
