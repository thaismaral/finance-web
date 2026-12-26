import { strFromU8, unzlibSync } from 'fflate';

/**
 * A small PDF text reader, enough for the bank statements the banks' apps make
 * (text drawn letter by letter, with a table of which letter each code is).
 * Returns every piece of text with its place on the page, so the columns of a table can be told apart.
 */

export interface PdfGlyph {
  page: number;
  x: number;
  y: number;
  text: string;
}

interface PdfObject {
  dict: string;
  stream?: Uint8Array;
}

type CMap = { bytes: number; map: Map<number, string> };

export function readPdfText(bytes: Uint8Array): PdfGlyph[] {
  const text = strFromU8(bytes, true); // one character per byte, so places in the text are places in the file
  const objects = new Map<number, PdfObject>();
  const objectStart = /(\d+)\s+\d+\s+obj\b/g;
  let match: RegExpExecArray | null;
  while ((match = objectStart.exec(text))) {
    const start = match.index + match[0].length;
    const end = text.indexOf('endobj', start);
    if (end < 0) break;
    const body = text.slice(start, end);
    const streamAt = body.search(/stream\r?\n/);
    if (streamAt >= 0) {
      const dataStart = start + streamAt + body.slice(streamAt).match(/stream\r?\n/)![0].length;
      let dataEnd = text.indexOf('endstream', dataStart);
      while (dataEnd > dataStart && (text[dataEnd - 1] === '\n' || text[dataEnd - 1] === '\r')) dataEnd -= 1;
      let stream = bytes.subarray(dataStart, dataEnd);
      const dict = body.slice(0, streamAt);
      if (/\/FlateDecode/.test(dict)) {
        try {
          stream = unzlibSync(stream);
        } catch {
          stream = new Uint8Array();
        }
      }
      objects.set(Number(match[1]), { dict, stream });
    } else {
      objects.set(Number(match[1]), { dict: body });
    }
    objectStart.lastIndex = end;
  }

  const ref = (value: string | undefined) => (value ? objects.get(Number(value)) : undefined);
  const cmaps = new Map<number, CMap>();
  const cmapOf = (fontRef: number): CMap | undefined => {
    if (cmaps.has(fontRef)) return cmaps.get(fontRef);
    const font = objects.get(fontRef);
    const unicode = ref(font?.dict.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/)?.[1]);
    const parsed = unicode?.stream ? parseCMap(strFromU8(unicode.stream, true)) : undefined;
    if (parsed) cmaps.set(fontRef, parsed);
    return parsed;
  };

  const glyphs: PdfGlyph[] = [];
  const pages = [...objects.values()].filter((object) => /\/Type\s*\/Page(?![s\w])/.test(object.dict));
  pages.forEach((page, pageIndex) => {
    // The fonts of the page (written in the page, or in a separate object).
    let resources = page.dict;
    const resourcesRef = page.dict.match(/\/Resources\s+(\d+)\s+\d+\s+R/)?.[1];
    if (resourcesRef) resources = ref(resourcesRef)?.dict ?? '';
    let fontDict = resources.match(/\/Font\s*<<([\s\S]*?)>>/)?.[1] ?? '';
    const fontRef = resources.match(/\/Font\s+(\d+)\s+\d+\s+R/)?.[1];
    if (fontRef) fontDict = ref(fontRef)?.dict ?? '';
    const fonts = new Map<string, number>();
    for (const entry of fontDict.matchAll(/\/([\w.+-]+)\s+(\d+)\s+\d+\s+R/g)) fonts.set(entry[1], Number(entry[2]));

    const contentRefs = page.dict.match(/\/Contents\s*\[([^\]]*)\]/)?.[1]
      ?? page.dict.match(/\/Contents\s+(\d+\s+\d+\s+R)/)?.[1] ?? '';
    const content = [...contentRefs.matchAll(/(\d+)\s+\d+\s+R/g)]
      .map((item) => objects.get(Number(item[1]))?.stream)
      .filter((stream): stream is Uint8Array => !!stream)
      .map((stream) => strFromU8(stream, true))
      .join('\n');
    drawText(content, (name) => {
      const id = fonts.get(name);
      return id === undefined ? undefined : cmapOf(id);
    }, (x, y, value) => glyphs.push({ page: pageIndex, x, y, text: value }));
  });
  return glyphs;
}

