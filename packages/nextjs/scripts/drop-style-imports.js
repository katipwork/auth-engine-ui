// TypeScript keeps `import './a.css'` in a declaration file, where it names a module that has no
// types. The file that runs keeps it; the declarations drop it.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const directory = 'dist';
for (const name of readdirSync(directory)) {
  if (!name.endsWith('.d.ts')) continue;
  const path = join(directory, name);
  writeFileSync(path, readFileSync(path, 'utf8').replace(/^import '[^']+\.css';\n/gm, ''));
}
