import { describe, expect, it } from 'vitest';
import { parseSetPhrase, speechRecognitionAvailable, wordsToNumber } from './voice';

describe('voice set parser', () => {
  it.each([
    ['135 for 5', 135, 5],
    ['135 by 5', 135, 5],
    ['one hundred and thirty five for five', 135, 5],
    ['two hundred and twenty five for eight', 225, 8],
    ['60 kgs for 12', 60, 12],
    ['100 for twenty', 100, 20],
  ])('parses %s', (phrase, weight, reps) => {
    const result = parseSetPhrase(phrase);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual({ weight, reps });
  });

  it('parses a trailing RPE', () => {
    const result = parseSetPhrase('135 by 5 at RPE 8');
    expect(result).toEqual({ ok: true, value: { weight: 135, reps: 5, rpe: 8 } });
  });

  it('rejects ambiguity instead of guessing', () => {
    expect(parseSetPhrase('135 5').ok).toBe(false);
    expect(parseSetPhrase('135 for 5 for 3').ok).toBe(false);
    expect(parseSetPhrase('heavy for five').ok).toBe(false);
    expect(parseSetPhrase('135 by 5 at RPE 12').ok).toBe(false);
  });

  it('converts spoken numbers and feature-detects the API', () => {
    expect(wordsToNumber('one hundred and thirty five')).toBe(135);
    expect(wordsToNumber('one thousand two hundred')).toBe(1200);
    expect(wordsToNumber('oops')).toBeNull();
    expect(speechRecognitionAvailable({})).toBe(false);
    expect(speechRecognitionAvailable({ webkitSpeechRecognition: function () {} })).toBe(true);
  });
});
