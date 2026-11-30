import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, act, advance, viewGame } from '../web/engine.js';

// Exercise complete games through the same capability/target protocol sent to
// clients. Seeded choices cover mixed and duplicate abilities, interrupted days,
// simultaneous deaths, empty target lists, and terminal-state progress.
const boards = [
  { wolfKing: 1, whiteWolfKing: 1, villager: 1, seer: 1, witch: 1, hunter: 1, guard: 1, fool: 1, knight: 1,
    dreamer: 1, magician: 1, demonHunter: 1, gravekeeper: 1, miracleMerchant: 1,
    nightmare: 1, wolfBeauty: 1, bloodMoonApostle: 1, hiddenWolf: 1 },
  { wolf: 1, nightmare: 1, wolfBeauty: 1, hiddenWolf: 1, villager: 5,
    dreamer: 1, magician: 1, miracleMerchant: 1, witch: 1, hunter: 1, demonHunter: 1, gravekeeper: 1 },
  { nightmare: 2, hiddenWolf: 2, villager: 4, dreamer: 2, magician: 2, miracleMerchant: 2, hunter: 1, witch: 1 },
];
function randomFor(seed) {
  let current = seed >>> 0;
  return () => { current = (Math.imul(current, 1664525) + 1013904223) >>> 0; return current / 0x100000000; };
}
function choiceFor(view, random) {
  const a = view.action;
  const pick = values => values[Math.floor(random() * values.length)];
  const targets = [...a.targets];
  const base = { type: a.type };
  if (a.deadline) Object.assign(base, { round: view.round, turnDeadline: a.deadline });
  if (a.type === 'pass') return base;
  if (a.type === 'sheriff_signup') return { ...base, choice: random() < 0.35 ? 'join' : 'skip' };
  if (a.type === 'sheriff_direction') return { ...base, choice: random() < 0.5 ? 'left' : 'right' };
  if (a.type === 'witch') {
    if (a.choices.includes('save') && random() < 0.5) return { ...base, choice: 'save', targetId: view.privateInfo.nightVictim.id };
    if (a.choices.includes('poison') && targets.length && random() < 0.5) return { ...base, choice: 'poison', targetId: pick(targets).id };
    return { ...base, choice: 'skip', targetId: null };
  }
  if (a.type === 'magician') {
    if (targets.length < 2 || random() < 0.35) return { ...base, targetId: null, secondTargetId: null };
    const first = pick(targets);
    return { ...base, targetId: first.id, secondTargetId: pick(targets.filter(p => p.id !== first.id)).id };
  }
  if (a.type === 'miracleMerchant') {
    return targets.length && random() < 0.7
      ? { ...base, targetId: pick(targets).id, choice: pick(a.choices.filter(v => v !== 'skip')) }
      : { ...base, targetId: null, choice: 'skip' };
  }
  return { ...base, targetId: targets.length && (a.required || random() > 0.2) ? pick(targets).id : null };
}

for (const [boardIndex, roles] of boards.entries()) {
  test(`mixed-role board ${boardIndex + 1} completes seeded games without stale abilities or stalled phases`, () => {
    let parallelWindows = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const random = randomFor(seed + boardIndex * 1000);
      const count = Object.values(roles).reduce((sum, n) => sum + n, 0);
      const players = Array.from({ length: count }, (_, i) => ({ id: `simulation-${i}`, name: `模拟${i + 1}` }));
      const game = createGame(players, { roles, victory: seed % 2 ? 'side' : 'all', sheriff: seed % 3 === 0,
        nightSeconds: 30, otherNightSeconds: 30, daySeconds: 60 }, { now: 1_800_000_000_000, random });
      let steps = 0;
      while (game.phase !== 'finished' && steps++ < 1200) {
        const phase = game.phase, deadline = game.deadline;
        const nightStages = phase === 'night' ? viewGame(game, null).nightStages : [];
        if (phase === 'night') {
          assert(nightStages.length > 0 && nightStages.every(stage => stage.deadline === deadline), 'current group shares one deadline');
          if (nightStages.length > 1) parallelWindows++;
          if (nightStages.some(stage => stage.type === 'wolf')) assert.deepEqual(nightStages.map(stage => stage.type), ['wolf'], 'the pack owns its entire window');
          if (nightStages.some(stage => stage.type === 'luckySkill')) assert.deepEqual(nightStages.map(stage => stage.type), ['luckySkill'], 'gifts follow native actions in their own window');
        }
        const now = Math.min(game.deadline, game.inactivityDeadline ?? Infinity) - 1;
        const daySkill = game.players.map(p => ({ p, v: viewGame(game, p.id) }))
          .find(({ v }) => (v.canExplode && random() < 0.035) || (v.canDuel && random() < 0.12));
        if (daySkill) {
          const { p, v } = daySkill;
          if (v.canDuel) {
            const target = v.duelTargets[Math.floor(random() * v.duelTargets.length)];
            if (target) act(game, p.id, { type: 'duel', targetId: target.id }, now);
          } else {
            const target = v.explodeTargets?.[Math.floor(random() * v.explodeTargets.length)];
            act(game, p.id, { type: 'explode', targetId: target?.id ?? null }, now);
          }
        } else {
          for (const p of game.players) {
            const view = viewGame(game, p.id);
            if (!view.actionable || (view.submitted && game.phase === 'night')) continue;
            const action = choiceFor(view, random);
            if (phase === 'night') assert(nightStages.some(stage => stage.type === action.type), 'a future group cannot act early');
            assert.doesNotThrow(() => act(game, p.id, action, now),
              JSON.stringify({ boardIndex, seed, phase: game.phase, role: p.role, action }));
            if (phase === 'night') {
              assert.equal(game.phase, 'night', 'night actions wait for the group deadline');
              assert.equal(game.deadline, deadline, 'one submission cannot shorten other actors time');
            }
            if (game.phase !== phase || game.deadline !== deadline) break;
          }
        }
        if (game.phase === phase && game.deadline === deadline) advance(game, deadline);
        assert.equal(new Set(game.pendingHunters).size, game.pendingHunters.length, 'death abilities queue once per player');
      }
      assert.equal(game.phase, 'finished', `board ${boardIndex + 1}, seed ${seed} stalled`);
      assert.ok(['good', 'wolf', 'draw'].includes(game.winner));
      assert.equal(game.deadline, null);
      assert.equal(viewGame(game, null).players.filter(p => p.role).length, count);
    }
    if (boardIndex < 2) assert(parallelWindows > 0, 'the mixed boards must exercise real grouped windows');
  });
}
