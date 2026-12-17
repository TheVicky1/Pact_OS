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
  type DelimiterRun = {
    start: number;
    cursor: number;
    length: number;
    remaining: number;
    canOpen: boolean;
    canClose: boolean;
  };

  const openers: DelimiterRun[] = [];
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
    const run: DelimiterRun = {
      start: runStart,
      cursor: runStart,
      length: runLength,
      remaining: runLength,
      canOpen:
        !isWordCharacter(before) && after !== "" && !/\s/u.test(after),
      canClose:
        before !== "" &&
        !/\s/u.test(before) &&
        !isWordCharacter(after),
    };
    let consumedLength = 0;

    while (run.canClose && consumedLength < runLength) {
      let openerIndex = openers.length - 1;
      while (openerIndex >= 0) {
        const opener = openers[openerIndex];
        const openerCanBoth = opener.canOpen && opener.canClose;
        const closingCanBoth = run.canOpen && run.canClose;
        const violatesRuleOfThree =
          (openerCanBoth || closingCanBoth) &&
          opener.length % 3 !== 0 &&
          run.length % 3 !== 0 &&
          (opener.length + run.length) % 3 === 0;

        if (!violatesRuleOfThree) {
          break;
        }

        openerIndex--;
      }

      if (openerIndex < 0) {
        break;
      }

      const opener = openers[openerIndex];
      const delimiterLength = Math.min(
        2,
        opener.remaining,
        runLength - consumedLength
      );

      removableRuns.set(opener.cursor, opener.cursor + delimiterLength);
      removableRuns.set(
        runStart + consumedLength,
        runStart + consumedLength + delimiterLength
      );
      opener.cursor += delimiterLength;
      opener.remaining -= delimiterLength;
      consumedLength += delimiterLength;

      openers.splice(openerIndex + 1);
      if (opener.remaining === 0) {
        openers.splice(openerIndex, 1);
      }
    }

    run.cursor = runStart + consumedLength;
    run.remaining = runLength - consumedLength;
    if (run.canOpen && run.remaining > 0) {
      openers.push(run);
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
  const codeSpans: string[] = [];
  const protectedCode = text.replace(
    /(?<!`)(`+)([\s\S]*?)\1(?!`)/g,
    (_match, _ticks: string, code: string) => {
      const index = codeSpans.push(code) - 1;
      return `\uE000${index}\uE001`;
    }
  );
  const withoutOtherFormatting = protectedCode
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1");

  const withoutInlineMarkup = removeUnderscoreEmphasis(withoutOtherFormatting).replace(
    /\*([^*]+)\*/g,
    "$1"
  );

  const withoutHtmlTags = removeHtmlTags(withoutInlineMarkup);
  return withoutHtmlTags.replace(/\uE000(\d+)\uE001/g, (_match, index: string) => {
    return codeSpans[Number(index)];
  });
}

function isHtmlTag(tagContent: string): boolean {
  let cursor = tagContent[0] === "/" ? 1 : 0;
  const firstNameCharacter = tagContent[cursor];

  if (!firstNameCharacter || !/[A-Za-z]/.test(firstNameCharacter)) {
    return false;
  }

  cursor++;
  while (cursor < tagContent.length && /[A-Za-z0-9-]/.test(tagContent[cursor])) {
    cursor++;
  }

  if (cursor === tagContent.length) {
    return true;
  }

  if (tagContent[cursor] === "/") {
    return cursor === tagContent.length - 1;
  }

  if (!/\s/.test(tagContent[cursor])) {
    return false;
  }

  let quote: '"' | "'" | null = null;
  for (; cursor < tagContent.length; cursor++) {
    const character = tagContent[cursor];
    if (quote !== null) {
      if (character === quote) {
        quote = null;
      }
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === "<" || character === ">") {
      return false;
    }
  }

  return quote === null;
}

function findHtmlTagEnd(text: string, start: number): number {
  let quote: '"' | "'" | null = null;
  for (let cursor = start + 1; cursor < text.length; cursor++) {
    const character = text[cursor];
    if (quote !== null) {
      if (character === quote) {
        quote = null;
      }
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === ">") {
      return cursor;
    }
  }

  return -1;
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
      tagEnd = findHtmlTagEnd(text, tagStart);
    }

    if (tagEnd === -1) {
      result += text.slice(cursor);
      break;
    }

    const tagContent = text.slice(tagStart + 1, tagEnd);
    if (isHtmlTag(tagContent)) {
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

    const baseSlug = removeInlineMarkdown(text)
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
