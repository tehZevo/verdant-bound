/* A wall-clock budget for every test, enforced from step() (see helpers).
 *
 * vitest's own testTimeout is a timer: it cannot cut a test that spins in a
 * synchronous loop, because the event loop is blocked and the timer never
 * fires, so the suite stalls. This budget is checked inside step(), so such a
 * test fails on wall time even though it never yields to the loop. It uses
 * performance.now(), not Date.now(), because net.test.ts fakes Date.
 *
 * It imports nothing, so the vitest setup (test/setup.ts) can load it before
 * the drawing modules need their document mock. */
const BUDGET_MS = 10_000;
let deadline = Number.POSITIVE_INFINITY;

/** Start a fresh budget for the test about to run (called by test/setup.ts). */
export function resetTestBudget(): void {
  deadline = performance.now() + BUDGET_MS;
}

/** Whether the test that is running has spent its budget. */
export function overBudget(): boolean {
  return performance.now() > deadline;
}

/** The budget in milliseconds, for the error step() raises. */
export const TEST_BUDGET_MS = BUDGET_MS;
