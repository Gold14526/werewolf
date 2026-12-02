import test from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, canChat, createGame, isWolfKnifeParticipant, playerWon, viewGame } from '../web/engine.js';

// Exercise real v3 games without editing private roles, resources or links.
function game(roles, config = {}) {
  const total = Object.values(roles).reduce((sum, count) => sum + count, 0);
  const g = createGame(Array.from({ length: total }, (_, index) => ({ id: `linked-${index}`, name: `关系${index + 1}` })),
    { roles, victory: 'all', sheriff: false, nightSeconds: 30, otherNightSeconds: 30, daySeconds: 60, ...config },
    { now: 1000, random: () => 0.99 });
  assert.equal(g.rulesVersion, 3);
  return g;
}
const members = (g, role) => g.players.filter(p => p.role === role);
const member = (g, role) => members(g, role)[0];
const view = (g, actor) => viewGame(g, actor.id);
function submit(g, actor, body) {
  const v = view(g, actor);
  assert(v.action, `${actor.role} should have an action`);
  act(g, actor.id, { type: v.action.type, ...(v.action.deadline ? { round: v.round, turnDeadline: v.action.deadline } : {}), ...body }, g.deadline - 1);
}
function choose(g, actor, target, extra = {}) { submit(g, actor, { targetId: target?.id ?? null, ...extra }); }
function night(g, plan = () => {}) {
  for (let step = 0; g.phase === 'night'; step++) {
    assert(step < 40, 'night must converge');
    const deadline = g.deadline;
    for (const actor of g.players) {
      const action = view(g, actor).action;
      if (action) plan(actor, action);
    }
    assert.equal(g.deadline, deadline);
    advance(g, deadline);
  }
}
function reach(g, actor, type) {
  for (let step = 0; step < 40; step++) {
    if (view(g, actor).action?.type === type) return view(g, actor).action;
    assert.equal(g.phase, 'night', `expected ${type} before dawn`);
    advance(g, g.deadline);
  }
  assert.fail(`missing ${type}`);
}
function idle(g) {
  const phase = g.phase, deadline = g.deadline;
  for (const actor of g.players) {
    const action = view(g, actor).action;
    if (!action) continue;
    if (action.type === 'pass') submit(g, actor, {});
    else if (action.type === 'pufferfish') submit(g, actor, { choice: 'skip' });
    else if (['hunter', 'sheriff_transfer'].includes(action.type)) choose(g, actor, null);
    else if (action.type === 'sheriff_signup') submit(g, actor, { choice: 'skip' });
    else if (action.type === 'sheriff_direction') submit(g, actor, { choice: 'left' });
    if (g.phase !== phase || g.deadline !== deadline) return;
  }
  advance(g, deadline);
}
function nextNight(g) {
  for (let step = 0; g.phase !== 'night'; step++) {
    assert(step < 150 && g.phase !== 'finished', 'a following night must remain reachable');
    idle(g);
  }
}
function toVote(g) {
  for (let step = 0; g.phase !== 'vote'; step++) {
    assert(step < 100 && !['night', 'finished'].includes(g.phase), 'expected a daytime vote');
    idle(g);
  }
}
function exile(g, target) {
  toVote(g);
  const voter = g.players.find(p => view(g, p).action?.targets.some(q => q.id === target.id));
  assert(voter);
  choose(g, voter, target);
  advance(g, g.deadline);
}
function dead(g, ...actors) {
  for (const actor of actors) assert.equal(viewGame(g, null).players.find(p => p.id === actor.id).alive, false, `${actor.role} must leave`);
}

test('night lover death is forced and defeats evil knight immunity and dream protection', () => {
  const g = game({ wolf: 1, evilKnight: 1, cupid: 1, dreamer: 1, witch: 1, villager: 3 });
  const evil = member(g, 'evilKnight'), lover = member(g, 'villager');
  night(g, (p, a) => {
    if (a.type === 'cupid') choose(g, p, evil, { secondTargetId: lover.id });
    if (a.type === 'dreamer') choose(g, p, evil);
    if (a.type === 'witch') choose(g, p, lover, { choice: 'poison' });
  });
  dead(g, evil, lover);
  assert(member(g, 'wolf').alive && member(g, 'dreamer').alive);
  assert.equal(g.winner, null);
});

