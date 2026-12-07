/**
 * Global fast-check configuration for every test file (loaded by Jest through
 * `setupFilesAfterEnv`). Property tests run 100 cases on the developer machine and 1000 in
 * continuous integration; a test that sets its own `numRuns` keeps it. When a property fails,
 * fast-check prints the seed and the path of the counterexample; to replay it, run the suite with
 * `FC_SEED=<seed>` (and `FC_PATH=<path>` to jump straight to the failing case).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

export const LOCAL_RUNS = 100;
export const CI_RUNS = 1000;

const parseSeed = (raw: string | undefined): number | undefined => {
  if (raw === undefined || raw.trim() === '') return undefined;
  const seed = Number(raw);
  return Number.isInteger(seed) ? seed : undefined;
};

const seed = parseSeed(process.env.FC_SEED);
const replayPath = process.env.FC_PATH?.trim();

fc.configureGlobal({
  numRuns: process.env.CI ? CI_RUNS : LOCAL_RUNS,
  // Without a seed fast-check picks a random one each run and reports it when something fails.
  ...(seed === undefined ? {} : { seed }),
  ...(seed !== undefined && replayPath ? { path: replayPath } : {}),
  verbose: fc.VerbosityLevel.Verbose,
});
