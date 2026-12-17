import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const F = runInNewContext(readFileSync('build/test-abi.js', 'utf8') + '\nF');
const module = new WebAssembly.Module(readFileSync(process.argv[2]));
assert.deepEqual(WebAssembly.Module.imports(module), []);
const instance = () => new WebAssembly.Instance(module).exports;
const g = instance();
const state = key => g.readGame(F.GAME, 0, key);
const snapshot = game => {
  const pointer = game.savePtr();
  return Buffer.from(new Uint8Array(game.memory.buffer, pointer, game.saveSize()));
};
const load = (game, bytes) => {
  const pointer = game.savePtr();
  new Uint8Array(game.memory.buffer, pointer, game.saveCapacity()).set(bytes);
  return game.restore(bytes.length);
};
g.start(42, F.DRILL);
const first = snapshot(g);
for (const id of [-1, 1, 3]) assert.equal(g.act(F.SELECT, id, 0, 0), 0);
assert.deepEqual(snapshot(g), first);
for (let i=0; i<state(F.TILES); i++)
  assert.equal(g.pick(g.readGame(F.TILE,i,F.X), g.readGame(F.TILE,i,F.Z)), i);
assert.equal(g.pick(1,0), -1);
const route = [0,2,1,0,1,2];
const values = route.map(id => {
  assert.equal(g.act(F.SELECT,id,0,0), 1);
  assert.equal(state(F.SELECTED), id);
  return g.readGame(F.LOG,0,F.VALUE);
});
assert.deepEqual(values, [26,71,67,41,8,18]);
const saved = snapshot(g);
const other = instance();
assert.equal(load(other,saved),1);
assert.deepEqual(snapshot(other),saved);
const damaged = Buffer.from(saved);
damaged[23] ^= 8;
assert.equal(load(other,damaged),0);
assert.deepEqual(snapshot(other),saved);
for (const game of [g,other]) assert.equal(game.act(F.SELECT,1,0,0),1);
assert.deepEqual(snapshot(other),snapshot(g));

g.start(0,F.DRILL);
for (let i=0;i<1000;i++) assert.equal(g.act(F.SELECT,i%3,0,0),1);
assert.equal(state(F.RECORDS),64);
const native = readFileSync('build/native.snapshot');
assert.deepEqual(snapshot(g),native);
assert.equal(load(other,native),1);
assert.deepEqual(snapshot(other),native);
console.log('Wasm: 1000 commands match C++ byte-for-byte, cross-instance resume OK');

if (g.draw) {
  // 01A/01B boundary: geometry may read state, but camera and elapsed frame
  // time must neither move the ship nor consume a roll in the simulation.
  const baseline = snapshot(g);
  for (const [width, height, zoom, angle, time] of [[1280,720,70,0,0],[900,900,50,1,1.5]]) {
    const id = state(F.SELECTED);
    const count = g.draw(width, height, 0, 0, zoom, angle, time, -1,
                         g.readGame(F.TILE,id,F.X), g.readGame(F.TILE,id,F.Z));
    assert.ok(count > 0 && count % 3 === 0);
    assert.ok(g.mesh() + count * 16 <= g.memory.buffer.byteLength);
    assert.ok(g.opaqueCount() > 0 && g.opaqueCount() <= count);
    assert.deepEqual(snapshot(g),baseline);
  }
  // Keep the camera, craft position and animation time fixed. The difference
  // must be the beacon selected through the core command.
  const frame = () => {
    const count = g.draw(1280,720,0,0,70,0,0,-1,0,0);
    return Buffer.from(new Uint8Array(g.memory.buffer,g.mesh(),count*16));
  };
  const initialFrame = frame();
  assert.equal(g.act(F.SELECT,1,0,0),1);
  assert.ok(!frame().equals(initialFrame));
  assert.equal(load(g,baseline),1);
  assert.ok(frame().equals(initialFrame));
  console.log('Combined Wasm: camera preserves state, selection changes mesh, restore reproduces frame');
}