test('a linked lonely girl keeps her idol objective instead of inheriting the lovers victory', () => {
  const g = game({ wolf: 1, cupid: 1, lonelyGirl: 1, witch: 1, villager: 3 });
  const wolf = member(g, 'wolf'), cupid = member(g, 'cupid'), girl = member(g, 'lonelyGirl'), witch = member(g, 'witch');
  const [idol, firstVictim, lastVillager] = members(g, 'villager');
  night(g, (p, a) => {
    if (a.type === 'cupid') choose(g, p, wolf, { secondTargetId: girl.id });
    if (a.type === 'lonelyGirl') choose(g, p, idol);
    if (a.type === 'wolf') choose(g, p, firstVictim);
    if (a.type === 'witch') choose(g, p, idol, { choice: 'poison' });
  });
  assert.equal(view(g, girl).myTeam, null);
  assert.equal(view(g, wolf).myTeam, null);
  assert.equal(isWolfKnifeParticipant(g, wolf.id), true);
  exile(g, lastVillager);
  nextNight(g);
  night(g, (p, a) => { if (a.type === 'wolf') choose(g, p, witch); });
  assert.equal(g.winner, 'third');
  assert.equal(playerWon(g, wolf.id), true);
  assert.equal(playerWon(g, cupid.id), true);
  assert.equal(playerWon(g, girl.id), false);
  assert.equal(playerWon(g, idol.id), false);
});

test('a fox in mixed lovers shares their victory and no longer wins an independent fox faction', () => {
  const g = game({ wolf: 1, cupid: 1, cursedFox: 1, seer: 1, villager: 3 });
  const wolf = member(g, 'wolf'), cupid = member(g, 'cupid'), fox = member(g, 'cursedFox'), seer = member(g, 'seer');
  const [a, b, c] = members(g, 'villager');
  night(g, (p, action) => {
    if (action.type === 'cupid') choose(g, p, fox, { secondTargetId: wolf.id });
    if (action.type === 'wolf') choose(g, p, a);
  });
  assert.equal(view(g, fox).myTeam, null, 'the hidden lover objective is not a purple identity oracle');
  exile(g, b);
  nextNight(g);
  night(g, (p, action) => { if (action.type === 'wolf') choose(g, p, c); });
  exile(g, seer);
  assert.equal(g.winner, 'third');
  for (const p of g.players) assert.equal(playerWon(g, p.id), [wolf.id, cupid.id, fox.id].includes(p.id));
});

test('living mixed lovers prevent a normal good win and their linked fox cannot intercept it', () => {
  const g = game({ wolf: 1, cupid: 1, cursedFox: 1, knight: 1, villager: 3 });
  const fox = member(g, 'cursedFox'), lover = member(g, 'villager'), wolf = member(g, 'wolf');
  night(g, (p, a) => { if (a.type === 'cupid') choose(g, p, fox, { secondTargetId: lover.id }); });
  act(g, member(g, 'knight').id, { type: 'duel', targetId: wolf.id }, g.deadline - 1);
  dead(g, wolf);
  assert(fox.alive && lover.alive);
  assert.equal(g.winner, null);
  assert.notEqual(g.phase, 'finished');
});

test('lonely follow chains propagate the idol result while a cycle falls back to good', () => {
  for (const cycle of [false, true]) {
    const g = game({ wolf: 1, lonelyGirl: 2, seer: 1, villager: 3 });
    const [first, second] = members(g, 'lonelyGirl'), wolf = member(g, 'wolf');
    choose(g, first, second);
    choose(g, second, cycle ? first : wolf);
    night(g);
    act(g, wolf.id, { type: 'explode' }, g.deadline - 1);
    assert.equal(g.winner, 'good');
    for (const girl of [first, second]) assert.equal(playerWon(g, girl.id), cycle);
  }
});

