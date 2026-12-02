import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import * as engine from '../web/engine.js';
import * as problem from '../web/problem-content.js';

// Exercise actual UI event handlers and outgoing payloads at the DOM boundary.
const source = (await readFile(new URL('../web/app.js', import.meta.url), 'utf8'))
  .replace(/^import .*?;\n/gm, '') + '\n;globalThis.frontend = {state,render,createModal,roomView,actionPanel,skillModal,confirmSkill,historyTable,demoAction,waitForConnect:()=>connectPromise};';
const reply = body => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
async function frontend() {
  const elements = new Map();
  const el = () => ({ innerHTML: '', textContent: '', value: '', checked: false, classList: { add() {}, remove() {}, toggle() {} }, focus() {} });
  for (const key of ['#app', '#modal-root', '#toast']) elements.set(key, el());
  const callbacks = new Map(), calls = [];
  const context = vm.createContext({
    ...engine, ...problem, URL, Response, AbortSignal, structuredClone, console,
    location: { href: 'https://moonwolf.test/', protocol: 'https:' }, history: { replaceState() {} },
    localStorage: { getItem() { return null; }, setItem() {} }, sessionStorage: { getItem() { return null; }, setItem() {} },
    document: { activeElement: null, visibilityState: 'visible', querySelector: key => elements.get(key) || null,
      querySelectorAll: () => [], getElementById: () => null, addEventListener: (name, cb) => callbacks.set(name, cb) },
    window: { MOONWOLF_CONFIG: { apiBase: '' }, addEventListener() {} }, navigator: {},
    fetch: async (path, options) => {
      calls.push({ path, body: options.body && JSON.parse(options.body) });
      return reply(path === '/api/health' ? { ok: true, service: 'moonwolf' } : path === '/api/session' ?
        { token: 'test-token', player: { id: 'me', name: '测试玩家' } } : path === '/api/room' ? { room: null } :
          path === '/api/rooms' ? { rooms: [] } : path === '/api/history' ? { history: [] } : path === '/api/stats' ? { standings: [] } : {});
    }, setTimeout: () => 0, clearTimeout() {}, setInterval() {},
  });
  vm.runInContext(source, context, { filename: 'app.js' });
  const app = context.frontend;
  await app.waitForConnect();
  const click = async dataset => {
    const button = { dataset, disabled: false, isConnected: true };
    await callbacks.get('click')({ target: { closest: () => button }, preventDefault() {} });
  };
  const field = (key, props) => elements.set(key, { ...el(), ...props });
  const submit = id => callbacks.get('submit')({ preventDefault() {}, target: { id, dataset: {}, querySelector: () => null } });
  return { app, elements, calls, click, field, submit,callbacks };
}
function gameView(overrides = {}) {
  return { config: { ...engine.STANDARD_CONFIG, sheriff: true }, phase: 'discussion', phaseLabel: '轮流发言', round: 1,
    deadline: Date.now() + 90000, players: [{ id: 'me', name: '测试玩家', seat: 1, alive: true, role: 'knight' },
      { id: 'target', name: '目标玩家', seat: 2, alive: true }], myRole: 'knight', log: [], privateInfo: {}, actionable: false,
    currentSpeakerId: 'target', canSpeak: false, canWolfChat: false, canDuel: true, duelTargets: [{ id: 'target', name: '目标玩家', seat: 2 }],
    ...overrides };
}
function putInRoom(app, game) {
  app.state.room = { code: '123456', name: '测试房间', config: game.config, players: game.players, hostId: 'me', messages: [], game };
  app.state.page = 'room';
  app.render();
}
function finishQuietStage(game){
  if(['discussion','lastwords','sheriff_speech'].includes(game.phase)){
    engine.act(game,game.currentSpeakerId,{type:'pass',turnDeadline:game.deadline},Math.min(game.deadline,game.inactivityDeadline??Infinity)-1);
  }else engine.advance(game,game.deadline);
}

test('room creation saves a city game with zero villagers, two of each special wolf, and resets to standard', async () => {
  const ui = await frontend();
  ui.app.createModal();
  for (const name of ['狼王', '白狼王', '愚者', '骑士']) assert.match(ui.elements.get('#modal-root').innerHTML, new RegExp(`增加${name}`));
  assert.match(ui.elements.get('#modal-root').innerHTML, /type="checkbox" id="sheriff-enabled" checked/);
  assert.match(ui.elements.get('#modal-root').innerHTML, /<option value="75" selected>75 秒<\/option>/);
  for (const [role, delta, count] of [['wolf',-1,4],['villager',-1,4],['wolfKing',1,2],['whiteWolfKing',1,2],['fool',1,2],['seer',1,1]]) {
    for(let i=0;i<count;i++)await ui.click({count:role,delta:String(delta)});
  }
  ui.field('#other-night-seconds', { value: '40' }); ui.field('#witch-self-save', { value: 'none' });
  ui.field('#shuffle-seats', { checked: true }); ui.field('#sheriff-enabled', { checked: false });
  ui.field('#victory', { value: 'all' }); ui.field('#night-seconds', { value: '75' }); ui.field('#day-seconds', { value: '90' });
  ui.field('#room-name', { value: '角色测试' }); ui.field('#visibility', { value: 'private' });
  await ui.submit('create-form');
  const posted = ui.calls.find(c => c.path === '/api/rooms' && c.body)?.body;
  assert.equal(posted.config.sheriff, false);
  assert.equal(posted.config.shuffleSeats, true);
  assert.equal(posted.config.witchSelfSave, 'none');
  assert.equal(posted.config.otherNightSeconds, 40);
  assert.equal(posted.config.victory, 'all');
  assert.equal(posted.config.roles.villager, 0);
  assert.equal(posted.config.nightSeconds, 75);
  assert.equal(posted.config.roles.wolfKing, 2);
  assert.equal(posted.config.roles.whiteWolfKing, 2);
  assert.equal(posted.config.roles.fool, 2);
  assert.equal(Object.values(posted.config.roles).reduce((a, b) => a + b, 0), 11);
  await ui.click({ do: 'reset-config' });
  assert.equal(ui.elements.get('#sheriff-enabled').checked, true);
  assert.equal(ui.elements.get('#shuffle-seats').checked, false);
  assert.equal(ui.elements.get('#witch-self-save').value, 'first');
  assert.equal(Number(ui.elements.get('#other-night-seconds').value), 30);
  assert.equal(ui.app.state.config.roles.wolfKing, 0);
  assert.equal(Number(ui.elements.get('#night-seconds').value), 75);
  ui.app.state.room={code:'123456',config:{...engine.STANDARD_CONFIG,victory:'all',nightSeconds:90},players:[],messages:[],game:null};
  ui.app.state.page='room';
  ui.app.render();
  assert.doesNotMatch(ui.app.roomView(), /屠城|狼队行动 90 秒/);
  await ui.click({sidebarToggle:'tags'});
  const tags=tagBody(ui.app.roomView());
  assert.match(tags, />屠城</);
  assert.match(tags, />狼队行动 90 秒</);
  assert.match(tags, />其它行动 30 秒</);
});

test('a fresh twelve-seat practice game offers sheriff signup after the first night', async () => {
  const ui = await frontend();
  await ui.click({ do: 'demo' });
  const room = ui.app.state.room;
  assert.equal(room.players.length, 12);
  assert.equal(room.config.sheriff, true);
  assert.match(ui.app.roomView(), /已开启上警/);
  for (let step = 0; step < 4 && ui.app.state.demoGame.phase === 'night'; step++) {
    await ui.click({ do: 'demo-next' });
  }
  assert.equal(room.game.phase, 'sheriff_signup');
  assert.match(ui.app.roomView(), /我要上警/);
  await ui.click({ action: 'join' });
  assert.equal(room.game.submitted, true);
});

test('sheriff signup, direction and transfer controls send engine-compatible payloads', async () => {
  const ui = await frontend();
  putInRoom(ui.app, gameView({ phase: 'sheriff_signup', actionable: true, canDuel: false, action: { type: 'sheriff_signup', targets: [] } }));
  ui.app.state.target = 'stale-target';
  await ui.click({ action: 'join' });
  assert.deepEqual(ui.calls.at(-1).body, { type: 'sheriff_signup', targetId: null, choice: 'join' });
  putInRoom(ui.app, gameView({ phase: 'sheriff_direction', actionable: true, canDuel: false, action: { type: 'sheriff_direction', targets: [] } }));
  assert.match(ui.app.actionPanel(ui.app.state.room.game), /从左侧开始/);
  await ui.click({ action: 'left' });
  assert.deepEqual(ui.calls.at(-1).body, { type: 'sheriff_direction', targetId: null, choice: 'left' });
  putInRoom(ui.app, gameView({ phase: 'sheriff_transfer', actionable: true, canDuel: false, action: { type: 'sheriff_transfer', targets: [] } }));
  assert.match(ui.app.actionPanel(ui.app.state.room.game), /撕毁警徽/);
  await ui.click({ action: 'skip' });
  assert.deepEqual(ui.calls.at(-1).body, { type: 'sheriff_transfer', targetId: null });
});

