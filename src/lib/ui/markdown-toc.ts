export interface TocEntry {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
  slug: string;
  line: number;
}

export function extractMarkdownToc(markdown: string): TocEntry[] {
  const entries: TocEntry[] = [];
  const usedSlugs = new Set<string>();
  const lines = markdown.split(/\r?\n/);

  let fenceChar: "`" | "~" | null = null;
  let fenceLength = 0;

  for (const [index, currentLine] of lines.entries()) {
    const fenceMatch = currentLine.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);

    if (fenceMatch) {
      const marker = fenceMatch[1];
      const info = fenceMatch[2];

      if (fenceChar === null) {
        if (marker[0] === "`" && info.includes("`")) {
          continue;
        }

        fenceChar = marker[0] as "`" | "~";
        fenceLength = marker.length;
      } else if (
        marker[0] === fenceChar &&
        marker.length >= fenceLength &&
        info.trim() === ""
      ) {
        fenceChar = null;
        fenceLength = 0;
      }

      continue;
    }

    if (fenceChar !== null) {
      continue;
    }


    const headingMatch = currentLine.match(
      /^\s{0,3}(#{1,6})(?:[ \t]+([^\n]*))?$/
    );

    if (!headingMatch) {
      continue;
    }

    const level = headingMatch[1].length as TocEntry["level"];
    const text = (headingMatch[2] ?? "")
      .trim()
      .replace(/(?:^|[ \t])#+$/, "")
      .trim();


    if (!text) {
      continue;
    }

    const baseSlug = text
      .toLowerCase()
      .replace(/<[^>]*>/g, "")
      .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, "")
      .replace(/ /g, "-");

    let slug = baseSlug;
    let suffix = 0;

    while (usedSlugs.has(slug)) {
      suffix++;
      slug = `${baseSlug}-${suffix}`;
    }

    usedSlugs.add(slug);

    entries.push({
      level,
      text,
      slug,
      line: index + 1,
    });
  }

  return entries;
}