test('a dead lonely girl can still win with her surviving idol', () => {
  const g = game({ wolf: 1, lonelyGirl: 1, seer: 1, villager: 3 });
  const girl = member(g, 'lonelyGirl'), seer = member(g, 'seer'), wolf = member(g, 'wolf');
  night(g, (p, a) => {
    if (a.type === 'lonelyGirl') choose(g, p, seer);
    if (a.type === 'wolf') choose(g, p, girl);
  });
  dead(g, girl);
  while (g.phase === 'lastwords') idle(g);
  act(g, wolf.id, { type: 'explode' }, g.deadline - 1);
  assert.equal(playerWon(g, girl.id), true);
  assert.equal(playerWon(g, seer.id), true);
});

test('a thief becoming cupid can establish a self-inclusive relationship in the same first night', () => {
  const g = game({ wolf: 1, thief: 1, seer: 1, villager: 3 }, { thiefChoices: ['cupid', 'whiteCat'] });
  const thief = member(g, 'thief'), lover = member(g, 'villager');
  submit(g, thief, { cardId: view(g, thief).action.cards.find(card => card.role === 'cupid').id });
  advance(g, g.deadline);
  assert.equal(view(g, thief).action.type, 'cupid');
  choose(g, thief, thief, { secondTargetId: lover.id });
  advance(g, g.deadline);
  assert(view(g, lover).privateInfo.relationships.some(relation => relation.players.some(p => p.id === thief.id)));
  assert.equal(view(g, lover).players.find(p => p.id === thief.id).role, undefined);
  assert.equal(view(g, thief).myTeam, null);
});

test('hidden wolf, gargoyle and mechanical wolf jointly inherit one knife without waiting on each other', () => {
  const g = game({ wolf: 1, hiddenWolf: 1, gargoyle: 1, mechanicalWolf: 1, seer: 1, villager: 4 });
  const packWolf = member(g, 'wolf'), reserves = ['hiddenWolf', 'gargoyle', 'mechanicalWolf'].map(role => member(g, role));
  const victim = member(g, 'villager');
  for (const p of reserves) assert.equal(isWolfKnifeParticipant(g, p.id), false);
  night(g, (p, a) => { if (a.type === 'mechanicalWolf') choose(g, p, victim); });
  exile(g, packWolf);
  nextNight(g);
  reach(g, reserves[0], 'wolf');
  assert.deepEqual(viewGame(g, null).nightStages.map(stage => stage.type), ['wolf']);
  for (const p of reserves) {
    assert.equal(isWolfKnifeParticipant(g, p.id), true);
    assert.equal(view(g, p).action.type, 'wolf');
    assert.equal(canChat(g, p.id, 'wolf'), true);
    choose(g, p, victim);
  }
  night(g);
  dead(g, victim);
  assert.deepEqual(g.night.publicDeathSeats, [victim.seat]);
});

test('mechanical guard is a single shield against both knife and poison rather than a permanent copied guard', () => {
  const g = game({ wolf: 1, mechanicalWolf: 1, guard: 1, witch: 1, villager: 3 });
  const mechanical = member(g, 'mechanicalWolf');
  night(g, (p, a) => { if (a.type === 'mechanicalWolf') choose(g, p, member(g, 'guard')); });
  nextNight(g);
  night(g, (p, a) => {
    if (a.type === 'mechanicalGuard') choose(g, p, mechanical);
    if (a.type === 'wolf') choose(g, p, mechanical);
    if (a.type === 'witch') choose(g, p, mechanical, { choice: 'poison' });
  });
  assert(mechanical.alive);
  assert.equal(view(g, mechanical).privateInfo.roleState.used, true);
  nextNight(g);
  night(g, (p, a) => {
    assert.notEqual(a.type, 'mechanicalGuard');
    if (a.type === 'wolf') choose(g, p, mechanical);
  });
  dead(g, mechanical);
});