/** Follows the text commands of a page (BT, Tf, Tm, Td, Tj, TJ...) and calls draw for each piece of text. */
function drawText(content: string, cmapFor: (font: string) => CMap | undefined, draw: (x: number, y: number, text: string) => void) {
  const tokens = content.match(/<[0-9A-Fa-f\s]*>|\((?:\\.|[^\\)])*\)|\[|\]|\/[^\s/[\]()<>]+|[-+]?\d*\.?\d+|[A-Za-z'"*]+/g) ?? [];
  const stack: string[] = [];
  let cmap: CMap | undefined;
  let size = 12;
  let lineX = 0;
  let lineY = 0;
  let x = 0;
  let scale = 1;
  let leading = 0;
  let inArray: string[] | null = null;

  const show = (raw: string) => {
    const value = decodeString(raw, cmap);
    if (!value) return;
    draw(x, lineY, value);
    x += value.length * size * 0.5 * scale;
  };

  for (const token of tokens) {
    if (token === '[') { inArray = []; continue; }
    if (token === ']') { stack.push(JSON.stringify(inArray)); inArray = null; continue; }
    if (inArray) { inArray.push(token); continue; }
    if (/^[A-Za-z'"*]+$/.test(token)) {
      const args = stack.splice(0, stack.length);
      const number = (index: number) => Number(args[args.length + index]);
      switch (token) {
        case 'BT': lineX = 0; lineY = 0; x = 0; scale = 1; break;
        case 'Tf': cmap = cmapFor(args[args.length - 2]?.slice(1) ?? ''); size = number(-1) || size; break;
        case 'Tm': scale = Math.abs(number(-6)) || 1; lineX = number(-2); lineY = number(-1); x = lineX; break;
        case 'Td': lineX += number(-2) * scale; lineY += number(-1) * scale; x = lineX; break;
        case 'TD': lineX += number(-2) * scale; lineY += number(-1) * scale; leading = -number(-1); x = lineX; break;
        case 'TL': leading = number(-1); break;
        case 'T*': lineY -= leading * scale; x = lineX; break;
        case 'Tj': show(args[args.length - 1] ?? ''); break;
        case "'": lineY -= leading * scale; x = lineX; show(args[args.length - 1] ?? ''); break;
        case 'TJ': {
          const parts = JSON.parse(args[args.length - 1] ?? '[]') as string[];
          for (const part of parts) {
            if (part.startsWith('<') || part.startsWith('(')) show(part);
            else x -= (Number(part) / 1000) * size * scale;
          }
          break;
        }
        default: break;
      }
      continue;
    }
    stack.push(token);
  }
}

function decodeString(raw: string, cmap: CMap | undefined): string {
  let codes: number[] = [];
  if (raw.startsWith('<')) {
    const hex = raw.slice(1, -1).replace(/\s/g, '');
    const width = (cmap?.bytes ?? 1) * 2;
    for (let i = 0; i + width <= hex.length; i += width) codes.push(parseInt(hex.slice(i, i + width), 16));
  } else {
    const body = raw.slice(1, -1).replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, escaped: string) => {
      const simple: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
      return simple[escaped] ?? String.fromCharCode(parseInt(escaped, 8));
    });
    codes = [...body].map((char) => char.charCodeAt(0));
  }
  return codes.map((code) => cmap?.map.get(code) ?? (cmap ? '' : String.fromCharCode(code))).join('');
}

function parseCMap(text: string): CMap {
  const map = new Map<number, string>();
  const hexText = (hex: string) => {
    let out = '';
    for (let i = 0; i + 4 <= hex.length; i += 4) out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
    return out || String.fromCharCode(parseInt(hex, 16));
  };
  const range = text.match(/begincodespacerange\s*<([0-9A-Fa-f]+)>/);
  const bytes = range ? Math.max(1, range[1].length / 2) : 1;
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const pair of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>/g)) map.set(parseInt(pair[1], 16), hexText(pair[2]));
  }
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const line of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]+>|\[[^\]]*\])/g)) {
      const from = parseInt(line[1], 16);
      const to = parseInt(line[2], 16);
      if (line[3].startsWith('[')) {
        const list = [...line[3].matchAll(/<([0-9A-Fa-f]+)>/g)].map((item) => hexText(item[1]));
        for (let code = from; code <= to; code += 1) map.set(code, list[code - from] ?? '');
      } else {
        const start = parseInt(line[3].slice(1, -1), 16);
        for (let code = from; code <= to; code += 1) map.set(code, String.fromCharCode(start + code - from));
      }
    }
  }
  return { bytes, map };
}
