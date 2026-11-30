import assert from 'node:assert/strict';
import test from 'node:test';
import { act, advance, canChat, createGame, isPendingDeath, viewGame } from '../web/engine.js';

// These scenarios exercise the public action/view contract, with no writes to
// private role inventories or night-resolution fields.
function game(roles, options = {}) {
  const count = Object.values(roles).reduce((sum, n) => sum + n, 0);
  return createGame(Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `玩家${i}` })),
    { roles, victory: 'all', sheriff: false, daySeconds: 60, ...options },
    { now: 1000, random: () => 0.99 });
}
const members = (g, role) => g.players.filter(p => p.role === role);
const member = (g, role) => members(g, role)[0];
const view = (g, p) => viewGame(g, p.id);
const publicSeat = (g, p) => viewGame(g, null).players.find(q => q.id === p.id);

function choose(g, actor, target = null, extra = {}) {
  const v = view(g, actor);
  assert(v.action, `${actor.role} should have an action`);
  act(g, actor.id, { type: v.action.type, targetId: target?.id ?? null,
    round: v.round, turnDeadline: v.action.deadline, ...extra }, g.deadline - 1);
}

function night(g, onAction = () => {}) {
  let windows = 0;
  while (g.phase === 'night') {
    assert(++windows < 40, 'night must converge');
    const deadline = g.deadline;
    const stages = viewGame(g, null).nightStages;
    assert(stages.length > 0 && stages.every(s => s.deadline === deadline));
    for (const actor of g.players) {
      const action = view(g, actor).action;
      if (action) {
        assert(stages.some(s => s.type === action.type), 'only the current group can act');
        onAction(actor, action);
        assert.equal(g.phase, 'night', 'submitting an action must not close a shared window');
        assert.equal(g.deadline, deadline, 'all actors retain the full shared window');
      }
    }
    advance(g, deadline);
  }
}

function toAction(g, actor, type) {
  for (let steps = 0; steps < 40; steps++) {
    if (view(g, actor).action?.type === type) return view(g, actor).action;
    assert.equal(g.phase, 'night', `expected ${type} before dawn`);
    advance(g, g.deadline);
  }
  assert.fail(`never reached ${type}`);
}

function finishSpeeches(g) {
  for (let steps = 0; ['discussion', 'lastwords'].includes(g.phase); steps++) {
    assert(steps < 80, 'speech queues must converge');
    act(g, g.currentSpeakerId, { type: 'pass' }, g.deadline - 1);
  }
}

function nextNight(g) {
  for (let steps = 0; g.phase !== 'night'; steps++) {
    assert(steps < 100 && g.phase !== 'finished', 'expected a following night');
    if (['discussion', 'lastwords'].includes(g.phase)) {
      act(g, g.currentSpeakerId, { type: 'pass' }, g.deadline - 1);
    } else if (g.phase === 'hunter') {
      act(g, g.pendingHunters[0], { type: 'hunter', targetId: null }, g.deadline - 1);
    } else advance(g, g.deadline);
  }
}

function exile(g, target) {
  finishSpeeches(g);
  assert.equal(g.phase, 'vote');
  const voter = g.players.find(p => p.alive && p.id !== target.id && view(g, p).action?.type === 'vote');
  assert(voter, 'a voter is available');
  choose(g, voter, target);
  advance(g, g.deadline);
}

function out(g, ...players) {
  for (const p of players) {
    assert.equal(publicSeat(g, p).alive, false, `${p.role} ${p.id} should be out`);
    assert.equal(isPendingDeath(g, p.id), false, `${p.id} must not have a pending gun`);
  }
}

test('hidden wolf hides from allies, has no premature knife or chat, but remains a wolf to a knight', () => {
  const g = game({ wolf: 1, hiddenWolf: 1, seer: 1, knight: 1, villager: 3 });
  const wolf = member(g, 'wolf'), hidden = member(g, 'hiddenWolf'), seer = member(g, 'seer');
  assert.equal(view(g, wolf).players.find(p => p.id === hidden.id).role, undefined);
  assert(!view(g, wolf).privateInfo.wolfTeammates.some(p => p.id === hidden.id));
  assert.equal(view(g, hidden).players.find(p => p.id === wolf.id).role, 'wolf');
  assert.equal(view(g, hidden).action, null);
  assert.equal(canChat(g, hidden.id, 'wolf'), false);
  assert.equal(view(g, hidden).privateInfo.wolfVotes, undefined);
  assert.throws(() => act(g, hidden.id, { type: 'wolf', targetId: seer.id }, g.deadline - 1));
  night(g, (p, a) => { if (a.type === 'seer') choose(g, p, hidden); });
  assert.equal(view(g, seer).privateInfo.results.at(-1).team, 'good');
  finishSpeeches(g);
  assert.equal(view(g, hidden).canExplode, false);
  assert.throws(() => act(g, hidden.id, { type: 'explode' }, g.deadline - 1));
  // The knight uses the real faction, despite the seer's good result.
  advance(g, g.deadline);
  night(g);
  const knight = member(g, 'knight');
  act(g, knight.id, { type: 'duel', targetId: hidden.id }, g.deadline - 1);
  out(g, hidden);
  assert(knight.alive);
});

