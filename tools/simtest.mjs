import { makeCourse, VENUES } from '../public/js/data.js';
import { Match } from '../public/js/match.js';
import { planShot } from '../public/js/ai.js';
import { runSim, distanceForSpeed } from '../public/js/physics.js';

const vid = process.argv[2] || 'vicarage';
const s0 = +(process.argv[3] || 0.5), s1 = +(process.argv[4] || 0.5);
const v = VENUES[vid];
const course = makeCourse(v, 'short');
console.log('max roll at 8.5m/s', distanceForSpeed(course, 8.5).toFixed(1), 'court L', course.L);
const m = new Match({ course, venue: v, sides: [{ color: 'blue', skill: s0 }, { color: 'red', skill: s1 }] });
let strokes = 0; const t0 = Date.now(); let maxPlan = 0;
while (m.winner == null && m.totalTurns < 200) {
  const tp = Date.now();
  const g = planShot(m, m.turnSide === 0 ? s0 : s1);
  let r; do { r = g.next(); } while (!r.done);
  maxPlan = Math.max(maxPlan, Date.now() - tp);
  const shot = r.value;
  const start = m.snapshot();
  const sim = m.makeSim(shot);
  runSim(sim);
  const side = m.turnSide;
  const res = m.resolve(sim, start);
  strokes++;
  const tags = [res.scored.length ? 'HOOP' : '', res.roquet ? 'ROQ' : '', res.off.length ? 'OFF' : '', res.rattle ? 'rattle' : ''].join(' ');
  if (process.env.V) console.log(`T${m.totalTurns} s${side} ${m.stroke.type} pts ${m.points(0)}-${m.points(1)} ${tags}`);
}
console.log('winner', m.winner, 'turns', m.totalTurns, 'strokes', strokes, 'pts', m.points(0), m.points(1), 'time', Date.now() - t0, 'ms maxPlan', maxPlan, 'stats', JSON.stringify(m.stats));
