/**
 * Voice logging parser. Feature-detection and confirmation live in the UI; this
 * module only turns a phrase into weight, reps and optional RPE, and rejects
 * ambiguity instead of guessing.
 */

export interface ParsedSet {
  weight: number;
  reps: number;
  rpe?: number;
}

export type VoiceParseResult = { ok: true; value: ParsedSet } | { ok: false; error: string };

const UNITS = new Set([
  'kg',
  'kgs',
  'kilo',
  'kilos',
  'kilogram',
  'kilograms',
  'lb',
  'lbs',
  'pound',
  'pounds',
]);

const ONES: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

/** Parse a spoken integer: digits, "one hundred and thirty five", "two twenty five". */
export function wordsToNumber(input: string): number | null {
  const text = input.trim().toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ');
  if (!text) return null;
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text);
  const tokens = text.split(' ').filter((t) => t !== 'and');
  if (!tokens.length) return null;
  let total = 0;
  let current = 0;
  let touched = false;
  for (const token of tokens) {
    if (/^\d+(\.\d+)?$/.test(token)) {
      current += Number(token);
      touched = true;
    } else if (token in ONES) {
      current += ONES[token];
      touched = true;
    } else if (token in TENS) {
      current += TENS[token];
      touched = true;
    } else if (token === 'hundred') {
      current = (current || 1) * 100;
      touched = true;
    } else if (token === 'thousand') {
      total += (current || 1) * 1000;
      current = 0;
      touched = true;
    } else if (UNITS.has(token)) {
      continue;
    } else {
      return null;
    }
  }
  return touched ? total + current : null;
}

/**
 * Accepts "135 for 5", "135 by 5 at RPE 8", "one hundred and thirty five for
 * five". Requires an explicit separator so an ambiguous pair of numbers is
 * rejected rather than guessed.
 */
export function parseSetPhrase(input: string): VoiceParseResult {
  const text = input
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\brpe\b/g, 'rpe')
    .trim();
  if (!text) return { ok: false, error: 'Nothing was heard.' };

  const rpeMatch = text.match(/at rpe\s*(\d+(?:\.\d+)?)/);
  let rpe: number | undefined;
  if (rpeMatch) {
    rpe = Number(rpeMatch[1]);
    if (!(rpe >= 1 && rpe <= 10)) return { ok: false, error: 'RPE must be between 1 and 10.' };
  }
  const withoutRpe = text.replace(/at rpe\s*\d+(?:\.\d+)?/, '').trim();

  const parts = withoutRpe.split(/\b(?:for|by)\b/);
  if (parts.length !== 2) {
    return {
      ok: false,
      error:
        parts.length > 2
          ? 'Too many numbers — say weight, then "for" or "by", then reps.'
          : 'Include "for" or "by" between weight and reps, e.g. "135 for 5".',
    };
  }
  const weight = wordsToNumber(parts[0]);
  const reps = wordsToNumber(parts[1]);
  if (weight === null || weight <= 0) {
    return { ok: false, error: 'Could not read the weight. Try "one hundred and thirty five".' };
  }
  if (reps === null || reps <= 0 || !Number.isInteger(reps)) {
    return { ok: false, error: 'Could not read the rep count.' };
  }
  return { ok: true, value: { weight, reps, ...(rpe !== undefined ? { rpe } : {}) } };
}

export function speechRecognitionAvailable(scope: {
  SpeechRecognition?: unknown;
  webkitSpeechRecognition?: unknown;
}): boolean {
  return Boolean(scope.SpeechRecognition ?? scope.webkitSpeechRecognition);
}