test('giving a hidden wolf a gift is secret and lethal to the merchant unless dream protection absorbs it', () => {
  for (const protectedMerchant of [false, true]) {
    const g = game({ wolf: 1, hiddenWolf: 1, miracleMerchant: 1, dreamer: 1, villager: 3 });
    const merchant = member(g, 'miracleMerchant'), hidden = member(g, 'hiddenWolf');
    night(g, (p, a) => {
      if (a.type === 'miracleMerchant') choose(g, p, hidden, { choice: 'poison' });
      if (a.type === 'dreamer') choose(g, p, protectedMerchant ? merchant : member(g, 'villager'));
    });
    assert.equal(merchant.alive, protectedMerchant);
    assert.equal(view(g, hidden).privateInfo.gift, undefined);
    assert.deepEqual(viewGame(g, null).privateInfo, {});
    assert.equal(publicSeat(g, merchant).role, undefined);
    assert(!viewGame(g, null).log.some(e => /赠予|赠技|反噬|幸运儿/.test(e.text)));
  }
});

test('first-night fear is blind in both directions and fearing a wolf removes the entire shared knife', () => {
  const g = game({ wolf: 2, nightmare: 1, seer: 1, witch: 1, villager: 3 });
  const nightmare = member(g, 'nightmare'), wolves = members(g, 'wolf');
  for (const wolf of wolves) {
    assert.equal(view(g, nightmare).players.find(p => p.id === wolf.id).role, undefined);
    assert.equal(view(g, wolf).players.find(p => p.id === nightmare.id).role, undefined);
    assert(!(view(g, wolf).privateInfo.wolfTeammates ?? []).some(p => p.id === nightmare.id));
  }
  assert.deepEqual(view(g, nightmare).privateInfo.wolfTeammates ?? [], []);
  choose(g, nightmare, wolves[0]);
  advance(g, g.deadline);
  let sawWitch = false;
  night(g, (p, a) => {
    assert.notEqual(a.type, 'wolf', 'no wolf may sneak in a vote after team fear');
    if (a.type === 'witch') {
      sawWitch = true;
      assert.equal(view(g, p).privateInfo.nightVictim, null);
      assert(!a.choices.includes('save'));
    }
  });
  assert(sawWitch);
  assert(g.players.every(p => p.alive));
});

test('fear suppresses a night-killed hunter gun and cannot target the same living seat on consecutive nights', () => {
  const g = game({ nightmare: 1, hunter: 1, seer: 1, villager: 3 });
  const hunter = member(g, 'hunter');
  night(g, (p, a) => {
    if (a.type === 'nightmare') choose(g, p, hunter);
    if (a.type === 'wolf') choose(g, p, hunter);
  });
  out(g, hunter);
  assert.deepEqual(g.pendingHunters, []);

  const h = game({ nightmare: 1, seer: 1, villager: 4 });
  const feared = member(h, 'seer'), nm = member(h, 'nightmare');
  night(h, (p, a) => { if (a.type === 'nightmare') choose(h, p, feared); });
  nextNight(h);
  assert(!view(h, nm).action.targets.some(p => p.id === feared.id));
  assert.throws(() => choose(h, nm, feared));
});

test('magician redirects attack and poison once while seer results keep the selected seat secret', () => {
  const g = game({ wolf: 2, magician: 1, seer: 1, witch: 1, villager: 3 });
  const [wolf, survivor] = members(g, 'wolf'), victim = member(g, 'villager'), seer = member(g, 'seer');
  let observed = false;
  night(g, (p, a) => {
    if (a.type === 'magician') choose(g, p, wolf, { secondTargetId: victim.id });
    if (a.type === 'wolf') choose(g, p, victim);
    if (a.type === 'seer') choose(g, p, victim);
    if (a.type === 'witch') {
      observed = true;
      assert.deepEqual(view(g, seer).privateInfo.results, [], 'shared-window investigations resolve at the deadline');
      assert.equal(view(g, p).privateInfo.nightVictim.id, victim.id);
      choose(g, p, wolf, { choice: 'poison' });
    }
  });
  assert(observed);
  const result = view(g, seer).privateInfo.results.at(-1);
  assert.equal(result.id, victim.id);
  assert.equal(result.seat, victim.seat);
  assert.equal(result.team, 'wolf');
  out(g, wolf, victim);
  assert(survivor.alive);
  assert.equal(publicSeat(g, seer).role, undefined);
});

