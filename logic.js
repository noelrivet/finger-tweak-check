// Scoring and plan logic for Finger tweak check. Pure functions: no DOM, no storage.
// Loaded by index.html and by the unit tests in tests/.

export const RED = [
  ['cantbend','I cannot bend the fingertip joint at all'],
  ['deform','The finger looks bent, crooked or deformed'],
  ['numb','Numbness, tingling, or the finger is pale, blue or cold'],
  ['infect','Redness and heat that is spreading, or fever'],
  ['wound','There is an open cut or wound'],
  ['bigswell','Large swelling or bruising that keeps growing'],
  ['trauma','It happened in a fall or the finger was crushed or dislocated']];

export const COND = {
  pulley:{name:'Pulley strain or rupture', short:'pulley injury'},
  lumb:{name:'Lumbrical muscle tear', short:'lumbrical tear'},
  tendon:{name:'Flexor tendon strain or tenosynovitis', short:'flexor tendon strain'},
  syn:{name:'PIP joint capsulitis (synovitis)', short:'joint capsulitis'},
  coll:{name:'Collateral ligament sprain', short:'collateral ligament sprain'}};
export function triage(S) {
  const h = S.h || {}, t = S.t || {}, p = S.p || {}, z = new Set(h.zones||[]), grips = new Set(h.grips||[]);
  const tp = (id, k='pain') => t[id]?.[k];
  const sc = {pulley:1, syn:.5, tendon:.3, lumb:.3, coll:.2};
  const why = {pulley:[], syn:[], tendon:[], lumb:[], coll:[]};
  const add = (c, n, w) => { sc[c] += n; why[c].push(w); };
  const crimpP = tp('crimp') ?? null, openP = tp('open') ?? null;
  if (h.onset === 'sudden') add('pulley', 2, 'sudden onset while loading');
  if (h.onset === 'gradual') { add('syn', 2, 'gradual onset'); add('tendon', 1, 'gradual onset'); }
  if (h.pop === 'yes') add('pulley', 2.5, 'felt or heard a pop');
  if (grips.has('crimp')) add('pulley', 2, 'hurt in a crimp');
  if (grips.has('pocket')) add('lumb', 3, 'hurt in a pocket or split-finger grip');
  if (grips.has('slip')) { add('lumb', 1.5, 'foot slip or hard catch'); add('pulley', .5, 'shock load'); }
  if (grips.has('twist')) add('coll', 3.5, 'sideways or twisting load');
  if (grips.has('overuse')) { add('syn', 1.5, 'no single moment, built up over sessions'); add('tendon', 1, 'built up over sessions'); }
  if (z.has('a2')) add('pulley', 3, 'pain at the base segment (A2 area)');
  if (z.has('a4')) add('pulley', 3, 'pain at the middle segment (A4 area)');
  if (z.has('pip_palm')) { add('pulley', 1, 'palm side of middle joint (A3 area)'); add('syn', 1, 'pain at the middle joint'); }
  if (z.has('pip_back')) add('syn', 3.5, 'pain around or behind the middle joint');
  if (z.has('pip_side')) add('coll', 3.5, 'pain at the side of the middle joint');
  if (z.has('palm')) add('lumb', 3.5, 'pain in the palm between fingers');
  if (z.has('forearm')) add('tendon', 2.5, 'pain spreading into the forearm');
  if (['a2','a4','pip_palm','palm'].filter(x => z.has(x)).length >= 3) add('tendon', 2, 'pain along the whole palm side');
  if (h.swell && h.swell !== 'none') { add('syn', h.swell === 'marked' ? 2 : 1, 'swelling'); add('coll', .5, 'swelling'); }
  if (h.bruise === 'yes') add('pulley', 1, 'bruising');
  if (h.stiff === 'yes') add('syn', 2, 'morning stiffness');
  if (+h.days > 42) add('syn', 1.5, 'symptoms for more than 6 weeks');
  if (crimpP != null && openP != null && crimpP - openP >= 2) add('pulley', 1.5, 'crimp hurts more than open hand');
  if (crimpP >= 4) add('pulley', 1, 'half-crimp press painful');
  if (crimpP != null && openP != null && openP - crimpP >= 2) add('lumb', 1, 'open hand hurts more than crimp');
  if (crimpP >= 3 && openP >= 3 && Math.abs(crimpP - openP) <= 1) add('tendon', 1.5, 'every grip hurts about the same');
  if (tp('lumb') >= 3) add('lumb', tp('lumb') >= 6 ? 4.5 : 3.5, 'positive lumbrical stress test');
  if (tp('fdp','can') === 'hurt') add('tendon', 2, 'fingertip-only bend is painful');
  if (tp('side') >= 3) add('coll', tp('side') >= 6 ? 4 : 3, 'side stress painful');
  if (tp('fist') >= 3) add('syn', 1, 'pain at end of fist');
  if (tp('ext') >= 3) add('syn', .5, 'pain when fully straight');
  if (tp('bow','seen') === 'yes') add('pulley', 3, 'visible bowstringing');
  const fi = t.fist?.injured, fh = t.fist?.healthy, ei = t.ext?.injured, eh = t.ext?.healthy;
  let flexDef = null, extLag = null;
  if (fi && fh) { flexDef = fh.pip - fi.pip; if (flexDef >= 15) add('syn', 2, `${Math.round(flexDef)}° less bend than the other hand`); }
  if (ei && eh) { extLag = ei.pip - eh.pip; if (extLag >= 10) add('syn', 1.5, `${Math.round(extLag)}° extension lag`); }
  const T = 2.8, ex = Object.fromEntries(Object.entries(sc).map(([k,v]) => [k, Math.exp(v/T)]));
  const tot = Object.values(ex).reduce((a,b) => a+b, 0);
  const ranked = Object.keys(sc).map(k => ({id:k, p:ex[k]/tot, why:why[k]})).sort((a,b) => b.p - a.p);
  // severity
  const rest = +h.rest || 0, maxTest = Math.max(0, ...['crimp','open','lumb','side','fist'].map(x => tp(x) ?? 0));
  let sev = 1 + (rest >= 4 || maxTest >= 6 || h.swell === 'marked' ? 1 : 0) + (rest >= 7 || maxTest >= 9 ? 1 : 0);
  let grade = 1;
  if (h.pop === 'yes' || (crimpP ?? 0) >= 5 || h.swell === 'marked') grade = 2;
  if (h.pop === 'yes' && (h.swell === 'marked' || h.bruise === 'yes') && (crimpP ?? 6) >= 6) grade = 3;
  if (tp('bow','seen') === 'yes') grade = 4;
  // flags
  const flags = [];
  const rf = new Set(S.rf || []);
  RED.forEach(([k,l]) => rf.has(k) && flags.push(l));
  if (tp('fdp','can') === 'no' && !rf.has('cantbend')) flags.push('You could not bend the fingertip on its own (possible deep flexor tendon avulsion, which needs a hand surgeon within days)');
  if (tp('bow','seen') === 'yes') flags.push('Visible bowstringing suggests more than one pulley has ruptured (grade IV), which is often treated surgically');
  if (tp('side','lax') === 'yes') flags.push('The middle joint felt loose under side stress (possible complete ligament tear)');
  if (+p.age && +p.age < 18 && (z.has('pip_back') || z.has('pip_palm') || h.onset === 'gradual')) flags.push('Under 18 with middle-joint pain: growth-plate stress fractures are common in young climbers and need an X-ray');
  if (rest >= 7) flags.push('Severe pain at rest');
  if (+h.days > 42 && ranked[0].id === 'syn') flags.push('Joint pain lasting more than 6 weeks: worth a clinical check, as injection or other treatment may help');
  const answered = ['onset','pop','swell','rest'].filter(k => h[k] != null).length + (z.size ? 2 : 0) + Object.keys(t).length;
  const top = ranked[0], gap = top.p - ranked[1].p;
  const conf = answered < 5 ? 'Low' : top.p >= .6 && gap >= .3 ? 'High' : top.p >= .4 ? 'Moderate' : 'Low';
  return {ranked, sev, grade, flags, conf, flexDef, extLag};
}