test('mechanical poison is next-night only, independent from the native witch, and consumed once', () => {
  const g = game({ wolf: 1, mechanicalWolf: 1, witch: 1, demonHunter: 1, villager: 3 });
  const mechanical = member(g, 'mechanicalWolf'), witch = member(g, 'witch'), wolf = member(g, 'wolf');
  night(g, (p, a) => {
    if (a.type === 'mechanicalWolf') choose(g, p, witch);
    if (p.id === mechanical.id) assert.notEqual(a.type, 'mechanicalSkill');
  });
  assert.deepEqual(view(g, witch).privateInfo.potions, { save: true, poison: true });
  nextNight(g);
  night(g, (p, a) => {
    if (a.type === 'mechanicalSkill') {
      assert.equal(a.skill, 'poison');
      choose(g, p, wolf);
    }
  });
  dead(g, wolf);
  assert.equal(view(g, mechanical).privateInfo.roleState.used, true);
  assert.deepEqual(view(g, witch).privateInfo.potions, { save: true, poison: true });
  nextNight(g);
  night(g, (p, a) => { if (p.id === mechanical.id) assert.notEqual(a.type, 'mechanicalSkill'); });
});

test('mechanical hunter gun works on the learning night but poison still suppresses it', () => {
  for (const poisoned of [false, true]) {
    const g = game({ wolf: 1, mechanicalWolf: 1, hunter: 1, witch: 1, villager: 3 });
    const mechanical = member(g, 'mechanicalWolf'), wolf = member(g, 'wolf');
    night(g, (p, a) => {
      if (a.type === 'mechanicalWolf') choose(g, p, member(g, 'hunter'));
      if (a.type === 'wolf' && !poisoned) choose(g, p, mechanical);
      if (a.type === 'witch' && poisoned) choose(g, p, mechanical, { choice: 'poison' });
    });
    if (poisoned) {
      dead(g, mechanical);
      assert.notEqual(view(g, mechanical).action?.type, 'hunter', 'first-night last words are allowed, but a poisoned copied gun is not');
      assert(!g.pendingHunters.includes(mechanical.id));
    } else {
      assert.equal(view(g, mechanical).action.type, 'hunter');
      choose(g, mechanical, wolf);
      dead(g, mechanical, wolf);
      assert.equal(g.winner, 'good');
    }
  }
});

test('one mechanical double knife pierces either ordinary guard or antidote and is not reusable', () => {
  for (const protection of ['guard', 'save']) {
    const g = game({ wolf: 1, mechanicalWolf: 1, guard: 1, witch: 1, villager: 3 });
    const mechanical = member(g, 'mechanicalWolf'), wolf = member(g, 'wolf'), [victim, nextVictim] = members(g, 'villager');
    night(g, (p, a) => { if (a.type === 'mechanicalWolf') choose(g, p, wolf); });
    exile(g, wolf);
    nextNight(g);
    night(g, (p, a) => {
      if (a.type === 'wolf') choose(g, p, victim, { secondTargetId: victim.id });
      if (a.type === 'guard' && protection === 'guard') choose(g, p, victim);
      if (a.type === 'witch' && protection === 'save') choose(g, p, victim, { choice: 'save' });
    });
    dead(g, victim);
    assert.equal(view(g, mechanical).privateInfo.roleState.used, true);
    nextNight(g);
    night(g, (p, a) => {
      if (a.type === 'guard') choose(g, p, nextVictim);
      if (a.type === 'wolf') {
        assert.throws(() => choose(g, p, nextVictim, { secondTargetId: nextVictim.id }));
        choose(g, p, nextVictim);
      }
    });
    assert(nextVictim.alive, 'only the ordinary guarded knife remains');
  }
});

