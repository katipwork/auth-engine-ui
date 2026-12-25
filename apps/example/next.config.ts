import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The address of these pages holds a token until their script has run. The header is what keeps
  // it out of the requests for that script and for the styles; no component can set it.
  headers: () =>
    Promise.resolve(
      ['/reset-password', '/welcome'].map((source) => ({
        source,
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      })),
    ),
};

export default nextConfig;