test('magician keeps witch self-save validation on the visible knife and maps antidote exactly once', () => {
  for (const rawKnifeIsWitch of [false, true]) {
    const g = game({ wolf: 1, magician: 1, witch: 1, guard: 1, villager: 3 }, { witchSelfSave: 'none' });
    const witch = member(g, 'witch'), villager = member(g, 'villager');
    const raw = rawKnifeIsWitch ? witch : villager;
    night(g, (p, a) => {
      if (a.type === 'magician') choose(g, p, witch, { secondTargetId: villager.id });
      if (a.type === 'wolf') choose(g, p, raw);
      if (a.type === 'witch') {
        assert.equal(view(g, p).privateInfo.nightVictim.id, raw.id);
        assert.equal(a.choices.includes('save'), !rawKnifeIsWitch);
        if (rawKnifeIsWitch) assert.throws(() => choose(g, p, raw, { choice: 'save' }));
        else choose(g, p, raw, { choice: 'save' });
      }
    });
    assert(witch.alive);
    assert.equal(villager.alive, !rawKnifeIsWitch);
  }
});

test('dream consecutive nights use effective targets and magician cannot reuse either exchanged seat', () => {
  const g = game({ wolf: 1, magician: 1, dreamer: 1, hunter: 1, villager: 3 });
  const hunter = member(g, 'hunter'), villager = member(g, 'villager'), magician = member(g, 'magician');
  night(g, (p, a) => {
    if (a.type === 'magician') choose(g, p, hunter, { secondTargetId: villager.id });
    if (a.type === 'dreamer') choose(g, p, villager);
  });
  assert(hunter.alive);
  nextNight(g);
  toAction(g, magician, 'magician');
  assert(!view(g, magician).action.targets.some(p => [hunter.id, villager.id].includes(p.id)));
  assert.throws(() => choose(g, magician, hunter, { secondTargetId: member(g, 'wolf').id }));
  night(g, (p, a) => { if (a.type === 'dreamer') choose(g, p, hunter); });
  out(g, hunter);
  assert.deepEqual(g.pendingHunters, []);
});

test('a two-dreamer death chain reaches a protected hunter and suppresses the gun without duplicate deaths', () => {
  const g = game({ wolf: 1, dreamer: 2, hunter: 1, villager: 3 });
  const [first, second] = members(g, 'dreamer'), hunter = member(g, 'hunter');
  night(g, (p, a) => {
    if (a.type === 'dreamer') choose(g, p, p.id === first.id ? second : hunter);
    if (a.type === 'wolf') choose(g, p, first);
  });
  out(g, first, second, hunter);
  assert.deepEqual(g.pendingHunters, []);
  assert.equal(g.night.publicDeathSeats.length, 3);
  assert.equal(new Set(g.night.publicDeathSeats).size, 3);
});

test('mutually dreaming players survive a normal attack then both die on repeat without recursion', () => {
  const g = game({ wolf: 1, dreamer: 2, villager: 3 });
  const [a, b] = members(g, 'dreamer');
  const plan = (p, action) => {
    if (action.type === 'dreamer') choose(g, p, p.id === a.id ? b : a);
    if (action.type === 'wolf') choose(g, p, a);
  };
  night(g, plan);
  assert(a.alive && b.alive);
  nextNight(g);
  night(g, plan);
  out(g, a, b);
  assert.equal(g.night.publicDeathSeats.length, 2);
});

test('a poisoned beauty charms a dreamer whose existing dream chain still eliminates the hunter', () => {
  const g = game({ wolf: 1, wolfBeauty: 1, dreamer: 1, hunter: 1, witch: 1, villager: 3 });
  const beauty = member(g, 'wolfBeauty'), dreamer = member(g, 'dreamer'), hunter = member(g, 'hunter');
  night(g, (p, a) => {
    if (a.type === 'dreamer') choose(g, p, hunter);
    if (a.type === 'wolfBeauty') choose(g, p, dreamer);
    if (a.type === 'witch') choose(g, p, beauty, { choice: 'poison' });
  });
  out(g, beauty, dreamer, hunter);
  assert.deepEqual(g.pendingHunters, []);
  assert.equal(g.night.publicDeathSeats.length, 3);
});

test('a dream and charm cycle terminates when the dreamer is poisoned and dream death still triggers charm', () => {
  const g = game({ wolf: 1, wolfBeauty: 1, dreamer: 1, witch: 1, hunter: 1, villager: 3 });
  const beauty = member(g, 'wolfBeauty'), dreamer = member(g, 'dreamer');
  night(g, (p, a) => {
    if (a.type === 'dreamer') choose(g, p, beauty);
    if (a.type === 'wolfBeauty') choose(g, p, dreamer);
    if (a.type === 'witch') choose(g, p, dreamer, { choice: 'poison' });
  });
  out(g, beauty, dreamer);
  assert(member(g, 'hunter').alive);
  assert.equal(g.night.publicDeathSeats.length, 2);
  assert.equal(new Set(g.night.publicDeathSeats).size, 2);
});

