// A QR code drawn by the application's server, so that it shows with no script and the text that
// it holds goes to nobody else. Server only.
import qrcode from 'qrcode-generator';
import 'server-only';
import { report } from './upstream.js';

/** The light margin that a reader needs around a QR code, in its modules. */
const quiet = 4;
/** The least width of a module in CSS pixels that a camera still tells apart. */
const smallest = 3;
/** How wide the picture is, in CSS pixels, where its modules can be at least that in it. */
const usual = 176;

/** The squares of the code, in modules, or nothing where it cannot be drawn. */
function squaresOf(text: string) {
  try {
    const code = qrcode(0, 'L');
    code.addData(text);
    code.make();
    const modules = code.getModuleCount();
    let path = '';
    for (let y = 0; y < modules; y += 1) {
      for (let x = 0; x < modules; x += 1) {
        if (code.isDark(y, x)) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
      }
    }
    return { path, across: modules + 2 * quiet };
  } catch {
    // Not the error, which can hold the text.
    report('The QR code of an Enrolment could not be drawn.');
    return undefined;
  }
}

/** The picture of `text`, or nothing where it cannot be drawn. */
export function qrCodeOf(text: string, label: string) {
  const squares = squaresOf(text);
  if (!squares) return undefined;
  const { path, across } = squares;
  // A whole number of pixels for each module: one that falls between pixels is blurred.
  const size = across * Math.max(smallest, Math.floor(usual / across));
  // Black on white in every theme, since many phones read nothing else.
  return (
    <svg
      className="ae-qr"
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${across} ${across}`}
      shapeRendering="crispEdges"
    >
      {/* No role of the tokens: these two are the same whatever the theme is. */}
      {/* eslint-disable-next-line tokens/no-literal-colour */}
      <rect width={across} height={across} fill="#fff" />
      {/* eslint-disable-next-line tokens/no-literal-colour */}
      <path d={path} fill="#000" />
    </svg>
  );
}
