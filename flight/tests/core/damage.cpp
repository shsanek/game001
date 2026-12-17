#include "legacy.h"
#include "damage.h"
#include "movement.h"
#include "turns.h"
#include <cassert>
#include <cstdio>

namespace {

int zone, calls;
int scriptedRoll(int sides) {
    switch (calls++) {
        case 0: assert(sides == 100); return zone;
        case 1: assert(sides == 6 || sides == 21); return sides;
        case 2: assert(sides == 6 || sides == 21); return 1;
    }
    assert(false);
    return 0;
}

void checkFormula() {
    // Б4. An intact zone, a depleted zone and a previously empty one.
    for (int crit = 0; crit <= 1; ++crit) {
        const auto intact = damage::calculate(100, 60, 40, 25, crit);
        assert(intact.wear == 60 && intact.direct100 == 600 && !intact.overflow);
        assert(intact.hp == (crit ? 9 : 6));
        const auto broken = damage::calculate(10, 60, 40, 25, crit);
        assert(broken.wear == 10 && broken.direct100 == 1000 && broken.overflow == 20);
        assert(broken.hp == (crit ? 45 : 30));
        const auto empty = damage::calculate(0, 60, 40, 25, crit);
        assert(!empty.wear && empty.direct100 == 1000 && empty.overflow == 30);
        assert(empty.hp == (crit ? 60 : 40));
    }
    assert(!damage::calculate(180, 60, 40, 25, true).hp); // direct part cannot turn negative
    assert(!damage::calculate(60, 60, 40, 25, false).overflow);
    assert(damage::calculate(30, 30, 40, 25, true).hp == 15);
    assert(damage::calculate(29, 29, 40, 25, true).hp == 16);
    assert(damage::calculate(100, 60, 40, 0, false).hp == 0);
    const auto direct = damage::calculate(100, 60, 40, 100, false);
    assert(!direct.wear && direct.hp == 40 && !direct.overflow);
    // Keep 2.2 through the critical multiplier before truncating.
    assert(damage::calculate(100, 32, 45, 20, true).hp == 3);
    const auto fractional = damage::calculate(5, 28, 51, 35, false);
    assert(fractional.direct100 == 1785 && fractional.overflow == 28 && fractional.hp == 45);
}

void checkEffects() {
    auto v = damage::fixture();
    calls = 0;
    zone = 25;
    const auto critical = damage::apply(v, false, scriptedRoll);
    assert(calls == 3 && critical.valid(false) && critical.critical());
    assert(critical.regularRoll == 45 && critical.armorRoll == 40);
    assert(critical.read(ARMOR_DAMAGE, false) == 32 && critical.read(HP_LOST, false) == 3);
    assert(critical.read(DIRECT_DAMAGE, false) == 2.2 && critical.read(OVERFLOW_DAMAGE, false) == 0);
    assert(v.hp == 57 && v.head == 68 && v.body == 100);
    calls = 0;
    zone = 26;
    const auto ordinary = damage::apply(v, true, scriptedRoll);
    assert(calls == 3 && ordinary.valid(true) && !ordinary.valid(false) && !ordinary.critical());
    assert(ordinary.regularRoll == 60 && ordinary.armorRoll == 40);
    assert(ordinary.read(ARMOR_LOST, true) == 22 && ordinary.read(HP_LOST, true) == 13);
    assert(v.hp == 44 && v.head == 68 && v.body == 78);
    assert(critical.read(HP_AFTER, false) == 57 && critical.read(ARMOR_AFTER, false) == 68);
    assert(damage::Result{}.read(HP_AFTER, false) == -1);
    zone = 100;
    calls = 0;
    v.body = 0;
    const auto out = damage::apply(v, true, scriptedRoll);
    assert(calls == 3 && out.read(HP_LOST, true) == 44);
    assert(out.read(ARMOR_LOST, true) == 0 && !v.body && v.head == 68 && !v.hp && v.valid());
    const auto redundant = damage::apply(v, true, scriptedRoll);
    assert(calls == 3 && !redundant.valid(true));
    auto damaged = critical;
    damaged.zoneRoll = 101;
    assert(!damaged.valid(false));
    damaged = critical;
    damaged.armorBefore = 101;
    assert(!damaged.valid(false));
    damaged = critical;
    damaged.hpBefore = 0;
    assert(!damaged.valid(false));
    v.hp = 61;
    assert(!v.valid());
    v.hp = 10;
    v.body = -1;
    assert(!v.valid());
}

void remove(turns::Schedule &queue, int id) {
    queue.people[id].vitals.hp = 0;
    queue.remove(id);
    assert(!queue.people[id].ap && !queue.people[id].waited && queue.finished(id));
    for (int i = 0; i < queue.length; ++i) assert(queue.line[i] != id);
    assert(queue.valid(1000));
    auto copy = queue;
    copy.rebuild();
    assert(copy.valid(1000));
    assert(copy.remaining() == queue.remaining() && copy.active() == queue.active());
    for (int i = 0; i < queue.length; ++i) assert(queue.line[i] == copy.line[i]);
}

void checkRemoval() {
    field::Board field;
    field::fixture(field);
    assert(!field.remove(-1) && !field.remove(field::units));
    assert(field.remove(0) && !field.remove(0) && field.vacant(54) && field.positions[0] == -1);
    assert(!field.step(0,55) && field.rebuild() && field.step(1,54));
    movement::Path path;
    assert(!movement::preview(path,field,0,55,9,60));
    for (int id = 1; id < field::crew; ++id) assert(field.remove(id));
    for (const auto &tile : field.tiles) assert(!tile.visible);
    field.positions[0] = -2;
    assert(!field.rebuild());

    turns::Schedule queue{};
    queue.reset();
    assert(queue.spend(0, 2, 20) && queue.advance(0, true));
    remove(queue, 3);  // future slot
    assert(queue.active() == 1 && queue.spend(1, 2, 18));
    assert(queue.advance(1, true) && queue.active() == 12);
    assert(queue.advance(12, false) && queue.active() == 2);
    assert(queue.spend(2, 2, 20));
    remove(queue, 12); // already passed
    remove(queue, 1);  // already passed, with deferred slot
    assert(queue.active() == 2 && queue.people[2].fatigue == 20);
    remove(queue, 2);  // current slot
    assert(queue.active() == 13 && !queue.advance(2, false));
    assert(queue.advance(13, false) && queue.active() == 4);
    while (queue.active() != 0) assert(queue.advance(queue.active(), false));
    assert(queue.active() == 0 && queue.people[0].fatigue == 20 && queue.people[0].ap == 7);
    remove(queue, 0);  // current deferred slot, immediately starts the next round
    assert(queue.round == 2 && queue.active() == 13);
    for (int id = 4; id < field::crew; ++id) remove(queue, id);
    assert(queue.active() == -1 && queue.ended() && !queue.remaining());
    assert(!queue.canWait() && !queue.advance(-1, false) && !queue.spend(-1, 0, 0));
    queue.reset();
    assert(queue.advance(0, true));
    for (int id = field::crew; id < field::units; ++id) remove(queue, id);
    assert(queue.active() == -1 && queue.ended() && !queue.remaining());
    assert(!queue.availableFatigue() && !queue.advance(1, true));
}

int active() { return int(readGame(GAME,0,ACTIVE)); }
void checkReplay(bool reaction) {
    start(42,TACTICAL);
    const int victim = reaction ? 0 : 15;
    const int cell = reaction ? 35 : 36;
    const int command = reaction ? MOVE : ATTACK;
    const int goal = reaction ? 47 : 36;
    constexpr int hp[]   = {59, 57, 53, 45, 37, 20, 0};
    constexpr int body[] = {65, 65, 33,  0,  0,  0, 0};
    constexpr int head[] = {100,65, 65, 65, 32,  0, 0};
    for (int i = 0; i < 7; ++i) {
        checkpoint(reaction ? "reaction" : "contact",i);
        assert(act(command,0,goal,0));
        assert(readGame(ACTION,0,EVENT) == (reaction ? REACTED : ATTACKED));
        assert(readGame(ACTION,0,VICTIM) == victim);
        assert(readGame(ACTION,0,TARGET) == cell);
        assert(readGame(DAMAGE,0,HP_BEFORE) == (i ? hp[i-1] : 60));
        assert(readGame(DAMAGE,0,HP_AFTER) == hp[i]);
        assert(readGame(UNIT,victim,HP) == hp[i]);
        assert(readGame(UNIT,victim,BODY_ARMOR) == body[i]);
        assert(readGame(UNIT,victim,HEAD_ARMOR) == head[i]);
        savePtr();
        assert(restore(saveSize()));
    }
    assert(readGame(UNIT,victim,CELL) == -1 && !readGame(UNIT,victim,CONTROLLABLE));
    assert(readGame(TILE,cell,OCCUPANT) == -1 && readGame(UNIT,victim,FINISHED));
    assert(active() != victim && active() >= 0);
    const auto data = savePtr();
    auto file = std::fopen(reaction ? "build/reacted.snapshot" : "build/damage.snapshot", "wb");
    assert(file && std::fwrite(data,saveSize(),1,file) == 1 && !std::fclose(file));
}
} // namespace

int main() {
    checkFormula();
    checkEffects();
    checkRemoval();
    checkReplay(false);
    checkReplay(true);
    std::puts("C++17: direct, depletion, independent zones, queue removal and empty teams OK");
}
