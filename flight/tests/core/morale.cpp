#include "combat.h"
#include "morale.h"
#include "hit.h"
#include "retreat.h"
#include "roster.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
int read(int key) { return int(readGame(GAME,0,key)); }
int unit(int id, int key) { return int(readGame(UNIT,id,key)); }
int value;
int fixed(int sides) { assert(sides == 100); return value; }

void formulas() {
    field::Board b{};
    for (auto& pos : b.positions) pos = -1;
    b.positions[0] = 54;
    b.positions[1] = 53;
    b.positions[2] = 40;
    b.positions[12] = 55;
    assert(b.rebuild());
    turns::Schedule s{};
    s.reset();
    morale::Journal history{};
    morale::Resolution r{b,s,history,1,fixed};
    s.people[0].vitals.hp = 45;
    value = 53;
    r.damage(0,12,14);
    assert(!history.count);
    r.damage(0,12,15);
    assert(history.rows[0].chance == 53 && b.spirit[0] == STEADY);
    value = 54;
    r.damage(0,12,15);
    assert(b.spirit[0] == WAVERING);
    assert(hit::preview(b,0,55,9,60).read(b,SKILL) == 63);
    assert(morale::resolve(b.spirit[0]) == 54);
    value = 100;
    r.damage(0,12,15);
    assert(b.spirit[0] == BREAKING && s.active() == 0);
    assert(s.spend(0,4,10));
    b.spirit[1] = BREAKING;
    r.damage(0,12,15);
    assert(b.spirit[0] == FLEEING && b.spirit[1] == FLEEING && s.active() == 12);
    assert(s.line[s.length-2] == 0 && s.line[s.length-1] == 1);
    assert(s.people[0].ap == 5 && s.people[0].fatigue == 10);
    assert(hit::preview(b,0,55,9,60).reason == BAD_ACTOR);
    assert(movement::controllers(b,12,55,movement::dockControl) == 0);
    assert(morale::resolve(b.spirit[0]) == 42);
    while (s.active() != 0) assert(s.advance(s.active(),false));
    assert(s.people[0].fatigue == 10 && s.people[0].ap == 5);
    assert(s.advance(0,false) && s.advance(1,false));
    assert(s.round == 2 && s.line[s.length-2] == 1 && s.line[s.length-1] == 0);
    assert(s.read(0,ORDER_INITIATIVE) == 70 - 1000);
    while (s.active() != 0) assert(s.advance(s.active(),false));
    value = 44;
    r.recover();
    assert(b.spirit[0] == FLEEING); // still adjacent to an enemy
    b.positions[12] = 57;
    assert(b.rebuild());
    r.recover();
    assert(history.rows[0].cause == RECOVER && history.rows[0].chance == 44);
    assert(b.spirit[0] == WAVERING && !s.people[0].fledRound);
    b.spirit[0] = STEADY;
    value = 1;
    r.check(0,12,ENEMY_LOST,0,3);
    assert(b.spirit[0] == CONFIDENT);
    assert(hit::preview(b,0,57,9,60).read(b,SKILL) == 88);
    assert(morale::threshold(-1) == 0 && morale::threshold(120) == 95);
    // More adjacent enemies than previously in this round, then no repeat.
    b.positions[12] = 55;
    b.positions[13] = 67;
    assert(b.rebuild());
    r.entered(13,false);
    assert(history.rows[0].cause == ENCIRCLED && history.rows[0].chance == 95);
    const int count = history.count;
    r.entered(13,false);
    assert(history.count == count);
    b.positions[0] = 52;
    assert(b.rebuild());
    r.entered(0,false);
    assert(b.spirit[0] == BREAKING && history.rows[0].cause == MAP_EDGE);
}