test('dream protection blocks night charm deaths but expires before a daytime beauty exile', () => {
  for (const nightDeath of [false, true]) {
    const g = game({ wolf: 1, wolfBeauty: 1, dreamer: 1, hunter: 1, witch: 1, villager: 3 });
    const beauty = member(g, 'wolfBeauty'), hunter = member(g, 'hunter');
    night(g, (p, a) => {
      if (a.type === 'dreamer') choose(g, p, hunter);
      if (a.type === 'wolfBeauty') choose(g, p, hunter);
      if (a.type === 'witch' && nightDeath) choose(g, p, beauty, { choice: 'poison' });
    });
    if (nightDeath) {
      out(g, beauty);
      assert(hunter.alive);
    } else {
      exile(g, beauty);
      out(g, beauty, hunter);
      assert.deepEqual(g.pendingHunters, []);
      assert.equal(publicSeat(g, beauty).role, 'wolfBeauty');
      assert(viewGame(g, null).log.some(e => /魅惑|殉情/.test(e.text) && e.text.includes(`${hunter.seat} 号`)));
    }
  }
});

test('the final beauty resolves compulsory charm before the good-win check, while a knight severs the link', () => {
  const g = game({ wolfBeauty: 1, hunter: 1, villager: 4 }, { victory: 'side' });
  const beauty = member(g, 'wolfBeauty'), hunter = member(g, 'hunter');
  night(g, (p, a) => { if (a.type === 'wolfBeauty') choose(g, p, hunter); });
  assert.equal(view(g, beauty).canExplode, false);
  exile(g, beauty);
  assert.equal(g.winner, 'wolf');
  out(g, beauty, hunter);

  const h = game({ wolfBeauty: 1, knight: 1, hunter: 1, villager: 3 });
  const b = member(h, 'wolfBeauty'), victim = member(h, 'hunter'), knight = member(h, 'knight');
  night(h, (p, a) => { if (a.type === 'wolfBeauty') choose(h, p, victim); });
  act(h, knight.id, { type: 'duel', targetId: b.id }, h.deadline - 1);
  out(h, b);
  assert(victim.alive);
  assert.equal(h.winner, 'good');
});

test('blood moon blocks all good actions for one night, preserves resources, and suppresses the dawn gun', () => {
  const g = game({ bloodMoonApostle: 1, wolf: 1, miracleMerchant: 1, hunter: 1,
    witch: 1, seer: 1, guard: 1, villager: 3 });
  const blood = member(g, 'bloodMoonApostle'), hunter = member(g, 'hunter'), lucky = member(g, 'villager');
  night(g, (p, a) => {
    if (a.type === 'miracleMerchant') choose(g, p, lucky, { choice: 'guard' });
  });
  assert.equal(view(g, lucky).privateInfo.gift.used, false);
  act(g, blood.id, { type: 'explode' }, g.deadline - 1);
  assert.equal(g.phase, 'night');
  let windows = 0;
  while (g.phase === 'night') {
    assert(++windows < 40);
    for (const p of g.players.filter(p => p.alive)) {
      const v = view(g, p);
      if (p.role === 'wolf' && v.action?.type === 'wolf') choose(g, p, hunter);
      if (p.role !== 'wolf') {
        assert.equal(v.action, null, `${p.role} is sealed`);
        assert.equal(v.privateInfo.nightVictim, undefined);
      }
    }
    assert.throws(() => act(g, lucky.id, { type: 'luckySkill', targetId: lucky.id }, g.deadline - 1));
    advance(g, g.deadline);
  }
  out(g, blood, hunter);
  assert.deepEqual(g.pendingHunters, []);
  assert.deepEqual(view(g, member(g, 'witch')).privateInfo.potions, { save: true, poison: true });
  assert.equal(view(g, lucky).privateInfo.gift.used, false);
  nextNight(g);
  toAction(g, member(g, 'guard'), 'guard');
  assert(view(g, member(g, 'guard')).action);
});

test('the last blood moon gets one final unsealed knife; a guard may save the last god', () => {
  for (const guarded of [false, true]) {
    const g = game({ bloodMoonApostle: 1, guard: 1, villager: 4 }, { victory: 'side' });
    const blood = member(g, 'bloodMoonApostle'), guard = member(g, 'guard');
    night(g);
    exile(g, blood);
    assert.equal(g.winner, null);
    assert.equal(publicSeat(g, blood).role, 'bloodMoonApostle');
    nextNight(g);
    let guardActed = false, bloodActed = false;
    night(g, (p, a) => {
      if (a.type === 'guard') {
        guardActed = true;
        if (guarded) choose(g, p, guard);
      }
      if (a.type === 'wolf') { bloodActed = true; choose(g, p, guard); }
    });
    assert(guardActed && bloodActed);
    assert.equal(g.winner, guarded ? 'good' : 'wolf');
    assert.equal(guard.alive, guarded);
  }
});

test('dream protection cannot extend blood moon expiry and the last blood self-explosion has no extra life', () => {
  const g = game({ bloodMoonApostle: 1, dreamer: 1, guard: 1, villager: 3 });
  const blood = member(g, 'bloodMoonApostle');
  night(g, (p, a) => { if (a.type === 'dreamer') choose(g, p, member(g, 'villager')); });
  exile(g, blood);
  nextNight(g);
  night(g, (p, a) => { if (a.type === 'dreamer') choose(g, p, blood); });
  out(g, blood);
  assert.equal(g.winner, 'good');

  const h = game({ bloodMoonApostle: 1, seer: 1, villager: 4 });
  night(h);
  act(h, member(h, 'bloodMoonApostle').id, { type: 'explode' }, h.deadline - 1);
  assert.equal(h.winner, 'good');
  assert.equal(h.phase, 'finished');
});

