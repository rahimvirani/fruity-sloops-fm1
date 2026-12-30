// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): how the tests go on this computer. As many emulated FM-1s at once as it has cores, so that a
// small one does them one after the other. From the command line:
//   FM1_JOBS=1      so many at once        FM1_CHIP=older (or newer)   one flash chip only
//   FM1_SLOW=3      wait 3 times longer    FM1_PART="samples"          one part of a test (their names are in its results)
const os = require('os');
const SLOW = Math.max(1, +process.env.FM1_SLOW || 1), JOBS = Math.max(1, Math.floor(+process.env.FM1_JOBS || os.availableParallelism?.() || os.cpus().length));
const wanted = (name, part = '') => (!process.env.FM1_CHIP || name.includes(process.env.FM1_CHIP)) && (!process.env.FM1_PART || !part || part === process.env.FM1_PART);
/* f for each of l, so many at once */
async function each(l, f, most = JOBS) { if (!l.length) throw new Error('No test has that name: see FM1_CHIP and FM1_PART'); let k = 0; await Promise.all(Array.from({ length: Math.min(most, l.length) }, async () => { while (k < l.length) await f(l[k++]); })); }
/* a browser test has a page and an FM-1 in each window: fewer at once */
module.exports = { SLOW, JOBS, WINDOWS: JOBS >= 4 ? 3 : 1, wanted, each, patience: ms => ms * 3 * SLOW };