test('knight and white wolf king skill targets are separate from phase targets and need confirmation', async () => {
  const ui = await frontend();
  putInRoom(ui.app, gameView());
  ui.app.state.target = 'unrelated-phase-target';
  const before = ui.calls.length;
  await ui.click({ do: 'duel' });
  assert.equal(ui.calls.length, before);
  assert.match(ui.elements.get('#modal-root').innerHTML, /data-do="confirm-skill" disabled/);
  await ui.click({ skillTarget: 'target' });
  assert.equal(ui.app.state.target, 'unrelated-phase-target');
  await ui.click({ do: 'confirm-skill' });
  assert.deepEqual(ui.calls.at(-1).body, { type: 'duel', targetId: 'target' });
  assert.equal(ui.app.state.skill, null);
  putInRoom(ui.app, gameView({ myRole: 'whiteWolfKing', canDuel: false, canExplode: true,
    explodeTargets: [{ id: 'target', name: '目标玩家', seat: 2 }] }));
  await ui.click({ do: 'explode' });
  assert.match(ui.elements.get('#modal-root').innerHTML, /仅自爆，不带人/);
  await ui.click({ skillChoice: 'none' });
  await ui.click({ do: 'confirm-skill' });
  assert.deepEqual(ui.calls.at(-1).body, { type: 'explode', targetId: null });
});

test('a phase change dismisses a pending special skill and prevents accidental stale submission', async () => {
  const ui = await frontend();
  putInRoom(ui.app, gameView());
  await ui.click({ do: 'duel' });
  await ui.click({ skillTarget: 'target' });
  const before = ui.calls.length;
  ui.app.state.room.game.phase = 'vote';
  ui.app.state.room.game.canDuel = false;
  ui.app.render();
  assert.equal(ui.app.state.skill, null);
  assert.equal(ui.elements.get('#modal-root').innerHTML, '');
  await assert.rejects(ui.app.confirmSkill(), /阶段已变化/);
  assert.equal(ui.calls.length, before);
});

test('special wolves see the wolf channel, sheriff badges and revealed fool state render safely', async () => {
  const ui = await frontend();
  for (const role of ['wolfKing', 'whiteWolfKing']) {
    ui.app.state.problemTab = 'description';
    putInRoom(ui.app, gameView({myRole:role,privateInfo:{wolfTeammates:[]},sheriffId:'me',players: [
      { id: 'me', name: '测试玩家', seat: 1, alive: true, role },
      { id: 'target', name: '<script>坏名字</script>', seat: 2, alive: true, role: 'fool', foolRevealed: true },
    ] }));
    const html = ui.app.roomView();
    assert.doesNotMatch(html, /狼人队内频道/);
    assert.match(html, /badge sheriff/);
    assert.match(html, /已翻牌 · 无投票权/);
    assert.doesNotMatch(html, /<script>/);
    ui.app.state.room.game.phase = 'night';
    ui.app.state.room.game.canWolfChat = true;
    ui.app.state.problemTab = 'submit';
    ui.app.state.submitTab = 'file';
    const nightHtml = ui.app.roomView();
    assert.match(nightHtml, /狼人队内频道/);
    assert.doesNotMatch(nightHtml, /<script>/);
  }
  assert.match(ui.app.historyTable([{ code: '123456', winner: 'wolf', round: 1, endedAt: Date.now() }]), /狼人胜利/);
});

test('good special roles and both special wolves may be selected repeatedly',async()=>{
  const ui=await frontend();
  ui.app.createModal();
  const roles=ui.app.state.config.roles;
  for(const role of ['guard','seer','witch','hunter','fool','knight']){
    await ui.click({count:role,delta:'1'});await ui.click({count:role,delta:'1'});
    assert.ok(roles[role]>=2,role);
  }
  for(const role of ['wolfKing','whiteWolfKing']){
    await ui.click({count:role,delta:'1'});await ui.click({count:role,delta:'1'});
    assert.equal(roles[role],2,role);
  }
});