test('two hidden wolves count against blood moon last-wolf revival and inherit a single shared knife together', () => {
  const g = game({ bloodMoonApostle: 1, hiddenWolf: 2, seer: 1, villager: 3 });
  const blood = member(g, 'bloodMoonApostle'), hidden = members(g, 'hiddenWolf');
  for (const p of hidden) assert.equal(view(g, p).action, null);
  night(g);
  exile(g, blood);
  out(g, blood);
  nextNight(g);
  for (const p of hidden) {
    toAction(g, p, 'wolf');
    assert.equal(canChat(g, p.id, 'wolf'), true);
    assert.equal(view(g, p).action.type, 'wolf');
  }
  const victim = member(g, 'villager');
  night(g, (p, a) => { if (a.type === 'wolf') choose(g, p, victim); });
  out(g, victim);
  assert.equal(g.night.publicDeathSeats.length, 1);
});

test('gravekeeper gets no result for an empty vote and gets the true hidden-wolf faction after exile', () => {
  const g = game({ wolf: 1, hiddenWolf: 1, gravekeeper: 1, villager: 3 });
  const keeper = member(g, 'gravekeeper'), hidden = member(g, 'hiddenWolf');
  night(g);
  assert.deepEqual(view(g, keeper).privateInfo.graveResults, []);
  nextNight(g);
  night(g);
  assert.deepEqual(view(g, keeper).privateInfo.graveResults, []);
  exile(g, hidden);
  nextNight(g);
  night(g);
  const result = view(g, keeper).privateInfo.graveResults.at(-1);
  assert.equal(result.id, hidden.id);
  assert.equal(result.team, 'wolf');
  assert.equal(view(g, member(g, 'villager')).privateInfo.graveResults, undefined);
  assert.deepEqual(viewGame(g, null).privateInfo, {});
});

test('native and lucky guard cannot duplicate a selection and both preceding targets are forbidden next night', () => {
  const g = game({ wolf: 1, miracleMerchant: 1, guard: 1, villager: 3 });
  const guard = member(g, 'guard'), [a, b, c] = members(g, 'villager');
  let luckyActed = false;
  night(g, (p, action) => {
    if (action.type === 'miracleMerchant') choose(g, p, guard, { choice: 'guard' });
    if (action.type === 'guard') choose(g, p, a);
    if (action.type === 'wolf') choose(g, p, a);
    if (action.type === 'luckySkill') {
      luckyActed = true;
      assert(!action.targets.some(q => q.id === a.id));
      assert.throws(() => choose(g, p, a));
      choose(g, p, b);
    }
  });
  assert(luckyActed && a.alive);
  assert.equal(view(g, guard).privateInfo.gift.used, true);
  nextNight(g);
  toAction(g, guard, 'guard');
  const targets = view(g, guard).action.targets.map(p => p.id);
  assert(!targets.includes(a.id) && !targets.includes(b.id));
  assert(targets.includes(c.id));
  assert.throws(() => choose(g, guard, b));
});

test('lucky seer is an independent same-night action with private results and no duplicate selection', () => {
  const g = game({ wolf: 2, miracleMerchant: 1, seer: 1, villager: 3 });
  const seer = member(g, 'seer'), [a, b] = members(g, 'wolf');
  let luckyActed = false;
  night(g, (p, action) => {
    if (action.type === 'miracleMerchant') choose(g, p, seer, { choice: 'seer' });
    if (action.type === 'seer') choose(g, p, a);
    if (action.type === 'luckySkill') {
      luckyActed = true;
      assert(!action.targets.some(q => q.id === a.id));
      assert.throws(() => choose(g, p, a));
      choose(g, p, b);
    }
  });
  assert(luckyActed);
  assert.deepEqual(view(g, seer).privateInfo.results.map(r => [r.id, r.team]), [[a.id, 'wolf'], [b.id, 'wolf']]);
  assert.equal(view(g, seer).privateInfo.gift.used, true);
  assert.equal(view(g, member(g, 'villager')).privateInfo.results, undefined);
});

