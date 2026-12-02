import test from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, createGame, playerWon, viewGame } from '../web/engine.js';

// Seeded clients consume only the v3 capabilities they are actually offered.
// The first board contains all fourteen additions; the others stress repeated
// inventories, relationship chains and the older death/protection abilities.
const boards = [
  { roles: { gargoyle: 1, evilKnight: 1, wolfShaman: 1, mechanicalWolf: 1,
    bear: 1, whiteCat: 1, pufferfish: 1, mirrorGirl: 1, crow: 1, pureWhiteGirl: 1,
    cupid: 1, lonelyGirl: 1, thief: 1, cursedFox: 1, villager: 2, witch: 1, hunter: 1 },
    thiefChoices: ['seer', 'guard'] },
  { roles: { wolf: 1, mechanicalWolf: 2, gargoyle: 1, pufferfish: 2, bear: 2,
    whiteCat: 2, lonelyGirl: 2, mirrorGirl: 1, crow: 2, villager: 3 } },
  { roles: { wolf: 2, cupid: 1, cursedFox: 1, lonelyGirl: 2, whiteCat: 1,
    pufferfish: 1, dreamer: 1, witch: 1, hunter: 1, knight: 1, thief: 1, villager: 3 },
    thiefChoices: ['mirrorGirl', 'crow'] },
];

function randomFor(seed) {
  let current = seed >>> 0;
  return () => { current = (Math.imul(current, 1664525) + 1013904223) >>> 0; return current / 0x100000000; };
}

function actionFor(v, random) {
  const a = v.action;
  const pick = values => values[Math.floor(random() * values.length)];
  const targets = a.targets ?? [];
  const base = { type: a.type, ...(a.deadline ? { round: v.round, turnDeadline: a.deadline } : {}) };
  if (a.type === 'pass') return base;
  if (a.type === 'thief') {
    const allowed = a.cards.filter(card => card.allowed !== false);
    assert(allowed.length, 'a thief must be offered at least one legal extra card');
    return { ...base, cardId: pick(allowed).id };
  }
  if (a.type === 'cupid') {
    assert(targets.length >= 2);
    const first = pick(targets);
    return { ...base, targetId: first.id, secondTargetId: pick(targets.filter(p => p.id !== first.id)).id };
  }
  if (a.type === 'lonelyGirl') {
    assert(targets.length, 'the mandatory idol choice has a legal target');
    return { ...base, targetId: pick(targets).id };
  }
  if (a.type === 'pufferfish') return { ...base, choice: random() < 0.75 ? 'use' : 'skip' };
  if (a.type === 'sheriff_signup') return { ...base, choice: random() < 0.4 ? 'join' : 'skip' };
  if (a.type === 'sheriff_direction') return { ...base, choice: random() < 0.5 ? 'left' : 'right' };
  if (a.type === 'witch') {
    if (a.choices.includes('save') && random() < 0.5) return { ...base, choice: 'save', targetId: v.privateInfo.nightVictim.id };
    if (a.choices.includes('poison') && targets.length && random() < 0.55) return { ...base, choice: 'poison', targetId: pick(targets).id };
    return { ...base, choice: 'skip', targetId: null };
  }
  if (a.type === 'magician') {
    if (targets.length < 2 || random() < 0.3) return { ...base, targetId: null, secondTargetId: null };
    const first = pick(targets);
    return { ...base, targetId: first.id, secondTargetId: pick(targets.filter(p => p.id !== first.id)).id };
  }
  if (a.type === 'miracleMerchant') {
    return targets.length && random() < 0.7
      ? { ...base, targetId: pick(targets).id, choice: pick(a.choices.filter(value => value !== 'skip')) }
      : { ...base, targetId: null, choice: 'skip' };
  }
  return { ...base, targetId: targets.length && (a.required || random() > 0.12) ? pick(targets).id : null };
}

function verifyPrivacy(g) {
  if (g.phase === 'finished') return;
  const spectator = viewGame(g, null);
  assert.deepEqual(spectator.privateInfo, {}, 'spectators cannot receive role or relationship inventories');
  assert.equal(spectator.myTeam, null);
  for (const p of spectator.players) {
    assert.equal(p.team, undefined, 'public seating must not disclose dynamic victory factions');
    if (!p.publicRole) assert.equal(p.role, undefined);
  }
  for (const p of g.players) {
    const v = viewGame(g, p.id);
    assert.equal(v.privateInfo.team, undefined, 'private data must not bypass the hidden objective policy');
    if (['cupid', 'lonelyGirl', 'thief'].includes(v.myRole)) assert.equal(v.myTeam, null);
    for (const relationship of v.privateInfo.relationships ?? []) {
      assert.equal(relationship.objectiveKnown, false);
      for (const linked of relationship.players) assert.deepEqual(Object.keys(linked).sort(), ['id', 'name', 'seat']);
    }
    for (const target of v.action?.targets ?? []) assert.deepEqual(Object.keys(target).sort(), ['id', 'name', 'seat']);
  }
}

