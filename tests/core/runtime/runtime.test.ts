/**
 * Tests for the runtime ports: clock offset, UUID v4 shape, SHA-256 hex and
 * the injectable random source.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createClock } from '../../../src/core/runtime/clock';
import { createIdGenerator, UUID_V4_PATTERN } from '../../../src/core/runtime/id-generator';
import { createRandom } from '../../../src/core/runtime/random';
import { createSha256, isSha256Hex } from '../../../src/core/runtime/sha256';

describe('createClock', () => {
  it('returns the injected instant and the offset computed at that instant', () => {
    const clock = createClock(
      () => 1_700_000_000_000,
      (instant) => (instant === 1_700_000_000_000 ? -300 : 0),
    );
    expect(clock.now()).toBe(1_700_000_000_000);
    expect(clock.offsetMinutes()).toBe(-300);
  });

  it('defaults to the system clock without a negative zero in UTC', () => {
    const clock = createClock();
    expect(Math.abs(clock.now() - Date.now())).toBeLessThan(1_000);
    expect(Number.isInteger(clock.offsetMinutes())).toBe(true);
    expect(
      Object.is(
        createClock(
          () => 0,
          () => 0 - 0,
        ).offsetMinutes(),
        -0,
      ),
    ).toBe(false);
  });
});

describe('createIdGenerator', () => {
  it('delegates to the generator and accepts only the v4 shape', () => {
    const ids = createIdGenerator(() => '123e4567-e89b-42d3-a456-426614174000');
    expect(ids.uuid()).toBe('123e4567-e89b-42d3-a456-426614174000');
    expect(UUID_V4_PATTERN.test(ids.uuid())).toBe(true);
    expect(UUID_V4_PATTERN.test('123e4567-e89b-12d3-a456-426614174000')).toBe(false);
    expect(UUID_V4_PATTERN.test('not-a-uuid')).toBe(false);
  });

  it('generates distinct v4 identifiers by default', () => {
    const ids = createIdGenerator();
    const sample = new Set(Array.from({ length: 50 }, () => ids.uuid()));
    expect(sample.size).toBe(50);
    sample.forEach((id) => expect(UUID_V4_PATTERN.test(id)).toBe(true));
  });
});

describe('createSha256', () => {
  it('returns lowercase hexadecimal of 64 characters', async () => {
    const sha = createSha256(async () => 'ABCDEF0123456789'.repeat(4));
    const hex = await sha.hex('cualquier texto');
    expect(hex).toBe('abcdef0123456789'.repeat(4));
    expect(isSha256Hex(hex)).toBe(true);
  });

  it('rejects values that are not a SHA-256 digest', () => {
    expect(isSha256Hex('abc')).toBe(false);
    expect(isSha256Hex('G'.repeat(64))).toBe(false);
    expect(isSha256Hex('A'.repeat(64))).toBe(false);
  });
});

describe('createRandom', () => {
  it('delegates to the source', () => {
    expect(createRandom(() => 0.25).next()).toBe(0.25);
  });

  it('stays in [0, 1) with the default source', () => {
    const random = createRandom();
    for (let i = 0; i < 100; i += 1) {
      const value = random.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