test('simultaneous merchant collisions preserve the later merchant opportunity and do not overwrite a held gift', () => {
  const g = game({ wolf: 1, miracleMerchant: 2, villager: 3 });
  const [first, second] = members(g, 'miracleMerchant').sort((a, b) => a.seat - b.seat);
  const [lucky, other] = members(g, 'villager');
  night(g, (p, action) => {
    if (action.type === 'miracleMerchant') choose(g, p, lucky, { choice: p.id === first.id ? 'seer' : 'poison' });
  });
  assert.equal(view(g, lucky).privateInfo.gift.kind, 'seer');
  assert.equal(view(g, lucky).privateInfo.gift.used, false);
  assert.equal(view(g, lucky).privateInfo.gift.merchantId, undefined);
  nextNight(g);
  toAction(g, second, 'miracleMerchant');
  assert.equal(view(g, first).action, null);
  assert(view(g, second).action.targets.some(p => p.id === lucky.id), 'target availability must not reveal a private gift');
  choose(g, second, lucky, { choice: 'guard' });
  night(g);
  assert.equal(view(g, lucky).privateInfo.gift.kind, 'seer');
  assert.equal(view(g, second).privateInfo.roleState.used, false);
  nextNight(g);
  toAction(g, second, 'miracleMerchant');
  choose(g, second, other, { choice: 'guard' });
  night(g);
  assert.equal(view(g, lucky).privateInfo.gift.kind, 'seer');
  assert.equal(view(g, other).privateInfo.gift.kind, 'guard');
});

test('a lucky villager still counts as a villager for side victory', () => {
  const g = game({ wolf: 1, miracleMerchant: 1, guard: 1, villager: 3 }, { victory: 'side' });
  const [lucky, first, second] = members(g, 'villager');
  night(g, (p, a) => {
    if (a.type === 'miracleMerchant') choose(g, p, lucky, { choice: 'seer' });
    if (a.type === 'wolf') choose(g, p, first);
  });
  assert.equal(view(g, lucky).myRole, 'villager');
  assert.equal(view(g, lucky).privateInfo.gift.used, false);
  exile(g, second);
  nextNight(g);
  night(g, (p, a) => { if (a.type === 'wolf') choose(g, p, lucky); });
  assert.equal(g.winner, 'wolf');
  assert(member(g, 'guard').alive && member(g, 'miracleMerchant').alive);
});

test('all wolves reject a direct beauty knife, while a magician may redirect a different knife onto her', () => {
  const g = game({ wolf: 1, wolfBeauty: 1, magician: 1, seer: 1, villager: 3 });
  const beauty = member(g, 'wolfBeauty'), [rawVictim, charmed] = members(g, 'villager');
  night(g, (p, a) => {
    if (a.type === 'magician') choose(g, p, beauty, { secondTargetId: rawVictim.id });
    if (a.type === 'wolf') {
      assert(!a.targets.some(q => q.id === beauty.id));
      assert.throws(() => choose(g, p, beauty));
      choose(g, p, rawVictim);
    }
    if (a.type === 'wolfBeauty') choose(g, p, charmed);
  });
  out(g, beauty, charmed);
  assert(rawVictim.alive);
  assert.equal(publicSeat(g, beauty).role, undefined, 'night charm must not reveal the beauty');
});

test('lucky poison cannot duplicate the witch native target and still respects demon-hunter immunity', () => {
  const g = game({ wolf: 2, miracleMerchant: 1, witch: 1, demonHunter: 1, villager: 3 });
  const witch = member(g, 'witch'), wolf = member(g, 'wolf'), demon = member(g, 'demonHunter');
  night(g, (p, a) => {
    if (a.type === 'miracleMerchant') choose(g, p, witch, { choice: 'poison' });
    if (a.type === 'witch') choose(g, p, wolf, { choice: 'poison' });
    if (a.type === 'luckySkill') {
      assert(!a.targets.some(q => q.id === wolf.id));
      assert.throws(() => choose(g, p, wolf));
      choose(g, p, demon);
    }
  });
  out(g, wolf);
  assert(demon.alive);
  assert.equal(view(g, witch).privateInfo.potions.poison, false);
  assert.equal(view(g, witch).privateInfo.gift.used, true);
});

test('the final beauty compulsory charm also wins when it clears the town in all-victory mode', () => {
  const g = game({ wolfBeauty: 1, witch: 4, villager: 1 });
  const beauty = member(g, 'wolfBeauty'), [lastGood, ...others] = members(g, 'witch');
  night(g, (p, a) => {
    if (a.type === 'wolfBeauty') choose(g, p, lastGood);
    if (a.type === 'wolf') choose(g, p, member(g, 'villager'));
    if (a.type === 'witch' && others.some(q => q.id === p.id)) choose(g, p, p, { choice: 'poison' });
  });
  assert(lastGood.alive && beauty.alive);
  exile(g, beauty);
  assert.equal(g.winner, 'wolf');
  out(g, beauty, lastGood);
});

test('demon hunter has no first-night hunt, survives both kinds of poison, and can hunt a hidden wolf while attacked', () => {
  const g = game({ wolf: 1, hiddenWolf: 1, miracleMerchant: 1, witch: 1, demonHunter: 1, villager: 3 });
  const demon = member(g, 'demonHunter'), lucky = member(g, 'villager'), hidden = member(g, 'hiddenWolf');
  night(g, (p, a) => {
    assert.notEqual(a.type, 'demonHunter');
    if (a.type === 'miracleMerchant') choose(g, p, lucky, { choice: 'poison' });
    if (a.type === 'witch') choose(g, p, demon, { choice: 'poison' });
    if (a.type === 'luckySkill') choose(g, p, demon);
  });
  assert(demon.alive);
  nextNight(g);
  let hunted = false;
  night(g, (p, a) => {
    if (a.type === 'wolf') choose(g, p, demon);
    if (a.type === 'demonHunter') { hunted = true; choose(g, p, hidden); }
  });
  assert(hunted);
  out(g, demon, hidden);
  assert(member(g, 'wolf').alive);
});

