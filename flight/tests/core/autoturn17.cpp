// Build as a standalone translation unit. Reach otherwise rare board states
// without writing bypasses into the public API or changing the save format.
#include <cassert>
#include <cstdio>
#include "../../core/game.cpp"

namespace {
int cases;
void expect(int command, int action=-1) {
    const auto rng=game.rng, seq=game.sequence, selected=game.selected;
    const auto order=game.order;
    const int active=schedule.active(), left=schedule.remaining(), count=checks.count;
    assert(readGame(GAME,0,REMAINING_COMMAND)==command);
    assert(readGame(GAME,0,REMAINING_ACTION)==action);
    assert(rng==game.rng && seq==game.sequence && selected==game.selected);
    assert(order.command==game.order.command && order.action==game.order.action);
    assert(active==schedule.active() && left==schedule.remaining() && count==checks.count);
    ++cases;
}

constexpr int originCell=54, foe=field::crew;
auto& pilot=schedule.people[0];

void isolate(int ap=9) {
    start(42,TACTICAL);
    for(auto& tile:board.tiles) tile={0,PLAIN,OPEN,-1,true};
    for(auto& at:board.positions) at=-1;
    board.positions[0]=originCell;
    board.positions[foe]=originCell+9;
    for(int dir=0;dir<6;++dir) board.tiles[neighbor(originCell,dir)].cover=LOW_COVER;
    assert(board.rebuild());
    pilot.ap=ap;
    for(auto& item:pilot.gear.items) item=gear::empty;
    pilot.control(board,0);
    assert(schedule.active()==0 && game.selected==originCell);
}
void learn(int perk) {
    pilot.perks.known|=perks::bit(perk);
    board.profiles[0].perks=pilot.perks;
}
void load(int slot,int kind) {
    pilot.gear.items[slot]={slot,kind,gear::spec(kind).maximum};
    pilot.control(board,0);
}
void place(int id,int to) {
    board.tiles[to].cover=OPEN;
    board.positions[id]=to;
    assert(board.rebuild());
}

void movementCases() {
    isolate();
    assert(readGame(GAME,0,CAN_WAIT));
    expect(END_TURN); // even with all AP and the option to wait or retreat
    const int to=neighbor(originCell,5);
    auto& t=board.tiles[to];
    t.cover=OPEN;
    t.level=2;
    expect(END_TURN);
    t.level=1;
    t.terrain=DIFFICULT;
    pilot.ap=3;
    expect(END_TURN);
    pilot.ap=5;
    expect(MOVE,0);
    pilot.ap=3;
    learn(PERK_PATH);
    expect(MOVE,0);
    board.injuries[0].mask=injury::bit(LEG_BRUISE);
    expect(END_TURN);
    board.injuries[0].mask=0;
    t.terrain=PLAIN;
    t.level=0;
    pilot.ap=2;
    pilot.fatigue=schedule.statsFor(0).capacity()-1;
    expect(END_TURN);
    --pilot.fatigue;
    expect(MOVE,0);
    place(1,to);
    expect(END_TURN);
}

void moduleCases() {
    isolate(4);
    load(MODULE,MOD_WHIP);
    expect(ATTACK_SKILL,WHIP_RETURN);
    assert(act(ATTACK_SKILL,0,originCell,WHIP_RETURN));
    pilot.ap=4;
    expect(END_TURN); // stance already active
    place(foe,originCell+1);
    expect(ATTACK_SKILL,WHIP_TOUCH);
    pilot.gear.items[MODULE].condition=0;
    expect(END_TURN);

    isolate(7);
    load(MODULE,MOD_NOVA);
    load(BATTERY,POWER_CELL);
    expect(END_TURN); // tile highlights alone cannot provide a target
    place(foe+5,originCell+7);
    assert(!previewSkill(0,originCell+7,NOVA_PULSE));
    expect(ATTACK_SKILL,NOVA_FOCUS);
    pilot.ap=6;
    expect(END_TURN);
    place(foe+5,originCell+4);
    expect(ATTACK_SKILL,NOVA_PULSE);
    board.tiles[originCell+2].cover=HIGH_COVER;
    expect(END_TURN);
    board.tiles[originCell+2].cover=OPEN;
    pilot.gear.items[BATTERY].condition=0;
    expect(END_TURN);
    load(BATTERY,POWER_CELL);
    pilot.fatigue=schedule.statsFor(0).capacity()-12;
    expect(END_TURN);
    learn(PERK_WAVE);
    expect(ATTACK_SKILL,NOVA_PULSE);
    place(foe,originCell-1);
    expect(END_TURN); // under enemy control
    board.spirit[foe]=FLEEING;
    expect(ATTACK_SKILL,NOVA_PULSE);

    isolate();
    static_cast<field::Grid&>(board)=field::arena;
    board.extent=schedule.extent=field::slots;
    for(int dir=0;dir<6;++dir) board.tiles[neighbor(originCell,dir)].cover=LOW_COVER;
    board.positions[foe]=-1;
    place(field::slots-1,originCell-4);
    load(MODULE,COIL);
    load(BATTERY,POWER_CELL);
    expect(ATTACK_SKILL,PULSE); // last of twelve enemies
    board.tiles[originCell-4].visible=false;
    expect(END_TURN);
}

void abilityCases() {
    isolate(1);
    learn(PERK_IGNITION);
    expect(USE_PERK,PERK_IGNITION);
    pilot.first=true;
    expect(END_TURN);
    isolate(5);
    learn(PERK_AEGIS);
    expect(USE_PERK,PERK_AEGIS);
    pilot.shielded=true;
    expect(END_TURN);
    isolate();
    learn(PERK_REST);
    expect(END_TURN);
    pilot.fatigue=schedule.statsFor(0).capacity();
    expect(USE_PERK,PERK_REST);

    isolate(3);
    learn(PERK_PASSAGE);
    expect(END_TURN);
    auto& to=board.tiles[originCell+1];
    to.cover=OPEN;
    to.terrain=DIFFICULT;
    expect(USE_PERK,PERK_PASSAGE);
    place(1,originCell+1);
    expect(END_TURN);
    learn(PERK_EXCHANGE);
    expect(USE_PERK,PERK_EXCHANGE);
    board.spirit[1]=FLEEING;
    expect(END_TURN);

    isolate(5);
    learn(PERK_RALLY);
    place(1,originCell+2);
    expect(END_TURN);
    board.spirit[1]=WAVERING;
    expect(USE_PERK,PERK_RALLY);
    assert(!schedule.people[1].rallied);
    schedule.people[1].rallied=true;
    expect(END_TURN);

    isolate(4);
    learn(PERK_TAUNT);
    place(foe,originCell+4);
    expect(END_TURN);
    place(foe,originCell+3);
    expect(USE_PERK,PERK_TAUNT);
    schedule.people[foe].tauntedBy=0;
    expect(END_TURN);
    place(foe+1,originCell+2);
    expect(USE_PERK,PERK_TAUNT);
}

void loadoutCases() {
    isolate(4);
    load(BACKUP,LENS);
    expect(EQUIP,BACKUP);
    pilot.fatigue=schedule.statsFor(0).capacity();
    expect(END_TURN); // heavier than can be carried
    pilot.ap=0;
    learn(PERK_SWITCH);
    expect(END_TURN);
    pilot.fatigue=0;
    expect(EQUIP,BACKUP);
    pilot.gear.items[BACKUP].condition=0;
    expect(END_TURN);
    pilot.gear.items[BACKUP]=gear::empty;
    expect(END_TURN);
    load(BATTERY,POWER_CELL);
    load(SPARE,POWER_CELL);
    expect(END_TURN); // equal charge
    pilot.gear.items[SPARE].condition=0;
    expect(END_TURN);
    pilot.gear.items[SPARE].condition=7;
    expect(EQUIP,SPARE);
    assert(act(EQUIP,0,SPARE,0));
    expect(END_TURN);
    assert(pilot.ap==0 && pilot.switched);
}

void guardCases() {
    start(42,ORBIT);
    expect(-1);
    start(42,COMPANY);
    expect(-1);
    start(42,TACTICAL);
    expect(MOVE,0);
    chartPreview=true;
    expect(-1);
    chartPreview=false;
    pilot.stunned=true;
    expect(-1);
    pilot.stunned=false;
    board.spirit[0]=FLEEING;
    expect(-1);
    board.spirit[0]=STEADY;
    assert(act(RETREAT,0,0,0));
    expect(-1);
    start(42,TACTICAL);
    assert(act(END_TURN,0,0,0) && act(END_TURN,1,0,0));
    expect(-1); // enemy
    schedule.cursor=schedule.length;
    expect(-1);
}
}
int main() {
    guardCases();
    movementCases();
    moduleCases();
    abilityCases();
    loadoutCases();
    std::printf("Turn options: %d edge cases, no RNG, selection, orders or queue changes\n",cases);
}
