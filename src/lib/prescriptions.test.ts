import { describe, expect, it } from 'vitest';
import {
  copySetPrescription,
  formatTempo,
  hasRestOverride,
  resolveRestSec,
  validateRestOverride,
  validateTargetRpe,
  validateTempo,
} from './prescriptions';

describe('per-set prescriptions', () => {
  it('accepts a four-digit tempo and rejects anything else with a message', () => {
    expect(validateTempo('3010')).toEqual({ ok: true, value: '3010' });
    expect(validateTempo('0000')).toEqual({ ok: true, value: '0000' });
    expect(validateTempo('310')).toEqual({
      ok: false,
      error: 'Tempo must be four digits, e.g. 3010 (seconds per phase).',
    });
    expect(validateTempo('30a0').ok).toBe(false);
    expect(validateTempo('  ').ok).toBe(false);
    expect(formatTempo('3010')).toBe('3-0-1-0');
    expect(formatTempo(undefined)).toBe('—');
  });

  it('validates target RPE and rest overrides', () => {
    expect(validateTargetRpe(8).ok).toBe(true);
    expect(validateTargetRpe(0).ok).toBe(false);
    expect(validateTargetRpe(10.5).ok).toBe(false);
    expect(validateRestOverride(0).ok).toBe(true);
    expect(validateRestOverride(-1).ok).toBe(false);
  });

  it('treats a zero rest override as distinct from no override', () => {
    expect(resolveRestSec({ restSec: 0 }, 90)).toBe(0);
    expect(resolveRestSec({}, 90)).toBe(90);
    expect(hasRestOverride({ restSec: 0 })).toBe(true);
    expect(hasRestOverride({})).toBe(false);
  });

  it('round-trips every prescription through a set copy', () => {
    const source = {
      weight: 100,
      reps: 5,
      type: 'normal' as const,
      tempo: '3010',
      targetRpe: 8,
      restSec: 0,
    };
    const copy = copySetPrescription(source);
    expect(copy).toEqual({
      weight: 100,
      reps: 5,
      type: 'normal',
      tempo: '3010',
      targetRpe: 8,
      restSec: 0,
    });
    const restored = JSON.parse(JSON.stringify(copy));
    expect(restored.tempo).toBe('3010');
    expect(restored.targetRpe).toBe(8);
    expect(restored.restSec).toBe(0);
  });

  it('leaves old sets unchanged when no prescription exists', () => {
    const copy = copySetPrescription({ weight: 60, reps: 8, type: 'warmup' });
    expect(copy).toEqual({ weight: 60, reps: 8, type: 'warmup' });
    expect('tempo' in copy).toBe(false);
  });
});