test('magician remaps a demon-hunter selection before checking the true hidden-wolf faction', () => {
  const g = game({ wolf: 1, hiddenWolf: 1, magician: 1, demonHunter: 1, villager: 3 });
  const hidden = member(g, 'hiddenWolf'), raw = member(g, 'villager');
  night(g);
  nextNight(g);
  night(g, (p, a) => {
    if (a.type === 'magician') choose(g, p, hidden, { secondTargetId: raw.id });
    if (a.type === 'demonHunter') choose(g, p, raw);
  });
  out(g, hidden);
  assert(raw.alive && member(g, 'demonHunter').alive);
});

test('failed demon hunting is self-directed damage that dream protection may absorb', () => {
  for (const protectedHunter of [false, true]) {
    const g = game({ wolf: 1, demonHunter: 1, dreamer: 1, villager: 3 });
    const demon = member(g, 'demonHunter'), [target, other] = members(g, 'villager');
    night(g, (p, a) => { if (a.type === 'dreamer') choose(g, p, target); });
    nextNight(g);
    night(g, (p, a) => {
      if (a.type === 'dreamer') choose(g, p, protectedHunter ? demon : other);
      if (a.type === 'demonHunter') choose(g, p, target);
    });
    assert.equal(demon.alive, protectedHunter);
    assert(target.alive);
  }
});

test('parallel seers and witches keep independent revisable choices and resolve only at their common deadline', () => {
  for (const witchesFirst of [false, true]) {
    const g = game({ wolf: 2, seer: 2, witch: 2, villager: 3 });
    const [wolf, survivingWolf] = members(g, 'wolf'), [seer, secondSeer] = members(g, 'seer');
    const [witch, secondWitch] = members(g, 'witch'), [victim, other] = members(g, 'villager');
    for (const p of members(g, 'wolf')) choose(g, p, victim);
    advance(g, g.deadline);
    const deadline = g.deadline;
    assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['seer', 'witch']);
    for (const p of [...members(g, 'seer'), ...members(g, 'witch')]) assert.equal(view(g, p).action.deadline, deadline);
    const seerChoices = () => {
      choose(g, seer, other);
      choose(g, secondSeer, other);
      choose(g, seer, wolf);
    };
    const witchChoices = () => {
      choose(g, witch, other, { choice: 'poison' });
      choose(g, secondWitch, victim, { choice: 'save' });
      choose(g, witch, wolf, { choice: 'poison' });
    };
    for (const submit of witchesFirst ? [witchChoices, seerChoices] : [seerChoices, witchChoices]) submit();
    assert.deepEqual(view(g, seer).action.selected, { targetId: wolf.id });
    assert.deepEqual(view(g, secondSeer).action.selected, { targetId: other.id });
    assert.deepEqual(view(g, witch).action.selected, { targetId: wolf.id, choice: 'poison' });
    assert.deepEqual(view(g, secondWitch).action.selected, { targetId: victim.id, choice: 'save' });
    advance(g, deadline - 1);
    assert.equal(g.deadline, deadline);
    for (const p of members(g, 'seer')) assert.deepEqual(view(g, p).privateInfo.results, []);
    for (const p of members(g, 'witch')) assert.deepEqual(view(g, p).privateInfo.potions, { save: true, poison: true });
    assert(g.players.every(p => p.alive));
    advance(g, deadline);
    assert.deepEqual(view(g, seer).privateInfo.results.map(r => [r.id, r.team]), [[wolf.id, 'wolf']]);
    assert.deepEqual(view(g, secondSeer).privateInfo.results.map(r => [r.id, r.team]), [[other.id, 'good']]);
    assert.deepEqual(view(g, witch).privateInfo.potions, { save: true, poison: false });
    assert.deepEqual(view(g, secondWitch).privateInfo.potions, { save: false, poison: true });
    out(g, wolf);
    assert(victim.alive && other.alive && survivingWolf.alive);
    assert.deepEqual(viewGame(g, null).privateInfo, {});
  }
});