test('mechanical good disguise defeats pure-white inspection but never changes the knight wolf test', () => {
  const g = game({ wolf: 1, mechanicalWolf: 1, guard: 1, pureWhiteGirl: 1, mirrorGirl: 1, knight: 1, villager: 3 });
  const mechanical = member(g, 'mechanicalWolf'), pure = member(g, 'pureWhiteGirl'), mirror = member(g, 'mirrorGirl');
  night(g, (p, a) => {
    if (a.type === 'mechanicalWolf') choose(g, p, member(g, 'guard'));
    if (['pureWhiteGirl', 'mirrorGirl'].includes(a.type)) choose(g, p, mechanical);
  });
  for (const p of [pure, mirror]) assert.equal(view(g, p).privateInfo.results.at(-1).role, 'guard');
  nextNight(g);
  night(g, (p, a) => { if (a.type === 'pureWhiteGirl') choose(g, p, mechanical); });
  assert(mechanical.alive, 'no copied shield was used, so survival must come from the inspection disguise');
  const knight = member(g, 'knight');
  act(g, knight.id, { type: 'duel', targetId: mechanical.id }, g.deadline - 1);
  dead(g, mechanical);
  assert(knight.alive);
});

test('mirror inspection does not spend evil reflection but a later lucky inspection reflects its actual owner', () => {
  const g = game({ wolf: 1, evilKnight: 1, miracleMerchant: 1, mirrorGirl: 1, hunter: 1, villager: 3 });
  const evil = member(g, 'evilKnight'), lucky = member(g, 'hunter'), mirror = member(g, 'mirrorGirl');
  night(g, (p, a) => {
    if (a.type === 'miracleMerchant') choose(g, p, lucky, { choice: 'seer' });
    if (a.type === 'mirrorGirl') choose(g, p, evil);
    if (a.type === 'luckySkill') choose(g, p, evil);
  });
  assert(evil.alive && mirror.alive && member(g, 'miracleMerchant').alive);
  assert.equal(view(g, mirror).privateInfo.results.at(-1).role, 'evilKnight');
  dead(g, lucky);
  assert(!g.pendingHunters.includes(lucky.id), 'reflected death does not grant a hunter gun');
});

test('crow contributes exactly one fresh vote to a PK round rather than disappearing or accumulating', () => {
  const g = game({ wolf: 2, crow: 1, seer: 1, villager: 3 });
  const [a, b] = members(g, 'wolf'), seer = member(g, 'seer'), voter = member(g, 'villager');
  night(g, (p, action) => { if (action.type === 'crow') choose(g, p, a); });
  toVote(g);
  choose(g, seer, a);
  choose(g, a, b);
  choose(g, voter, b);
  advance(g, g.deadline);
  assert(a.alive && b.alive);
  toVote(g);
  assert.equal(viewGame(g, null).runoff, true);
  choose(g, seer, b);
  advance(g, g.deadline);
  assert(a.alive && b.alive, 'one crow vote against one real vote must tie again');
  assert.equal(g.winner, null);
});

test('independent crows stack their extra votes without creating fabricated voters', () => {
  const g = game({ wolf: 2, crow: 2, seer: 1, villager: 3 });
  const [target, other] = members(g, 'wolf');
  night(g, (p, a) => { if (a.type === 'crow') choose(g, p, target); });
  toVote(g);
  choose(g, member(g, 'seer'), other);
  advance(g, g.deadline);
  dead(g, target);
  assert(other.alive);
});

test('pufferfish unions the real voters from both exile rounds and may retaliate when it is exiled', () => {
  const g = game({ wolf: 2, pufferfish: 1, seer: 1, villager: 4 });
  const [firstWolf, secondWolf] = members(g, 'wolf'), puffer = member(g, 'pufferfish');
  const [first, second, untouched, alternative] = members(g, 'villager');
  night(g);
  toVote(g);
  choose(g, firstWolf, puffer);
  choose(g, first, puffer);
  choose(g, secondWolf, alternative);
  choose(g, second, alternative);
  advance(g, g.deadline);
  toVote(g);
  choose(g, firstWolf, alternative);
  choose(g, secondWolf, puffer);
  choose(g, second, puffer);
  advance(g, g.deadline);
  assert.equal(view(g, puffer).action.type, 'pufferfish');
  submit(g, puffer, { choice: 'use' });
  if (g.phase === 'pufferfish') advance(g, g.deadline);
  dead(g, puffer, firstWolf, secondWolf, first, second);
  assert(untouched.alive && alternative.alive);
  assert.equal(g.winner, 'good');
});

