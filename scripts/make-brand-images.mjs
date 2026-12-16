// Writes the site's icons and share card into public/: favicon.svg, favicon.ico, apple-touch-icon.png,
// icon-192.png, icon-512.png and og.png. Run by hand after changing the mark: `node scripts/make-brand-images.mjs`.
// The outputs are committed; the build does not run this.
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const OUT = new URL("../public/", import.meta.url);
const INK = "#111111";
const PAPER = "#ffffff";

/** The mark: a 4×4 grid of rounded cells (16 tools) on a rounded square. */
function mark({ size, background, cell, radius }) {
  const pad = size * 0.2;
  const gap = size * 0.06;
  const step = (size - pad * 2 + gap) / 4;
  const side = step - gap;
  const cells = [];
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const x = (pad + col * step).toFixed(2);
      const y = (pad + row * step).toFixed(2);
      cells.push(
        `<rect x="${x}" y="${y}" width="${side.toFixed(2)}" height="${side.toFixed(2)}" rx="${(side * 0.28).toFixed(2)}" fill="${cell}"/>`,
      );
    }
  }
  const back = background
    ? `<rect width="${size}" height="${size}" rx="${radius}" fill="${background}"/>`
    : "";
  return `${back}${cells.join("")}`;
}

// The SVG favicon follows the browser's colour scheme; the bitmaps are always ink on white.
const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><style>.b{fill:${INK}}.c{fill:${PAPER}}@media (prefers-color-scheme:dark){.b{fill:${PAPER}}.c{fill:${INK}}}</style>${mark(
  { size: 64, background: "B", cell: "C", radius: 14 },
)
  .replace('fill="B"', 'class="b"')
  .replaceAll('fill="C"', 'class="c"')}</svg>\n`;

const iconSvg = (size, rounded) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${mark(
      { size, background: INK, cell: PAPER, radius: rounded ? size * 0.22 : 0 },
    )}</svg>`,
  );

const png = (size, rounded = true) => sharp(iconSvg(size, rounded)).png().toBuffer();

/** An .ico holding one PNG image: a 6-byte header, one 16-byte entry, then the PNG bytes. */
function icoFromPng(bytes, size) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt8(size >= 256 ? 0 : size, 6);
  header.writeUInt8(size >= 256 ? 0 : size, 7);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(bytes.length, 14);
  header.writeUInt32LE(22, 18);
  return Buffer.concat([header, bytes]);
}

const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const ogSvg =
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${PAPER}"/>
  <g transform="translate(96 96)">${mark({ size: 120, background: INK, cell: PAPER, radius: 28 })}</g>
  <text x="240" y="176" font-family="${FONT}" font-size="56" font-weight="600" fill="${INK}" letter-spacing="-1">16tools</text>
  <text x="96" y="352" font-family="${FONT}" font-size="76" font-weight="600" fill="${INK}" letter-spacing="-2">Free tools that run</text>
  <text x="96" y="442" font-family="${FONT}" font-size="76" font-weight="600" fill="${INK}" letter-spacing="-2">in your browser.</text>
  <text x="96" y="534" font-family="${FONT}" font-size="34" fill="#5f5f5f">PDF, image, video, data and developer tools. No uploads, no sign-up.</text>
</svg>`);

await writeFile(new URL("favicon.svg", OUT), faviconSvg);
await writeFile(new URL("favicon.ico", OUT), icoFromPng(await png(32), 32));
await writeFile(new URL("apple-touch-icon.png", OUT), await png(180, false));
await writeFile(new URL("icon-192.png", OUT), await png(192));
await writeFile(new URL("icon-512.png", OUT), await png(512));
await writeFile(new URL("og.png", OUT), await sharp(ogSvg).png({ palette: true }).toBuffer());
console.log(
  "wrote favicon.svg, favicon.ico, apple-touch-icon.png, icon-192.png, icon-512.png, og.png",
);