test('a beauty can finish charming while poisoned and hunted in the same group, with deaths deferred until the final night window', () => {
  const g = game({ wolf: 1, wolfBeauty: 1, witch: 1, demonHunter: 1, hunter: 1,
    miracleMerchant: 1, seer: 1, gravekeeper: 1, villager: 3 });
  const beauty = member(g, 'wolfBeauty'), witch = member(g, 'witch'), demon = member(g, 'demonHunter'), hunter = member(g, 'hunter');
  night(g);
  nextNight(g);
  toAction(g, witch, 'witch');
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['wolfBeauty', 'seer', 'witch', 'demonHunter', 'gravekeeper']);
  const deadline = g.deadline;
  choose(g, witch, beauty, { choice: 'poison' });
  choose(g, demon, beauty);
  choose(g, beauty, hunter);
  assert.equal(view(g, beauty).action.deadline, deadline);
  assert.equal(view(g, demon).action.deadline, deadline);
  advance(g, deadline - 1);
  assert(beauty.alive && hunter.alive);
  advance(g, deadline);
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['luckySkill']);
  assert(beauty.alive && hunter.alive, 'registering poison and hunt does not eliminate the beauty before night resolution');
  assert.deepEqual(g.pendingHunters, []);
  advance(g, g.deadline);
  out(g, beauty, hunter);
  assert(demon.alive && witch.alive && member(g, 'wolf').alive);
  assert.deepEqual(g.pendingHunters, [], 'charm still suppresses the hunter gun');
  assert.deepEqual([...g.night.publicDeathSeats].sort((a, b) => a - b), [beauty.seat, hunter.seat].sort((a, b) => a - b));
});

test('the merchant gift is known before dreamer and guard share their full pre-wolf window', () => {
  const g = game({ wolf: 1, miracleMerchant: 1, dreamer: 1, guard: 1, seer: 1, villager: 3 }, { otherNightSeconds: 40 });
  const merchant = member(g, 'miracleMerchant'), dreamer = member(g, 'dreamer'), guard = member(g, 'guard');
  const [first, second] = members(g, 'villager');
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['miracleMerchant']);
  choose(g, merchant, guard, { choice: 'guard' });
  assert.equal(view(g, guard).privateInfo.gift, undefined);
  assert.equal(view(g, guard).action, null);
  assert.equal(view(g, dreamer).action, null);
  const merchantDeadline = g.deadline;
  advance(g, merchantDeadline);
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['dreamer', 'guard']);
  assert.deepEqual(view(g, guard).privateInfo.gift, { kind: 'guard', used: false, receivedRound: 1 });
  assert.equal(g.deadline, merchantDeadline + g.config.otherNightSeconds * 1000);
  assert.equal(view(g, dreamer).action.deadline, view(g, guard).action.deadline);
  choose(g, guard, first);
  choose(g, dreamer, second);
  assert.deepEqual(view(g, guard).action.selected, { targetId: first.id });
  assert.deepEqual(view(g, dreamer).action.selected, { targetId: second.id });
  assert.equal(view(g, member(g, 'wolf')).action, null);
  assert.equal(view(g, member(g, 'seer')).action, null);
  advance(g, g.deadline);
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['wolf']);
  assert.equal(view(g, guard).action, null, 'the lucky guard must not intrude on the wolf window');
});

test('native results unlock a fresh full lucky window without reusing the native choice or deadline', () => {
  const g = game({ wolf: 2, miracleMerchant: 1, seer: 1, witch: 1, villager: 3 }, { otherNightSeconds: 40 });
  const seer = member(g, 'seer'), witch = member(g, 'witch'), wolf = member(g, 'wolf'), victim = member(g, 'villager');
  choose(g, member(g, 'miracleMerchant'), seer, { choice: 'poison' });
  advance(g, g.deadline);
  for (const p of members(g, 'wolf')) choose(g, p, victim);
  advance(g, g.deadline);
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['seer', 'witch']);
  const nativeDeadline = g.deadline;
  choose(g, seer, wolf);
  choose(g, witch, victim, { choice: 'save' });
  assert.deepEqual(view(g, seer).privateInfo.results, []);
  assert.throws(() => act(g, seer.id, { type: 'luckySkill', targetId: wolf.id }, nativeDeadline - 1));
  advance(g, nativeDeadline);
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['luckySkill']);
  const lucky = view(g, seer);
  assert.equal(g.deadline, nativeDeadline + g.config.otherNightSeconds * 1000);
  assert.equal(lucky.action.deadline, g.deadline);
  assert.equal(lucky.action.type, 'luckySkill');
  assert.equal(lucky.action.skill, 'poison');
  assert.equal(lucky.action.selected, undefined);
  assert.equal(lucky.submitted, false);
  assert.deepEqual(lucky.privateInfo.results.map(r => [r.id, r.team]), [[wolf.id, 'wolf']]);
  assert.equal(lucky.privateInfo.gift.used, false);
  assert.equal(view(g, witch).action, null);
  assert.throws(() => choose(g, seer, wolf, { turnDeadline: nativeDeadline }), /时间/);
  choose(g, seer, wolf);
  advance(g, g.deadline - 1);
  assert.equal(view(g, seer).privateInfo.gift.used, false);
  assert(wolf.alive && victim.alive);
  advance(g, g.deadline);
  assert.equal(view(g, seer).privateInfo.gift.used, true);
  out(g, wolf);
  assert(victim.alive, 'the native antidote remains effective after the lucky action');
});
