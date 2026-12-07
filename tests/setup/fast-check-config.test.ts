/**
 * Test of the global fast-check configuration: number of runs per environment and the seed that
 * makes a failure reproducible.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { CI_RUNS, LOCAL_RUNS } from './fast-check.setup';

describe('global fast-check configuration', () => {
  it('runs at least the local amount of cases and never more than the CI amount', () => {
    const { numRuns } = fc.readConfigureGlobal();
    expect([LOCAL_RUNS, CI_RUNS]).toContain(numRuns);
  });

  it('uses 1000 runs in CI and 100 in local', () => {
    expect(CI_RUNS).toBe(1000);
    expect(LOCAL_RUNS).toBe(100);
    expect(fc.readConfigureGlobal().numRuns).toBe(process.env.CI ? CI_RUNS : LOCAL_RUNS);
  });

  it('is verbose, so a failure prints the seed and the path to replay it', () => {
    expect(fc.readConfigureGlobal().verbose).toBe(fc.VerbosityLevel.Verbose);
  });

  it('applies the global number of runs to a property without its own', async () => {
    let runs = 0;
    await fc.assert(
      fc.property(fc.integer(), () => {
        runs += 1;
      }),
    );
    expect(runs).toBe(fc.readConfigureGlobal().numRuns);
  });

  it('keeps the number of runs that a test sets for itself', async () => {
    let runs = 0;
    await fc.assert(
      fc.property(fc.integer(), () => {
        runs += 1;
      }),
      { numRuns: 7 },
    );
    expect(runs).toBe(7);
  });
});