test('multiple pufferfish keep independent decisions until both have chosen their retaliation', () => {
  const g = game({ wolf: 2, pufferfish: 2, hunter: 1, seer: 1, villager: 3 });
  const [a, b] = members(g, 'pufferfish'), [firstWolf, secondWolf] = members(g, 'wolf');
  const [victim, voter] = members(g, 'villager');
  night(g);
  toVote(g);
  choose(g, firstWolf, a);
  choose(g, secondWolf, b);
  for (const p of [member(g, 'hunter'), member(g, 'seer'), voter]) choose(g, p, victim);
  advance(g, g.deadline);
  assert.equal(view(g, a).action.type, 'pufferfish');
  assert.equal(view(g, b).action.type, 'pufferfish');
  submit(g, a, { choice: 'use' });
  assert(firstWolf.alive && secondWolf.alive, 'one decision cannot preempt the other puffer');
  assert.equal(view(g, b).action.type, 'pufferfish');
  submit(g, b, { choice: 'use' });
  if (g.phase === 'pufferfish') advance(g, g.deadline);
  dead(g, firstWolf, secondWolf, victim);
  assert(a.alive && b.alive);
  assert.equal(g.winner, 'good');
});

test('only a knife-killed pufferfish disables the beauty daytime charm', () => {
  for (const poisoned of [false, true]) {
    const g = game({ wolf: 1, wolfBeauty: 1, pufferfish: 1, hunter: 1, witch: 1, seer: 1, villager: 3 });
    const puffer = member(g, 'pufferfish'), beauty = member(g, 'wolfBeauty'), hunter = member(g, 'hunter');
    night(g, (p, a) => {
      if (a.type === 'wolf' && !poisoned) choose(g, p, puffer);
      if (a.type === 'witch' && poisoned) choose(g, p, puffer, { choice: 'poison' });
      if (a.type === 'wolfBeauty') choose(g, p, hunter);
    });
    dead(g, puffer);
    exile(g, beauty);
    dead(g, beauty);
    assert.equal(hunter.alive, !poisoned);
    assert(!g.pendingHunters.includes(hunter.id));
  }
});

test('white cat defers its lover death until forced expiry, which a later dream cannot extend', () => {
  const g = game({ wolf: 1, cupid: 1, whiteCat: 1, dreamer: 1, hunter: 1, villager: 3 });
  const cat = member(g, 'whiteCat'), hunter = member(g, 'hunter'), [first, second] = members(g, 'villager');
  night(g, (p, a) => {
    if (a.type === 'cupid') choose(g, p, cat, { secondTargetId: hunter.id });
    if (a.type === 'dreamer') choose(g, p, first);
  });
  exile(g, cat);
  assert(cat.alive && hunter.alive, 'flipping the cat does not yet count as a real lover death');
  nextNight(g);
  night(g, (p, a) => { if (a.type === 'dreamer') choose(g, p, cat); });
  assert(cat.alive && hunter.alive);
  exile(g, second);
  dead(g, cat, hunter);
  assert(!g.pendingHunters.includes(hunter.id));
});

test('a delayed white cat wins by exiling the last wolf before its expiry is processed', () => {
  const g = game({ wolf: 1, whiteCat: 1, seer: 1, villager: 3 });
  const cat = member(g, 'whiteCat'), wolf = member(g, 'wolf');
  night(g, (p, a) => { if (a.type === 'wolf') choose(g, p, cat); });
  assert.equal(view(g, cat).privateInfo.roleState.delayedDeath, true);
  toVote(g);
  choose(g, cat, wolf);
  advance(g, g.deadline);
  assert.equal(g.winner, 'good');
  assert.equal(playerWon(g, cat.id), true);
  assert.equal(viewGame(g, null).players.find(p => p.id === cat.id).alive, true, 'the winning exile is decided before forced expiry');
});

