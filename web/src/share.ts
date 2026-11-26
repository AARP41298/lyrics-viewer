// Builds the text sent to WhatsApp / any messaging app.

export type ShareFormat = 'original-then-roman' | 'interleaved' | 'original' | 'roman';

export type ShareLine = { text: string; roman: string };

/** Trim lines, collapse runs of blank lines, drop leading/trailing blanks. */
const tidy = (lines: string[]) => {
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line && (!out.length || out[out.length - 1] === '')) continue;
    out.push(line);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out;
};

export function buildShareText(opts: {
  title: string;
  artist: string;
  lines: ShareLine[];
  /** null when the lyrics need no romanization */
  format: ShareFormat | null;
  footer: string;
}): string {
  const { lines, format } = opts;
  const original = tidy(lines.map((l) => l.text));
  const roman = tidy(lines.map((l) => (l.text.trim() ? l.roman : '')));

  let body: string;
  switch (format) {
    case null:
    case 'original':
      body = original.join('\n');
      break;
    case 'roman':
      body = roman.join('\n');
      break;
    case 'original-then-roman':
      body = `${original.join('\n')}\n\n${roman.join('\n')}`;
      break;
    case 'interleaved':
      // Each line with its romanization under it; pairs separated by a blank
      // line so they stay readable in a chat bubble.
      body = lines
        .filter((l) => l.text.trim())
        .map((l) => {
          const text = l.text.trim();
          const r = l.roman.trim();
          return r && r !== text ? `${text}\n${r}` : text;
        })
        .join('\n\n');
      break;
  }

  const header = [opts.title, opts.artist].filter(Boolean).join(' — ');
  return `${header}\n\n${body}\n\n${opts.footer}`;
}