for (const [boardIndex, board] of boards.entries()) {
  test(`v3 board ${boardIndex + 1} completes mixed and duplicate-role games without leaked objectives or stalled abilities`, () => {
    const seenActions = new Set();
    let groupedWindows = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const random = randomFor(seed + 47_000 + boardIndex * 1000);
      const count = Object.values(board.roles).reduce((sum, n) => sum + n, 0);
      const players = Array.from({ length: count }, (_, i) => ({ id: `v3-simulation-${i}`, name: `混板${i + 1}` }));
      const g = createGame(players, { ...board, victory: seed % 2 ? 'side' : 'all', sheriff: seed % 3 === 0,
        nightSeconds: 30, otherNightSeconds: 30, daySeconds: 60 }, { now: 1_800_000_000_000, random });
      assert.equal(g.rulesVersion, 3);
      let steps = 0;
      while (g.phase !== 'finished' && steps++ < 1200) {
        const phase = g.phase, deadline = g.deadline;
        verifyPrivacy(g);
        const stages = phase === 'night' ? viewGame(g, null).nightStages : [];
        if (phase === 'night') {
          assert.equal(g.night.scheduleVersion, 3);
          assert(stages.length && stages.every(stage => stage.deadline === deadline));
          if (stages.length > 1) groupedWindows++;
          if (stages.some(stage => stage.type === 'wolf')) assert.deepEqual(stages.map(stage => stage.type), ['wolf']);
          if (stages.some(stage => stage.type === 'luckySkill')) assert.deepEqual(stages.map(stage => stage.type), ['luckySkill']);
        }
        const now = Math.min(g.deadline, g.inactivityDeadline ?? Infinity) - 1;
        const dayActor = g.players.map(p => ({ p, v: viewGame(g, p.id) }))
          .find(({ v }) => (v.canDuel && random() < 0.12) || (v.canExplode && random() < 0.025));
        if (dayActor) {
          const { p, v } = dayActor;
          if (v.canDuel && v.duelTargets.length) {
            const target = v.duelTargets[Math.floor(random() * v.duelTargets.length)];
            act(g, p.id, { type: 'duel', targetId: target.id }, now);
          } else {
            const target = v.explodeTargets?.[Math.floor(random() * v.explodeTargets.length)];
            act(g, p.id, { type: 'explode', targetId: target?.id ?? null }, now);
          }
        } else {
          for (const p of g.players) {
            const v = viewGame(g, p.id);
            if (!v.actionable || (v.submitted && phase === 'night')) continue;
            const action = actionFor(v, random);
            seenActions.add(action.type);
            if (phase === 'night') assert(stages.some(stage => stage.type === action.type), 'future windows do not offer early capabilities');
            assert.doesNotThrow(() => act(g, p.id, action, now),
              JSON.stringify({ board: boardIndex + 1, seed, round: g.round, phase, role: v.myRole, action }));
            if (phase === 'night') {
              assert.equal(g.phase, 'night', 'submitting one action never ends a concurrent night window');
              assert.equal(g.deadline, deadline);
            }
            if (g.phase !== phase || g.deadline !== deadline) break;
          }
        }
        if (g.phase === phase && g.deadline === deadline) advance(g, deadline);
        assert.equal(new Set(g.pendingHunters).size, g.pendingHunters.length, 'a death chain must not enqueue a gun twice');
      }
      assert.equal(g.phase, 'finished', `board ${boardIndex + 1}, seed ${seed}, round ${g.round} must converge`);
      assert(['good', 'wolf', 'third', 'draw'].includes(g.winner));
      assert.equal(g.deadline, null);
      assert.equal(new Set(g.winnerIds).size, g.winnerIds.length, 'the final winner roster contains unique players');
      for (const p of g.players) assert.equal(playerWon(g, p.id), g.winnerIds.includes(p.id));
      assert.equal(viewGame(g, null).players.filter(p => p.role).length, count, 'the completed replay reveals all final identities');
    }
    assert(groupedWindows > 0, 'these games must exercise concurrent windows');
    assert(seenActions.has('wolf') && seenActions.has('vote') && seenActions.has('lonelyGirl'));
    if (boardIndex === 0) for (const type of ['thief', 'cupid', 'mechanicalWolf', 'gargoyle', 'mirrorGirl', 'crow', 'pureWhiteGirl', 'wolfShaman', 'pufferfish']) {
      assert(seenActions.has(type), `the complete board must exercise ${type}`);
    }
  });
}
