// The check of a form that is answered on the application's own server. Next.js has one of its
// own for Server Actions, which lets a request through that has no `Origin`.

/**
 * Whether the browser says that a request comes from a page of the origin it is made to. Where it
 * sends `Sec-Fetch-Site`, that is the answer, and it holds also where `Origin` is `null`. Where it
 * does not, `Origin` has to be of the host that the browser called: what a proxy in front named
 * last, or `Host`.
 */
export function isFromThisOrigin(headers: Pick<Headers, 'get'>): boolean {
  const site = headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';

  const origin = headers.get('origin');
  const host = (headers.get('x-forwarded-host') ?? headers.get('host'))?.split(',').at(-1)?.trim();
  if (!origin || !host || !URL.canParse(origin)) return false;
  const { protocol, host: theirs } = new URL(origin);
  const addressed = `${protocol}//${host}`;
  return URL.canParse(addressed) && new URL(addressed).host === theirs;
}
