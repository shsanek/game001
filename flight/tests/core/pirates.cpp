#include "pirates.h"
#include <cassert>
#include <cstdio>
#include <initializer_list>

namespace {
int read(int key) { return int(readGame(GAME,0,key)); }
int unit(int id, int key) { return int(readGame(UNIT,id,key)); }
int log(int key) { return int(readGame(LOG,0,key)); }

// Small artificial boards test route costs and refused actions separately
// from the seeded scenario. Never change the live battle in these tests.
void cases() {
    field::Board b{};
    turns::Schedule s{};
    s.reset();
    for (auto& pos : b.positions) pos = -1;
    const int id = field::crew;
    s.cursor = 0;
    s.line[0] = id;
    auto& p = s.people[id];
    b.positions[0] = 52;
    b.positions[id] = 64;
    assert(b.rebuild());
    auto d = pirates::choose(b,s);
    assert(d.cmd == MOVE);
    movement::Path path{};
    assert(movement::preview(path,b,id,d.destination,p.ap,s.availableFatigue()));
    assert(path.steps == 4 && path.costs[0].ap == 8 && path.costs[0].fatigue == 16);
    assert(b.positions[id] == 64 && b.tiles[d.destination].occupant < 0);
    assert(p.ap == turns::allowance && p.fatigue == 0);

    // Every exit is blocked. No teleportation to a hypothetical position.
    for (int i = 0; i < 6; ++i) {
        const int to = field::adjacent(b.positions[id],i);
        if (to >= 0) b.tiles[to].cover = HIGH_COVER;
    }
    assert(pirates::choose(b,s).cmd == END_TURN);
    for (auto& tile : b.tiles) tile.cover = OPEN;
    b.positions[id] = 53;
    assert(b.rebuild());
    const auto contact = hit::action(false);
    p.ap = contact.ap;
    p.fatigue = turns::fixture(id).capacity()-contact.fatigue;
    d = pirates::choose(b,s);
    assert(d.cmd == ATTACK && d.destination == b.positions[0]);
    assert(hit::preview(b,id,d.destination,p.ap,s.availableFatigue()).reason == READY);
    --p.ap;
    assert(pirates::choose(b,s).cmd == END_TURN);
    ++p.ap;
    ++p.fatigue;
    assert(pirates::choose(b,s).cmd == END_TURN);
    p.fatigue = 0;
    b.spirit[id] = FLEEING;
    assert(pirates::choose(b,s).cmd == END_TURN);
    b.spirit[id] = STEADY;
    assert(b.remove(0));
    assert(pirates::choose(b,s).cmd == END_TURN);
    assert(b.remove(id));
    assert(pirates::choose(b,s).cmd == END_TURN);
    s.line[0] = 0;
    assert(pirates::choose(b,s).cmd == END_TURN);
}

// A simple test opponent picks a visible, legal action from the same
// previews as a click. This input script is not part of pirate behaviour.
int player(int actor) {
    double best = -1;
    int target = -1;
    for (int i = field::crew; i < field::units; ++i) {
        const int cell = unit(i,CELL);
        if (cell >= 0 && previewAttack(actor,cell) && actionInfo(PROBABILITY) > best) {
            best = actionInfo(PROBABILITY);
            target = cell;
        }
    }
    if (target >= 0) return act(ATTACK,actor,target,0);
    return act(END_TURN,actor,0,0);
}

int battle(unsigned seed, bool fight, std::FILE* out) {
    start(seed,TACTICAL);
    int attacks = 0, moves = 0, count = 0;
    while (read(OUTCOME) == ONGOING) {
        assert(++count <= 2000);
        const int id = read(ACTIVE), ap = unit(id,AP), round = read(ROUND);
        assert(field::validUnit(id) && unit(id,CELL) >= 0);
        if (read(AUTOMATIC)) {
            const bool pirate = id >= field::crew && unit(id,MORALE) != FLEEING;
            assert(!act(AUTO_STEP,id,1,0) && !act(AUTO_STEP,-1,0,0));
            assert(!act(END_TURN,id,0,0) && !act(WAIT,id,0,0));
            const int dest = read(AUTO_DESTINATION), swap = read(AUTO_EQUIP);
            if (swap >= 0) {
                assert(dest < 0 && itemInfo(id,swap,SWAP_REASON) == READY);
                assert(!act(EQUIP,id,swap,0));
            }
            const bool moving = dest >= 0 && readGame(TILE,dest,OCCUPANT) < 0;
            if (pirate && dest >= 0) {
                assert(moving ? previewPath(id,dest) : previewAttack(id,dest));
                assert(!act(moving ? MOVE : ATTACK,id,dest,0));
                if (moving) ++moves;
                else ++attacks;
            }
            assert(act(AUTO_STEP,id,0,0));
            if (pirate) {
                if (swap >= 0) assert(log(EVENT) == EQUIPPED && log(ITEM_SLOT) == swap);
                else if (dest < 0) assert(log(EVENT) == TURN_ENDED);
                else if (moving) {
                    assert(log(EVENT) == INTERRUPTED || (log(EVENT) == MOVED && log(TARGET) == dest));
                } else assert(log(EVENT) == ATTACKED);
            }
            if (pirate && id == read(ACTIVE) && round == read(ROUND)) {
                assert(unit(id,AP) < ap);
                assert(log(VALUE) == ap-unit(id,AP));
            }
        } else {
            assert(id < field::crew);
            assert(!act(AUTO_STEP,id,0,0));
            assert(fight ? player(id) : act(END_TURN,id,0,0));
        }
        assert(read(REVISION) == count);
        auto* bytes = savePtr();
        if (out) assert(std::fwrite(bytes,saveSize(),1,out) == 1);
        assert(restore(saveSize()));
    }
    assert(read(ACTIVE) == -1 && read(QUEUE_SIZE) == 0 && !read(AUTOMATIC));
    assert(moves && attacks);
    std::printf("Pirates: seed %u, %s, %d rounds, %d commands, outcome %d\n",
                seed,fight ? "active" : "passive",read(ROUND),count,read(OUTCOME));
    return read(OUTCOME);
}
} // namespace

int main() {
    cases();
    auto* out = std::fopen("build/pirates.snapshots","wb");
    assert(out);
    assert(battle(42,false,out) == DEFEAT);
    assert(battle(42,true,out) == VICTORY);
    assert(!std::fclose(out));
    for (unsigned seed : {0u,1u,11u,47u,~0u}) {
        assert(battle(seed,false,nullptr) == DEFEAT);
        battle(seed,true,nullptr);
    }
}