test('dream protection can absorb a fox inspection, while a later lucky inspection still kills it', () => {
  const g = game({ wolf: 1, cursedFox: 1, dreamer: 1, seer: 1, miracleMerchant: 1, villager: 3 });
  const fox = member(g, 'cursedFox'), [lucky, other] = members(g, 'villager');
  night(g, (p, a) => {
    if (a.type === 'miracleMerchant') choose(g, p, lucky, { choice: 'seer' });
    if (a.type === 'dreamer') choose(g, p, fox);
    if (a.type === 'seer') choose(g, p, fox);
  });
  assert(fox.alive);
  nextNight(g);
  night(g, (p, a) => {
    if (a.type === 'dreamer') choose(g, p, other);
    if (a.type === 'luckySkill') choose(g, p, fox);
  });
  dead(g, fox);
  assert.equal(view(g, lucky).privateInfo.gift.used, true);
});

test('wolf shaman cannot discover hidden wolves merely from missing legal targets', () => {
  const g = game({ wolfShaman: 1, hiddenWolf: 1, gargoyle: 1, pureWhiteGirl: 1, villager: 4 });
  const shaman = member(g, 'wolfShaman'), hidden = member(g, 'hiddenWolf'), gargoyle = member(g, 'gargoyle');
  reach(g, shaman, 'wolfShaman');
  const targets = view(g, shaman).action.targets.map(p => p.id);
  assert(targets.includes(hidden.id) && targets.includes(gargoyle.id));
  choose(g, shaman, hidden);
  night(g);
  assert.equal(view(g, shaman).privateInfo.results.at(-1).role, 'hiddenWolf');
  assert.equal(view(g, shaman).players.find(p => p.id === hidden.id).role, undefined, 'private investigation does not alter the public pack roster');
});

test('pufferfish retaliation suppresses hunter, wolf king and copied mechanical guns in one batch', () => {
  const g = game({ wolf: 1, wolfKing: 1, mechanicalWolf: 1, hunter: 1, pufferfish: 1, seer: 1, villager: 4 });
  const puffer = member(g, 'pufferfish'), guns = ['hunter', 'wolfKing', 'mechanicalWolf'].map(role => member(g, role));
  night(g, (p, a) => { if (a.type === 'mechanicalWolf') choose(g, p, member(g, 'hunter')); });
  toVote(g);
  for (const actor of guns) choose(g, actor, puffer);
  advance(g, g.deadline);
  assert.equal(view(g, puffer).action.type, 'pufferfish', 'an exiled puffer retains its final retaliation decision');
  submit(g, puffer, { choice: 'use' });
  if (g.phase === 'pufferfish') advance(g, g.deadline);
  dead(g, puffer, ...guns);
  assert.deepEqual(g.pendingHunters, [], 'no member of the retaliation batch may reopen a gun turn');
  assert.equal(g.winner, null, 'the ordinary wolf and remaining good players still have a game');
});

test('a witch can save either distinct mechanical knife victim using exactly one antidote', () => {
  for (const savedIndex of [0, 1]) {
    const g = game({ wolf: 1, mechanicalWolf: 1, witch: 1, seer: 1, villager: 4 });
    const mechanical = member(g, 'mechanicalWolf'), wolf = member(g, 'wolf'), witch = member(g, 'witch');
    const victims = members(g, 'villager').slice(0, 2);
    night(g, (p, a) => { if (a.type === 'mechanicalWolf') choose(g, p, wolf); });
    exile(g, wolf);
    nextNight(g);
    night(g, (p, a) => {
      if (a.type === 'wolf') choose(g, p, victims[0], { secondTargetId: victims[1].id });
      if (a.type === 'witch') {
        assert.deepEqual(new Set(view(g, witch).privateInfo.nightVictims.map(v => v.id)), new Set(victims.map(v => v.id)));
        assert.deepEqual(new Set(a.saveTargets.map(v => v.id)), new Set(victims.map(v => v.id)));
        choose(g, p, victims[savedIndex], { choice: 'save' });
      }
    });
    assert(victims[savedIndex].alive);
    dead(g, victims[1 - savedIndex]);
    assert.deepEqual(view(g, witch).privateInfo.potions, { save: false, poison: true });
    assert.equal(view(g, mechanical).privateInfo.roleState.used, true);
  }
});

