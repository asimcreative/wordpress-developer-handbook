// Small Markdown helpers shared by the checkers. No dependencies.

/**
 * Splits Markdown into lines and marks which lines are inside fenced code.
 * `prose` has code lines blanked and inline code removed, so links and
 * headings inside code are never picked up.
 */
export function scan(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const prose = [];
  const inCode = [];
  let fence = null;
  for (const line of lines) {
    const marker = line.match(/^\s*(```+|~~~+)/);
    if (fence) {
      inCode.push(true);
      prose.push('');
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !line.trim().slice(marker[1].length).trim()) {
        fence = null;
      }
      continue;
    }
    if (marker) {
      fence = marker[1];
      inCode.push(true);
      prose.push('');
      continue;
    }
    inCode.push(false);
    prose.push(line.replace(/(`+)[\s\S]*?\1/g, ''));
  }
  return { lines, prose, inCode, unclosedFence: fence !== null };
}

/** GitHub-style slug for a heading text. */
export function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
    .replace(/ /g, '-');
}

/** Removes inline Markdown from heading text the way GitHub does before slugging. */
export function headingText(raw) {
  return raw
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__/g, '');
}

/** Returns every ATX heading outside code: { level, text, slug, line }. Duplicate slugs get -1, -2 ... */
export function headings(markdown) {
  const out = [];
  const seen = new Map();
  const { lines, inCode } = scan(markdown);
  lines.forEach((line, i) => {
    if (inCode[i]) return;
    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!match) return;
    const text = headingText(match[2]);
    const base = slugify(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    out.push({ level: match[1].length, text, slug: count === 0 ? base : `${base}-${count}`, line: i + 1 });
  });
  return out;
}

/** Returns relative and absolute links found in prose: { text, target, line }. */
export function links(markdown) {
  const out = [];
  const { prose } = scan(markdown);
  const re = /(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
  prose.forEach((line, i) => {
    for (const match of line.matchAll(re)) {
      out.push({ image: match[1] === '!', text: match[2], target: match[3], line: i + 1 });
    }
  });
  return out;
}

/** True for links that leave the repository (http:, mailto:, protocol-relative ...). */
export function isExternal(target) {
  return /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//');
}

/** Returns fenced code blocks: { lang, code, line } where line is the opening fence line (1-based). */
export function codeBlocks(markdown) {
  const blocks = [];
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let current = null;
  lines.forEach((line, i) => {
    const marker = line.match(/^\s*(```+|~~~+)\s*([\w.+-]*)\s*$/);
    if (!current) {
      if (marker) current = { fence: marker[1], lang: marker[2].toLowerCase(), line: i + 1, code: [] };
      return;
    }
    if (marker && marker[1][0] === current.fence[0] && marker[1].length >= current.fence.length && !marker[2]) {
      blocks.push({ lang: current.lang, code: current.code.join('\n'), line: current.line });
      current = null;
      return;
    }
    current.code.push(line);
  });
  return blocks;
}
