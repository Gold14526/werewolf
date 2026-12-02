import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import * as engine from '../web/engine.js';
import * as problem from '../web/problem-content.js';

// Drive the actual browser handlers, checking visible controls and their effects.
// Network replies are authoritative room snapshots, as with the real poll loop.
const source = (await readFile(new URL('../web/app.js', import.meta.url), 'utf8'))
  .replace(/^import\s[\s\S]*?;\r?\n/gm, '') +
  '\n;globalThis.frontend={state,render,roomView,refreshData,updateClock,waitForConnect:()=>connectPromise};';
const reply = body => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
const json = value => JSON.parse(JSON.stringify(value));

async function frontend(savedStorage = new Map(), { writeClipboard, scheduleTimeout = () => 0, cancelTimeout = () => {}, respond } = {}) {
  const elements = new Map(), callbacks = new Map(), calls = [], copied = [], navigations = [];
  let serverRoom = null;
  const el = () => ({ innerHTML: '', textContent: '', value: '', checked: false, dataset: {},
    selectionStart: 0, selectionEnd: 0, scrollTop: 0, scrollLeft: 0,
    classList: { add() {}, remove() {}, toggle() {} }, focus() {},
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; } });
  for (const key of ['#app', '#modal-root', '#toast']) elements.set(key, el());
  const document = {
    title: '', activeElement: null, visibilityState: 'visible',
    querySelector: key => elements.get(key) || null,
    querySelectorAll: () => [], getElementById: id => elements.get('#' + id) || null,
    addEventListener: (name, callback) => callbacks.set(name, callback),
  };
  const location = { href: 'https://moonwolf.test/', protocol: 'https:' };
  const context = vm.createContext({
    ...engine, ...problem, URL, Response, AbortSignal, structuredClone, console,
    location, history: { replaceState(...args) { navigations.push(args); } }, document,
    localStorage: { getItem: key => savedStorage.get(key) ?? null, setItem: (key, value) => savedStorage.set(key, String(value)) },
    sessionStorage: { getItem() { return null; }, setItem() {} },
    window: { MOONWOLF_CONFIG: { apiBase: '' }, addEventListener() {}, scrollTo() {} },
    navigator: { clipboard: { writeText: writeClipboard ?? (async text => { copied.push(text); }) } },
    fetch: async (url, options = {}) => {
      const {pathname:path,search}=new URL(url,location.href);
      const body=options.body&&JSON.parse(options.body);
      const call={ path,search,method:options.method||'GET',body };
      calls.push(call);
      if(respond){const custom=await respond(call,json(serverRoom));if(custom)return custom;}
      if(path==='/api/action'&&['vote','sheriff_vote'].includes(body.type)){
        serverRoom.game.submitted=true;
        serverRoom.game.myVoteTargetId=body.targetId;
        return reply({room:serverRoom});
      }
      return reply(path === '/api/health' ? { ok: true, service: 'moonwolf' } :
        path === '/api/session' ? { token: 'test-token', player: { id: 'me', name: '测试玩家' } } :
          path === '/api/room' ? { room: serverRoom } : path === '/api/rooms' ? { rooms: [] } :
            path === '/api/history' ? { history: [] } : path === '/api/stats' ? { standings: [] } : {});
    },
    setTimeout: scheduleTimeout, clearTimeout: cancelTimeout, setInterval() {},
  });
  vm.runInContext(source, context, { filename: 'app.js' });
  const app = context.frontend;
  await app.waitForConnect();
  const clickButton = async button => {
    await callbacks.get('click')({ target: { closest: () => button }, preventDefault() {} });
    return button;
  };
  const click = (dataset, properties = {}) => clickButton({ dataset, disabled: false, isConnected: true, ...properties });
  const field = (id, properties = {}) => {
    const element = { ...el(), id, ...properties };
    elements.set('#' + id, element);
    return element;
  };
  const edit = async (id, value, event = 'input') => {
    const target = elements.get('#' + id) || field(id);
    target.value = value;
    await callbacks.get(event)?.({ target });
    return target;
  };
  const submit = async (id, dataset = {}) => callbacks.get('submit')({
    preventDefault() {}, target: { id, dataset, querySelector: () => null },
  });
  const putInRoom = (game, overrides = {}) => {
    serverRoom = { code: '123456', name: '测试房间', config: game?.config || engine.STANDARD_CONFIG,
      players: game?.players || [], hostId: 'me', visibility: 'private', messages: [], game, ...overrides };
    app.state.room = json(serverRoom);
    app.state.page = 'room';
    app.render();
  };
  return { app, elements, calls, copied, navigations, location, document, storage: savedStorage,
    click, clickButton, field, edit, submit, putInRoom, window:context.window, html: () => elements.get('#app').innerHTML,
    setServerRoom: room => { serverRoom = json(room); } };
}

function gameView(overrides = {}) {
  return {
    config: { ...engine.STANDARD_CONFIG, sheriff: true }, phase: 'vote', phaseLabel: '放逐投票',
    round: 1, deadline: Date.now() + 90000,
    players: [
      { id: 'me', name: '测试玩家', seat: 1, alive: true, role: 'villager' },
      { id: 'target', name: '目标玩家', seat: 2, alive: true },
      { id: 'dead', name: '已出局玩家', seat: 3, alive: false },
      { id: 'outside', name: '非候选玩家', seat: 4, alive: true },
    ],
    myRole: 'villager', log: [], privateInfo: {}, actionable: true, submitted: false,
    action: { type: 'vote', targets: [{ id: 'target', name: '目标玩家', seat: 2 }] },
    canSpeak: false, canWolfChat: false, canDuel: false, canExplode: false,
    ...overrides,
  };
}
const actions = ui => ui.calls.filter(call => call.path === '/api/action');
const options = html => [...html.matchAll(/<option\b[^>]*value="([^"]+)"[^>]*>([^<]*)<\/option>/g)]
  .map(match => ({ value: match[1], label: match[2] }));

function tagsSection(html) {
  const section = html.match(/<section\b[^>]*\blg-problem-tags\b[^>]*>[\s\S]*?<\/section>/);
  assert.ok(section, 'expected the problem tag section');
  return section[0];
}

function assertNativeTags(html) {
  const section = tagsSection(html);
  const preview = section.match(/<div class="lg-tags">([\s\S]*?)<\/div>/);
  assert.ok(preview, 'expected always-visible problem tags');
  const labels = [...preview[1].matchAll(/<span\b[^>]*>([^<]*)<\/span>/g)].map(match => match[1].trim());
  assert.deepEqual(labels, ['IOI', '2018', 'O2 优化']);
  assert.doesNotMatch(section, /problem\/list\?tag=|树状数组|Kruskal 重构树|深度优先搜索 DFS|可持久化线段树|线段树合并/);
}

test('the problem shell keeps twelve lobby seats and real room entry controls', async () => {
  const ui = await frontend();
  const html = ui.html();
  assert.match(html, /P4899 \[IOI 2018\] werewolf 狼人/);
  assert.match(html, /题目背景/);
  assert.match(html, /题目描述/);
  assert.match(html, /相关讨论/);
  assert.equal((html.match(/class="[^"]*\bseat empty\b/g) || []).length, 12);
  for (const action of ['match', 'create', 'join-modal', 'demo']) assert.match(html, new RegExp(`data-do="${action}"`));
});

test('the problem retains exactly three native tags with or without an open room', async () => {
  const ui = await frontend();
  assertNativeTags(ui.html());
  assert.doesNotMatch(tagsSection(ui.html()), /data-sidebar-toggle="tags"/);
  ui.putInRoom(null);
  assertNativeTags(ui.html());
  await ui.click({ sidebarToggle: 'tags' });
  assertNativeTags(ui.html());
});

test('avatar votes immediately and both another avatar and abstention replace the ballot', async () => {
  const ui=await frontend();
  const game=gameView();
  game.action.targets.push(game.players[3]);
  ui.putInRoom(game);
  assert.match(ui.html(),/<button[^>]*data-target="target"/);
  assert.doesNotMatch(ui.html(),/data-action="confirm"|data-target="(?:me|dead)"/);
  await Promise.all([ui.click({target:'target'}),ui.click({target:'outside'}),ui.click({action:'abstain'})]);
  assert.match(ui.html(),/当前已弃权/);
  await ui.click({target:'target'});
  assert.deepEqual(actions(ui).map(c=>c.body),['target','outside',null,'target'].map(targetId=>({type:'vote',targetId,turnDeadline:game.deadline})));
  assert.match(ui.html(),/当前投给 2 号 目标玩家/);
  assert.ok(actions(ui).every(c=>c.search==='?code=123456'));
});

test('a sheriff voter can revise a submitted ballot and only eligible avatars accept clicks', async () => {
  const ui=await frontend();
  const game=gameView({phase:'sheriff_vote',phaseLabel:'警长投票',submitted:true,myVoteTargetId:null,
    action:{type:'sheriff_vote',targets:[{id:'target',name:'目标玩家',seat:2}]}});
  ui.putInRoom(game);
  for(const id of ['me','dead','outside','missing'])await ui.click({target:id});
  assert.equal(actions(ui).length,0);
  await ui.click({target:'target'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'sheriff_vote',targetId:'target',turnDeadline:game.deadline});
});

