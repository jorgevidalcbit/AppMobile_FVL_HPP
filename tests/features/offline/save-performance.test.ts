/**
 * Performance guard (NFR-P1): saving a change of the attention — the change
 * and its outbox operation in one transaction — stays fast as saves pile up.
 *
 * This measures the application and SQL logic over the SQLite double on the
 * development machine, not the reference phone (Android 8.0, 3 GB of RAM):
 * its job is to catch an accidental scan or a cost that grows with the number
 * of saves. The real timings go in `manual-verification-device.md`.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { setupChanges } from '../../support/change-setup';

const SAVES = 200;
const WINDOW = 50;
// Mismo valor de referencia de NFR-P1 para el percentil 95; en esta máquina sobra con creces.
const P95_LIMIT_MS = 150;
// Cuerpo de unos 20 KB, del tamaño de una evaluación completa.
const BODY = { notes: 'x'.repeat(20_000), signs: Array.from({ length: 40 }, (_, i) => `s${i}`) };

const percentile95 = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;
};

const measureSaves = async (): Promise<readonly number[]> => {
  const s = await setupChanges();
  const durations: number[] = [];
  for (let revision = 1; revision <= SAVES; revision += 1) {
    const input = s.change(revision, { payload: { ...BODY, revision } });
    const start = performance.now();
    await s.save(input);
    durations.push(performance.now() - start);
  }
  return durations;
};

jest.setTimeout(60_000);

describe('save performance', () => {
  it('keeps the 95th percentile of a save under the NFR-P1 reference', async () => {
    const durations = await measureSaves();
    expect(percentile95(durations)).toBeLessThanOrEqual(P95_LIMIT_MS);
  });

  it('does not slow down as saves pile up', async () => {
    const durations = await measureSaves();
    const early = percentile95(durations.slice(0, WINDOW));
    const late = percentile95(durations.slice(-WINDOW));
    // Margen amplio para no depender del ruido de la máquina: solo un crecimiento real lo supera.
    expect(late).toBeLessThanOrEqual(Math.max(25, early * 5));
  });
});
