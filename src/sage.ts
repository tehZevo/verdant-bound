import { openConfirm } from './confirm';
import { sfx } from './audio';
import { advanceJob, nextJob } from './progress';
import { bannerMsg, game, player } from './state';
import { feedMsg } from './feed';
import { FX_DUR } from './config';

/* ============================================================
   THE SAGE
   An old man in every town who advances your job. Reaching Lv.10, 30 and
   60 makes you eligible; talking to him (and saying yes) takes the job,
   unlocking its skills and adding to your HP and MP (see JOBS).
   ============================================================ */

/** Talk to the Sage: offer the next job if you're ready, else nothing yet. */
export function visitSage(): void {
  const n = nextJob();
  if (!n) return; // the top of the ladder: the Sage simply offers nothing
  if (player.level < n.level) return; // too early: he simply says nothing
  openConfirm(`${n.title.toUpperCase()}: ${n.name.toUpperCase()}?`, () => {
    if (!advanceJob()) return;
    game.fx.push({ type: 'jobUp', x: player.x, y: player.y + player.h, t: FX_DUR.jobUp, follow: true });
    sfx.jobUp();
    bannerMsg(n.name.toUpperCase(), 'NEW SKILLS AVAILABLE');
    feedMsg(`You are now a ${n.name}`);
  });
}
