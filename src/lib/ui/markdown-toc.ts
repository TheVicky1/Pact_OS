export interface TocEntry {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
  slug: string;
  line: number;
}

function isWordCharacter(character: string): boolean {
  return /[\p{L}\p{N}\p{M}_]/u.test(character);
}

function removeUnderscoreEmphasis(text: string): string {
  const openers = new Map<number, number[]>();
  const removableRuns = new Map<number, number>();

  for (let cursor = 0; cursor < text.length; ) {
    if (text[cursor] !== "_") {
      cursor++;
      continue;
    }

    const runStart = cursor;
    while (text[cursor] === "_") {
      cursor++;
    }

    const runLength = cursor - runStart;
    const before = runStart > 0 ? text[runStart - 1] : "";
    const after = cursor < text.length ? text[cursor] : "";
    const canOpen = !isWordCharacter(before) && cursor < text.length;
    const canClose = !/[\p{L}\p{M}\p{N}]/u.test(after);

    if (canClose) {
      const opener = openers.get(runLength)?.pop();
      if (opener !== undefined) {
        removableRuns.set(opener, opener + runLength);
        removableRuns.set(runStart, cursor);
      }
    }

    if (canOpen) {
      const openerStack = openers.get(runLength) ?? [];
      openerStack.push(runStart);
      openers.set(runLength, openerStack);
    }
  }

  let result = "";
  for (let cursor = 0; cursor < text.length; ) {
    const runEnd = removableRuns.get(cursor);
    if (runEnd !== undefined) {
      cursor = runEnd;
    } else {
      result += text[cursor];
      cursor++;
    }
  }

  return result;
}

function removeInlineMarkdown(text: string): string {
  const withoutOtherFormatting = text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1");

  return removeUnderscoreEmphasis(withoutOtherFormatting).replace(
    /\*([^*]+)\*/g,
    "$1"
  );
}

function removeHtmlTags(text: string): string {
  let result = "";
  let cursor = 0;
  let tagEnd = -1;

  while (cursor < text.length) {
    const tagStart = text.indexOf("<", cursor);
    if (tagStart === -1) {
      result += text.slice(cursor);
      break;
    }

    if (tagEnd <= tagStart) {
      tagEnd = text.indexOf(">", tagStart + 1);
    }

    if (tagEnd === -1) {
      result += text.slice(cursor);
      break;
    }

    const tagContent = text.slice(tagStart + 1, tagEnd);
    const isHtmlTag =
      /^\/?[A-Za-z][A-Za-z0-9-]*(?:\s+[^<>]*)?\s*\/?$/.test(tagContent);

    if (isHtmlTag) {
      result += text.slice(cursor, tagStart);
      cursor = tagEnd + 1;
      tagEnd = -1;
    } else {
      result += text.slice(cursor, tagStart + 1);
      cursor = tagStart + 1;
    }
  }

  return result;
}

export function extractMarkdownToc(markdown: string): TocEntry[] {
  const entries: TocEntry[] = [];
  const usedSlugs = new Set<string>();
  const nextSuffixes = new Map<string, number>();
  const lines = markdown.split(/\r?\n/);

  let fenceChar: "`" | "~" | null = null;
  let fenceLength = 0;

  for (const [index, currentLine] of lines.entries()) {
    const fenceMatch = currentLine.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);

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
      /^ {0,3}(#{1,6})(?:[ \t]+([^\n]*))?$/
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

    const baseSlug = removeHtmlTags(removeInlineMarkdown(text))
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, "")
      .replace(/ /g, "-");

    let slug = baseSlug;
    let suffix = nextSuffixes.get(baseSlug) ?? 0;

    if (usedSlugs.has(slug)) {
      if (suffix === 0) {
        suffix = 1;
      }

      slug = `${baseSlug}-${suffix}`;
    }

    while (usedSlugs.has(slug)) {
      suffix++;
      slug = `${baseSlug}-${suffix}`;
    }

    nextSuffixes.set(baseSlug, Math.max(suffix + 1, 1));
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
