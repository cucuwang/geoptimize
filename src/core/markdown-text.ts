import matter from 'gray-matter';

export function withoutFencedCode(content: string): string {
  let fence: { marker: string; length: number } | undefined;
  return content.split(/\r?\n/).map((line) => {
    if (fence) {
      const closing = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
      if (closing && closing[1][0] === fence.marker && closing[1].length >= fence.length) {
        fence = undefined;
      }
      return '';
    }
    const opening = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (opening && !(opening[1][0] === '`' && opening[2].includes('`'))) {
      fence = { marker: opening[1][0], length: opening[1].length };
      return '';
    }
    return line;
  }).join('\n');
}

/** Markdown body without frontmatter or fenced code, for structure checks. */
export function markdownProse(markdown: string): string {
  let body = markdown;
  try {
    body = matter(markdown).content;
  } catch {
    // Malformed frontmatter: fall back to the raw text.
  }
  return withoutFencedCode(body);
}
