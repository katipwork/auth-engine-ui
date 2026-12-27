import { rootClass } from '@katipwork/auth-engine-tokens';
import { Suspense, type ReactNode } from 'react';
import type { Layout } from './card.js';
import './streamed.css';
import { Whole } from './whole.js';

/**
 * Whether the application has Cache Components off. Next.js writes the answer in place of this
 * name in what it builds. The name is its own and not a public one: where it is not filled in, the
 * answer is no, since a `<Suspense>` that is not needed only streams the page, while without one
 * that is needed `next build` fails.
 */
function cacheComponentsOff() {
  // In one expression, which is what a bundler replaces.
  return (
    String((process.env as { __NEXT_CACHE_COMPONENTS?: unknown }).__NEXT_CACHE_COMPONENTS) ===
    'false'
  );
}

/**
 * A page that is read at each request, held so that an application with Cache Components on can
 * prerender what is around it. With them off it is returned as it is, so that the first answer is
 * the whole page, or a redirect. With them on it is sent as one piece, for a visitor with no
 * script.
 */
export function streamed<Props extends { layout?: Layout }>(
  Page: (props: Props) => Promise<ReactNode>,
  props: Props,
): ReactNode | Promise<ReactNode> {
  if (cacheComponentsOff()) return Page(props);
  return (
    <Suspense fallback={props.layout === 'card' ? null : <Waiting />}>
      <Whole>
        <Page {...props} />
      </Whole>
    </Suspense>
  );
}

// The colour of the page and nothing more: no words, since their language is not known yet.
function Waiting() {
  return (
    <div className={`${rootClass} ae-sign-in ae-waiting`}>
      <div className="ae-page" />
    </div>
  );
}
