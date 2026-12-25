// The packages have no component yet; these imports prove that the application can resolve them.
import '@katipwork/auth-engine-core';
import '@katipwork/auth-engine-nextjs';
import { rootClass } from '@katipwork/auth-engine-tokens';

function Sample({ title }: { title: string }) {
  return (
    <section className={`${rootClass} sample`} aria-label={title}>
      <h2>{title}</h2>
      <label>
        Email
        <input type="email" />
      </label>
      <button type="button">Sign in</button>
      <a href="#top">Forgot password?</a>
    </section>
  );
}

export default function Home() {
  return (
    <main id="top">
      <h1>auth-engine-ui example</h1>
      <p>Nothing here is ready for use.</p>
      <Sample title="Default look" />
      <div className="brand">
        <Sample title="Changed by the application" />
      </div>
    </main>
  );
}