test('a fox dying in the same batch as the last wolf cannot intercept the good victory for its followers', () => {
  const g = game({ wolf: 1, cursedFox: 1, lonelyGirl: 1, witch: 1, seer: 1, villager: 3 });
  const fox = member(g, 'cursedFox'), girl = member(g, 'lonelyGirl'), wolf = member(g, 'wolf');
  night(g, (p, a) => {
    if (a.type === 'lonelyGirl') choose(g, p, fox);
    if (a.type === 'seer') choose(g, p, fox);
    if (a.type === 'witch') choose(g, p, wolf, { choice: 'poison' });
  });
  dead(g, fox, wolf);
  assert.equal(g.winner, 'good');
  assert.equal(playerWon(g, fox.id), false);
  assert.equal(playerWon(g, girl.id), false);
  for (const p of g.players.filter(p => ![fox.id, girl.id, wolf.id].includes(p.id))) assert.equal(playerWon(g, p.id), true);
});

test('blood moon seals good active skills but leaves an independent fox lucky poison available', () => {
  const g = game({ bloodMoonApostle: 1, wolf: 1, miracleMerchant: 1, cursedFox: 1, seer: 1, villager: 4 });
  const fox = member(g, 'cursedFox'), seer = member(g, 'seer'), wolf = member(g, 'wolf');
  night(g, (p, a) => { if (a.type === 'miracleMerchant') choose(g, p, fox, { choice: 'poison' }); });
  act(g, member(g, 'bloodMoonApostle').id, { type: 'explode' }, g.deadline - 1);
  nextNight(g);
  let foxActed = false;
  night(g, (p, a) => {
    assert.notEqual(p.id, seer.id, 'the native good seer is sealed for this night');
    if (p.id === fox.id && a.type === 'luckySkill') {
      foxActed = true;
      choose(g, p, wolf);
    }
  });
  assert(foxActed);
  dead(g, wolf);
  assert.equal(g.winner, 'third');
  assert.deepEqual(g.winnerIds, [fox.id]);
});

test('a mechanical wolf learning hidden wolf changes the seer reading without changing its real species', () => {
  const g = game({ wolf: 1, hiddenWolf: 1, mechanicalWolf: 1, seer: 1, mirrorGirl: 1, villager: 4 });
  const mechanical = member(g, 'mechanicalWolf'), seer = member(g, 'seer'), mirror = member(g, 'mirrorGirl');
  night(g, (p, a) => { if (a.type === 'seer') choose(g, p, mechanical); });
  assert.equal(view(g, seer).privateInfo.results.at(-1).team, 'wolf');
  nextNight(g);
  night(g, (p, a) => {
    if (a.type === 'mechanicalWolf') choose(g, p, member(g, 'hiddenWolf'));
    if (['seer', 'mirrorGirl'].includes(a.type)) choose(g, p, mechanical);
  });
  assert.equal(view(g, seer).privateInfo.results.at(-1).team, 'good');
  assert.equal(view(g, mirror).privateInfo.results.at(-1).role, 'hiddenWolf');
  assert.equal(view(g, mechanical).myRole, 'mechanicalWolf');
  assert.equal(view(g, mechanical).myTeam, 'wolf');
  assert.equal(view(g, mechanical).privateInfo.roleState.kind, 'doubleKnife');
});

test('gravekeeper reports an exiled fox as third party in private results and the final audit', () => {
  const g = game({ wolf: 1, gravekeeper: 1, cursedFox: 1, seer: 1, villager: 3 });
  const fox = member(g, 'cursedFox'), keeper = member(g, 'gravekeeper');
  night(g);
  exile(g, fox);
  nextNight(g);
  night(g);
  const result = view(g, keeper).privateInfo.graveResults.at(-1);
  assert.equal(result.id, fox.id);
  assert.equal(result.team, 'third');
  assert(g.audit.some(entry => /守墓人/.test(entry.text) && /第三方/.test(entry.text)), 'the replay must not relabel a third-party corpse as good');
  act(g, member(g, 'wolf').id, { type: 'explode' }, g.deadline - 1);
  assert.equal(g.winner, 'good');
  assert.equal(playerWon(g, fox.id), false);
});
