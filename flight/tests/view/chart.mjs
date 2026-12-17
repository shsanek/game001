import {readFileSync as file} from 'node:fs'
import assert from 'node:assert/strict'

// Called by the standalone frame test, with the exact embedded binary.
export function checkChart({game,F,ship,read,save,restore,render}){
  const at=(x,z,key)=>game.probe(x,z,key)
  const signal=(id,key)=>game.readGame(F.SIGNAL,id,key)
  const start=()=>game.start(42,F.ORBIT)
  const advance=n=>assert.equal(game.act(F.ADVANCE,n,0,0),1)
  const course=(x,z)=>assert.equal(game.act(F.COURSE,x*1000,z*1000,0),1)
  start()
  assert.equal(read(F.LANES),14)
  assert.equal(read(F.SIGNALS),8)
  const ports=new Set()
  for(let i=0;i<read(F.LANES);i++)
    for(const k of [F.PORT_A,F.PORT_B])ports.add(game.readGame(F.LANE,i,k))
  assert.equal(ports.size,9)
  assert.equal(read(F.DISCOVERIES),0)
  assert.equal(signal(0,F.VISIBLE),0)
  assert.equal(signal(0,F.X),-1)
  assert.equal(signal(0,F.Z),-1)
  assert.equal(at(-15,-13,F.SURVEYED),0)
  assert.equal(at(0,0,F.SCANNED),1)
  assert.equal(at(NaN,0,F.SURVEYED),-1)
  assert.equal(at(0,0,999),-1)
  const factors=(x,z)=>[F.MEDIUM,F.SPEED_MULT,F.SIGHT_MULT,F.FOOD_MULT,F.SCAN_RADIUS].map(k=>at(x,z,k))
  assert.deepEqual(factors(0,0),[F.SPACE,1,1,1,6])
  assert.deepEqual(factors(-15,-13),[F.NEBULA,.65,1,1,6])
  assert.deepEqual(factors(2,26),[F.ASTEROIDS,.25,2,2,12])
  const initial=save()
  assert.equal(initial.readUInt32LE(4),4)
  assert.equal(initial.length,2776)
  render('chart-map',1350,920,.45,-8,6)
  assert.deepEqual(save(),initial)

  // Steady, unobstructed motion crosses both fields exactly at the published
  // ratios. A pause and a course preview cannot explore the destination.
  for(const [gx,gz,medium,mult,id] of [[-30,-26,F.NEBULA,.65,0],[-12,42,F.ASTEROIDS,.25,4]]){
    start()
    course(gx,gz)
    assert.equal(game.act(F.PAUSE_FLIGHT,1,0,0),1)
    assert.equal(game.act(F.ADVANCE,100,0,0),0)
    assert.equal(read(F.DISCOVERIES),0)
    assert.equal(game.act(F.PAUSE_FLIGHT,0,0,0),1)
    let inside=0
    for(let i=0;i<1000&&ship(F.UNDERWAY);i++){
      const x=ship(F.SHIP_X),z=ship(F.SHIP_Z)
      advance(1)
      if(at(x,z,F.MEDIUM)!==medium)continue
      const step=Math.hypot(ship(F.SHIP_X)-x,ship(F.SHIP_Z)-z)
      assert.ok(Math.abs(step-7.6*mult/60)<1e-10)
      if(!inside++){
        // The extra range on entering a belt reveals its site while still
        // farther away than the open-space range.
        if(medium===F.ASTEROIDS){
          assert.equal(signal(id,F.VISIBLE),1)
          assert.ok(Math.hypot(signal(id,F.X)-x,signal(id,F.Z)-z)>6)
        }
      }
    }
    assert.ok(inside>30)
    assert.equal(signal(id,F.VISIBLE),1)
  }
  // Old saves end immediately after the log. Construct a valid v2 input and
  // verify that lifting it to v4 never fabricates past discoveries.
  function checksum(bytes){
    let h=2166136261
    for(const v of bytes.subarray(0,-4))h=Math.imul(h^v,16777619)>>>0
    bytes.writeUInt32LE(h,bytes.length-4)
    return bytes
  }
  const old=save().subarray(0,724)
  old.writeUInt32LE(2,4)
  assert.equal(restore(checksum(old)),1)
  assert.equal(ship(F.SHIP_Z),42)
  assert.equal(read(F.DISCOVERIES),0)
  assert.equal(at(-12,42,F.SCANNED),1)
  const migrated=save()
  const invalid=Buffer.from(migrated)
  invalid.writeUInt32LE(1<<15,720)
  assert.equal(restore(checksum(invalid)),0)
  assert.deepEqual(save(),migrated)

  start()
  const waypoints=[[-15,-13],[30,22],[-41,42],[-48,34],[-34,50],
    [45,-46],[2,26],[30,-20],[-40,0],[11,-50],[0,0]]
  for(const [x,z] of waypoints){
    course(x,z)
    advance(3600)
    assert.equal(ship(F.SHIP_X),x)
    assert.equal(ship(F.SHIP_Z),z)
    if(x===-15){
      assert.equal(read(F.DISCOVERIES),1)
      assert.equal(at(-15,-13,F.SURVEYED),1)
      render('chart-nebula',1000,690,1.88,x,z,-.11)
      const known=save()
      game.start(7,F.TACTICAL)
      assert.equal(at(x,z,F.MEDIUM),-1)
      assert.equal(restore(known),1)
      assert.deepEqual(save(),known)
    }
    if(x===2)render('chart-belt',1000,690,1.8,x,z,.22)
  }
  assert.equal(read(F.DISCOVERIES),8)
  assert.deepEqual(save(),file('build/orbit.snapshot.chart'))
  assert.equal(at(-15,-13,F.SURVEYED),1)
  console.log('Chart: terrain, range, hidden sites, all 14 lanes, resumed exploration and ORBIT v2 import OK')
}