function assertRunoffSeats(html, expectedSeats) {
  const cards = [...html.matchAll(/<div class="(seat\s[^"]*)"><span class="seat-number">(\d+)<\/span>([\s\S]*?)<\/div><\/div>/g)]
    .map(([, classes, seat, content]) => ({ seat: Number(seat), classes: classes.split(/\s+/), content }));
  assert.equal(cards.length, 12);
  assert.deepEqual(cards.filter(card => card.classes.includes('tied')).map(card => card.seat), expectedSeats);
  assert.deepEqual(cards.filter(card => />\s*平票 PK\s*</.test(card.content)).map(card => card.seat), expectedSeats);
  return cards;
}

test('spectators see precisely the active runoff seats during speeches and votes in either election', async () => {
  const ui = await frontend();
  ui.app.state.player = { id: 'observer', name: '观众' };
  const game = gameView({ action: null, actionable: false, myRole: null, runoff: true, sheriffRunoff: true,
    voteTargets: ['target', 'outside'], sheriffCandidates: gameView().players.slice(0, 2) });
  for (const [phase, expectedSeats] of [
    ['discussion', [2, 4]], ['vote', [2, 4]], ['sheriff_speech', [1, 2]], ['sheriff_vote', [1, 2]],
  ]) {
    const isSpeech = phase === 'discussion' || phase === 'sheriff_speech';
    ui.putInRoom({ ...game, phase, currentSpeakerId: isSpeech ? 'target' : null }, { isSpectator: true });
    const cards = assertRunoffSeats(ui.html(), expectedSeats);
    assert.equal(cards.find(card => card.seat === 2).classes.includes('speaking'), isSpeech);
    assert.doesNotMatch(ui.html(), /data-target="/);
  }
});

test('first ballots and stages after a runoff clear the seat markers even with candidates still stored', async () => {
  const ui = await frontend();
  const game = gameView({ voteTargets: ['target', 'outside'], sheriffCandidates: gameView().players.slice(0, 2) });
  for (const [phase, runoff, sheriffRunoff] of [
    ['sheriff_speech', true, false], ['sheriff_vote', true, false],
    ['discussion', false, true], ['vote', false, true],
    ['lastwords', true, true], ['night', true, true], ['sheriff_direction', true, true],
  ]) {
    ui.putInRoom({ ...game, phase, runoff, sheriffRunoff, action: null, actionable: false });
    assertRunoffSeats(ui.html(), []);
  }
});

test('a player can click and change a runoff ballot while both tied seats keep their marks', async () => {
  for (const phase of ['vote', 'sheriff_vote']) {
    const ui = await frontend();
    const game = gameView({ phase, runoff: phase === 'vote', sheriffRunoff: phase === 'sheriff_vote' });
    const targets = game.players.filter(player => ['target', 'outside'].includes(player.id));
    game.voteTargets = targets.map(player => player.id);
    game.sheriffCandidates = targets;
    game.action = { type: phase, targets };
    ui.putInRoom(game);
    for (const player of targets) {
      const card = assertRunoffSeats(ui.html(), [2, 4]).find(card => card.seat === player.seat);
      assert.match(card.content, new RegExp('<button[^>]*data-target="' + player.id + '"'));
      await ui.click({ target: player.id });
      const selected = assertRunoffSeats(ui.html(), [2, 4]).filter(card => card.classes.includes('selected'));
      assert.deepEqual(selected.map(card => card.seat), [player.seat]);
    }
    assert.deepEqual(actions(ui).map(call => call.body), targets.map(player => ({
      type: phase, targetId: player.id, turnDeadline: game.deadline,
    })));
  }
});

test('non-voters and replay views cannot cast or change ballots', async () => {
  const ui=await frontend();
  ui.putInRoom(gameView({actionable:false,submitted:true}));
  await ui.click({target:'target'});await ui.click({action:'abstain'});
  ui.putInRoom(gameView());
  ui.app.state.replay=json(ui.app.state.room);ui.app.render();
  await ui.click({target:'target'});await ui.click({action:'abstain'});
  assert.equal(actions(ui).length,0);
});

test('a room poll removing a target prevents a stale avatar click from sending a ballot', async () => {
  const ui=await frontend();
  ui.putInRoom(gameView());
  const updated=json(ui.app.state.room);
  updated.game.action.targets=[];
  updated.game.players.find(p=>p.id==='target').alive=false;
  ui.setServerRoom(updated);await ui.app.refreshData();
  await ui.click({target:'target'});
  assert.equal(actions(ui).length,0);
});

test('code language and escaped draft survive tab changes, live polling and a new page session', async () => {
  const ui = await frontend();
  ui.putInRoom(gameView());
  await ui.click({ problemTab: 'submit' });
  await ui.click({ submitTab: 'code' });
  const languageChoices = options(ui.html());
  for (const label of [/C\+\+\s*17/i, /C\+\+\s*20/i, /^C(?:\s|$)/, /Python\s*3/i, /Java\s*17/i, /Rust/i, /JavaScript/i]) {
    assert.ok(languageChoices.some(choice => label.test(choice.label)), 'missing language ' + label);
  }
  const language = languageChoices.find(choice => /Python/i.test(choice.label)).value;
  const draft = 'print("狼人 < & >")\n# </textarea><script>bad()</script>\n';
  await ui.edit('code-editor', draft);
  await ui.edit('code-language', language, 'change');
  assert.equal(ui.app.state.codeDraft, draft);
  assert.equal(ui.app.state.codeLanguage, language);
  await ui.click({ submitTab: 'file' });
  await ui.click({ problemTab: 'description' });
  const updated = json(ui.app.state.room);
  updated.messages.push({ name: '目标玩家', seat: 2, text: '新的公开消息', channel: 'public', at: Date.now() });
  ui.setServerRoom(updated);
  await ui.app.refreshData();
  await ui.click({ problemTab: 'submit' });
  await ui.click({ submitTab: 'code' });
  ui.app.render();
  assert.equal(ui.app.state.codeDraft, draft);
  assert.equal(ui.app.state.codeLanguage, language);
  assert.match(ui.html(), /&lt;\/textarea&gt;&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.doesNotMatch(ui.html(), /<script>bad\(\)<\/script>/);
  const reloaded = await frontend(ui.storage);
  assert.equal(reloaded.app.state.codeDraft, draft);
  assert.equal(reloaded.app.state.codeLanguage, language);
});

test('copy code copies the complete current draft without a game action', async () => {
  const ui = await frontend();
  ui.putInRoom(gameView());
  await ui.click({ problemTab: 'submit' });
  await ui.edit('code-editor', 'int main() {\n  return 0;\n}\n');
  const before = ui.calls.length;
  await ui.click({ do: 'copy-code' });
  assert.deepEqual(ui.copied, ['int main() {\n  return 0;\n}\n']);
  assert.equal(ui.calls.length, before);
});

test('a live poll preserves editor focus, selection and scroll when the DOM is replaced', async () => {
  const ui = await frontend();
  ui.putInRoom(gameView());
  await ui.click({ problemTab: 'submit' });
  const draft = 'int main() {\n' + '  // code being edited\n'.repeat(40) + '}\n';
  const oldEditor = ui.field('code-editor', { value: draft, selectionStart: 18, selectionEnd: 45,
    scrollTop: 240, scrollLeft: 35 });
  ui.document.activeElement = oldEditor;
  // Model innerHTML replacing the focused textarea with a fresh DOM node.
  const root = ui.elements.get('#app');
  let markup = root.innerHTML;
  Object.defineProperty(root, 'innerHTML', {
    get: () => markup,
    set: value => {
      markup = value;
      ui.document.activeElement = null;
      const editor = ui.field('code-editor');
      editor.focus = () => { ui.document.activeElement = editor; };
    },
  });
  const updated = json(ui.app.state.room);
  updated.game.players[1].name = '服务器更新的昵称';
  ui.setServerRoom(updated);
  await ui.app.refreshData();
  const editor = ui.elements.get('#code-editor');
  assert.notEqual(editor, oldEditor);
  assert.equal(ui.document.activeElement, editor);
  assert.equal(editor.value, draft);
  assert.equal(editor.selectionStart, 18);
  assert.equal(editor.selectionEnd, 45);
  assert.equal(editor.scrollTop, 240);
  assert.equal(editor.scrollLeft, 35);
  assert.equal(ui.app.state.codeDraft, draft);
  assert.equal(actions(ui).length, 0);
});

test('提交评测 is inert even with a real vote selected and a live room', async () => {
  const ui = await frontend();
  ui.putInRoom(gameView());
  await ui.click({ target: 'target' });
  await ui.click({ problemTab: 'submit' });
  await ui.click({ submitTab: 'code' });
  await ui.edit('code-editor', 'int main() { return 0; }');
  const submitTag = ui.html().match(/<button\b[^>]*data-do="code-submit"[^>]*>/)?.[0];
  assert.ok(submitTag, 'code submission has its own handler');
  assert.match(submitTag, /type="button"/);
  assert.doesNotMatch(submitTag, /data-action=/);
  const before = { state: json(ui.app.state), calls: ui.calls.length, storage: [...ui.storage],
    html: ui.html(), url: ui.location.href, navigations: ui.navigations.length };
  const button = await ui.click({ do: 'code-submit' });
  assert.deepEqual(json(ui.app.state), before.state);
  assert.equal(ui.calls.length, before.calls);
  assert.deepEqual([...ui.storage], before.storage);
  assert.equal(ui.html(), before.html);
  assert.equal(ui.location.href, before.url);
  assert.equal(ui.navigations.length, before.navigations);
  assert.equal(button.disabled, false);
  assert.equal(actions(ui).length, 1);
});

test('night action controls and wolf chat exist only in 提交文件; code area stays independent', async () => {
  const ui = await frontend();
  const deadline=Date.now()+60000;
  ui.putInRoom(gameView({ phase:'night',phaseLabel:'狼人行动',myRole:'wolfKing',privateInfo:{wolfTeammates:[]},canWolfChat:true,deadline,
    action:{type:'wolf',deadline,targets:[{id:'target',name:'目标玩家',seat:2}]} }));
  assert.match(ui.html(), /data-do="night-actions"/);
  assert.doesNotMatch(ui.html(), /data-chat="wolf"|data-action="confirm"/);
  await ui.click({ do: 'night-actions' });
  assert.equal(ui.app.state.problemTab, 'submit');
  assert.equal(ui.app.state.submitTab, 'file');
  assert.match(ui.html(), /data-chat="wolf"/);
  assert.match(ui.html(), /data-action="confirm"/);
  assert.doesNotMatch(ui.html(), /id="code-editor"/);
  await ui.click({ target: 'target' });
  assert.equal(actions(ui).length, 0);
  await ui.click({ action: 'confirm' });
  assert.deepEqual(actions(ui).at(-1).body, {type:'wolf',targetId:'target',round:1,turnDeadline:deadline});
  await ui.click({ submitTab: 'code' });
  assert.match(ui.html(), /id="code-editor"/);
  assert.doesNotMatch(ui.html(), /data-chat="wolf"|data-action="confirm"/);
  assert.doesNotMatch(ui.html(), /data-chat="public"/);
  await ui.click({ sidebarToggle: 'discussion' });
  assert.equal((ui.html().match(/data-chat="public"/g) || []).length, 1);
});

test('相关讨论 is the inline public channel and the current speaker can send and finish speaking', async () => {
  const ui = await frontend();
  ui.putInRoom(gameView({ phase: 'discussion', phaseLabel: '轮流发言', currentSpeakerId: 'me',
    canSpeak: true, action: { type: 'pass', targets: [] } }), {
    messages: [{ name: '<script>名字</script>', seat: 2, text: '<img src=x onerror=bad()>', channel: 'public', at: Date.now() }],
  });
  await ui.click({ sidebarToggle: 'discussion' });
  const html = ui.html();
  assert.match(html, /相关讨论/);
  assert.equal((html.match(/data-chat="public"/g) || []).length, 1);
  assert.match(html, /id="draft-public"/);
  assert.match(html, /data-do="pass"/);
  assert.doesNotMatch(html, /<script>名字<\/script>|<img src=x onerror=bad\(\)>/);
  await ui.edit('draft-public', '我是好人，请听我发言。');
  await ui.submit('chat-public', { chat: 'public' });
  assert.deepEqual(ui.calls.filter(call => call.path === '/api/chat').map(call => call.body),
    [{ text: '我是好人，请听我发言。', channel: 'public' }]);
  await ui.click({ do: 'pass' });
  assert.deepEqual(actions(ui).map(call => call.body), [{ type: 'pass',turnDeadline:ui.app.state.room.game.deadline }]);
});

test('sidebar toggles independently, hides private roles in every tab, and hides them again when the room changes', async () => {
  const ui = await frontend();
  ui.putInRoom(gameView({
    phase:'wolf', phaseLabel:'狼人行动', myRole:'whiteWolfKing', privateInfo:{wolfTeammates:[{id:'target', seat:2, name:'目标玩家'}]},
    canExplode:true, canWolfChat:true,
  }));
  const expanded = key => ui.html().includes('data-sidebar-toggle="' + key + '" aria-expanded="true"');
  assert.equal(expanded('tags') || expanded('discussion') || expanded('recommendations'), false);
  assert.doesNotMatch(tagsSection(ui.html()), /lg-identity-tag|狼人同伴：|data-do="explode"/);
  assert.doesNotMatch(ui.html(), /data-chat="public"|P5055/);
  await ui.click({ sidebarToggle:'tags' });
  await ui.click({ sidebarToggle:'recommendations' });
  assert.match(tagsSection(ui.html()), /class="[^"]*\blg-identity-tag\b[^"]*"[^>]*>你的身份：白狼王</);
  assert.match(tagsSection(ui.html()), /狼人同伴：2 号 目标玩家/);
  assert.match(tagsSection(ui.html()), /data-do="explode"/);
  assert.match(ui.html(), /href="https:\/\/www\.luogu\.com\.cn\/problem\/P5055"/);
  assertNativeTags(ui.html());
  await ui.click({ sidebarToggle:'discussion' });
  await ui.edit('draft-public', '下一轮的草稿');
  await ui.click({ sidebarToggle:'tags' });
  await ui.click({ sidebarToggle:'discussion' });
  await ui.click({ do:'night-actions' });
  assert.match(ui.html(), /data-chat="wolf"/);
  assert.doesNotMatch(tagsSection(ui.html()), /lg-identity-tag|狼人同伴：|data-do="explode"/);
  assert.doesNotMatch(ui.html(), /下一轮的草稿/);
  assert.ok(expanded('recommendations'));
  await ui.click({ sidebarToggle:'tags' });
  await ui.click({ sidebarToggle:'discussion' });
  const updated = json(ui.app.state.room);
  updated.messages.push({name:'目标玩家', text:'轮询消息', channel:'public', at:Date.now()});
  ui.setServerRoom(updated);
  await ui.app.refreshData();
  assert.ok(expanded('tags') && expanded('discussion') && expanded('recommendations'));
  assert.match(ui.html(), /下一轮的草稿/);
  await ui.click({ problemTab:'description' });
  ui.putInRoom(updated.game,{code:'654321'});
  assert.equal(expanded('tags'),false);
  assert.doesNotMatch(tagsSection(ui.html()), /lg-identity-tag|狼人同伴：|data-do="explode"/);
});

test('closing the ad survives renders without making a request', async () => {
  const ui = await frontend(), before = ui.calls.length;
  assert.match(ui.html(), /luogu-recommended\.png/);
  await ui.click({do:'dismiss-ad'});
  await ui.click({problemTab:'submit'});
  assert.doesNotMatch(ui.html(), /luogu-recommended\.png/);
  assert.equal(ui.calls.length,before);
});

test('witch confirms the actual victim for antidote and can replace it with a poison or a pass before deadline', async () => {
  const ui=await frontend();
  const witch=gameView({phase:'night',phaseLabel:'女巫行动',myRole:'witch'});
  const victim=witch.players[1];
  witch.privateInfo={nightVictim:victim,potions:{save:true,poison:true}};
  witch.action={type:'witch',targets:witch.players.filter(p=>p.alive),choices:['skip','save','poison'],deadline:witch.deadline};
  ui.putInRoom(witch);
  assert.equal((ui.html().match(/data-deadline="/g)||[]).length,1);
  assert.doesNotMatch(ui.html(),/今夜被刀|使用解药|用毒目标/);
  await ui.click({do:'night-actions'});
  assert.equal((ui.html().match(/data-deadline="/g)||[]).length,1);
  assert.match(ui.html(),new RegExp(`data-deadline="${witch.action.deadline}"`));
  assert.match(ui.html(),/对 2 号 目标玩家 使用解药/);
  await ui.click({target:'outside'});await ui.click({action:'save'});
  assert.equal(actions(ui).length,0);
  await ui.click({target:'target'});await ui.click({action:'save'});
  const turn={round:witch.round,turnDeadline:witch.action.deadline};
  assert.deepEqual(actions(ui).at(-1).body,{type:'witch',targetId:'target',choice:'save',...turn});
  witch.submitted=true;
  witch.action.selected={targetId:'target',choice:'save'};
  ui.putInRoom(witch);
  assert.match(ui.html(),/已确认：对 2 号 目标玩家 使用解药/);
  assert.match(ui.html(),/data-target="target" aria-pressed="true"/);
  await ui.click({target:'outside'});
  assert.equal(actions(ui).length,1);
  await ui.click({action:'poison'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'witch',targetId:'outside',choice:'poison',...turn});
  witch.action.selected={targetId:'outside',choice:'poison'};
  ui.putInRoom(witch);
  assert.match(ui.html(),/已确认：对 4 号 非候选玩家 使用毒药/);
  await ui.click({action:'skip'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'witch',targetId:null,choice:'skip',...turn});
  witch.action.selected={targetId:null,choice:'skip'};
  ui.putInRoom(witch);
  assert.match(ui.html(),/已确认：放弃行动/);
  witch.action.choices=['skip','poison'];
  witch.privateInfo.nightVictim=null;
  ui.putInRoom(witch);
  assert.match(ui.html(),/无人被刀/);assert.doesNotMatch(ui.html(),/data-action="save"/);
  witch.privateInfo={potions:{save:false,poison:true}};
  ui.putInRoom(witch);
  assert.doesNotMatch(ui.html(),/无人被刀|今夜被刀|data-action="save"/);
});

test('the current speaker sees the last 15 seconds under the input and an AFK player explicitly returns', async () => {
  const ui=await frontend();
  const game=gameView({phase:'discussion',phaseLabel:'轮流发言',currentSpeakerId:'me',canSpeak:true,
    action:{type:'pass',targets:[]},inactivityDeadline:Date.now()+15000});
  ui.putInRoom(game);
  await ui.click({sidebarToggle:'discussion'});
  assert.match(ui.html(),/id="draft-public"[\s\S]*?<\/textarea><small id="afk-warning"/);
  const label=ui.field('afk-warning',{dataset:{inactivity:String(Date.now()+14500)}});
  ui.app.updateClock();
  assert.equal(label.hidden,false);assert.match(label.textContent,/若再 15 秒不发言，将被判定为挂机/);
  label.dataset.inactivity=Date.now()+16001;ui.app.updateClock();assert.equal(label.hidden,true);
  await ui.edit('code-editor','writing code');
  assert.equal(actions(ui).length,0);
  await ui.edit('draft-public','正在发言');
  assert.deepEqual(actions(ui).at(-1).body,{type:'typing',turnDeadline:game.deadline});
  ui.putInRoom({...game,myAfk:true,actionable:false,currentSpeakerId:'target',canSpeak:false,inactivityDeadline:null});
  assert.match(ui.html(),/data-do="return">回到游戏/);
  await ui.click({do:'return'});assert.deepEqual(actions(ui).at(-1).body,{type:'return'});
});

test('empty seats accept seat requests; spectators can navigate between games and see public chat only', async () => {
  const ui=await frontend();
  const players=[{id:'me',name:'测试玩家',seat:1,ready:true}];
  ui.putInRoom(null,{players});
  assert.match(ui.html(),/data-do="observe"/);
  assert.match(ui.html(),/data-seat="2"/);assert.doesNotMatch(ui.html(),/data-seat="1"/);
  await ui.click({seat:'2'});await ui.click({do:'observe'});
  assert.deepEqual(ui.calls.filter(c=>c.path==='/api/seat').map(c=>c.body),[{seat:2},{seat:null}]);
  const publicView=gameView({myRole:null,submitted:false,action:null,actionable:false});
  ui.app.state.memberships=[{code:'123456',name:'原来的房间'},{code:'456789',name:'新房间'}];
  ui.putInRoom(publicView,{isSpectator:true,messages:[
    {system:true,at:1,text:'小张加入观战席。'},{playerId:'target',name:'目标玩家',seat:4,at:2,text:'大家好'},
    {playerId:'target',name:'目标玩家',seat:null,at:3,text:'旧座号未知'}]});
  await ui.click({sidebarToggle:'discussion'});
  assert.match(ui.html(),/小张加入观战席/);assert.match(ui.html(),/4 号 目标玩家<\/strong> 大家好/);
  assert.match(ui.html(),/<strong>目标玩家<\/strong> 旧座号未知/);
  assert.doesNotMatch(ui.html(),/id="draft-public"|data-seat=|data-target=|data-do="ready"/);
  assert.match(ui.html(),/data-do="leave"/);assert.match(ui.html(),/id="switch-room"/);
  await ui.click({page:'lobby'});
  assert.match(ui.html(),/data-do="match"/);
  await ui.edit('switch-room','456789','change');
  assert.deepEqual(ui.calls.filter(c=>c.path==='/api/join').at(-1).body,{code:'456789'});
});

test('public and wolf drafts remain scoped to their original room when switching games', async () => {
  const ui = await frontend();
  ui.putInRoom(gameView());
  await ui.edit('draft-public', '第一间的草稿');
  await ui.edit('draft-wolf', '第一间的狼队草稿');
  ui.putInRoom(gameView(), {code:'654321'});
  assert.equal(ui.app.state.draft, '');
  assert.equal(ui.app.state.wolfDraft, '');
  await ui.edit('draft-public', '第二间的草稿');
  ui.putInRoom(gameView());
  assert.equal(ui.app.state.draft, '第一间的草稿');
  assert.equal(ui.app.state.wolfDraft, '第一间的狼队草稿');
  ui.putInRoom(gameView(), {code:'654321'});
  assert.equal(ui.app.state.draft, '第二间的草稿');
  assert.equal(ui.app.state.wolfDraft, '');
});

// These nodes implement the same insertion and removal semantics as the DOM.
// The browser fixture in tests/chat-scroll.browser.html also samples animation frames.
function domElement(name, attrs = {}, children = []) {
  const node = {nodeName:name, nodeType:1, id:attrs.id || '', childNodes:[], parentNode:null,
    get attributes() { return Object.entries(attrs).map(([name,value]) => ({name,value})); },
    getAttributeNames:() => Object.keys(attrs),
    getAttribute:key => attrs[key] ?? null,
    hasAttribute:key => key in attrs,
    setAttribute(key,value) { attrs[key] = value; },
    removeAttribute(key) { delete attrs[key]; },
    get children() { return this.childNodes; },
    get firstElementChild() { return this.childNodes[0] || null; },
    get lastElementChild() { return this.childNodes.at(-1) || null; },
    get firstChild() { return this.firstElementChild; },
    get nextSibling() { const list = this.parentNode.childNodes;return list[list.indexOf(this)+1] || null; },
    isEqualNode(other) { return this === other; },
    remove() {
      if (!this.parentNode) return;
      const list = this.parentNode.childNodes;
      list.splice(list.indexOf(this),1);
      this.parentNode = null;
    },
    insertBefore(child, next) {
      child.remove();
      this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length,0,child);
      child.parentNode = this;
    },
    getBoundingClientRect() { return {top:0, bottom:18}; },
  };
  for (const child of children) node.insertBefore(child,null);
  return node;
}

test('a room poll appends to the mounted feed without interim scroll, detach, or refocus', async () => {
  for (const composing of [false,true]) {
    const ui = await frontend();
    ui.putInRoom(gameView());
    await ui.click({sidebarToggle:'discussion'});
    const line = n => domElement('DIV',{'data-entry':'m:' + n});
    const feed = domElement('DIV',{id:'feed-public'},[line(1),line(2)]);
    const draft = domElement('TEXTAREA',{id:'draft-public'});
    const form = domElement('FORM',{},[draft]);
    const root = domElement('DIV',{id:'app'},[feed,form]);
    const room = json(ui.app.state.room);
    const pageScrolls = [], feedScrolls = [];
    let top = 130, count = 2;
    Object.defineProperties(feed,{
      scrollHeight:{get:() => 500 + 25 * feed.childNodes.length},
      clientHeight:{value:200},
      scrollTop:{get:() => top, set(y) {feedScrolls.push(y);top=y;}},
    });
    ui.elements.set('#app',root);
    ui.elements.set('#draft-public',draft);
    ui.document.activeElement = composing ? draft : null;
    draft.value = '输入法候选中';
    draft.selectionStart = 1; draft.selectionEnd = 3;
    ui.document.querySelectorAll = s => s === '.chat-feed' ? [feed] : [];
    ui.window.scrollY = 720;
    ui.window.scrollTo = (...args) => pageScrolls.push(args);
    ui.document.createElement = () => ({content:domElement('template',{},[
      domElement('DIV',{id:'feed-public'},Array.from({length:count},(_,i) => line(i+1))),
      domElement('FORM',{},[domElement('TEXTAREA',{id:'draft-public'})]),
    ])});
    const liveLine = feed.firstChild;
    for (const value of [3,4,4]) {
      if (count === 3) top = feed.scrollHeight - feed.clientHeight;
      count = value;
      room.messages.push({name:'玩家',seat:2,text:'消息' + room.messages.length,at:Date.now()});
      ui.setServerRoom(room);
      await ui.app.refreshData();
      assert.equal(feed.children.length, count);
      assert.equal(feed.firstChild, liveLine);
      assert.deepEqual(root.childNodes, [feed,form]);
      assert.equal(form.firstChild,draft);
      assert.equal(ui.document.activeElement,composing ? draft : null);
      assert.equal(draft.value,'输入法候选中');
      assert.deepEqual([draft.selectionStart,draft.selectionEnd],[1,3]);
    }
    assert.deepEqual(pageScrolls,[]);
    assert.deepEqual(feedScrolls,[400], 'only a pinned feed that receives a new last message follows it');
  }
});

test('the background game disclosure keeps lobby, seats, phase prompts and AFK controls together', async () => {
  const ui = await frontend();
  function checkDisclosure(expanded) {
    const button=ui.html().match(/(<button\b(?=[^>]*\bid="toggle-game-area")[^>]*>)([\s\S]*?)<\/button>/);
    assert.ok(button,'game disclosure is a native button');
    const [,tag,content]=button;
    assert.match(tag,/type="button"/);
    assert.match(tag,/class="[^"]*\blg-game-disclosure\b[^"]*"/);
    assert.match(tag,/data-do="toggle-game-area"/);
    assert.match(tag,/aria-controls="game-area-content"/);
    assert.ok(tag.includes('aria-expanded="'+expanded+'"'));
    assert.doesNotMatch(tag+content,/游戏区域/);
    const icon=content.match(/<[^/!][^>]*\bclass="[^"]*\blg-callout-info-icon\b[^"]*"[^>]*>/);
    const caret=content.match(/<[^/!][^>]*\bclass="[^"]*\blg-callout-caret\b[^"]*"[^>]*>/);
    const title=content.match(/(?:^|>)\s*题目背景\s*(?=<|$)/);
    assert.ok(icon&&title&&caret,'information icon, visible title, and disclosure caret');
    assert.match(icon[0],/aria-hidden="true"/);
    assert.match(caret[0],/aria-hidden="true"/);
    assert.ok(icon.index<title.index&&title.index<caret.index,'title follows the icon and precedes the caret');
    const region=ui.html().match(/<div\b(?=[^>]*\bid="game-area-content")[^>]*>/);
    assert.ok(region);
    assert.equal(/\shidden(?:[\s=>])/.test(region[0]),!expanded);
  }
  const sidebarOpen=key=>ui.html().includes('data-sidebar-toggle="'+key+'" aria-expanded="true"');
  checkDisclosure(true);
  assert.match(ui.html(), /data-do="match"/);
  let focused = 0;
  ui.field('toggle-game-area', {focus(options) { assert.equal(options.preventScroll,true); focused++; }});
  await ui.click({do:'toggle-game-area'});
  assert.equal(focused,1);
  checkDisclosure(false);
  assert.doesNotMatch(ui.html(), /data-do="match"|data-do="join-modal"|data-do="create"|class="seats"/);
  assert.match(ui.html(), /题目背景[\s\S]*?本题为交互题/);
  assert.match(ui.html(), /class="lg-statement|lg-statement-connected/);
  assert.match(ui.html(), /相关讨论/);
  assert.match(ui.html(), /推荐题目/);

  const view = gameView({myAfk:true,canSpeak:false});
  ui.putInRoom(view);
  await ui.click({sidebarToggle:'discussion'});
  await ui.click({sidebarToggle:'recommendations'});
  checkDisclosure(false);
  assert.ok(sidebarOpen('discussion')&&sidebarOpen('recommendations')&&!sidebarOpen('tags'));
  const changed = json(ui.app.state.room);
  changed.game.phase = 'discussion';
  changed.messages.push({name:'玩家',seat:2,text:'折叠期间收到的发言',at:Date.now()});
  ui.setServerRoom(changed);
  await ui.app.refreshData();
  checkDisclosure(false);
  assert.doesNotMatch(ui.html(), /class="seats"|class="room-status"|data-do="return"/);
  assert.match(ui.html(), /折叠期间收到的发言/);
  await ui.click({problemTab:'submit'});
  assert.match(ui.html(), /id="code-editor"/);
  await ui.click({problemTab:'description'});
  checkDisclosure(false);
  await ui.click({do:'toggle-game-area'});
  checkDisclosure(true);
  assert.match(ui.html(), /class="seats"/);
  assert.match(ui.html(), /data-do="return">回到游戏/);
  assert.match(ui.html(), /class="room-status"/);
  assert.ok(sidebarOpen('discussion')&&sidebarOpen('recommendations')&&!sidebarOpen('tags'));
  await ui.click({sidebarToggle:'discussion'});
  checkDisclosure(true);
  assert.ok(!sidebarOpen('discussion')&&sidebarOpen('recommendations'));
});

function sampleButtons(html) {
  const buttons = [];
  for (const [, block] of html.matchAll(/<div class="problem-sample-block"[^>]*>([\s\S]*?)<\/pre>/g)) {
    const [, attrs, text] = block.match(/<button\b([^>]*\bdata-do="copy-sample"[^>]*)>([^<]*)<\/button>/) ?? [];
    assert.ok(attrs, 'each visible sample block has its own copy button');
    assert.equal(text, '复制');
    const attr = name => attrs.match(new RegExp('\\b' + name + '="([^"]+)"'))?.[1];
    const number = attr('data-sample-number'), part = attr('data-sample-part');
    const label = (part === 'input' ? '输入' : '输出') + ' #' + number;
    assert.ok(block.includes(label), 'visible label must match the button’s sample');
    assert.equal(attr('aria-label'), '复制' + (part === 'input' ? '输入' : '输出') + '样例 #' + number);
    const code = block.match(/<code\b[^>]*>([\s\S]*?)<\/code>/)?.[1];
    assert.ok(code, 'copy must target a visible nonempty example');
    buttons.push({ id: attr('id'), textContent: text, number, part, code, dataset: { do: 'copy-sample', sampleNumber: number, samplePart: part } });
  }
  return buttons;
}

test('each numbered sample copies exactly its own displayed multiline input or output', async () => {
  const ui = await frontend(), buttons = sampleButtons(ui.html());
  assert.deepEqual(buttons.map(b => [b.number, b.part]), [['1','input'], ['1','output'], ['2','input'], ['2','output']]);
  const requests = ui.calls.length;
  for (const button of buttons) {
    const expected = problem.PROBLEM_SAMPLES[Number(button.number) - 1][button.part];
    assert.equal(button.code, expected, 'rendered sample and authoritative problem text must match');
    assert.ok(expected.endsWith('\n') && expected.trimEnd().includes('\n'));
    const element = ui.field(button.id, { ...button, isConnected: true, disabled: false });
    await ui.clickButton(element);
    assert.equal(ui.copied.at(-1), expected, 'copy must preserve spaces, line breaks and the final newline');
    assert.equal(element.textContent, '复制成功');
    assert.equal(element.disabled, false);
    assert.equal(ui.elements.get('#toast').textContent, '');
  }
  assert.equal(ui.copied.length, buttons.length);
  assert.equal(ui.calls.length, requests, 'copying an example must not send any game or judging request');
});

for (const mode of ['selection copy succeeds', 'selection copy denied', 'selection omits final newline']) {
  test('sample clipboard permission denied: ' + mode, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const attempts = [], commands = [];
    const ui = await frontend(new Map(), {
      async writeClipboard(text) {
        attempts.push(text);
        throw new Error('NotAllowedError');
      },
      scheduleTimeout: setTimeout, cancelTimeout: clearTimeout,
    });
    const example = sampleButtons(ui.html()).find(b => b.number === '2' && b.part === 'input');
    const code = { textContent: example.code };
    let range, focused = false, selectedAll = false;
    const selection = {
      removeAllRanges() { range = undefined; },
      addRange(next) { range = next; },
      toString() {
        const text = range?.node?.textContent ?? '';
        return mode === 'selection omits final newline' ? text.trimEnd() : text;
      },
    };
    ui.window.getSelection = () => selection;
    ui.document.createRange = () => ({ selectNodeContents(node) { this.node = node; } });
    ui.document.execCommand = name => {
      commands.push([name, selection.toString()]);
      return mode === 'selection copy succeeds';
    };
    const manual = ui.field('sample-copy-text', {
      isConnected: true,
      focus() { focused = true; },
      select() { selectedAll = focused && this.value === example.code; },
    });
    const button = ui.field(example.id, {
      ...example, disabled: false, isConnected: true,
      closest: selector => selector === '.problem-sample-block'
        ? { querySelector: tag => tag === 'code' ? code : null }
        : null,
    });
    await ui.clickButton(button);
    assert.equal(button.disabled, false);
    assert.equal(ui.elements.get('#toast').textContent, '');
    assert.deepEqual(attempts, [example.code]);
    assert.deepEqual(commands, mode === 'selection omits final newline' ? [] : [['copy', example.code]]);
    if (mode === 'selection copy succeeds') {
      assert.equal(button.textContent, '复制成功');
      t.mock.timers.tick(999);
      assert.equal(button.textContent, '复制成功');
      t.mock.timers.tick(1);
      assert.equal(button.textContent, '复制');
      assert.equal(ui.app.state.modal, null);
    } else {
      assert.equal(button.textContent, '复制');
      assert.match(ui.elements.get('#modal-root').innerHTML, /<textarea\b[^>]*id="sample-copy-text"[^>]*readonly/);
      t.mock.timers.tick(0);
      assert.equal(manual.value, example.code);
      assert.equal(selectedAll, true, 'the complete original sample is focused and selected for manual copy');
    }
  });
}

test('sample copy feedback is independent, survives a room update, and restarts on a second click', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const ui = await frontend(new Map(), { scheduleTimeout: setTimeout, cancelTimeout: clearTimeout });
  ui.putInRoom(gameView());
  ui.app.state.sidebar.discussion = true;
  ui.app.render();
  const samples = sampleButtons(ui.html());
  const mount = sample => ui.field(sample.id, { ...sample, disabled: false, isConnected: true });
  const buttons = samples.map(mount);
  const copy = i => ui.clickButton(buttons[i]);
  const labels = () => buttons.map(b => b.textContent);
  const waiting = '复制', success = '复制成功';
  ui.elements.get('#toast').textContent = '其他通知';
  await copy(0);
  assert.deepEqual(labels(), [success, waiting, waiting, waiting]);
  t.mock.timers.tick(250);
  await copy(1);
  t.mock.timers.tick(500);
  assert.ok(buttons.every(b => !b.disabled));
  await copy(0);
  assert.deepEqual(ui.copied, [samples[0].code, samples[1].code, samples[0].code]);
  t.mock.timers.tick(250);
  assert.deepEqual(labels(), [success, success, waiting, waiting], 'first click timeout was superseded');
  for (const [i, sample] of samples.entries()) {
    buttons[i].isConnected = false;
    buttons[i] = mount(sample);
  }
  ui.putInRoom(gameView(), { messages: [{ text: '房间刷新', system: true, at: Date.now() }] });
  assert.ok(ui.html().includes('房间刷新'));
  assert.deepEqual(labels(), [success, success, waiting, waiting], 'replacing the buttons preserves each active confirmation');
  t.mock.timers.tick(250);
  assert.deepEqual(labels(), [success, waiting, waiting, waiting]);
  t.mock.timers.tick(499);
  assert.deepEqual(labels(), [success, waiting, waiting, waiting]);
  t.mock.timers.tick(1);
  assert.deepEqual(labels(), [waiting, waiting, waiting, waiting]);
  assert.equal(ui.elements.get('#toast').textContent, '其他通知');
});

test('a failed repeat copy clears only its own earlier success message', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let denied = false;
  const ui = await frontend(new Map(), {
    async writeClipboard() { if (denied) throw new Error('NotAllowedError'); },
    scheduleTimeout: setTimeout, cancelTimeout: clearTimeout,
  });
  const [first, second] = sampleButtons(ui.html()).slice(0, 2)
    .map(sample => ui.field(sample.id, { ...sample, disabled: false, isConnected: true, closest: () => null }));
  await ui.clickButton(first);
  await ui.clickButton(second);
  assert.equal(first.textContent, '复制成功');
  denied = true;
  await ui.clickButton(first);
  assert.equal(first.textContent, '复制');
  assert.equal(second.textContent, '复制成功');
  assert.equal(first.disabled, false);
  assert.equal(ui.elements.get('#toast').textContent, '');
  assert.match(ui.elements.get('#modal-root').innerHTML, /sample-copy-text/);
});

const waitingMembers = () => ({ canKick: true,
  players: [{ id: 'me', name: '测试玩家', seat: 1, ready: false }, { id: 'target', name: '目标玩家', seat: 2, ready: false }],
  spectators: [{ id: 'watcher', name: '观众甲' }],
});
const kickCalls = ui => ui.calls.filter(call => call.path === '/api/kick');

test('waiting host confirms removal and sends the target to the displayed room', async () => {
  const ui = await frontend(new Map(), { respond: (call, room) => {
    if (call.path === '/api/kick') return reply({ room: { ...room,
      players: room.players.filter(p => p.id !== call.body.targetId),
      spectators: room.spectators.filter(p => p.id !== call.body.targetId),
    } });
  } });
  ui.putInRoom(null, waitingMembers());
  assert.match(ui.html(), /data-kick="target"/);
  assert.match(ui.html(), /data-kick="watcher"/);
  assert.doesNotMatch(ui.html(), /data-kick="me"/);
  ui.app.state.target = 'unrelated-game-target';
  await ui.click({ kick: 'target', kickRoom: '123456' });
  assert.equal(kickCalls(ui).length, 0);
  assert.match(ui.elements.get('#modal-root').innerHTML, /确认踢出/);
  assert.equal(ui.app.state.target, 'unrelated-game-target');
  await ui.click({ do: 'confirm-kick' });
  assert.equal(kickCalls(ui).length, 1);
  assert.equal(kickCalls(ui)[0].search, '?code=123456');
  assert.deepEqual(kickCalls(ui)[0].body, { targetId: 'target' });
  assert.equal(ui.app.state.room.players.some(p => p.id === 'target'), false);
  assert.equal(ui.elements.get('#modal-root').innerHTML, '');
  assert.match(ui.elements.get('#toast').textContent, /已将 目标玩家 移出房间/);
});

test('spectator removal can be cancelled before the host confirms', async () => {
  const ui = await frontend(new Map(), { respond: (call, room) => {
    if (call.path === '/api/kick') return reply({ room: { ...room, spectators: [] } });
  } });
  ui.putInRoom(null, waitingMembers());
  await ui.click({ kick: 'watcher', kickRoom: '123456' });
  assert.match(ui.elements.get('#modal-root').innerHTML, /观众甲/);
  await ui.click({ do: 'close-modal' });
  assert.equal(kickCalls(ui).length, 0);
  assert.equal(ui.app.state.room.spectators.length, 1);
  await ui.click({ kick: 'watcher', kickRoom: '123456' });
  await ui.click({ do: 'confirm-kick' });
  assert.deepEqual(kickCalls(ui)[0].body, { targetId: 'watcher' });
  assert.equal(ui.app.state.room.spectators.length, 0);
});

test('kick controls require a supported waiting host and never appear in games or replays', async () => {
  const ui = await frontend();
  for (const overrides of [{ canKick: undefined }, { canKick: false }, { hostId: 'target' }, { isSpectator: true }]) {
    ui.putInRoom(null, { ...waitingMembers(), ...overrides });
    assert.doesNotMatch(ui.html(), /data-kick=/);
    await ui.click({ kick: 'target', kickRoom: '123456' });
    assert.equal(kickCalls(ui).length, 0);
    assert.equal(ui.elements.get('#modal-root').innerHTML, '');
  }
  ui.putInRoom(gameView(), waitingMembers());
  assert.doesNotMatch(ui.html(), /data-kick=/);
  ui.putInRoom(null, waitingMembers());
  ui.app.state.demo = true; ui.app.render();
  assert.doesNotMatch(ui.html(), /data-kick=/);
  ui.app.state.demo = false;
  ui.app.state.replay = { ...ui.app.state.room, game: gameView() }; ui.app.render();
  assert.doesNotMatch(ui.html(), /data-kick=/);
});

test('a stale kick confirmation cannot survive a room or permission change', async () => {
  const ui = await frontend();
  for (const change of [
    room => { room.game = gameView(); },
    room => { room.hostId = 'target'; },
    room => { room.canKick = false; },
    room => { room.players = room.players.filter(p => p.id !== 'target'); },
    room => { room.code = '654321'; },
  ]) {
    ui.putInRoom(null, waitingMembers());
    await ui.click({ kick: 'target', kickRoom: '123456' });
    change(ui.app.state.room); ui.app.render();
    assert.equal(ui.elements.get('#modal-root').innerHTML, '');
    await ui.click({ do: 'confirm-kick' });
    assert.equal(kickCalls(ui).length, 0);
  }
});

test('duplicate confirmation sends once and a late kick response cannot switch rooms', async () => {
  let release;
  const deferred = new Promise(resolve => { release = resolve; });
  const ui = await frontend(new Map(), { respond: async (call, room) => {
    if (call.path !== '/api/kick') return;
    await deferred;
    return reply({ room: { ...room, players: room.players.filter(p => p.id !== 'target') } });
  } });
  ui.putInRoom(null, waitingMembers());
  await ui.click({ kick: 'target', kickRoom: '123456' });
  const first = ui.click({ do: 'confirm-kick' });
  await ui.click({ do: 'confirm-kick' });
  assert.equal(kickCalls(ui).length, 1);
  assert.equal(ui.app.state.room.players.some(p => p.id === 'target'), true);
  ui.putInRoom(null, { ...waitingMembers(), code: '654321' });
  assert.equal(ui.elements.get('#modal-root').innerHTML, '');
  release(); await first;
  assert.equal(ui.app.state.room.code, '654321');
  assert.equal(kickCalls(ui)[0].search, '?code=123456');
  assert.doesNotMatch(ui.elements.get('#toast').textContent, /已将 目标玩家/);
});

test('removed members return to the lobby with a notice and retain their other membership and identity', async () => {
  for (const error of ['你已被房主移出这个房间', '你尚未加入这个房间']) {
    let active = false;
    const otherRoom = { code: '654321', name: '另一个房间', config: engine.STANDARD_CONFIG,
      players: [{ id: 'me', name: '测试玩家', seat: 1 }], hostId: 'me', messages: [], game: null };
    const ui = await frontend(new Map(), { respond: call => {
      if (!active || call.path !== '/api/room') return;
      if (call.search === '?code=123456') return new Response(JSON.stringify({ error }), { status: 403, headers: { 'Content-Type': 'application/json' } });
      if (!call.search) return reply({ room: otherRoom, memberships: [{ code: '654321', name: '另一个房间' }] });
    } });
    ui.putInRoom(null, { ...waitingMembers(), hostId: 'target', canKick: false });
    ui.elements.get('#modal-root').innerHTML = '<p>旧房间弹窗</p>';
    active = true;
    await ui.app.refreshData(true);
    assert.equal(ui.app.state.room.code, '654321');
    assert.equal(ui.app.state.memberships.length, 1);
    assert.equal(ui.app.state.memberships[0].code, '654321');
    assert.equal(ui.app.state.token, 'test-token');
    if (error === '你已被房主移出这个房间') {
      assert.equal(ui.app.state.page, 'lobby');
      assert.equal(ui.elements.get('#modal-root').innerHTML, '');
      assert.equal(ui.elements.get('#toast').textContent, error);
    } else assert.doesNotMatch(ui.elements.get('#toast').textContent, /被房主移出/);
  }
});

test('server rejection leaves the target in the room and reports the reason', async () => {
  const ui = await frontend(new Map(), { respond: call => {
    if (call.path === '/api/kick') return new Response(JSON.stringify({ error: '游戏开始后不能移出成员' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  } });
  ui.putInRoom(null, waitingMembers());
  await ui.click({ kick: 'target', kickRoom: '123456' });
  await ui.click({ do: 'confirm-kick' });
  assert.equal(kickCalls(ui).length, 1);
  assert.equal(ui.app.state.room.players.some(p => p.id === 'target'), true);
  assert.match(ui.elements.get('#toast').textContent, /游戏开始后不能移出成员/);
});

test('magician confirms two distinct targets, restores both, and rejects a stale or incomplete pair', async () => {
  let ui;
  ui=await frontend(new Map(), {respond: async (call,room)=>{
    if(call.path!=='/api/action')return;
    room.game.submitted=true;
    room.game.action.selected={targetId:call.body.targetId,secondTargetId:call.body.secondTargetId};
    ui.setServerRoom(room);
    return reply({room});
  }});
  const game=gameView({phase:'night',phaseLabel:'魔术师行动',myRole:'magician',currentSpeakerId:null});
  game.action={type:'magician',deadline:game.deadline,targets:game.players.filter(p=>p.alive),canSkip:true};
  ui.putInRoom(game);
  assert.doesNotMatch(ui.html(),/选择两名交换目标|确认交换/);
  await ui.click({do:'night-actions'});
  assert.match(ui.html(),/已选择 0 \/ 2 人/);
  await ui.click({target:'target'});
  assert.match(ui.html(),/已选择 1 \/ 2 人/);
  assert.match(ui.html(),/data-action="confirm" disabled/);
  await ui.click({action:'confirm'});
  assert.equal(actions(ui).length,0);
  await ui.click({target:'target'});
  assert.match(ui.html(),/已选择 0 \/ 2 人/);
  await ui.click({target:'target'});
  await ui.click({target:'outside'});
  await ui.click({target:'me'});
  assert.equal(ui.app.state.target,'target');
  assert.equal(ui.app.state.secondTarget,'outside');
  assert.equal(actions(ui).length,0);
  await ui.click({action:'confirm'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'magician',targetId:'target',secondTargetId:'outside',round:1,turnDeadline:game.deadline});
  assert.match(ui.html(),/已确认：交换 2 号 目标玩家 与 4 号 非候选玩家/);
  for(const id of ['target','outside'])assert.match(ui.html(),new RegExp(`data-target="${id}" aria-pressed="true"`));
  await ui.click({target:'target'});
  assert.equal(ui.app.state.target,'outside');
  await ui.app.refreshData(true);
  assert.equal(ui.app.state.target,'outside');
  assert.equal(ui.app.state.secondTarget,null);
  await ui.click({target:'target'});
  const room=json(ui.app.state.room);
  room.game.action.targets=room.game.action.targets.filter(p=>p.id!=='outside');
  ui.setServerRoom(room);
  await ui.app.refreshData(true);
  await ui.click({action:'confirm'});
  assert.equal(actions(ui).length,1);
  await ui.click({action:'skip'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'magician',targetId:null,secondTargetId:null,round:1,turnDeadline:game.deadline});
  assert.match(ui.html(),/已确认：放弃行动/);
});

test('merchant requires both recipient and allowed gift choice and restores the confirmed selection', async () => {
  let ui;
  ui=await frontend(new Map(), {respond:async(call,room)=>{
    if(call.path!=='/api/action')return;
    room.game.submitted=true;
    room.game.action.selected={targetId:call.body.targetId,choice:call.body.choice};
    ui.setServerRoom(room);
    return reply({room});
  }});
  const game=gameView({phase:'night',phaseLabel:'奇迹商人行动',myRole:'miracleMerchant',privateInfo:{roleState:{used:false}}});
  game.action={type:'miracleMerchant',deadline:game.deadline,targets:[game.players[1]],choices:['seer','poison','guard'],canSkip:true};
  ui.putInRoom(game);
  await ui.click({do:'night-actions'});
  assert.match(ui.html(),/<legend>赠送技能<\/legend>/);
  await ui.click({target:'target'});
  await ui.click({action:'confirm'});
  assert.equal(actions(ui).length,0);
  await ui.click({actionChoice:'arbitrary'});
  assert.equal(ui.app.state.actionChoice,null);
  await ui.click({actionChoice:'guard'});
  assert.equal(actions(ui).length,0);
  await ui.click({action:'confirm'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'miracleMerchant',targetId:'target',choice:'guard',round:1,turnDeadline:game.deadline});
  assert.match(ui.html(),/已确认：向 2 号 目标玩家 赠送守护/);
  assert.match(ui.html(),/data-action-choice="guard" aria-pressed="true"/);
  await ui.click({actionChoice:'seer'});
  await ui.app.refreshData(true);
  assert.equal(ui.app.state.actionChoice,'seer');
  await ui.click({action:'confirm'});
  assert.equal(actions(ui).at(-1).body.choice,'seer');
  await ui.click({action:'skip'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'miracleMerchant',targetId:null,choice:'skip',round:1,turnDeadline:game.deadline});
  assert.equal(ui.app.state.target,null);
  assert.match(ui.html(),/赠送机会：尚未使用/);
  assert.match(ui.html(),/已确认：放弃行动/);
});

test('lucky skills keep the original identity, use their own turn, and can be retained', async () => {
  const ui=await frontend();
  const game=gameView({phase:'night',phaseLabel:'预言家行动',myRole:'seer',privateInfo:{gift:{kind:'guard',used:false,receivedRound:1}},currentSpeakerId:null});
  game.action={type:'seer',deadline:game.deadline,targets:[game.players[1]]};
  ui.putInRoom(game);
  await ui.click({sidebarToggle:'tags'});
  assert.match(tagsSection(ui.html()),/你的身份：预言家/);
  assert.match(tagsSection(ui.html()),/幸运儿技能 · 守护/);
  await ui.click({do:'night-actions'});
  await ui.click({target:'target'});
  await ui.click({action:'confirm'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'seer',targetId:'target',round:1,turnDeadline:game.deadline});
  const giftGame=json(game);
  giftGame.phaseLabel='幸运儿行动';
  giftGame.deadline+=30000;
  giftGame.action={type:'luckySkill',skill:'guard',deadline:giftGame.deadline,targets:giftGame.players.filter(p=>p.alive),canSkip:true};
  ui.putInRoom(giftGame);
  assert.equal(ui.app.state.target,null);
  assert.match(ui.html(),/幸运儿行动 · 守护 · 选择目标/);
  await ui.click({action:'skip'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'luckySkill',targetId:null,round:1,turnDeadline:giftGame.deadline});
  await ui.click({target:'me'});
  await ui.click({action:'confirm'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'luckySkill',targetId:'me',round:1,turnDeadline:giftGame.deadline});
  assert.equal(ui.app.state.room.game.myRole,'seer');
  assert.match(tagsSection(ui.html()),/你的身份：预言家/);
  for(const kind of ['seer','poison']){
    giftGame.privateInfo.gift.kind=kind;
    giftGame.action.skill=kind;
    giftGame.action.selected={targetId:'target'};
    giftGame.submitted=true;
    ui.putInRoom(giftGame);
    assert.equal(ui.app.state.target,'target');
    assert.match(ui.html(),new RegExp('已确认：对 2 号 目标玩家 使用幸运儿'+(kind==='seer'?'查验':'毒药')));
  }
});

test('a legacy parallel window keeps the current private draft when another role expires, then clears it when its own window closes',async()=>{
  const ui=await frontend();
  const firstDeadline=Date.now()+30000,ownDeadline=firstDeadline+45000;
  const game=gameView({phase:'night',phaseLabel:'守卫行动·狼人行动',myRole:'wolf',deadline:firstDeadline,currentSpeakerId:null,submitted:true});
  game.nightStages=[{type:'guard',label:'守卫行动',deadline:firstDeadline},{type:'wolf',label:'狼人行动',deadline:ownDeadline}];
  game.action={type:'wolf',deadline:ownDeadline,targets:game.players.filter(p=>p.alive),selected:{targetId:'target'}};
  ui.putInRoom(game);
  await ui.click({do:'night-actions'});
  assert.equal((ui.html().match(/data-deadline="/g)||[]).length,2);
  await ui.click({target:'outside'});
  assert.equal(ui.app.state.target,'outside');
  assert.equal(actions(ui).length,0);
  const room=json(ui.app.state.room);
  room.game.deadline=ownDeadline;room.game.phaseLabel='狼人行动';
  room.game.nightStages=[room.game.nightStages[1]];
  ui.setServerRoom(room);
  await ui.app.refreshData(true);
  assert.equal(ui.app.state.target,'outside');
  assert.match(ui.html(),/data-target="outside" aria-pressed="true"/);
  assert.match(ui.html(),/已确认：袭击 2 号 目标玩家/);
  assert.equal((ui.html().match(/data-deadline="/g)||[]).length,1);
  assert.ok(ui.html().includes('data-deadline="'+ownDeadline+'"'));
  await ui.click({action:'confirm'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'wolf',targetId:'outside',round:1,turnDeadline:ownDeadline});
  room.game.deadline=ownDeadline+30000;room.game.phaseLabel='预言家行动·女巫行动';
  room.game.nightStages=[{type:'seer',label:'预言家行动',deadline:room.game.deadline},{type:'witch',label:'女巫行动',deadline:room.game.deadline}];
  room.game.action=null;room.game.actionable=false;room.game.submitted=false;
  ui.setServerRoom(room);
  await ui.app.refreshData(true);
  assert.equal(ui.app.state.target,null);
  assert.doesNotMatch(ui.html(),/data-target=|已确认：/);
  assert.equal((ui.html().match(/data-deadline="/g)||[]).length,1);
  const sent=actions(ui).length;
  await ui.click({action:'confirm'});
  assert.equal(actions(ui).length,sent);
});

test('a changed night, room, or current ability clears every part of a compound draft', async () => {
  const ui=await frontend();
  const game=gameView({phase:'night',myRole:'magician',currentSpeakerId:null});
  game.action={type:'magician',deadline:game.deadline,targets:game.players.filter(p=>p.alive)};
  ui.putInRoom(game);
  await ui.click({do:'night-actions'});
  for(const change of ['deadline','room','ability']){
    await ui.click({target:'me'});await ui.click({target:'target'});
    assert.ok(ui.app.state.target&&ui.app.state.secondTarget);
    const room=json(ui.app.state.room);
    if(change==='deadline'){room.game.action.deadline+=30000;room.game.round++;}
    if(change==='room')room.code='654321';
    if(change==='ability'){room.game.action.type='luckySkill';room.game.action.skill='poison';}
    ui.setServerRoom(room);
    await ui.app.refreshData(true);
    assert.equal(ui.app.state.target,null);
    assert.equal(ui.app.state.secondTarget,null);
    assert.equal(ui.app.state.actionChoice,null);
    await ui.click({action:'confirm'});
    assert.equal(actions(ui).length,0);
  }
});

test('nightmare and blood moon blocks hide target controls and the witch victim and stop stale submissions', async () => {
  const ui=await frontend();
  for(const reason of ['受到噩梦之影恐惧，今夜不能行动。','血月封印生效，今夜不能发动好人技能。']){
    const game=gameView({phase:'night',phaseLabel:'女巫行动',myRole:'witch',privateInfo:{blockedReason:reason,potions:{save:true,poison:true},nightVictim:{id:'target',seat:2,name:'目标玩家'}}});
    game.action={type:'witch',deadline:game.deadline,targets:game.players,choices:['save','poison','skip']};
    ui.putInRoom(game);
    await ui.click({do:'night-actions'});
    await ui.click({sidebarToggle:'tags'});
    assert.match(ui.html(),new RegExp(reason));
    assert.doesNotMatch(ui.html(),/data-target=|data-action="(?:confirm|save|poison|skip)"|今夜被刀|今夜被袭击/);
    ui.app.state.target='target';
    for(const action of ['save','poison','skip'])await ui.click({action});
    assert.equal(actions(ui).length,0);
  }
});

test('thief chooses an authorized card instead of a player and cannot retain a draft after changing identity',async()=>{
  const ui=await frontend();
  const game=gameView({phase:'night',phaseLabel:'盗贼行动',myRole:'thief',myTeam:'good'});
  game.action={type:'thief',deadline:game.deadline,required:true,canSkip:false,targets:[],cards:[
    {id:'0',role:'villager',label:'第一张',allowed:false},{id:'1',role:'wolf',label:'第二张',allowed:true}]};
  ui.putInRoom(game);await ui.click({do:'night-actions'});
  assert.match(ui.html(),/data-card-id="0"[^>]*disabled/);
  assert.doesNotMatch(ui.html(),/data-action="skip"|data-target=/);
  await ui.click({cardId:'0'});await ui.click({action:'confirm'});await ui.click({action:'skip'});
  assert.equal(actions(ui).length,0);
  assert.equal(ui.app.state.cardId,null);
  await ui.click({cardId:'1'});
  assert.equal(actions(ui).length,0);
  await ui.click({action:'confirm'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'thief',targetId:null,cardId:'1',round:1,turnDeadline:game.deadline});
  game.action.selected={cardId:'1'};game.submitted=true;ui.putInRoom(game);
  assert.equal(ui.app.state.cardId,'1');
  assert.match(ui.html(),/已确认：选择身份牌：狼人/);
  game.myRole='wolf';game.myTeam='wolf';game.submitted=false;game.deadline+=30000;game.phaseLabel='狼人行动';
  game.action={type:'wolf',deadline:game.deadline,targets:game.players.filter(p=>p.alive)};ui.putInRoom(game);
  assert.equal(ui.app.state.cardId,null);assert.equal(ui.app.state.target,null);
  const count=actions(ui).length;
  await ui.click({cardId:'1'});await ui.click({action:'confirm'});
  assert.equal(actions(ui).length,count);
});

test('cupid confirms two different lovers, can include self, and cannot submit a one-person or skipped link',async()=>{
  const ui=await frontend();
  const game=gameView({phase:'night',phaseLabel:'丘比特行动·孤独少女行动',myRole:'cupid',myTeam:null});
  game.action={type:'cupid',deadline:game.deadline,targets:game.players.filter(p=>p.alive),required:true,canSkip:false};
  ui.putInRoom(game);await ui.click({do:'night-actions'});
  await ui.click({target:'me'});await ui.click({action:'confirm'});await ui.click({action:'skip'});
  assert.equal(actions(ui).length,0);
  await ui.click({target:'target'});await ui.click({target:'outside'});
  assert.equal(ui.app.state.target,'me');assert.equal(ui.app.state.secondTarget,'target');
  assert.match(ui.html(),/已选择 2 \/ 2 人/);
  await ui.click({action:'confirm'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'cupid',targetId:'me',secondTargetId:'target',round:1,turnDeadline:game.deadline});
  game.action.selected={targetId:'me',secondTargetId:'target'};game.submitted=true;ui.putInRoom(game);
  assert.match(ui.html(),/已确认：连接 1 号 测试玩家 与 2 号 目标玩家/);
  assert.doesNotMatch(ui.html(),/data-action="skip"|lg-identity-tag third/);
});

test('mechanical wolf keeps its true identity and uses each learned skill without pretending to copy unsupported abilities',async()=>{
  const ui=await frontend();
  const game=gameView({phase:'night',phaseLabel:'机械狼学习行动',myRole:'mechanicalWolf',myTeam:'wolf',privateInfo:{}});
  game.action={type:'mechanicalWolf',deadline:game.deadline,targets:[game.players[1]],canSkip:true};
  ui.putInRoom(game);await ui.click({do:'night-actions'});
  assert.match(ui.html(),/其他角色只提供身份信息和伪装，不复制技能/);
  game.privateInfo={learnedRole:'cupid',roleState:{kind:'identity'}};ui.putInRoom(game);
  assert.match(ui.html(),/学习对象身份：丘比特/);
  assert.match(ui.html(),/只取得该身份伪装，不复制其主动或被动技能/);
  assert.match(ui.html(),/真实底牌仍是机械狼/);
  for(const [type,skill,learnedRole] of [['mechanicalSkill','seer','seer'],['mechanicalSkill','poison','witch'],['mechanicalGuard','guard','guard']]){
    game.deadline+=30000;game.privateInfo={learnedRole,roleState:{kind:skill,used:false}};
    game.action={type,skill,deadline:game.deadline,targets:[game.players[1]],canSkip:true};ui.putInRoom(game);
    assert.equal(ui.app.state.room.game.myRole,'mechanicalWolf');
    assert.equal(ui.app.state.target,null);
    await ui.click({target:'target'});await ui.click({action:'confirm'});
    assert.deepEqual(actions(ui).at(-1).body,{type,targetId:'target',round:1,turnDeadline:game.deadline});
  }
});

test('mechanical extra knife is optional, may share the primary target, and has its own draft control',async()=>{
  const ui=await frontend();
  const game=gameView({phase:'night',phaseLabel:'狼人行动',myRole:'mechanicalWolf',myTeam:'wolf'});
  game.action={type:'wolf',deadline:game.deadline,targets:game.players.filter(p=>p.alive),canSecondTarget:true,secondTargetOptional:true};
  ui.putInRoom(game);await ui.click({do:'night-actions'});
  await ui.click({target:'target'});await ui.click({secondTarget:'target'});
  assert.equal(ui.app.state.target,'target');assert.equal(ui.app.state.secondTarget,'target');
  await ui.click({action:'confirm'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'wolf',targetId:'target',secondTargetId:'target',round:1,turnDeadline:game.deadline});
  game.action.selected={targetId:'target',secondTargetId:'target'};game.submitted=true;ui.putInRoom(game);
  assert.match(ui.html(),/额外袭击 2 号 目标玩家/);
  await ui.click({secondChoice:'none'});await ui.click({action:'confirm'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'wolf',targetId:'target',secondTargetId:null,round:1,turnDeadline:game.deadline});
  game.action.canSecondTarget=false;delete game.action.selected;game.submitted=false;ui.putInRoom(game);
  assert.equal(ui.app.state.target,null);assert.equal(ui.app.state.secondTarget,null);
  assert.doesNotMatch(ui.html(),/data-second-target=/);
  await ui.click({secondTarget:'target'});
  assert.equal(ui.app.state.secondTarget,null);
});

test('a witch can save the second knife victim while the authoritative self-save filter and empty antidote stay private',async()=>{
  const ui=await frontend();
  const game=gameView({phase:'night',phaseLabel:'预言家行动·女巫行动',myRole:'witch',myTeam:'good'});
  const self=game.players[0],second=game.players[3];
  game.privateInfo={potions:{save:true,poison:true},nightVictim:self,nightVictims:[self,second]};
  game.action={type:'witch',deadline:game.deadline,targets:game.players.filter(p=>p.alive),choices:['skip','save','poison'],saveTargets:[second]};
  ui.putInRoom(game);await ui.click({do:'night-actions'});
  assert.match(ui.html(),/今夜被刀：1 号 测试玩家、4 号 非候选玩家/);
  await ui.click({target:'me'});await ui.click({action:'save'});
  assert.equal(actions(ui).length,0);
  await ui.click({target:'outside'});await ui.click({action:'save'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'witch',choice:'save',targetId:'outside',round:1,turnDeadline:game.deadline});
  game.privateInfo.potions.save=false;game.action.choices=['skip','poison'];game.action.saveTargets=[];ui.putInRoom(game);
  assert.doesNotMatch(ui.html(),/今夜被刀：|今夜被袭击：|data-action="save"/);
  const count=actions(ui).length;
  await ui.click({target:'outside'});await ui.click({action:'save'});
  assert.equal(actions(ui).length,count);
});

test('pufferfish can explicitly use or decline its vote-end skill without a player target and rejects a stale button',async()=>{
  const ui=await frontend();
  const game=gameView({phase:'pufferfish',phaseLabel:'河豚行动',myRole:'pufferfish',myTeam:'good',action:{type:'pufferfish',choices:['skip','use'],targets:[]}});
  ui.putInRoom(game);
  assert.match(ui.html(),/data-action="use"/);
  assert.doesNotMatch(ui.html(),/data-target=/);
  await ui.click({action:'use'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'pufferfish',targetId:null,choice:'use',turnDeadline:game.deadline});
  game.submitted=true;game.actionable=false;ui.putInRoom(game);
  const count=actions(ui).length;
  await ui.click({action:'use'});
  assert.equal(actions(ui).length,count);
  game.submitted=false;game.actionable=true;game.deadline+=30000;ui.putInRoom(game);
  await ui.click({action:'skip'});
  assert.deepEqual(actions(ui).at(-1).body,{type:'pufferfish',targetId:null,choice:'skip',turnDeadline:game.deadline});
});
