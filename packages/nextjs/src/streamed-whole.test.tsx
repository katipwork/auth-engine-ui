// The page that Next.js sends is one that React puts together from parts, and a large page
// reaches it in several. Here the parts are made to come late, one after another.
import { cloneElement, lazy, type ReactElement, type ReactNode } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { streamed } from './streamed.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

const later = <Value,>(value: Value, after: number) =>
  new Promise<Value>((resolve) => setTimeout(resolve, after, value));

/** A part of the tree that is not there yet, as the answer of a server component has them. */
const late = (node: ReactNode, after: number) =>
  lazy(() => later({ default: node as never }, after)) as unknown as ReactNode;

function Told({ lead, links }: { lead: ReactNode; links: { to: ReactNode }[] }) {
  return (
    <div>
      {lead}
      {links.map((link, index) => (
        <span key={index}>{link.to}</span>
      ))}
    </div>
  );
}

/**
 * The HTML of a page that `streamed` holds. In Next.js the page is rendered before the HTML is
 * written, apart from it, and so what it returns is put here in the place of the page itself.
 */
async function html(page: ReactNode) {
  vi.stubEnv('__NEXT_CACHE_COMPONENTS', 'true');
  type Holding = ReactElement<{ children: ReactNode }>;
  const boundary = streamed(async () => page, {}) as Holding;
  const held = cloneElement(boundary.props.children as Holding, {}, page);
  const stream = await renderToReadableStream(<body>{cloneElement(boundary, {}, held)}</body>);
  return new Response(stream).text();
}

test('a page whose parts come late is sent in one piece', async () => {
  // A component that has not been loaded yet.
  const Late = lazy(() => later({ default: () => <b>last</b> }, 40));

  const sent = await html(
    <main className="ae-sign-in">
      <h1>first</h1>
      {late(<p>second {late(<i>within</i>, 20)}</p>, 10)}
      <Told lead={late('lead', 30)} links={[{ to: late(<a href="/">back</a>, 50) }]} />
      <Late />
    </main>,
  );

  for (const part of ['first', 'second', 'within', 'lead', 'back', 'last']) {
    expect(sent).toContain(part);
  }
  // No place that is left open, and so nothing that only a script could put into it.
  expect(sent).not.toContain('<template id="P:');
  expect(sent.match(/ id="S:/g)).toHaveLength(1);
});