using Bytes = std::vector<unsigned char>;
Bytes save() {
    const auto *ptr = savePtr();
    return {ptr,ptr+saveSize()};
}
void import(const Bytes& data, bool valid = true) {
    std::memcpy(savePtr(),data.data(),data.size());
    assert(restore(int(data.size())) == valid);
}
void reject(Bytes data, int offset, unsigned value) {
    const auto before = save();
    auto write = [&](int pos, unsigned word) {
        for (int i = 0; i < 4; ++i) data[pos+i] = (word >> (8*i)) & 255;
    };
    write(offset,value);
    unsigned hash = 2166136261u;
    for (unsigned i = 0; i < data.size()-4; ++i) hash = (hash ^ data[i])*16777619u;
    write(int(data.size())-4,hash);
    import(data,false);
    assert(before == save());
}

void exercise(int fromRound, std::FILE* out) {
    start(42,TACTICAL);
    assert(read(OUTCOME) == ONGOING && !read(AUTOMATIC));
    const auto initial = save();
    assert(!act(RETREAT,1,0,0) && !act(RETREAT,0,1,0));
    assert(!act(AUTO_STEP,0,0,0) && initial == save());
    int steps = 0, evacuated = 0, lost = 0;
    bool panic = false, rallied = false, issued = false;
    while (read(OUTCOME) == ONGOING) {
        assert(++steps <= 400 && read(QUEUE_SIZE));
        const int actor = read(ACTIVE);
        const int cmd = read(AUTOMATIC) ? AUTO_STEP : read(ROUND) >= fromRound ? RETREAT : END_TURN;
        if (cmd == RETREAT) {
            assert(!issued);
            issued = true;
        }
        if (cmd == AUTO_STEP) {
            assert(!act(RETREAT,actor,0,0) && !act(WAIT,actor,0,0));
            assert(!act(END_TURN,actor,0,0) && !act(MOVE,actor,35,0));
            if (unit(actor,MORALE) == FLEEING) assert(!unit(actor,CONTROLLABLE));
        }
        const auto before = save();
        assert(act(cmd,actor,0,0));
        assert(bool(read(WITHDRAWING)) == issued);
        for (int i = 0; i < read(CHECKS) && readGame(CHECK,i,SEQUENCE) == steps; ++i) {
            const int a = int(readGame(CHECK,i,AFTER));
            panic |= a == FLEEING;
            rallied |= a == WAVERING && readGame(CHECK,i,CAUSE) == RECOVER;
        }
        const auto after = save();
        assert(std::fwrite(after.data(),1,after.size(),out) == after.size());
        import(before);
        assert(act(cmd,actor,0,0) && save() == after);
        import(after);
        assert(save() == after);
    }
    assert(read(OUTCOME) == RETREATED && read(ACTIVE) == -1 && read(QUEUE_SIZE) == 0);
    for (int i = 0; i < field::crew; ++i) {
        assert(unit(i,CELL) == -1 && unit(i,FINISHED) && !unit(i,CONTROLLABLE));
        evacuated += unit(i,EVACUATED);
        lost += !unit(i,HP);
    }
    assert(evacuated + lost == field::crew && evacuated);
    const auto final = save();
    assert(!act(SELECT,0,0,0) && !act(AUTO_STEP,-1,0,0) && final == save());
    constexpr int equipment = (1 + field::units*gear::Loadout::words + 64)*4;
    constexpr int v9 = perks::battleBytes + 4*growth::enemies + roster::Company::bytes(roster::ordinaryCapacity) + 8*64;
    const int countOffset = int(final.size()) - 4 - equipment - v9 - morale::Journal::bytes;
    reject(final,countOffset,65);
    if (fromRound == 1) assert(evacuated == field::crew && !lost);
    else {
        assert(lost && panic && rallied);
        reject(final,countOffset + 4*morale::Check::words,101);
    }
    start(42,TACTICAL);
    assert(initial == save());
    std::printf("Retreat in round %d: %d steps, %d safe, %d out, panic %d, recovery %d\n",
                fromRound,steps,evacuated,lost,panic,rallied);
}
}
int main() {
    formulas();
    auto* out = std::fopen("build/morale.snapshots","wb");
    assert(out);
    exercise(1,out);
    exercise(6,out);
    assert(!std::fclose(out));
}
