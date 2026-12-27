// Preloaded by NODE_OPTIONS into a server of the example, for the tests only. What React sends from
// the server components to the writer of the HTML then comes one line at a time, each a moment
// after the one before. Without this a part is late only now and then, as a large page falls.
import { appendFileSync } from 'node:fs';
import { env } from 'node:process';
import { Transform } from 'node:stream';
import { setTimeout } from 'node:timers';

const write = Transform.prototype._write;
let told = false;

// A string is left as it is: React reads one only in the shape that it was written in.
function lines(chunk) {
  if (typeof chunk === 'string') return [chunk];
  const found = [];
  for (let start = 0; start < chunk.length;) {
    const end = chunk.indexOf(10, start) + 1 || chunk.length;
    found.push(chunk.subarray(start, end));
    start = end;
  }
  return found;
}

Transform.prototype._write = function (chunk, encoding, callback) {
  // Of the streams of the server, the one of the server components passes on objects.
  const ofParts = typeof chunk === 'string' || chunk instanceof Uint8Array;
  if (!this.writableObjectMode || !ofParts) return write.call(this, chunk, encoding, callback);
  // That a test can tell that this still finds the stream, which a later Next.js may change.
  if (!told) appendFileSync(env.LATE_PARTS_LOG, 'late\n');
  told = true;
  const rest = lines(chunk);
  const next = (error) => {
    if (error || rest.length === 0) return callback(error);
    setTimeout(() => write.call(this, rest.shift(), encoding, next), 5);
  };
  next();
};