/* ---------- personalised plan ---------- */
export const PH = { // day each phase ends: [protect, restore motion, rebuild capacity, return to climbing]
  pulley:{1:[3,14,28,42],2:[10,21,28,49],3:[14,35,49,91],4:[14,42,120,183]},
  lumb:{1:[3,10,21,28],2:[7,21,35,49],3:[14,35,56,84]},
  tendon:{1:[5,14,21,35],2:[10,21,35,56],3:[14,35,56,84]},
  syn:{1:[7,21,28,42],2:[14,28,42,63],3:[14,42,63,91]},
  coll:{1:[5,14,21,35],2:[10,28,42,56],3:[21,42,70,98]}};
export const TAPE = {pulley:{1:84,2:84,3:182,4:365}};
export function factors(S) {
  const p = S.p || {}, out = []; let m = 1;
  const kg = +p.weight ? (p.units === 'imperial' ? p.weight*0.4536 : +p.weight) : null;
  const cm = +p.height ? (p.units === 'imperial' ? p.height*2.54 : +p.height) : null;
  const age = +p.age;
  if (age >= 30) { const a = age >= 50 ? .3 : age >= 40 ? .2 : .1; m += a; out.push([`Age ${age}`, `+${a*100}%`, 'collagen turnover and tendon healing slow with age']); }
  const bmi = kg && cm ? kg / (cm/100)**2 : null;
  if (bmi && bmi > 27) { m += .1; out.push([`BMI ${bmi.toFixed(1)}`, '+10%', 'more load per finger at any grip']); }
  if (kg && kg > 85) { m += .05; out.push([`${Math.round(kg)} kg`, '+5%', 'higher absolute load when you start hanging again']); }
  if (+p.years < 2 && p.years !== '' && p.years != null) { m += .1; out.push(['Under 2 years climbing', '+10%', 'pulleys and tendons are still adapting to climbing load']); }
  if (p.prior === 'yes') { m += .15; out.push(['Previous injury to this finger', '+15%', 're-injury risk is higher']); }
  if (+S.h?.days > 21) { m += .1; out.push([`${S.h.days} days since onset`, '+10%', 'injuries left untreated for weeks tend to settle more slowly']); }
  m = Math.min(1.6, m);
  return {m, out, kg, cm, bmi};
}
// Formats "day n after the injury" as a short date, counting back S.h.days from now.
export const makeDay = (S, now = new Date()) => n => { const d = new Date(now); d.setHours(12,0,0,0); d.setDate(d.getDate() - (+S.h?.days || 0) + n); return d.toLocaleDateString(undefined, {month:'short', day:'numeric'}); };
export function plan(r, S, day = makeDay(S)) {
  const c = r.ranked[0].id, lvl = c === 'pulley' ? r.grade : Math.min(3, r.sev);
  const {m, out, kg} = factors(S), raw = PH[c][lvl];
  const ends = raw.map((d, i) => i === 0 ? d : Math.round(raw[0] + (d - raw[0]) * m));
  const W = kg || 70, k = f => Math.round(W * f / 2.5) * 2.5;
  const g = Math.max(0, +S.p.grade || 0), V = n => 'V' + Math.max(0, n);
  const strong = (+S.p.years >= 2 && g >= 5) || S.p.board === 'structured';
  const tape = c === 'pulley' ? `H-tape the injured pulley whenever you climb until ${day(Math.round(TAPE.pulley[lvl]*m))}.` :
    c === 'coll' ? 'Buddy-tape to the neighbouring finger on the injured side whenever you climb, for 6–8 weeks.' :
    c === 'lumb' ? 'Buddy-tape so the sore finger cannot split from its neighbour (tape it to the finger it was pulled away from).' :
    c === 'syn' ? 'A figure-of-eight or simple circular tape around the middle joint can calm it when climbing restarts.' : 'Taping is optional; it gives little support to tendons.';
  const avoid = {pulley:'full crimps, small edges, dynamic catches and campusing', lumb:'pockets, one- and two-finger holds, and any grip where the sore finger sits lower or higher than its neighbours',
    tendon:'high-volume crimping, long sessions and hangboard repeaters', syn:'full crimps, high-volume crimping, and forcing the joint into end-range', coll:'side-pulls and gastons with the sore finger, jamming, and twisting loads'}[c];
  const P = [
    {n:'Protect and calm it', d:[0, ends[0]], items:[
      c === 'pulley' && lvl === 4 ? 'See a hand surgeon now. Multiple pulley ruptures are usually repaired surgically, and this plan is only an outline of the usual timeline after surgery.' :
      c === 'pulley' && lvl >= 2 ? `Protect the pulley: a ring splint or tape for ${lvl === 2 ? '10' : '10–14'} days (Schöffl 2003). Grade III is often given a thermoplastic ring.` : 'No splint is needed, but stop climbing and anything that hurts.',
      'Keep the finger moving gently in its pain-free range: tendon glides (straight, hook, full fist, flat fist, tabletop), 10 slow reps, 3 times a day.',
      c === 'syn' ? 'Calm the joint: contrast or warm hand baths, gentle traction, and no forced bending. Most capsulitis settles with 0–14 days off climbing (Schöffl 2025).' : 'Ice is optional for comfort only; it does not speed healing.',
      'Keep training what does not hurt: legs, core, shoulders, and pull-ups on a bar with the hand open only if they are pain-free.']},
    {n:'Restore motion and start light loading', d:[ends[0], ends[1]], items:[
      'Full pain-free movement is the goal of this phase. Compare your fist and straightening with the other hand each week using the camera tests.',
      'Soft putty or rice-bucket work: open-hand squeezes 3 × 15, every day, pain no more than 2/10.',
      'Finger extensor work with a rubber band, 3 × 20.',
      `Pain rule for every exercise from here on: up to 2/10 during the exercise is fine, as long as the finger is back to normal by the next morning (pain-monitoring model, Silbernagel 2007).`,
      c === 'lumb' ? 'Gentle lumbrical stretch: the test position, held 20 seconds, 3 times, never into sharp pain.' : 'Light isometric squeezes of a towel or soft ball, 5 × 10 seconds, open hand.']},
    {n:'Rebuild finger strength', d:[ends[1], ends[2]], items:[
      `Feet-on-the-floor hangs or no-hang lifts (a block or edge you lift off the floor), 20 mm edge, open hand: 6 × 10 seconds on, 50 seconds off, 1–2 sets, every other day.`,
      `Start at about ${k(.2)} kg (20% of your ${Math.round(W)} kg bodyweight). Add about ${k(.05)} kg a week while the pain rule holds, aiming for about ${k(.5)}–${k(.6)} kg by ${day(ends[2])}.`,
      c === 'pulley' || c === 'syn' ? `Add half-crimp only once open hand at ${k(.35)} kg is pain-free; start half-crimp at ${k(.25)} kg.` : `Add half-crimp at ${k(.3)} kg when open hand is pain-free.`,
      c === 'lumb' ? 'Train all four fingers together only: no pockets or two-finger work yet.' : 'Easy traversing on big holds is fine towards the end of this phase if pain stays under 2/10.',
      'Optional: 15 g gelatin with some vitamin C about an hour before loading. Small studies show it raises collagen synthesis (Shaw 2017); evidence for fingers is limited.']},
    {n:'Return to climbing', d:[ends[2], ends[3]], items:[
      g ? `Start on ${V(g-4)} to ${V(g-3)} problems with big holds and open hand, about half your usual volume, 2 sessions a week with a rest day between. Move up one grade a week while the pain rule holds; aim to be back at ${V(g)} by ${day(ends[3])}.` :
        'Start on easy climbs with big holds and open hand at about half your usual volume, 2 sessions a week, and move up one grade a week while the pain rule holds.',
      `Avoid ${avoid} until the last two weeks of this phase.`,
      tape,
      `Keep the hangboard work going once a week at the load you reached (about ${k(.6)} kg or more), and warm up fingers on every session: easy climbing then progressive hangs.`]},
    {n:'Get stronger than before', d:[ends[3], null], items:[
      strong ? `Max hangs (López-Rivera 2012): 20 mm edge, half crimp, 5 × 10 seconds, 3 minutes rest, twice a week, for 4 weeks, then reassess. Start at bodyweight and add ${k(.025)}–${k(.05)} kg every 1–2 weeks while pain-free.` :
        `Repeaters on a 20 mm edge, open hand and half crimp: 7 s on, 3 s off × 6, 3 sets, 3 minutes between, twice a week, with feet assisting to about ${k(.7)}–${k(.8)} kg (70–80% bodyweight). Build to full bodyweight over 4–6 weeks. Wait for 2+ years of climbing before max hangs.`,
      c === 'pulley' ? 'Rebuild the crimp last: add full-crimp training only after 4 pain-free weeks of half crimp.' :
        c === 'lumb' ? 'Re-introduce pockets slowly: three-finger pockets first, then two-finger, with low load.' : 'Train all grip types evenly so no one structure carries the load.',
      'Keep 48 hours between hard finger sessions and no more than three finger-intensive days a week. Treat any new pain above 3/10 as a signal to drop back a phase.',
      'Keep extensor and antagonist work (3 × 20) in the routine.']}];
  return {c, lvl, ends, m, out, P, tape, W, kgKnown: !!kg};
}


// Camera measurements (joint angles in S.t[test].injured / .healthy) belong to one finger on one hand.
// When the user changes finger or hand they no longer apply, so drop them and keep the typed answers.
export function clearMeasurements(t) {
  const out = {};
  for (const [id, v] of Object.entries(t || {})) {
    const { injured, healthy, ...rest } = v || {};
    if (Object.keys(rest).length) out[id] = rest;
  }
  return out;
}
