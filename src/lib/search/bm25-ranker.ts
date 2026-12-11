/**
 * Pure Okapi BM25 relevance ranker for client-side search.
 *
 * Scores documents across weighted `title` and `body` fields with
 * deterministic tie-breaking. Zero external dependencies.
 */

export interface SearchableDocument {
  id: string;
  title: string;
  body?: string;
}

export interface Bm25Options {
  /** Term-frequency saturation factor. Default: 1.2 (must be > 0). */
  k1?: number;
  /** Length-normalization factor. Default: 0.75 (must be in [0, 1]). */
  b?: number;
  /** Weight applied to title-field scores. Default: 2.0 (must be > 0). */
  titleWeight?: number;
  /** Maximum number of hits to return. Integer >= 1 (optional). */
  limit?: number;
}

export interface RankedSearchHit {
  id: string;
  score: number;
  matchedTerms: string[];
}

const DEFAULT_K1 = 1.2;
const DEFAULT_B = 0.75;
const DEFAULT_TITLE_WEIGHT = 2.0;

/** Lowercase alphanumeric tokens of a string. */
function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

/** Deduplicated query terms, preserving first-occurrence order. */
function queryTerms(query: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const term of tokenize(query)) {
    if (!seen.has(term)) {
      seen.add(term);
      terms.push(term);
    }
  }
  return terms;
}

function validateOptions(options: Bm25Options): void {
  if (options.k1 !== undefined && (!Number.isFinite(options.k1) || options.k1 <= 0)) {
    throw new RangeError(`k1 must be a finite number > 0, got ${options.k1}`);
  }
  if (options.b !== undefined && (!Number.isFinite(options.b) || options.b < 0 || options.b > 1)) {
    throw new RangeError(`b must be a finite number in [0, 1], got ${options.b}`);
  }
  if (options.titleWeight !== undefined && (!Number.isFinite(options.titleWeight) || options.titleWeight <= 0)) {
    throw new RangeError(`titleWeight must be a finite number > 0, got ${options.titleWeight}`);
  }
  if (options.limit !== undefined && (!Number.isInteger(options.limit) || options.limit < 1)) {
    throw new RangeError(`limit must be an integer >= 1, got ${options.limit}`);
  }
}

export function rankDocumentsBm25(
  query: string,
  documents: readonly SearchableDocument[],
  options: Bm25Options = {},
): RankedSearchHit[] {
  validateOptions(options);

  const k1 = options.k1 ?? DEFAULT_K1;
  const b = options.b ?? DEFAULT_B;
  const titleWeight = options.titleWeight ?? DEFAULT_TITLE_WEIGHT;
  const limit = options.limit;

  const terms = queryTerms(query);
  if (terms.length === 0 || documents.length === 0) {
    return [];
  }

  const n = documents.length;

  // Per-document token lists for title and body, plus field lengths.
  const titleTokens: string[][] = [];
  const bodyTokens: string[][] = [];
  const titleLengths: number[] = [];
  const bodyLengths: number[] = [];
  for (const doc of documents) {
    const t = tokenize(doc.title);
    const bd = doc.body !== undefined ? tokenize(doc.body) : [];
    titleTokens.push(t);
    bodyTokens.push(bd);
    titleLengths.push(t.length);
    bodyLengths.push(bd.length);
  }

  const avgTitleLen = titleLengths.reduce((sum, len) => sum + len, 0) / n;
  const avgBodyLen = bodyLengths.reduce((sum, len) => sum + len, 0) / n;

  // Document frequency per query term: number of docs containing the term
  // in either field.
  const docFreq = new Map<string, number>();
  for (const term of terms) {
    let df = 0;
    for (let i = 0; i < n; i += 1) {
      if (titleTokens[i].includes(term) || bodyTokens[i].includes(term)) {
        df += 1;
      }
    }
    docFreq.set(term, df);
  }

  const idf = new Map<string, number>();
  for (const term of terms) {
    const df = docFreq.get(term) ?? 0;
    idf.set(term, Math.log(1 + (n - df + 0.5) / (df + 0.5)));
  }

  const bm25ForField = (tokens: string[], fieldLength: number, avgFieldLen: number, term: string): number => {
    let tf = 0;
    for (const token of tokens) {
      if (token === term) tf += 1;
    }
    if (tf === 0) return 0;
    const denominator = tf + k1 * (1 - b + b * (fieldLength / avgFieldLen));
    const idfValue = idf.get(term) ?? 0;
    return idfValue * ((tf * (k1 + 1)) / denominator);
  };

  const hits: (RankedSearchHit & { index: number })[] = [];
  for (let i = 0; i < n; i += 1) {
    let score = 0;
    const matched: string[] = [];
    for (const term of terms) {
      const titleScore = bm25ForField(titleTokens[i], titleLengths[i], avgTitleLen, term);
      const bodyScore = bm25ForField(bodyTokens[i], bodyLengths[i], avgBodyLen, term);
      if (titleScore !== 0 || bodyScore !== 0) {
        score += titleScore * titleWeight + bodyScore;
        matched.push(term);
      }
    }
    if (score === 0) continue;
    hits.push({ id: documents[i].id, score, matchedTerms: matched, index: i });
  }

  // Deterministic ordering: score desc, ties broken by original document order.
  hits.sort((a, b) => b.score - a.score || a.index - b.index);

  const ranked: RankedSearchHit[] = hits.map((hit) => ({
    id: hit.id,
    score: hit.score,
    matchedTerms: hit.matchedTerms,
  }));
  return limit !== undefined ? ranked.slice(0, limit) : ranked;
}
