export type CueCategory =
  | 'time'
  | 'location'
  | 'preceding_event'
  | 'emotional_state'
  | 'unspecified';

export interface ImplementationIntentionInput {
  rawText: string;
}

export interface ParsedImplementationIntention {
  isValid: boolean;
  cue: string;
  action: string;
  cueCategory: CueCategory;
  clarityScore: number;
  normalizedStatement: string;
  validationErrors: string[];
}

const TIME_PATTERN =
  /\b(?:\d{1,2}:\d{2}|\d{1,2}\s*(?:am|pm)|midnight|noon|morning|afternoon|evening|night|dawn|sunrise|sunset|after\s+breakfast|at\s+lunch|before\s+bed|weekday|weekend|every\s+day|daily|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;

const LOCATION_PATTERN =
  /\b(?:at|in|on|inside|outside)\s+(?:the|my|our|a)\s*(?:desk|gym|office|home|kitchen|car|library|park|bedroom|train|bus|studio|balcony|couch|treadmill|meeting\s+room)\b/i;

const EMOTIONAL_PATTERN =
  /\b(?:feel|feels|feeling|felt|stressed|anxious|overwhelmed|distracted|tired|exhausted|angry|frustrated|bored|foggy|restless|unmotivated|nervous|sad)\b/i;

const PRECEDING_CONJUNCTION_PATTERN =
  /^(?:when|whenever|after|once|as\s+soon\s+as|before|following)$/i;

const VAGUE_PATTERN =
  /\b(?:sometime|someday|soon|later|eventually|maybe|perhaps|somehow|whatever|try|trying|better|more|less|properly|regularly|generally|occasionally|productively|healthier)\b/gi;

const LEADING_FILLER_PATTERN =
  /^(?:then\s+)?(?:i\s+will\s+|i'll\s+|i\s+am\s+going\s+to\s+|i\s+shall\s+|i\s+)/i;

const CUE_PRONOUN_PATTERN = /\b(?:it|that|this|stuff|things)\b/i;
const ACTION_PRONOUN_PATTERN = /\b(?:it|stuff|things)\b/i;

const VAGUE_PENALTY_PER_WORD = 12;
const VAGUE_PENALTY_CAP = 36;
const UNSPECIFIED_CUE_PENALTY = 30;
const SHORT_CUE_PENALTY = 15;
const SHORT_ACTION_PENALTY = 15;
const PRONOUN_PENALTY = 10;

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').replace(/\s+([,.;!?])/g, '$1').trim();
}

function stripFiller(value: string): string {
  let result = normalizeWhitespace(value);
  let previous = '';
  while (previous !== result) {
    previous = result;
    result = result.replace(LEADING_FILLER_PATTERN, '').trim();
  }
  return result;
}

function decapitalize(value: string): string {
  if (value.length === 0) {
    return value;
  }
  const firstToken = value.split(' ')[0];
  if (/^[A-Z0-9]{2,}$/.test(firstToken)) {
    return value;
  }
  return value.charAt(0).toLowerCase() + value.slice(1);
}

function trimPunctuation(value: string): string {
  return normalizeWhitespace(value).replace(/[.,;!?]+$/, '').trim();
}

function countWords(value: string): number {
  const trimmed = value.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(' ').length;
}

function categorizeCue(cue: string, conjunction: string): CueCategory {
  if (TIME_PATTERN.test(cue)) {
    return 'time';
  }
  if (EMOTIONAL_PATTERN.test(cue)) {
    return 'emotional_state';
  }
  if (LOCATION_PATTERN.test(cue)) {
    return 'location';
  }
  if (cue.length > 0 && PRECEDING_CONJUNCTION_PATTERN.test(conjunction)) {
    return 'preceding_event';
  }
  return 'unspecified';
}

function splitClauses(text: string): { cue: string; action: string; conjunction: string } | null {
  const commaIfThen = /^if\s+(.+?)\s*,\s*(?:then\s+)?(.+)$/i.exec(text);
  if (commaIfThen) {
    return { cue: commaIfThen[1], action: commaIfThen[2], conjunction: 'if' };
  }

  const thenIf = /^if\s+(.+?)\s+then\s+(.+)$/i.exec(text);
  if (thenIf) {
    return { cue: thenIf[1], action: thenIf[2], conjunction: 'if' };
  }

  const commaWhen = /^(when|whenever)\s+(.+?)\s*,\s*(?:then\s+)?(.+)$/i.exec(text);
  if (commaWhen) {
    return { cue: commaWhen[2], action: commaWhen[3], conjunction: commaWhen[1].toLowerCase() };
  }

  const thenWhen = /^(when|whenever)\s+(.+?)\s+then\s+(.+)$/i.exec(text);
  if (thenWhen) {
    return { cue: thenWhen[2], action: thenWhen[3], conjunction: thenWhen[1].toLowerCase() };
  }

  const commaConjunction =
    /^(after|once|as soon as|following|before)\s+(.+?)\s*,\s*(?:then\s+)?(.+)$/i.exec(text);
  if (commaConjunction) {
    return {
      cue: commaConjunction[2],
      action: commaConjunction[3],
      conjunction: commaConjunction[1].toLowerCase(),
    };
  }

  const actionFirst = /^(.+?)\s+whenever\s+(.+)$/i.exec(text);
  if (actionFirst) {
    return { cue: actionFirst[2], action: actionFirst[1], conjunction: 'whenever' };
  }

  const actionFirstWhen = /^(.+?)\s+(?:when|if)\s+(.+)$/i.exec(text);
  if (actionFirstWhen) {
    return { cue: actionFirstWhen[2], action: actionFirstWhen[1], conjunction: 'when' };
  }

  return null;
}

export function validateIntentionClarity(
  cue: string,
  action: string,
  cueCategory: CueCategory = 'unspecified',
): { clarityScore: number; suggestions: string[] } {
  const cueText = typeof cue === 'string' ? normalizeWhitespace(cue) : '';
  const actionText = typeof action === 'string' ? normalizeWhitespace(action) : '';

  if (cueText.length === 0 || actionText.length === 0) {
    return {
      clarityScore: 0,
      suggestions: ['Both a cue ("if X") and an action ("then I will Y") are required.'],
    };
  }

  const suggestions: string[] = [];
  let score = 100;

  const vagueMatches = Array.from(
    new Set((`${cueText} ${actionText}`.match(VAGUE_PATTERN) ?? []).map((match) => match.toLowerCase())),
  );
  if (vagueMatches.length > 0) {
    score -= Math.min(VAGUE_PENALTY_CAP, vagueMatches.length * VAGUE_PENALTY_PER_WORD);
    suggestions.push(
      `Replace vague wording (${vagueMatches.join(', ')}) with a measurable threshold.`,
    );
  }

  if (cueCategory === 'unspecified') {
    score -= UNSPECIFIED_CUE_PENALTY;
    suggestions.push(
      'Anchor the cue in a time, a place, a preceding event or an emotional state so it can fire automatically.',
    );
  }

  if (countWords(cueText) < 2) {
    score -= SHORT_CUE_PENALTY;
    suggestions.push('Make the cue more specific than a single word.');
  }

  if (CUE_PRONOUN_PATTERN.test(cueText)) {
    score -= PRONOUN_PENALTY;
    suggestions.push('Name the concrete object in the cue instead of "it" / "that".');
  }

  if (countWords(actionText) < 3) {
    score -= SHORT_ACTION_PENALTY;
    suggestions.push('Describe the action as a concrete behaviour of at least three words.');
  }

  if (ACTION_PRONOUN_PATTERN.test(actionText)) {
    score -= PRONOUN_PENALTY;
    suggestions.push('Replace "it" / "stuff" / "things" in the action with the exact task.');
  }

  if (suggestions.length === 0) {
    suggestions.push('Cue and action are specific — test this intention once this week.');
  }

  const clarityScore = Math.max(0, Math.min(100, Math.round(score)));

  return { clarityScore, suggestions };
}

export function parseImplementationIntention(
  raw: string | ImplementationIntentionInput,
): ParsedImplementationIntention {
  const rawText =
    typeof raw === 'string' ? raw : typeof raw?.rawText === 'string' ? raw.rawText : '';

  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return {
      isValid: false,
      cue: '',
      action: '',
      cueCategory: 'unspecified',
      clarityScore: 0,
      normalizedStatement: '',
      validationErrors: ['rawText must be a non-empty string.'],
    };
  }

  const text = normalizeWhitespace(rawText);
  const clauses = splitClauses(text);

  if (clauses === null) {
    return {
      isValid: false,
      cue: '',
      action: '',
      cueCategory: 'unspecified',
      clarityScore: 0,
      normalizedStatement: '',
      validationErrors: [
        'No If-Then structure detected. Use "If <cue>, then I will <action>", "When <cue>, I will <action>" or "<action> whenever <cue>".',
      ],
    };
  }

  const cue = trimPunctuation(clauses.cue);
  const action = decapitalize(stripFiller(trimPunctuation(clauses.action)));

  if (cue.length === 0 || action.length === 0) {
    return {
      isValid: false,
      cue,
      action,
      cueCategory: 'unspecified',
      clarityScore: 0,
      normalizedStatement: '',
      validationErrors: ['Both a cue and an action must be present.'],
    };
  }

  const cueCategory = categorizeCue(cue, clauses.conjunction);
  const { clarityScore } = validateIntentionClarity(cue, action, cueCategory);

  return {
    isValid: true,
    cue,
    action,
    cueCategory,
    clarityScore,
    normalizedStatement: `If ${cue}, then I will ${action}.`,
    validationErrors: [],
  };
}
