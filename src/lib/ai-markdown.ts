// Small GFM subset parser for AI answers, mirroring what hs-web-app/components/chat/AiMarkdownMessage.tsx
// renders with react-markdown + remark-gfm: headings, paragraphs, bold/italic, inline and fenced code,
// lists, blockquotes, tables (with <br> breaks only inside cells), images, links and rules. Raw HTML stays text.
// shortcut: nested lists are flattened to an indent level; switch to a real parser if answers need more.
import { formatHousingWording } from '@/lib/housing-wording';

export type MdInline =
  | { type: 'text'; text: string }
  | { type: 'strong' | 'em'; children: MdInline[] }
  | { type: 'code'; text: string }
  | { type: 'link'; href: string; children: MdInline[] }
  | { type: 'image'; src: string; alt: string }
  | { type: 'break' };

export type MdBlock =
  | { type: 'heading'; level: number; children: MdInline[] }
  | { type: 'paragraph'; children: MdInline[] }
  | {
      type: 'list';
      ordered: boolean;
      start: number;
      items: { depth: number; children: MdInline[] }[];
    }
  | { type: 'blockquote'; children: MdBlock[] }
  | { type: 'code'; text: string }
  | { type: 'table'; header: MdInline[][]; rows: MdInline[][][] }
  | { type: 'hr' };

export const LISTING_HREF = /^\/rent\/[0-9a-fA-F-]{36}$/;
export const SAFE_IMAGE = /^https:\/\/[^\s<>()"'\\]+$/;

const FENCE = /^\s*(```|~~~)/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|(\d+)[.)])\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function cells(line: string) {
  const text = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const result: string[] = [];
  let current = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && text[i + 1] === '|') {
      current += '|';
      i++;
    } else if (text[i] === '|') {
      result.push(current.trim());
      current = '';
    } else current += text[i];
  }
  result.push(current.trim());
  return result;
}

const startsBlock = (line: string, next?: string) =>
  FENCE.test(line) ||
  HEADING.test(line) ||
  HR.test(line) ||
  LIST_ITEM.test(line) ||
  QUOTE.test(line) ||
  (TABLE_ROW.test(line) && next !== undefined && TABLE_SEPARATOR.test(next));

export function parseMarkdown(content: string): MdBlock[] {
  const lines = (content || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: MdBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++]);
      i++;
      blocks.push({ type: 'code', text: body.join('\n') });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, children: parseInline(heading[2]) });
      i++;
      continue;
    }
    if (HR.test(line)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }
    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_SEPARATOR.test(lines[i + 1])) {
      const header = cells(line).map((cell) => parseInline(cell, true));
      i += 2;
      const rows: MdInline[][][] = [];
      while (i < lines.length && TABLE_ROW.test(lines[i])) {
        const row = cells(lines[i++]).map((cell) => parseInline(cell, true));
        while (row.length < header.length) row.push([]);
        rows.push(row.slice(0, header.length));
      }
      blocks.push({ type: 'table', header, rows });
      continue;
    }
    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) body.push(QUOTE.exec(lines[i++])![1]);
      blocks.push({ type: 'blockquote', children: parseMarkdown(body.join('\n')) });
      continue;
    }
    const first = LIST_ITEM.exec(line);
    if (first) {
      const ordered = Boolean(first[3]);
      const baseIndent = first[1].length;
      const items: { depth: number; text: string }[] = [];
      while (i < lines.length) {
        const item = LIST_ITEM.exec(lines[i]);
        if (item && (item[1].length > baseIndent || Boolean(item[3]) === ordered)) {
          items.push({ depth: item[1].length > baseIndent ? 1 : 0, text: item[4] });
          i++;
        } else if (lines[i].trim() && /^\s+/.test(lines[i]) && items.length) {
          items[items.length - 1].text += ` ${lines[i++].trim()}`;
        } else if (!lines[i].trim() && LIST_ITEM.test(lines[i + 1] ?? '')) {
          i++;
        } else break;
      }
      blocks.push({
        type: 'list',
        ordered,
        start: ordered ? Number(first[3]) : 1,
        items: items.map((item) => ({ depth: item.depth, children: parseInline(item.text) })),
      });
      continue;
    }
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      (!paragraph.length || !startsBlock(lines[i], lines[i + 1]))
    )
      paragraph.push(lines[i++]);
    blocks.push({ type: 'paragraph', children: parseInline(paragraph.join('\n')) });
  }
  return blocks;
}

const INLINE =
  /(`+)([\s\S]*?)\1|!\[([^\]]*)\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"]*")?\s*\)|\[((?:\[[^\]]*\]|[^\]])*)\]\(\s*<?([^\s)>]*)>?(?:\s+"[^"]*")?\s*\)|(\*\*|__)(?=\S)([\s\S]*?\S)\7|(\*|_)(?=\S)([\s\S]*?\S)\9|(<br\s*\/?\s*>)|( {2,}\n|\\\n)/;

function pushText(out: MdInline[], text: string) {
  if (!text) return;
  // Soft line breaks render as spaces, like HTML.
  const value = formatHousingWording(text.replace(/\n/g, ' '));
  const last = out[out.length - 1];
  if (last?.type === 'text') last.text += value;
  else out.push({ type: 'text', text: value });
}

/** `inCell`: only a standalone <br> inside a table cell becomes a line break; elsewhere it stays text. */
export function parseInline(source: string, inCell = false): MdInline[] {
  const out: MdInline[] = [];
  let rest = source;
  while (rest) {
    const match = INLINE.exec(rest);
    if (!match) {
      pushText(out, rest);
      break;
    }
    pushText(out, rest.slice(0, match.index));
    const [whole] = match;
    if (match[1]) out.push({ type: 'code', text: match[2].trim() });
    else if (match[4] !== undefined) out.push({ type: 'image', src: match[4], alt: match[3] });
    else if (match[6] !== undefined)
      out.push({ type: 'link', href: match[6], children: parseInline(match[5], inCell) });
    else if (match[7]) out.push({ type: 'strong', children: parseInline(match[8], inCell) });
    else if (match[9]) {
      // An underscore inside a word (snake_case) is not emphasis in GFM.
      if (match[9] === '_' && /\w/.test(rest[match.index - 1] ?? '')) {
        pushText(out, '_');
        rest = rest.slice(match.index + 1);
        continue;
      }
      out.push({ type: 'em', children: parseInline(match[10], inCell) });
    } else if (match[11]) {
      if (inCell) out.push({ type: 'break' });
      else pushText(out, whole);
    } else out.push({ type: 'break' });
    rest = rest.slice(match.index + whole.length);
  }
  return out;
}
