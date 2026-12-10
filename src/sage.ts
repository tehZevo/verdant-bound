import { openConfirm } from './confirm';
import { sfx } from './audio';
import { trainer } from './economy';
import { advanceJob, nextJob } from './progress';
import { bannerMsg, game, player } from './state';
import { lastTown, sageJob, sageTown } from './world';
import { feedMsg } from './feed';
import { FX_DUR } from './config';

/* ============================================================
   THE SAGE
   Three of them, one per advancement, each in his own town: the Fleetfoot
   trainer in Reedmouth, the Windrunner sage in Mossgate, the Stormcaller
   expert in Banneret Keep (see TOWNS' `sage`). Reaching Lv.10, 30 and 60 makes
   you eligible; talking to that job's sage (and saying yes) takes it,
   unlocking its skills and adding to your HP and MP (see JOBS). A sage only
   gives his own job: one you skipped is taken back in its own town.
   ============================================================ */

/** The job the sage in the town you're in advances you to. */
export const hereSage = (): number | undefined => sageJob(lastTown(game.floor.place));

/** Where the job you'd take next is given, when it isn't `job` (the sage
 *  you're talking to): the town's first word, e.g. "Reedmouth". */
const elsewhere = (next: number): string => sageTown(next)?.name.split(' ')[0] ?? '';

/** What the sage who gives `job` shows on his ADVANCE row: the job you'd take
 *  next, and the town it's given in when that isn't here. */
export function advanceLabel(job: number): string {
  const n = nextJob();
  if (!n) return 'AT THE TOP';
  return n.job === job ? n.name : `${n.name}: ${elsewhere(n.job)}`;
}

/** Talk to the sage who gives `job`: offer it if it's your next and you're
 *  ready, point you to the right town if your next is another sage's, else
 *  nothing yet. */
export function visitSage(job: number): void {
  const n = nextJob();
  if (!n) return; // the top of the ladder: the Sage simply offers nothing
  if (n.job !== job) { feedMsg(`The ${n.name} advancement is in ${sageTown(n.job)?.name}`); return; }
  if (player.level < n.level) return; // too early: he simply says nothing
  openConfirm(`${n.title.toUpperCase()}: ${n.name.toUpperCase()}?`, () => {
    if (!advanceJob()) return;
    trainer.open = false; // the sage's dialog is gone, so the jobUp effect and
    // its sound play over the world instead of behind the window (#1551)
    game.fx.push({ type: 'jobUp', x: player.x, y: player.y + player.h, t: FX_DUR.jobUp, follow: true });
    sfx.jobUp();
    bannerMsg(n.name.toUpperCase(), 'NEW SKILLS AVAILABLE');
    feedMsg(`You are now a ${n.name}`);
  });
}