test('an editable guard choice is private, persists through polls, and needs confirmation to change',async()=>{
  const ui=await frontend();
  const game=gameView({phase:'night',phaseLabel:'守卫行动',myRole:'guard',actionable:true,submitted:true});
  game.action={type:'guard',deadline:game.deadline,targets:game.players,selected:{targetId:'target'}};
  putInRoom(ui.app,game);
  const background=ui.app.roomView();
  assert.equal((background.match(/data-deadline="/g)||[]).length,1);
  assert.match(background,/守卫行动/);assert.doesNotMatch(background,/已确认：守护/);
  await ui.click({do:'night-actions'});
  let html=ui.app.roomView();
  assert.equal((html.match(/data-deadline="/g)||[]).length,1);
  assert.match(html,/守卫行动/);assert.match(html,/已确认：守护 2 号 目标玩家/);
  const before=ui.calls.length;
  await ui.click({target:'me'});ui.app.render();
  assert.equal(ui.calls.length,before);
  html=ui.app.roomView();
  assert.match(html,/data-target="me" aria-pressed="true"/);assert.match(html,/已确认：守护 2 号/);
  await ui.click({action:'confirm'});
  assert.deepEqual(ui.calls.at(-1).body,{type:'guard',targetId:'me',round:1,turnDeadline:game.action.deadline});
});

test('Ctrl+Enter submits the permitted chat form once and leaves other editing and IME input alone', async () => {
  const ui=await frontend();
  const chatCalls=()=>ui.calls.filter(c=>c.path.startsWith('/api/chat'));
  async function press(channel,value,overrides={},disabled=false){
    let prevented=false,pending,submits=0;
    const button={disabled,dataset:{},isConnected:true};
    const form={dataset:{chat:channel},querySelector:key=>key==='[type="submit"]'?button:null,
      requestSubmit(submitter){
        assert.equal(submitter,button);submits++;
        pending=ui.callbacks.get('submit')({preventDefault(){},target:form});
      }};
    const target={id:'draft-'+channel,value,form};
    ui.callbacks.get('input')({target});
    ui.callbacks.get('keydown')({key:'Enter',ctrlKey:true,target,preventDefault(){prevented=true;},...overrides});
    await pending;
    return {prevented,submits};
  }
  putInRoom(ui.app,gameView({canSpeak:true,currentSpeakerId:'me'}));
  await ui.click({sidebarToggle:'discussion'});
  assert.match(ui.app.roomView(),/Ctrl\+Enter 发送/);
  assert.deepEqual(await press('public','  白天发言  '),{prevented:true,submits:1});
  assert.deepEqual(chatCalls().at(-1).body,{channel:'public',text:'白天发言'});
  putInRoom(ui.app,gameView({phase:'night',myRole:'wolf',privateInfo:{wolfTeammates:[]},canSpeak:false,canWolfChat:true}));
  assert.deepEqual(await press('wolf','夜间讨论'),{prevented:true,submits:1});
  assert.deepEqual(chatCalls().at(-1).body,{channel:'wolf',text:'夜间讨论'});
  assert.deepEqual(await press('public','还没轮到我'),{prevented:true,submits:0});
  assert.deepEqual(await press('wolf','空白',{ctrlKey:false}),{prevented:false,submits:0});
  assert.deepEqual(await press('wolf','拼音',{isComposing:true}),{prevented:false,submits:0});
  assert.deepEqual(await press('wolf','拼音',{keyCode:229}),{prevented:false,submits:0});
  assert.deepEqual(await press('wolf','尚未解除按键',{repeat:true}),{prevented:true,submits:0});
  assert.deepEqual(await press('wolf','   '),{prevented:true,submits:0});
  assert.deepEqual(await press('wolf','禁用',{},true),{prevented:true,submits:0});
  ui.app.state.busy=true;
  assert.deepEqual(await press('wolf','请求中'),{prevented:true,submits:0});
  ui.app.state.busy=false;
  assert.deepEqual(await press('wolf','代码',{target:{id:'code-editor',value:'code'}}),{prevented:false,submits:0});
  assert.equal(chatCalls().length,2);
});

function seatMarkup(html,seat){
  const card=html.match(new RegExp('<div class="seat [^"]*"><span class="seat-number">'+seat+'</span>[\\s\\S]*?<div class="seat-status">[\\s\\S]*?</div></div>'));
  assert.ok(card,'expected occupied seat '+seat);
  return card[0];
}
function tagBody(html){
  const body=html.match(/<div class="lg-side-content" id="sidebar-tags"[^>]*>([\s\S]*?)<button type="button" class="lg-disclosure"/);
  assert.ok(body);
  return body[1];
}

test('expanded waiting-room chips describe the chosen rules and only configured role counts',async()=>{
  const ui=await frontend();
  const config=engine.validateConfig({
    roles:{wolfKing:2,villager:4,witch:1,knight:1},victory:'all',sheriff:false,shuffleSeats:true,
    nightSeconds:60,otherNightSeconds:50,daySeconds:120,witchSelfSave:'none',
  });
  ui.app.state.room={code:'123456',name:'自选房',config,players:[],messages:[],game:null,visibility:'private'};
  ui.app.state.page='room';
  ui.app.render();
  assert.doesNotMatch(ui.app.roomView(), /2 狼王|其它行动 50 秒/);
  assert.match(ui.app.roomView(), /data-do="view-room-tags"/);
  await ui.click({do:'view-room-tags'});
  function labels(){
    return [...tagBody(ui.app.roomView()).matchAll(/<span\b[^>]*>([^<]+)<\/span>/g)].map(m=>m[1].trim());
  }
  const rules=['8 人','2 狼王','4 村民','1 女巫','1 骑士','屠城','关闭上警','随机座位','狼队行动 60 秒','其它行动 50 秒','每人发言 120 秒','女巫不能自救','私密房间'];
  assert.deepEqual(new Set(labels()),new Set(rules));
  assert.doesNotMatch(tagBody(ui.app.roomView()),/lg-identity-tag|狼人同伴：|data-do="(?:duel|explode)"/);
  ui.app.state.room.config={...engine.STANDARD_CONFIG};
  ui.app.state.room.visibility='public';
  for(const text of ['12 人','4 狼人','4 村民','1 预言家','1 女巫','1 猎人','1 守卫','屠边','开启上警','固定座位','狼队行动 75 秒','其它行动 30 秒','每人发言 90 秒','女巫仅第一晚被刀可以自救','公开房间']){
    assert.ok(labels().includes(text),text);
  }
  ui.app.state.room.config={...config,witchSelfSave:'always'};
  assert.ok(labels().includes('女巫可以自救'));
  await ui.click({sidebarToggle:'tags'});
  assert.doesNotMatch(tagBody(ui.app.roomView()),/lg-room-tags|lg-identity-tag|2 狼王/);
});

test('active chips use the game snapshot and only a living player can open their skill from the tags',async()=>{
  const ui=await frontend();
  const config=engine.validateConfig({roles:{wolf:1,villager:4,knight:1},victory:'all',sheriff:false,nightSeconds:60});
  const g=gameView({config});
  putInRoom(ui.app,g);
  ui.app.state.room.config=engine.STANDARD_CONFIG;
  await ui.click({sidebarToggle:'tags'});
  let body=tagBody(ui.app.roomView());
  assert.match(body,/>6 人</);
  assert.match(body,/>关闭上警</);
  assert.match(body,/>1 骑士</);
  assert.match(body,/class="lg-identity-tag good">你的身份：骑士</);
  assert.match(body,/data-do="duel"/);
  await ui.click({do:'duel'});
  await ui.click({skillTarget:'target'});
  await ui.click({do:'confirm-skill'});
  assert.deepEqual(ui.calls.at(-1).body,{type:'duel',targetId:'target'});
  putInRoom(ui.app,g);
  g.players[0].alive=false;
  ui.app.render();
  assert.equal(ui.app.state.sidebar.tags,false);
  await ui.click({sidebarToggle:'tags'});
  body=tagBody(ui.app.roomView());
  assert.match(body,/>1 骑士</);
  assert.doesNotMatch(body,/lg-identity-tag|data-do="duel"/);
});

test('private team badges distinguish every wolf teammate from the hidden personal role and public reveals',async()=>{
  const ui=await frontend();
  const game=gameView({myRole:'whiteWolfKing',canDuel:false,canExplode:true,players:[
    {id:'me',name:'甲',seat:1,alive:true,role:'whiteWolfKing'},
    {id:'wolf',name:'乙',seat:2,alive:true,role:'wolfKing'},
    {id:'fool',name:'丙',seat:3,alive:true,role:'fool',publicRole:'fool',foolRevealed:true},
    {id:'wolf2',name:'丁',seat:4,alive:false,role:'wolfKing'},
    {id:'white2',name:'戊',seat:5,alive:true,role:'whiteWolfKing'},
    {id:'regular',name:'己',seat:6,alive:false,role:'wolf'},
  ],privateInfo:{wolfTeammates:[{id:'wolf',name:'乙',seat:2}]}});
  putInRoom(ui.app,game);
  let html=ui.app.roomView();
  assert.doesNotMatch(seatMarkup(html,1),/seat-role|白狼王/);
  for(const [seat,role] of [[2,'狼王'],[4,'狼王'],[5,'白狼王'],[6,'狼人']]){
    assert.match(seatMarkup(html,seat),new RegExp('仅狼队可见：'+role));
    assert.doesNotMatch(seatMarkup(html,seat),/公开身份/);
  }
  assert.match(seatMarkup(html,3),/class="seat-role" aria-label="公开身份：愚者"><span class="badge god">愚者/);
  assert.doesNotMatch(tagBody(html),/lg-identity-tag|狼人同伴|data-do="explode"/);
  await ui.click({sidebarToggle:'tags'});
  assert.match(tagBody(ui.app.roomView()),/class="[^"]*\blg-identity-tag\b[^"]*"[^>]*>你的身份：白狼王</);
  assert.match(tagBody(ui.app.roomView()),/狼人同伴：2 号 乙/);
  assert.match(tagBody(ui.app.roomView()),/data-do="explode"/);
  game.players[1].publicRole='wolfKing';
  assert.match(seatMarkup(ui.app.roomView(),2),/公开身份：狼王/);
  assert.doesNotMatch(seatMarkup(ui.app.roomView(),2),/仅狼队可见/);
  game.players[0].publicRole='whiteWolfKing';
  html=ui.app.roomView();
  assert.match(seatMarkup(html,1),/公开身份：白狼王/);
  assert.match(tagBody(html),/class="[^"]*\blg-identity-tag\b[^"]*"[^>]*>你的身份：白狼王</);
  assert.match(tagBody(html),/狼人同伴：2 号 乙/);
  ui.app.state.room.isSpectator=true;
  ui.app.render();
  assert.equal(ui.app.state.sidebar.tags,false);
  await ui.click({sidebarToggle:'tags'});
  assert.match(tagBody(ui.app.roomView()),/lg-room-tags/);
  assert.doesNotMatch(tagBody(ui.app.roomView()),/狼人同伴|lg-identity-tag|2 号 乙|data-do="explode"/);
  assert.doesNotMatch(seatMarkup(ui.app.roomView(),4),/seat-role/);
  ui.app.state.room.isSpectator=false;
  game.myRole='seer';
  assert.doesNotMatch(seatMarkup(ui.app.roomView(),4),/seat-role/);
});

test('AFK shares the status area with speaking, sheriff and death; only settled deaths dim a card',async()=>{
  const ui=await frontend();
  const game=gameView({phase:'hunter',currentSpeakerId:'idle',sheriffId:'idle',players:[
    {id:'idle',name:'挂机者',seat:1,afk:true,alive:true},
    {id:'hunter',name:'等待开枪',seat:2,alive:true,publicRole:'hunter'},
    {id:'out',name:'已出局',seat:3,afk:true,alive:false,publicRole:'whiteWolfKing'},
  ]});
  putInRoom(ui.app,game);
  const html=ui.app.roomView(),idle=seatMarkup(html,1),pending=seatMarkup(html,2),out=seatMarkup(html,3);
  assert.match(idle,/<div class="seat-status">[\s\S]*挂机[\s\S]*正在发言[\s\S]*警长/);
  assert.doesNotMatch(idle,/class="seat [^"]*\bdead\b|出局<\/span>/);
  assert.doesNotMatch(pending,/class="seat [^"]*\bdead\b|出局<\/span>/);
  assert.match(pending,/公开身份：猎人/);
  assert.match(out,/class="seat [^"]*\bdead\b/);assert.match(out,/出局<\/span>.*挂机<\/span>/);
});

test('finished games and archived replays show public roles at their seats and public rules in the tags',async()=>{
  const ui=await frontend();
  const game=gameView({phase:'finished',winner:'good',config:engine.validateConfig({roles:{wolfKing:1,knight:1,villager:4}}),players:[
    {id:'me',name:'甲',seat:1,alive:true,role:'knight',publicRole:'knight'},
    {id:'other',name:'乙',seat:2,alive:false,role:'wolfKing'},
  ]});
  putInRoom(ui.app,game);
  for(const replay of [false,true]){
    if(replay){ui.app.state.replay=ui.app.state.room;ui.app.render();}
    if(!ui.app.state.sidebar.tags)await ui.click({sidebarToggle:'tags'});
    const html=ui.app.roomView();
    assert.match(seatMarkup(html,1),/公开身份：骑士/);
    assert.match(seatMarkup(html,2),/公开身份：狼王/);
    assert.match(tagBody(html),/>1 狼王</);
    assert.match(tagBody(html),/>1 骑士</);
    assert.doesNotMatch(tagBody(html),/lg-identity-tag|狼人同伴|2 号 乙|1 号 甲|data-do="(?:duel|explode)"/);
  }
});

test('every viewer sees the same night phase and deadline in both panels; only the actor gets target controls',async()=>{
  const ui=await frontend();
  const base=Date.now();
  for(const [index,[type,label]] of [['guard','守卫行动'],['wolf','狼人行动'],['seer','预言家行动'],['witch','女巫行动']].entries()){
    const deadline=base+(index+1)*30000;
    for(const view of ['actor','villager','observer']){
      const g=gameView({phase:'night',phaseLabel:label,nightStages:[{type,label,deadline}],
        deadline,myRole:view==='actor'?type:view==='observer'?null:'villager',privateInfo:{},currentSpeakerId:null,
        actionable:view==='actor',canDuel:false,action:view==='actor'?{type,deadline,targets:[{id:'target',name:'目标玩家',seat:2}],choices:['skip','poison']}:null});
      putInRoom(ui.app,g);ui.app.state.room.isSpectator=view==='observer';
      for(const tab of ['description','submit']){
        ui.app.state.problemTab=tab;ui.app.state.submitTab='file';const html=ui.app.roomView();
        assert.match(html,new RegExp(label));
        assert.equal((html.match(/data-deadline="/g)||[]).length,1);
        assert.match(html,new RegExp('data-deadline="'+deadline+'"'));
        if(tab==='submit'&&view==='actor')assert.match(html,/data-target="target"/);
        else assert.doesNotMatch(html,/data-target="target"|已确认：/);
      }
    }
  }
});

test('a restored concurrent night shows a separate public countdown for each open role',async()=>{
  const ui=await frontend(),deadline=Date.now()+30000;
  const nightStages=[{type:'guard',label:'守卫行动',deadline},{type:'wolf',label:'狼人行动',deadline:deadline+45000}];
  const g=gameView({phase:'night',phaseLabel:'守卫行动、狼人行动',deadline,nightStages,myRole:null,actionable:false,action:null,currentSpeakerId:null});
  putInRoom(ui.app,g);ui.app.state.room.isSpectator=true;
  for(const tab of ['description','submit']){
    ui.app.state.problemTab=tab;ui.app.state.submitTab='file';
    const html=ui.app.roomView();
    assert.equal((html.match(/data-deadline="/g)||[]).length,2);
    for(const stage of nightStages)assert.ok(html.includes(stage.label+' <strong class="timer" data-deadline="'+stage.deadline+'"'));
    assert.doesNotMatch(html,/data-target=|已确认：/);
  }
});

test('real grouped night stages share one complete title and timer while each viewer sees only their own skill',async()=>{
  const ui=await frontend();
  const roles={wolf:2,villager:4,dreamer:1,guard:1,wolfBeauty:1,seer:1,witch:1,demonHunter:1,gravekeeper:1};
  const raw=engine.createGame(Array.from({length:Object.values(roles).reduce((sum,count)=>sum+count,0)},(_,i)=>({id:'p'+i,name:'玩家'+(i+1),seat:i+1})),
    {roles,victory:'all',sheriff:false},{now:Date.now(),random:()=>0.999999});
  const inspect=(types,names)=>{
    const label=names.map(name=>name+'行动').join('·');
    const viewers=[...types.map(type=>raw.players.find(p=>p.role===type)),raw.players.find(p=>p.role==='wolf'),raw.players.find(p=>p.role==='villager'),null];
    for(const actor of viewers){
      const view=engine.viewGame(raw,actor?.id??null);
      assert.deepEqual(view.nightStages.map(stage=>stage.type),types);
      assert.equal(view.phaseLabel,label);
      assert.ok(view.nightStages.every(stage=>stage.deadline===view.deadline));
      ui.app.state.player=actor?{id:actor.id,name:actor.name}:{id:'observer',name:'观战者'};
      putInRoom(ui.app,view);ui.app.state.room.isSpectator=!actor;
      for(const tab of ['description','submit']){
        ui.app.state.problemTab=tab;ui.app.state.submitTab='file';
        const html=ui.app.roomView();
        assert.ok(html.includes(label));
        assert.equal((html.match(/data-deadline="/g)||[]).length,1);
        assert.ok(html.includes(label+' <strong class="timer" data-deadline="'+view.deadline+'"'));
        if(tab==='submit'&&view.action){
          assert.equal(view.action.type,actor.role);
          assert.match(html,new RegExp('<strong>'+engine.ROLE_INFO[actor.role].name+'行动 · 选择目标</strong>'));
          assert.match(html,/data-target=/);
          for(const other of types.filter(type=>type!==actor.role))assert.ok(!html.includes('<strong>'+engine.ROLE_INFO[other].name+'行动 · 选择目标</strong>'));
        }else assert.doesNotMatch(html,/data-target=|已确认：/);
      }
    }
  };
  inspect(['dreamer','guard'],['摄梦人','守卫']);
  engine.advance(raw,raw.deadline);
  assert.deepEqual(engine.viewGame(raw,null).nightStages.map(stage=>stage.type),['wolf']);
  assert.equal(engine.viewGame(raw,null).phaseLabel,'狼人行动');
  engine.advance(raw,raw.deadline);
  inspect(['wolfBeauty','seer','witch'],['狼美人','预言家','女巫']);
  for(let steps=0;!(raw.round===2&&engine.viewGame(raw,null).nightStages.some(stage=>stage.type==='demonHunter'));steps++){
    assert.ok(steps<50,'second-night post-wolf group must be reached');
    assert.notEqual(raw.phase,'finished');
    finishQuietStage(raw);
  }
  inspect(['wolfBeauty','seer','witch','demonHunter','gravekeeper'],['狼美人','预言家','女巫','猎魔人','守墓人']);
});

test('real shared windows keep confirmations private and reject a UI payload after its own window or night expires',async()=>{
  const ui=await frontend();
  const raw=engine.createGame(Array.from({length:8},(_,i)=>({id:'p'+i,name:'玩家'+(i+1),seat:i+1})),
    {roles:{wolf:2,villager:2,dreamer:1,guard:1,seer:1,witch:1},victory:'all',sheriff:false},{now:Date.now(),random:()=>0.999999});
  const dreamer=raw.players.find(p=>p.role==='dreamer'),guard=raw.players.find(p=>p.role==='guard');
  const target=raw.players.find(p=>p.role==='villager'),seer=raw.players.find(p=>p.role==='seer'),witch=raw.players.find(p=>p.role==='witch');
  const show=actor=>{
    ui.app.state.player={id:actor.id,name:actor.name};
    putInRoom(ui.app,engine.viewGame(raw,actor.id));
    ui.app.state.problemTab='submit';ui.app.state.submitTab='file';
  };
  const confirm=async(actor,targetId)=>{
    show(actor);await ui.click({target:targetId});await ui.click({action:'confirm'});
    const payload=ui.calls.at(-1).body;
    assert.deepEqual(payload,{type:actor.role,targetId,round:raw.round,turnDeadline:raw.deadline});
    engine.act(raw,actor.id,payload,raw.deadline-1);
    return payload;
  };
  const deadline=raw.deadline;
  const dreamPayload=await confirm(dreamer,target.id);
  show(dreamer);assert.match(ui.app.roomView(),/已确认：摄梦/);
  show(guard);
  assert.equal(ui.app.state.target,null);
  assert.equal(ui.app.state.room.game.submitted,false);
  assert.doesNotMatch(ui.app.roomView(),/已确认：摄梦/);
  const guardPayload=await confirm(guard,guard.id);
  assert.equal(raw.deadline,deadline,'confirming all skills must retain the shared timer');
  show(dreamer);assert.equal(ui.app.state.target,target.id);
  assert.doesNotMatch(ui.app.roomView(),/已确认：守护/);
  engine.advance(raw,deadline);
  assert.throws(()=>engine.act(raw,dreamer.id,dreamPayload,raw.deadline-1),/当前不是该行动阶段/);
  assert.throws(()=>engine.act(raw,guard.id,guardPayload,raw.deadline-1),/当前不是该行动阶段/);
  engine.advance(raw,raw.deadline);
  assert.equal(engine.viewGame(raw,seer.id).phaseLabel,'预言家行动·女巫行动');
  await confirm(seer,raw.players.find(p=>p.role==='wolf').id);
  show(seer);assert.match(ui.app.roomView(),/已确认：查验/);
  show(witch);
  assert.equal(ui.app.state.room.game.action.type,'witch');
  assert.equal(ui.app.state.room.game.submitted,false);
  assert.equal(ui.app.state.target,null);
  assert.doesNotMatch(ui.app.roomView(),/已确认：查验/);
  assert.equal(ui.app.state.room.game.privateInfo.results,undefined);
  for(let steps=0;raw.round!==2;steps++){
    assert.ok(steps<40,'the next night must be reached');
    assert.notEqual(raw.phase,'finished');
    finishQuietStage(raw);
  }
  show(dreamer);
  assert.equal(ui.app.state.room.game.action.type,'dreamer');
  assert.equal(ui.app.state.target,null);
  const calls=ui.calls.length;
  await ui.click({action:'confirm'});
  assert.equal(ui.calls.length,calls,'an expired draft must not be silently reused');
  assert.throws(()=>engine.act(raw,dreamer.id,dreamPayload,raw.deadline-1),/本夜已结束/);
  assert.throws(()=>engine.act(raw,dreamer.id,{...dreamPayload,round:raw.round},raw.deadline-1),/行动时间已变更/);
});

test('night rules explain the shared groups and retain the separate wolf self-explosion rule',async()=>{
  const ui=await frontend();
  await ui.click({page:'rules'});
  const html=ui.elements.get('#app').innerHTML;
  const night=html.match(/<li><strong>天黑：<\/strong>([\s\S]*?)<\/li>/)?.[1];
  const wolf=html.match(/<li><strong>狼人：<\/strong>([\s\S]*?)<\/li>/)?.[1];
  const hunter=html.match(/<li><strong>猎人：<\/strong>([\s\S]*?)<\/li>/)?.[1];
  assert.match(night,/摄梦人·守卫·机械狼守护 → 狼人 → 狼美人·预言家·女巫·猎魔人·守墓人·石像鬼·魔镜少女·乌鸦·纯白之女·狼巫·机械狼技能 → 幸运儿/);
  assert.match(night,/同一时段共用倒计时/);
  assert.match(night,/狼人独占时段/);
  assert.match(night,/猎魔人、守墓人及机械狼的复制技能从第二夜开始/);
  assert.match(wolf,/狼人自爆：/);
  assert.match(wolf,/血月使徒和狼巫可在/);
  assert.match(wolf,/狼美人、隐狼、石像鬼、恶灵骑士和机械狼不能自爆/);
  assert.match(hunter,/被袭击或放逐后可开枪带走一人/);
  assert.doesNotMatch(hunter,/自爆/);
});

test('wolves review each resolved night and the team feed by day; drafts and actions resume at night',async()=>{
  const ui=await frontend();
  const game=gameView({myRole:'wolfKing',phase:'night',phaseLabel:'狼人行动',actionable:true,canWolfChat:true,
    action:{type:'wolf',deadline:Date.now()+60000,targets:[{id:'target',name:'目标玩家',seat:2}]},
    privateInfo:{wolfTeammates:[],wolfHistory:[]}});
  putInRoom(ui.app,game);
  await ui.click({do:'night-actions'});
  assert.doesNotMatch(ui.app.roomView(),/狼队行动记录/);
  ui.callbacks.get('input')({target:{id:'draft-wolf',value:'准备夜里再发的草稿'}});
  ui.app.state.room.messages=[{id:'private',playerId:'me',name:'测试玩家',seat:1,text:'队内原话 <b>讨论</b>',channel:'wolf'}];
  game.phase='discussion';game.phaseLabel='轮流发言';game.action=null;game.actionable=false;game.canWolfChat=false;
  game.privateInfo.wolfHistory=[
    {round:1,targetId:'target',ballots:[{playerId:'me',targetId:'target'}]},
    {round:2,targetId:null,ballots:[{playerId:'me',targetId:null}]},
    {round:3,targetId:'target',ballots:null},
  ];
  let html=ui.app.roomView();
  assert.match(html,/白天只读/);assert.match(html,/队内原话 &lt;b&gt;讨论&lt;\/b&gt;/);
  assert.match(html,/第 1 夜[\s\S]*最终刀口：2 号 目标玩家[\s\S]*1 号 测试玩家 → 2 号 目标玩家/);
  assert.match(html,/第 2 夜[\s\S]*最终刀口：空刀[\s\S]*1 号 测试玩家 → 空刀/);
  assert.match(html,/第 3 夜[\s\S]*本夜未保存逐人记录/);
  assert.doesNotMatch(html,/id="draft-wolf"|data-chat="wolf"|data-action="confirm"|data-target=|准备夜里再发的草稿/);
  const sent=ui.calls.length;
  await ui.callbacks.get('submit')({preventDefault(){},target:{id:'',dataset:{chat:'wolf'},querySelector:()=>null}});
  assert.equal(ui.calls.length,sent);
  await ui.click({submitTab:'code'});assert.doesNotMatch(ui.app.roomView(),/狼队行动记录|队内原话/);
  await ui.click({submitTab:'file'});
  for(const [myRole,isSpectator,info,alive] of [['seer',false,game.privateInfo,true],['wolfKing',true,game.privateInfo,true],['wolfKing',false,{},true],['wolfKing',false,game.privateInfo,false]]){
    const hidden=gameView({...game,myRole,privateInfo:info,players:game.players.map(p=>({...p,alive:p.id==='me'?alive:p.alive}))});
    putInRoom(ui.app,hidden);ui.app.state.room.isSpectator=isSpectator;
    ui.app.state.room.messages=[{id:'private',text:'队内原话',channel:'wolf'}];
    assert.doesNotMatch(ui.app.roomView(),/狼队行动记录|狼人队内频道|队内原话/);
  }
  game.phase='night';game.phaseLabel='狼人行动';game.actionable=true;game.canWolfChat=true;
  game.action={type:'wolf',deadline:Date.now()+60000,targets:[{id:'target',name:'目标玩家',seat:2}]};
  putInRoom(ui.app,game);
  html=ui.app.roomView();
  assert.match(html,/第 1 夜[\s\S]*最终刀口：2 号 目标玩家/);
  assert.match(html,/id="draft-wolf"[\s\S]*?准备夜里再发的草稿<\/textarea>/);
  assert.match(html,/data-action="confirm"/);
});

test('all nine added roles have repeatable counters, descriptions and standard reset values', async () => {
  const ui=await frontend();
  const added={dreamer:'摄梦人',magician:'魔术师',demonHunter:'猎魔人',gravekeeper:'守墓人',miracleMerchant:'奇迹商人',nightmare:'噩梦之影',wolfBeauty:'狼美人',bloodMoonApostle:'血月使徒',hiddenWolf:'隐狼'};
  ui.app.createModal();
  const html=ui.elements.get('#modal-root').innerHTML;
  for(const [role,name] of Object.entries(added)){
    assert.match(html,new RegExp('aria-label="增加'+name+'"'));
    assert.ok(html.includes(engine.ROLE_INFO[role].description));
    await ui.click({count:role,delta:'1'});await ui.click({count:role,delta:'1'});
    assert.equal(ui.app.state.config.roles[role],2);
  }
  ui.field('#other-night-seconds',{});ui.field('#witch-self-save',{});ui.field('#shuffle-seats',{});
  await ui.click({do:'reset-config'});
  for(const role of Object.keys(added))assert.equal(ui.app.state.config.roles[role],0);
  assert.equal(Object.values(ui.app.state.config.roles).reduce((a,b)=>a+b,0),12);
  await ui.click({page:'rules'});
  for(const name of Object.values(added))assert.ok(ui.elements.get('#app').innerHTML.includes(name));
});

test('all thirty-three roles are configurable and thief candidates stay separate from the six occupied seats',async()=>{
  const ui=await frontend();
  const added=['gargoyle','evilKnight','bear','whiteCat','pufferfish','mirrorGirl','crow','pureWhiteGirl','wolfShaman','mechanicalWolf','cupid','lonelyGirl','thief','cursedFox'];
  ui.app.createModal();
  let html=ui.elements.get('#modal-root').innerHTML;
  assert.equal((html.match(/aria-label="增加/g)||[]).length,33);
  assert.match(html,/<fieldset id="thief-choices"[^>]* hidden>/);
  for(const role of added){
    assert.ok(html.includes(engine.ROLE_INFO[role].description));
    await ui.click({count:role,delta:'1'});await ui.click({count:role,delta:'1'});
    assert.equal(ui.app.state.config.roles[role],['cupid','cursedFox'].includes(role)?1:2);
  }
  ui.field('#other-night-seconds',{});ui.field('#witch-self-save',{});ui.field('#shuffle-seats',{});
  await ui.click({do:'reset-config'});
  for(const role of added)assert.equal(ui.app.state.config.roles[role],0);
  ui.field('#thief-choices',{hidden:true});ui.field('#thief-choice-0',{value:'villager'});ui.field('#thief-choice-1',{value:'seer'});ui.field('#total-count',{});
  for(const [role,count] of [['wolf',2],['villager',2],['witch',1],['hunter',1],['guard',1]])for(let i=0;i<count;i++)await ui.click({count:role,delta:'-1'});
  await ui.click({count:'thief',delta:'1'});
  assert.equal(ui.elements.get('#thief-choices').hidden,false);
  assert.equal(ui.elements.get('#total-count').textContent,6);
  for(const [index,value] of [[0,'cursedFox'],[1,'guard']]){
    ui.elements.get('#thief-choice-'+index).value=value;
    await ui.callbacks.get('change')({target:{id:'thief-choice-'+index,value}});
  }
  assert.deepEqual(Array.from(ui.app.state.config.thiefChoices),['cursedFox','guard']);
  const choices=html.match(/<fieldset id="thief-choices"[\s\S]*?<\/fieldset>/)?.[0];
  assert.doesNotMatch(choices,/<option value="thief"/);
  assert.match(choices,/不占房间座位/);
  for(const [key,value] of Object.entries({'#room-name':'候选牌测试','#visibility':'private','#victory':'side','#night-seconds':'75','#other-night-seconds':'30','#witch-self-save':'first','#day-seconds':'90'}))ui.field(key,{value});
  ui.field('#shuffle-seats',{checked:false});ui.field('#sheriff-enabled',{checked:false});
  await ui.submit('create-form');
  const posted=ui.calls.find(c=>c.path==='/api/rooms'&&c.body)?.body;
  assert.ok(posted);
  assert.deepEqual(posted.config.thiefChoices,['cursedFox','guard']);
  assert.equal(Object.values(posted.config.roles).reduce((sum,count)=>sum+count,0),6);
});

test('third-party results use the exact label and winners in live finish, history and replay',async()=>{
  const ui=await frontend();
  const game=gameView({phase:'finished',winner:'third',winnerLabel:'咒狐胜利 <img src=x>',winnerIds:['fox'],myRole:'villager',myTeam:'third',canDuel:false,
    players:[{id:'me',seat:1,name:'甲',alive:true,role:'villager',originalRole:'thief',team:'third'},
      {id:'fox',seat:2,name:'狐 <script>',alive:true,role:'cursedFox',team:'third'},
      {id:'machine',seat:3,name:'机械玩家',alive:false,role:'mechanicalWolf',learnedRole:'seer',team:'wolf'}]});
  putInRoom(ui.app,game);
  for(const replay of [false,true]){
    ui.app.state.replay=replay?ui.app.state.room:null;
    const html=ui.app.roomView();
    assert.match(html,/status-title result-third/);
    assert.match(html,/咒狐胜利 &lt;img src=x&gt;/);
    assert.match(html,/获胜玩家：2 号 狐 &lt;script&gt;。/);
    assert.match(seatMarkup(html,1),/badge villager">村民/);
    assert.match(seatMarkup(html,1),/team-third/);
    assert.match(seatMarkup(html,1),/原身份：盗贼/);
    assert.doesNotMatch(seatMarkup(html,1),/>胜者</);
    assert.match(seatMarkup(html,2),/badge third">胜者/);
    assert.match(seatMarkup(html,3),/badge wolf">机械狼/);
    assert.match(seatMarkup(html,3),/已学身份：预言家/);
    assert.doesNotMatch(html,/<script>|<img src=x>/);
  }
  assert.match(ui.app.historyTable([{code:'123456',winner:'third',winnerLabel:'情侣胜利',round:2}]),/badge third">情侣胜利/);
  assert.match(ui.app.historyTable([{code:'123456',winner:'future-faction',round:2}]),/结果待确认/);
  assert.doesNotMatch(ui.app.historyTable([{code:'123456',winner:'future-faction',round:2}]),/平局/);
});

test('visible special identities stay purple without disclosing secret allegiances or partner identities',async()=>{
  const ui=await frontend();
  const game=gameView({myRole:'cupid',myTeam:null,canDuel:false,players:[
    {id:'me',seat:1,name:'连线者',alive:true,role:'cupid',team:'third'},
    {id:'partner',seat:2,name:'对象',alive:true,role:'cursedFox',team:'third'}],
    privateInfo:{relationships:[{kind:'cupid',players:[{id:'me',seat:1,name:'连线者'},{id:'partner',seat:2,name:'对象 <img src=x>',role:'cursedFox',team:'third'}],objectiveKnown:false}]}});
  putInRoom(ui.app,game);
  assert.doesNotMatch(ui.app.roomView(),/lg-relationship-card|team-third|lg-identity-tag third/);
  await ui.click({sidebarToggle:'tags'});
  let html=ui.app.roomView();
  assert.match(html,/lg-identity-tag third">你的身份：丘比特/);
  assert.match(seatMarkup(html,1),/team-third/);
  assert.match(html,/你连接的恋人/);
  assert.match(html,/对象 &lt;img src=x&gt;/);
  assert.doesNotMatch(html,/第三方阵营|<img src=x>/);
  assert.doesNotMatch(seatMarkup(html,2),/咒狐|公开身份|team-third/);
  game.myRole='cursedFox';game.players[0].role='cursedFox';game.myTeam='third';ui.app.render();
  assert.equal(ui.app.state.sidebar.tags,false,'a new private allegiance must close the private tags');
  await ui.click({sidebarToggle:'tags'});
  html=ui.app.roomView();
  assert.match(seatMarkup(html,1),/team-third/);
  assert.doesNotMatch(seatMarkup(html,2),/team-third/);
  game.players[1].publicTeam='third';ui.app.state.sidebar.tags=false;
  assert.match(seatMarkup(ui.app.roomView(),2),/team-third/);
  assert.doesNotMatch(ui.app.roomView(),/lg-relationship-card/);
  for(const mode of ['spectator','dead','replay']){
    ui.app.state.room.isSpectator=mode==='spectator';game.players[0].alive=mode!=='dead';ui.app.state.replay=mode==='replay'?ui.app.state.room:null;ui.app.state.sidebar.tags=true;
    assert.doesNotMatch(ui.app.roomView(),/lg-relationship-card|你的身份：(丘比特|咒狐)/);
  }
});

test('required dream and fear actions cannot be skipped, but no legal target permits a pass', async () => {
  const ui=await frontend();
  for(const type of ['dreamer','nightmare']){
    const game=gameView({phase:'night',myRole:type,actionable:true,canDuel:false,canExplode:false,currentSpeakerId:null,
      action:{type,deadline:Date.now()+30000,required:true,canSkip:false,targets:[{id:'target',seat:2,name:'目标玩家'}]}});
    putInRoom(ui.app,game);
    await ui.click({do:'night-actions'});
    assert.match(ui.app.roomView(),/本技能必须选择目标/);
    assert.doesNotMatch(ui.app.roomView(),/data-action="skip"/);
    const before=ui.calls.length;
    await ui.click({action:'skip'});
    assert.equal(ui.calls.length,before);
    await ui.click({target:'target'});await ui.click({action:'confirm'});
    assert.deepEqual(ui.calls.at(-1).body,{type,targetId:'target',round:1,turnDeadline:game.action.deadline});
    game.action.targets=[];game.action.canSkip=true;
    ui.app.render();
    assert.match(ui.app.roomView(),/data-action="skip"/);
    await ui.click({action:'skip'});
    assert.deepEqual(ui.calls.at(-1).body,{type,targetId:null,round:1,turnDeadline:game.action.deadline});
  }
});

test('hidden wolf knowledge does not grant the wolf channel, history or live knife votes', async () => {
  const ui=await frontend();
  const game=gameView({phase:'night',phaseLabel:'狼人行动',myRole:'hiddenWolf',canDuel:false,canExplode:false,canWolfChat:false,canReadWolfChat:false,canReadWolfHistory:false,
    players:[{id:'me',seat:1,name:'隐狼玩家',role:'hiddenWolf',alive:true},{id:'target',seat:2,name:'已知同伴',role:'wolf',alive:true}],
    privateInfo:{roleState:{inheritedKnife:false},wolfTeammates:[{id:'target',seat:2,name:'已知同伴',role:'wolf'}],wolfHistory:[{round:1,targetId:'me',ballots:[]}],wolfVotes:[{playerId:'target',targetId:'me'}]}});
  putInRoom(ui.app,game);
  ui.app.state.room.messages=[{channel:'wolf',name:'已知同伴',text:'不可泄露的队内原话'}];
  await ui.click({sidebarToggle:'tags'});
  assert.match(tagBody(ui.app.roomView()),/你的身份：隐狼/);
  assert.match(tagBody(ui.app.roomView()),/狼人同伴：2 号 已知同伴/);
  assert.match(seatMarkup(ui.app.roomView(),2),/仅狼队可见：狼人/);
  await ui.click({do:'night-actions'});
  assert.doesNotMatch(ui.app.roomView(),/狼人队内频道|狼队行动记录|最终刀口|队内选择|不可泄露的队内原话|id="draft-wolf"/);
  ui.callbacks.get('input')({target:{id:'draft-wolf',value:'不能发送'}});
  const before=ui.calls.length;
  await ui.callbacks.get('submit')({preventDefault(){},target:{id:'',dataset:{chat:'wolf'},querySelector:()=>null}});
  assert.equal(ui.calls.length,before);
  game.privateInfo.roleState.inheritedKnife=true;
  game.canReadWolfChat=true;game.canReadWolfHistory=true;game.canWolfChat=true;
  ui.app.render();
  assert.match(ui.app.roomView(),/已接刀/);
  assert.match(ui.app.roomView(),/狼人队内频道/);
  assert.match(ui.app.roomView(),/狼队行动记录/);
  game.myRole='wolf';game.players[0].role='wolf';delete game.players[1].role;
  game.privateInfo.wolfTeammates=[];
  ui.app.state.problemTab='description';
  assert.doesNotMatch(seatMarkup(ui.app.roomView(),2),/seat-role/);
});

test('blood moon explosion has its own confirmation and is revoked when permission changes', async () => {
  const ui=await frontend();
  const game=gameView({myRole:'bloodMoonApostle',canDuel:false,canExplode:true});
  putInRoom(ui.app,game);
  await ui.click({sidebarToggle:'tags'});
  assert.match(tagBody(ui.app.roomView()),/血月使徒自爆/);
  const before=ui.calls.length;
  await ui.click({do:'explode'});
  assert.equal(ui.calls.length,before);
  assert.match(ui.elements.get('#modal-root').innerHTML,/确认血月使徒自爆/);
  assert.match(ui.elements.get('#modal-root').innerHTML,/好人阵营下一夜的技能被封印/);
  assert.doesNotMatch(ui.elements.get('#modal-root').innerHTML,/data-skill-target|仅自爆，不带人/);
  game.canExplode=false;
  await ui.click({do:'confirm-skill'});
  assert.equal(ui.calls.length,before);
  game.canExplode=true;
  await ui.click({do:'confirm-skill'});
  assert.deepEqual(ui.calls.at(-1).body,{type:'explode',targetId:null});
  assert.equal(ui.app.state.skill,null);
});

test('grave results and gift details are private, escaped and never identify the merchant', async () => {
  const ui=await frontend();
  const game=gameView({phase:'night',myRole:'gravekeeper',canDuel:false,canExplode:false,currentSpeakerId:null,
    privateInfo:{graveResults:[{round:1,seat:2,name:'<script>名字</script>',team:'wolf'}],gift:{kind:'seer',used:false,receivedRound:1,merchantId:'do-not-render-merchant'},skillMessages:[{round:1,text:'仅本人可见 <img src=x>'}]}});
  putInRoom(ui.app,game);
  assert.doesNotMatch(ui.app.roomView(),/守墓结果|幸运儿技能 · 查验|仅本人可见/);
  await ui.click({do:'night-actions'});
  assert.match(ui.app.roomView(),/守墓结果：第 1 天 · 2 号 &lt;script&gt;名字&lt;\/script&gt; · 狼人/);
  assert.match(ui.app.roomView(),/幸运儿技能 · 查验/);
  assert.match(ui.app.roomView(),/仅本人可见 &lt;img src=x&gt;/);
  assert.doesNotMatch(ui.app.roomView(),/<script>|<img src=x>|do-not-render-merchant/);
  for(const hidden of ['spectator','dead','replay']){
    ui.app.state.room.isSpectator=hidden==='spectator';
    game.players[0].alive=hidden!=='dead';
    ui.app.state.replay=hidden==='replay'?ui.app.state.room:null;
    ui.app.render();
    assert.doesNotMatch(ui.app.roomView(),/守墓结果|幸运儿技能 · 查验|仅本人可见|do-not-render-merchant/);
  }
});

test('demo bots choose legal compound actions and preserve the current private turn deadline', async () => {
  const ui=await frontend();
  const targets=[{id:'a',seat:2,name:'甲'},{id:'b',seat:3,name:'乙'},{id:'c',seat:4,name:'丙'}];
  const base={phase:'night',round:2,deadline:5000};
  const magic=ui.app.demoAction({...base,action:{type:'magician',deadline:7000,targets}});
  assert.equal(magic.type,'magician');assert.notEqual(magic.targetId,magic.secondTargetId);
  assert.ok(targets.some(p=>p.id===magic.targetId));assert.ok(targets.some(p=>p.id===magic.secondTargetId));
  assert.equal(magic.turnDeadline,7000);assert.equal(magic.round,2);
  const merchant=ui.app.demoAction({...base,action:{type:'miracleMerchant',deadline:6000,targets,choices:['guard']}});
  assert.equal(merchant.choice,'guard');assert.ok(targets.some(p=>p.id===merchant.targetId));
  for(const type of ['dreamer','nightmare','demonHunter','wolfBeauty','luckySkill']){
    const action=ui.app.demoAction({...base,action:{type,skill:'poison',targets,required:true}});
    assert.ok(targets.some(p=>p.id===action.targetId));assert.equal(action.type,type);
  }
  const skipped=ui.app.demoAction({...base,action:{type:'magician',targets:targets.slice(0,1)}});
  assert.equal(skipped.targetId,null);assert.equal(skipped.secondTargetId,null);
  const exhausted=ui.app.demoAction({...base,action:{type:'miracleMerchant',targets:[],choices:['seer','poison','guard']}});
  assert.equal(exhausted.targetId,null);assert.equal(exhausted.choice,'skip');
});

test('real engine views accept magician and merchant UI payloads, then preserve native and gifted turns', async () => {
  const ui=await frontend();
  const now=Date.now();
  const raw=engine.createGame(Array.from({length:8},(_,i)=>({id:'p'+i,name:'玩家'+(i+1),seat:i+1})),
    {roles:{wolf:2,villager:3,magician:1,miracleMerchant:1,seer:1},victory:'all',sheriff:false},
    {now,random:()=>0.999999});
  const magician=raw.players.find(p=>p.role==='magician');
  const merchant=raw.players.find(p=>p.role==='miracleMerchant');
  const seer=raw.players.find(p=>p.role==='seer');
  function show(actor,type){
    for(let i=0;i<20;i++){
      const view=engine.viewGame(raw,actor.id);
      if(view.action?.type===type){
        ui.app.state.player={id:actor.id,name:actor.name};
        putInRoom(ui.app,view);
        return view;
      }
      assert.equal(raw.phase,'night','expected an action before the night ends');
      engine.advance(raw,raw.deadline);
    }
    assert.fail('missing night action '+type);
  }
  function accept(actor){
    const payload=ui.calls.at(-1).body;
    assert.equal(ui.calls.at(-1).path,'/api/action?code=123456');
    assert.doesNotThrow(()=>engine.act(raw,actor.id,payload,raw.deadline-1));
    putInRoom(ui.app,engine.viewGame(raw,actor.id));
    return payload;
  }
  show(magician,'magician');
  await ui.click({do:'night-actions'});
  const pair=raw.players.filter(p=>p.role==='villager').slice(0,2);
  for(const p of pair)await ui.click({target:p.id});
  await ui.click({action:'confirm'});
  const swapped=accept(magician);
  assert.deepEqual([swapped.targetId,swapped.secondTargetId],pair.map(p=>p.id));
  assert.match(ui.app.roomView(),/已确认：交换/);
  engine.advance(raw,raw.deadline);
  show(merchant,'miracleMerchant');
  await ui.click({target:seer.id});await ui.click({actionChoice:'guard'});await ui.click({action:'confirm'});
  assert.equal(accept(merchant).choice,'guard');
  engine.advance(raw,raw.deadline);
  show(seer,'seer');
  assert.equal(ui.app.state.room.game.myRole,'seer');
  assert.match(ui.app.roomView(),/幸运儿技能 · 守护/);
  assert.equal(ui.app.state.target,null);
  await ui.click({target:merchant.id});await ui.click({action:'confirm'});
  assert.equal(accept(seer).type,'seer');
  engine.advance(raw,raw.deadline);
  show(seer,'luckySkill');
  assert.equal(ui.app.state.room.game.action.skill,'guard');
  assert.equal(ui.app.state.target,null);
  await ui.click({target:seer.id});await ui.click({action:'confirm'});
  assert.equal(accept(seer).type,'luckySkill');
  engine.advance(raw,raw.deadline);
  assert.equal(seer.role,'seer');
  assert.equal(seer.gift.used,true);
  assert.equal(engine.viewGame(raw,seer.id).privateInfo.results.length,1);
});

function advancedUiGame(roles,config={}){
  const count=Object.values(roles).reduce((sum,n)=>sum+n,0);
  return engine.createGame(Array.from({length:count},(_,i)=>({id:'advanced-'+i,name:'玩家'+(i+1),seat:i+1})),
    {roles,victory:'all',sheriff:false,...config},{now:Date.now(),random:()=>0.999999});
}
function seekRealAction(game,actor,type,round=game.round){
  for(let i=0;i<180;i++){
    const view=engine.viewGame(game,actor.id);
    if(game.round===round&&view.action?.type===type)return view;
    assert.notEqual(game.phase,'finished','game ended before '+type);
    assert.ok(game.round<=round,'passed requested round for '+type);
    finishQuietStage(game);
  }
  assert.fail('missing real action '+type);
}
function showReal(ui,game,actor){
  const view=engine.viewGame(game,actor.id);
  ui.app.state.player={id:actor.id,name:actor.name};
  putInRoom(ui.app,view);
  return view;
}
function acceptReal(ui,game,actor){
  assert.equal(ui.calls.at(-1).path,'/api/action?code=123456');
  const payload=ui.calls.at(-1).body;
  assert.doesNotThrow(()=>engine.act(game,actor.id,payload,game.deadline-1));
  showReal(ui,game,actor);
  return payload;
}

test('real first-night UI carries thief identity selection, private love and admiration, and a mechanical disguise',async()=>{
  const ui=await frontend();
  const game=advancedUiGame({wolf:1,mechanicalWolf:1,villager:2,cupid:1,lonelyGirl:1,thief:1,cursedFox:1,witch:1},{thiefChoices:['seer','guard']});
  const byRole=role=>game.players.find(p=>p.role===role);
  const thief=byRole('thief'),cupid=byRole('cupid'),girl=byRole('lonelyGirl'),fox=byRole('cursedFox'),machine=byRole('mechanicalWolf'),wolf=byRole('wolf'),villager=byRole('villager');
  showReal(ui,game,thief);await ui.click({do:'night-actions'});
  const card=ui.app.state.room.game.action.cards.find(c=>c.role==='seer');
  await ui.click({cardId:card.id});await ui.click({action:'confirm'});acceptReal(ui,game,thief);
  assert.match(ui.app.roomView(),/已确认：选择身份牌：预言家/);
  engine.advance(game,game.deadline);
  assert.equal(thief.role,'seer');
  assert.equal(thief.originalRole,'thief');

  seekRealAction(game,cupid,'cupid');showReal(ui,game,cupid);
  await ui.click({target:wolf.id});await ui.click({target:villager.id});await ui.click({action:'confirm'});acceptReal(ui,game,cupid);
  assert.equal(ui.app.state.room.game.myTeam,null);
  showReal(ui,game,girl);
  await ui.click({target:fox.id});await ui.click({action:'confirm'});acceptReal(ui,game,girl);
  engine.advance(game,game.deadline);
  for(const actor of [cupid,girl,wolf,villager]){
    showReal(ui,game,actor);
    assert.equal(ui.app.state.room.game.myTeam,null);
    assert.match(ui.app.roomView(),/关系不会公开对方的身份或阵营/);
    if(!ui.app.state.sidebar.tags)await ui.click({sidebarToggle:'tags'});
    const tone=['cupid','lonelyGirl'].includes(actor.role)?'third':actor.role==='wolf'?'wolf':'villager';
    assert.match(ui.app.roomView(),new RegExp('lg-identity-tag '+tone+'">你的身份：'));
    assert.doesNotMatch(ui.app.roomView(),/<span class="badge (?:good|wolf|third)">(?:好人|狼人|第三方)阵营<\/span>/);
  }
  showReal(ui,game,fox);
  assert.doesNotMatch(ui.app.roomView(),/你的崇拜对象|你连接的恋人|你的恋人/);

  seekRealAction(game,machine,'mechanicalWolf');showReal(ui,game,machine);
  await ui.click({target:cupid.id});await ui.click({action:'confirm'});acceptReal(ui,game,machine);
  engine.advance(game,game.deadline);showReal(ui,game,machine);
  assert.match(ui.app.roomView(),/学习对象身份：丘比特/);
  assert.match(ui.app.roomView(),/只取得该身份伪装，不复制其主动或被动技能/);
  assert.equal(ui.app.state.room.game.myRole,'mechanicalWolf');
  assert.equal(ui.app.state.cardId,null);
});

test('real mechanical extra knife UI and witch UI select independent victims in the same night',async()=>{
  const ui=await frontend();
  const game=advancedUiGame({wolf:1,mechanicalWolf:1,witch:1,guard:1,villager:4});
  const machine=game.players.find(p=>p.role==='mechanicalWolf'),wolf=game.players.find(p=>p.role==='wolf'),witch=game.players.find(p=>p.role==='witch');
  const victims=game.players.filter(p=>p.role==='villager').slice(0,2);
  seekRealAction(game,machine,'mechanicalWolf');
  engine.act(game,machine.id,{type:'mechanicalWolf',targetId:wolf.id,round:1,turnDeadline:game.deadline},game.deadline-1);
  seekRealAction(game,machine,'vote');
  for(const p of game.players.filter(p=>p.id!==wolf.id))engine.act(game,p.id,{type:'vote',targetId:wolf.id,turnDeadline:game.deadline},game.deadline-1);
  engine.advance(game,game.deadline);
  seekRealAction(game,machine,'wolf',2);showReal(ui,game,machine);await ui.click({do:'night-actions'});
  assert.equal(ui.app.state.room.game.action.canSecondTarget,true);
  await ui.click({target:victims[0].id});await ui.click({secondTarget:victims[1].id});await ui.click({action:'confirm'});
  const attacks=acceptReal(ui,game,machine);
  assert.equal(attacks.secondTargetId,victims[1].id);
  assert.match(ui.app.roomView(),/额外袭击/);
  engine.advance(game,game.deadline);
  seekRealAction(game,witch,'witch');showReal(ui,game,witch);
  assert.deepEqual(ui.app.state.room.game.privateInfo.nightVictims.map(p=>p.id),victims.map(p=>p.id));
  assert.match(ui.app.roomView(),new RegExp('今夜被刀：'+victims[0].seat+' 号'));
  await ui.click({target:victims[1].id});await ui.click({action:'save'});
  assert.equal(acceptReal(ui,game,witch).targetId,victims[1].id);
  while(game.phase==='night')engine.advance(game,game.deadline);
  assert.equal(victims[0].alive,false);
  assert.equal(victims[1].alive,true);
  assert.equal(machine.mechanical.used,true);
  assert.equal(witch.potions.save,false);
});

for(const [learnedRole,type,skill] of [['seer','mechanicalSkill','seer'],['witch','mechanicalSkill','poison'],['guard','mechanicalGuard','guard']]){
  test('real mechanical '+skill+' appears on the following night and accepts its UI target',async()=>{
    const ui=await frontend();
    const game=advancedUiGame({wolf:1,mechanicalWolf:1,villager:2,witch:1,guard:1,seer:1});
    const machine=game.players.find(p=>p.role==='mechanicalWolf'),subject=game.players.find(p=>p.role===learnedRole),target=game.players.find(p=>p.role==='villager');
    seekRealAction(game,machine,'mechanicalWolf');
    engine.act(game,machine.id,{type:'mechanicalWolf',targetId:subject.id,round:1,turnDeadline:game.deadline},game.deadline-1);
    seekRealAction(game,machine,type,2);showReal(ui,game,machine);await ui.click({do:'night-actions'});
    assert.equal(ui.app.state.room.game.action.skill,skill);
    assert.equal(ui.app.state.room.game.myRole,'mechanicalWolf');
    assert.equal(ui.app.state.room.game.privateInfo.learnedRole,learnedRole);
    assert.match(ui.app.roomView(),new RegExp('学习对象身份：'+engine.ROLE_INFO[learnedRole].name));
    await ui.click({target:target.id});await ui.click({action:'confirm'});
    assert.equal(acceptReal(ui,game,machine).type,type);
    assert.match(ui.app.roomView(),/已确认：对/);
  });
}

test('a genuinely exiled pufferfish still gets the post-vote UI and its confirmed skill reaches the engine',async()=>{
  const ui=await frontend();
  const game=advancedUiGame({wolf:2,villager:3,pufferfish:1,crow:1,whiteCat:1});
  const puffer=game.players.find(p=>p.role==='pufferfish'),wolf=game.players.find(p=>p.role==='wolf');
  seekRealAction(game,puffer,'vote');
  const voters=game.players.filter(p=>p.id!==puffer.id&&p.role!=='whiteCat');
  for(const p of voters)engine.act(game,p.id,{type:'vote',targetId:puffer.id,turnDeadline:game.deadline},game.deadline-1);
  engine.act(game,puffer.id,{type:'vote',targetId:wolf.id,turnDeadline:game.deadline},game.deadline-1);
  engine.advance(game,game.deadline);
  assert.equal(game.phase,'pufferfish');
  assert.equal(game.lastExile.id,puffer.id);
  assert.ok(game.pendingPufferfishDeaths.includes(puffer.id));
  showReal(ui,game,puffer);
  assert.equal(ui.app.state.room.game.actionable,true);
  assert.match(ui.app.roomView(),/data-action="use"/);
  await ui.click({action:'use'});
  assert.equal(acceptReal(ui,game,puffer).choice,'use');
  if(game.phase==='pufferfish')engine.advance(game,game.deadline);
  assert.equal(puffer.pufferfishUsed,true);
  assert.equal(puffer.alive,false);
  for(const p of voters)assert.equal(p.alive,false);
});