g.start(42, F.TACTICAL);
const tile = (id, key) => g.readGame(F.TILE, id, key);
const unit = (id, key) => g.readGame(F.UNIT, id, key);
assert.equal(state(F.TILES), 117);
assert.equal(state(F.CREW_COUNT), 12);
assert.equal(state(F.UNITS), 18);
assert.equal(g.hexAt(0,0),58);
assert.equal(g.neighbor(58,0),59);
assert.equal(g.neighbor(0,3),-1);
assert.equal(g.hexDistance(22,36),1);
assert.equal(g.contact(22,36),0);
assert.equal(g.sight(44,46),F.BLOCKED_LINE);
assert.equal(g.sight(56,58),F.PARTIAL_LINE);
assert.equal(g.sight(54,56),F.CLEAR_LINE);
const deployment = snapshot(g);
for (let i=0; i<state(F.UNITS); i++) {
  const id = unit(i, F.CELL);
  assert.equal(unit(i, F.SIDE), i < 12 ? F.CREW : F.PIRATES);
  assert.equal(unit(i, F.CONTROLLABLE), +(i < 12));
  assert.equal(tile(id, F.OCCUPANT), i);
  assert.equal(tile(id, F.VISIBLE), 1);
  if (i >= 12) assert.equal(g.act(F.SELECT_UNIT, i, 0, 0), 0);
}
assert.equal(g.pickScreen(300,200,600,400,0,0,0,0), -1);
assert.equal(g.pickObject(300,200,600,400,0,0,12,NaN), -1);
for (let step=0; step<120; step++) {
  const angle = (step - 60) * Math.PI / 60;
  const scale = 17 + step % 32, cx = 1.3, cz = -.4;
  const cam = [1600,1300,cx,cz,scale,angle];
  for (let id=0; id<state(F.TILES); id++) {
    const x = g.projectHex(id, F.X, ...cam), y = g.projectHex(id, F.Y, ...cam);
    assert.equal(g.pickScreen(x, y, ...cam), id);
    assert.equal(g.pickObject(x, y, ...cam), id);
    if (tile(id, F.OCCUPANT) >= 0)
      assert.equal(g.pickObject(x, y - 1.1*.626*scale, ...cam), id);
    // Also use an independent projection. The renderer uses an approximate
    // sine pair, so the exact trig projection can differ by about one pixel.
    const u = tile(id,F.X)-cx, v = tile(id,F.Z)-cz;
    const px = 800 + (u*Math.cos(angle)-v*Math.sin(angle))*scale;
    const py = 1300*.4875 + ((u*Math.sin(angle)+v*Math.cos(angle))*.78 - tile(id,F.Y)*.626)*scale;
    assert.equal(g.pickScreen(px, py, ...cam), id);
  }
}
assert.deepEqual(snapshot(g),deployment);
for (let i=1; i<=12; i++) {
  assert.equal(g.act(F.SELECT_UNIT, i%12, 0, 0), 1);
  assert.equal(state(F.FOCUS), i%12);
  assert.equal(state(F.SELECTED), unit(i%12, F.CELL));
}
for (const id of [62,55,53]) assert.equal(g.act(F.SELECT,id,0,0),1);
for (let i=0; i<1000; i++)
  assert.equal(g.act(F.SELECT,(i*13 + Math.floor(i/9)) % 117,0,0),1);
const field = readFileSync('build/field.snapshot');
assert.deepEqual(snapshot(g),field);
assert.equal(load(other,field),1);
assert.deepEqual(snapshot(other),field);
assert.equal(other.readGame(F.GAME,0,F.SCENARIO),F.TACTICAL);

g.start(42,F.ORBIT);
assert.equal(g.act(F.COURSE,4000,-1000,0),1);
assert.equal(g.act(F.ADVANCE,5,0,0),1);
const orbit = snapshot(g);
assert.equal(load(other,orbit),1);
assert.equal(other.readGame(F.GAME,0,F.SCENARIO),F.ORBIT);
assert.deepEqual(snapshot(other),orbit);
assert.equal(load(g,field),1);
assert.deepEqual(snapshot(g),field);
assert.equal(load(g,orbit),1);
for (const game of [g,other]) assert.equal(game.act(F.ADVANCE,60,0,0),1);
assert.deepEqual(snapshot(g),snapshot(other));
assert.equal(load(g,native),1);
assert.deepEqual(snapshot(g),native);
console.log('Wasm: 14,040 hex centre picks, 1,015 tactical commands match C++, cross-scenario resume OK');

const active=()=>state(F.ACTIVE);
const command=cmd=>assert.equal(g.act(cmd,active(),0,0),1);
const endOthers=()=>{
  for(let id=1;id<12;id++){
    assert.equal(active(),id);
    command(F.END_TURN);
    while(state(F.AUTOMATIC))command(F.AUTO_STEP);
  }
  assert.equal(active(),0);
};
g.start(42,F.TACTICAL);
command(F.WAIT);
endOthers();
command(F.END_TURN);
assert.equal(state(F.ROUND),2);
assert.equal(unit(0,F.ORDER_INITIATIVE),60);
assert.equal(unit(0,F.INITIATIVE),80);

g.start(42,F.TACTICAL);
assert.equal(g.act(F.MOVE,0,44,0),1);
command(F.WAIT);
assert.equal(g.readGame(F.QUEUE,17,F.ACTOR),0);
const waiting=snapshot(g);
g.start(42,F.ORBIT);
assert.equal(load(g,waiting),1);
endOthers();
assert.equal(g.act(F.WAIT,0,0,0),0);
assert.equal(unit(0,F.AP),1);
const fatigue=unit(0,F.FATIGUE);
assert.ok(fatigue>=16);
command(F.END_TURN);
assert.equal(unit(0,F.ORDER_INITIATIVE),(80-fatigue)*.75);
assert.equal(unit(0,F.FATIGUE),fatigue);
for(let step=0;step<500;step++){
  if(state(F.OUTCOME))g.start(42,F.TACTICAL);
  command(state(F.AUTOMATIC)?F.AUTO_STEP:state(F.CAN_WAIT)?F.WAIT:F.END_TURN);
  assert.equal(g.readGame(F.QUEUE,0,F.ACTOR),active());
  const data=snapshot(g);
  assert.equal(load(other,data),1);
  assert.deepEqual(snapshot(other),data);
}
assert.deepEqual(snapshot(g),readFileSync('build/turns.snapshot'));
console.log('Turns Wasm: 500 queue transitions match C++ byte-for-byte, deferred turn and fatigue resume OK');
