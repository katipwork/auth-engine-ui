// Says for one packed package whether it is published: `none`, `same` or `other`.
// `node published.js <folder of tarballs> <package>`
import { resolve } from 'node:path';
import { packedIn, publishedState } from './files.js';

const one = packedIn(resolve(process.argv[2] ?? '')).find(({ name }) => name === process.argv[3]);
if (!one) throw new Error(`There is no ${process.argv[3]}.`);
console.log(publishedState(one) ?? 'none');
