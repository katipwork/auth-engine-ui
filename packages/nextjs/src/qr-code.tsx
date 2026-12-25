'use client';

import { useEffect, useRef, useState } from 'react';

/** The light margin that a reader needs around a QR code, in its modules. */
const quiet = 4;
/** The least width of a module in CSS pixels that a camera still tells apart. */
const smallest = 3;
/** How wide the picture is, in CSS pixels, where its modules can be at least that in it. */
const usual = 176;

/**
 * Draws `text` in the browser, black on white in every theme, since many phones read nothing else.
 * The text is in the pixels only: in no attribute, and in no request.
 */
export function QrCode({
  text,
  label,
  onFail,
}: {
  text: string;
  label: string;
  /** When it cannot be drawn, so that the words beside it do not point at it. */
  onFail: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const failure = useRef(onFail);

  useEffect(() => {
    failure.current = onFail;
  });

  useEffect(() => {
    let gone = false;
    let resizes: ResizeObserver | undefined;
    const draw = async () => {
      // Loaded here, so that only somebody who is shown a QR code fetches it.
      const { default: qrcode } = await import('qrcode-generator');
      const code = qrcode(0, 'L');
      code.addData(text);
      code.make();
      const picture = canvas.current;
      const context = picture?.getContext('2d');
      if (gone || !picture || !context) return;
      const modules = code.getModuleCount();
      // A long name of a Tenant makes a fine code, which is shown larger where there is room.
      const across = modules + 2 * quiet;
      const wanted = Math.max(smallest, Math.floor(usual / across));
      // Two pixels of the canvas for each pixel of a module, so that no edge is blurred.
      const scale = 2 * wanted;
      const side = across * scale;
      picture.width = side;
      picture.height = side;
      const image = context.createImageData(side, side);
      const inCode = (at: number) => at >= 0 && at < modules;
      for (let y = 0; y < side; y += 1) {
        for (let x = 0; x < side; x += 1) {
          const row = Math.floor(y / scale) - quiet;
          const column = Math.floor(x / scale) - quiet;
          const dark = inCode(row) && inCode(column) && code.isDark(row, column);
          const at = (y * side + x) * 4;
          image.data.fill(dark ? 0 : 255, at, at + 3);
          image.data[at + 3] = 255;
        }
      }
      context.putImageData(image, 0, 0);

      // Always a whole number of pixels for each module: one that falls between pixels is
      // blurred, and a fine code is then not read.
      const fit = () => {
        const room = picture.parentElement!.clientWidth - 2 * picture.clientLeft;
        const shown = Math.max(1, Math.min(wanted, Math.floor(room / across)));
        picture.style.width = `${across * shown}px`;
      };
      fit();
      resizes = new ResizeObserver(fit);
      resizes.observe(picture.parentElement!);
    };
    // The key is beside it and can be typed, so a QR code that cannot be drawn is left out.
    draw().catch(() => {
      if (gone) return;
      setFailed(true);
      failure.current();
    });
    return () => {
      gone = true;
      resizes?.disconnect();
    };
  }, [text]);

  return failed ? null : <canvas className="ae-qr" ref={canvas} role="img" aria-label={label} />;
}
