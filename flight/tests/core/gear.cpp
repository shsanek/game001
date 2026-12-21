#include "legacy.h"
#include "combat.h"
#include "pirates.h"
#include "roster.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
int read(int key) { return int(readGame(GAME,0,key)); }
int unit(int id, int key) { return int(readGame(UNIT,id,key)); }
using Bytes = std::vector<unsigned char>;
Bytes save() {
    const auto* ptr = savePtr();
    return {ptr,ptr+saveSize()};
}
bool load(const Bytes& data) {
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
void sign(Bytes& data) {
    unsigned hash = 2166136261u;
    for (unsigned i = 0; i < data.size()-4; ++i) hash = (hash ^ data[i])*16777619u;
    for (int i = 0; i < 4; ++i) data[data.size()-4+i] = hash >> (8*i);
}
std::FILE* out;
void compare() {
    const auto before = save();
    assert(load(before) && save() == before);
    assert(std::fwrite(before.data(),1,before.size(),out) == before.size());
}
void rules() {
    auto kit = gear::fixture(0);
    assert(kit.load() == 20 && kit.after(BACKUP) == 19);
    assert(gear::fixture(11).reason(BACKUP,4,59,80) == TIRED);
    assert(gear::fixture(11).reason(BACKUP,4,58,80) == READY);
    field::Board b{};
    for (auto& pos : b.positions) pos = -1;
    b.positions[0] = 54;
    b.positions[12] = 55;
    assert(b.rebuild());
    auto controls = [&]{ return movement::controllers(b,12,55,movement::dockControl); };
    assert(controls() == 1);
    kit.exchange(BACKUP);
    kit.control(b,0);
    assert(!controls());
    assert(hit::preview(b,0,55,9,60,&kit).reason == NO_CONTACT);
    kit.exchange(BACKUP);
    kit.control(b,0);
    kit.items[BATTERY].condition = 0;
    assert(hit::preview(b,0,55,9,60,&kit).reason == READY);
    b.positions[12] = 57;
    assert(b.rebuild());
    assert(hit::preview(b,0,57,9,60,&kit).reason == EMPTY_CELL);
    kit.exchange(SPARE);
    assert(hit::preview(b,0,57,9,60,&kit).reason == READY);
    assert(kit.reason(SPARE,9,0,80) == EMPTY_CELL);
    assert(kit.strain(49) == 0 && kit.strain(50) == 3);
    kit.items[MODULE].condition = 2;
    assert(kit.strain(100) == 2 && !kit.actions());
    kit.control(b,0);
    assert(hit::preview(b,0,57,9,60,&kit).reason == BROKEN_MODULE);
    kit.exchange(BACKUP);
    assert(kit.reason(BACKUP,9,0,80) == BROKEN_MODULE);
    assert(hit::preview(b,0,57,6,20,&kit).reason == NO_AP);
    assert(hit::preview(b,0,57,7,19,&kit).reason == TIRED);
    const auto focus = hit::preview(b,0,57,7,20,&kit);
    assert(focus.reason == READY && focus.read(b,PROBABILITY) == 86 && focus.read(b,MAX_RANGE) == 7);
    turns::Schedule queue{};
    queue.reset();
    queue.line[0] = 12;
    queue.people[12].gear.items[BATTERY].condition = 0;
    const auto d = pirates::choose(b,queue);
    assert(d.cmd == EQUIP && d.destination == SPARE);
    auto drop = [](int slot, int n, int roll) {
        return gear::classify(false,true,true,VICTORY,slot,n,100,
                              [&](int sides){ return sides == 100 ? roll : 1; });
    };
    assert(drop(MODULE,11,1).disposition == FORFEIT);
    assert(drop(MODULE,12,90).disposition == TROPHY);
    assert(drop(MODULE,12,91).disposition == FORFEIT);
    assert(drop(BACKUP,80,1).disposition == FORFEIT);
    assert(drop(HELMET,40,70).disposition == TROPHY);
    assert(drop(HELMET,40,71).disposition == FORFEIT);
    assert(drop(SUIT,66,50).condition == 66 && drop(SUIT,67,50).condition == 35);
    assert(drop(SUIT,100,51).condition == 100);
    auto none = [](int){ assert(false); return 0; };
    assert(gear::classify(false,true,false,VICTORY,SUIT,100,100,none).disposition == FORFEIT);
    assert(gear::classify(true,true,false,VICTORY,SPARE,4,10,none).disposition == RECOVERED);
    assert(gear::classify(true,true,false,RETREATED,SPARE,4,10,none).disposition == FORFEIT);
    assert(gear::classify(false,false,false,VICTORY,HELMET,100,100,none).disposition == CARRIED);
}

void training() {
    start(42,TACTICAL);
    const auto initial = save();
    constexpr int v9 = perks::battleBytes + 4*growth::enemies + roster::Company::bytes(roster::ordinaryCapacity) + 8*combat::Journal::limit;
    constexpr int extra = v9 + 4*(1 + field::units*gear::Loadout::words + combat::Journal::limit);
    auto v8 = initial;
    v8.resize(v8.size()-v9);
    v8[4] = 8;
    sign(v8);
    assert(load(v8) && save() == initial);
    auto v7 = initial;
    v7.resize(v7.size()-extra);
    v7[4] = 7;
    sign(v7);
    assert(load(v7) && save() == initial);
    for (int i : {0, 1, 2, 3, 8, 16, 17}) {
        auto wrong = initial;
        wrong[wrong.size()-extra + i*4] = i == 3 ? 0 : i == 8 ? 9 : 101;
        sign(wrong);
        assert(!load(wrong) && save() == initial);
    }
    assert(itemInfo(-1,0,KIND) == -1 && itemInfo(0,SLOT_COUNT,KIND) == -1);
    assert(itemInfo(1,BACKUP,SWAP_REASON) == BAD_ACTOR);
    for (int s : {-1,0,2,3,4,5,6}) assert(!act(EQUIP,0,s,0));
    assert(!act(EQUIP,1,BACKUP,0) && !act(EQUIP,0,BACKUP,1) && save() == initial);
    assert(itemInfo(0,SPARE,SWAP_REASON) == SAME_CHARGE);
    assert(unit(0,AVAILABLE_ACTIONS) == 3 && unit(11,AVAILABLE_ACTIONS) == 2);
    assert(act(EQUIP,0,BACKUP,0));
    assert(itemInfo(0,MODULE,SERIAL) == 1 && itemInfo(0,BACKUP,SERIAL) == 0);
    assert(unit(0,LOAD) == 19 && unit(0,MAX_FATIGUE) == 61 && unit(0,AP) == 5);
    assert(unit(0,INITIATIVE) == 81 && unit(0,ORDER_INITIATIVE) == 80);
    assert(unit(0,AVAILABLE_ACTIONS) == 4 && !unit(0,FATIGUE));
    compare();
    const auto lens = save();
    assert(act(EQUIP,0,BACKUP,0) && unit(0,AP) == 1);
    assert(itemInfo(0,BACKUP,SWAP_REASON) == NO_AP && !act(EQUIP,0,BACKUP,0));
    assert(load(lens) && act(END_TURN,0,0,0));
    while (read(ACTIVE) != 0) {
        assert(read(REVISION) < 70);
        assert(act(read(AUTOMATIC) ? AUTO_STEP : END_TURN,read(ACTIVE),0,0));
    }
    const int cell = unit(14,CELL);
    assert(previewAttack(0,cell) && actionInfo(ACTION_TYPE) == FOCUSED);
    // The third pirate ends up behind one obstruction on the Reef.
    assert(cell == 86 && actionInfo(DISTANCE) == 7 && actionInfo(CHANCE) == 78);
    assert(actionInfo(OBSTRUCTIONS) == 1 && actionInfo(PASS_CHANCE) == 25 && actionInfo(PROBABILITY) == 19.5);
    assert(act(ATTACK,0,cell,0) && unit(0,CHARGES) == 9 && unit(0,AP) == 2);
    assert(readGame(ACTION,0,CHARGE_COST) == 1);
    compare();

    checkpoint("approach",42);
    const int prior = unit(0,FATIGUE);
    assert(act(ATTACK,0,63,0) && unit(0,CHARGES) == 9);
    assert(act(EQUIP,0,SPARE,0) && unit(0,CHARGES) == 10 && itemInfo(0,SPARE,CONDITION) == 9);
    assert(unit(0,CHARGES_USED) == 1 && unit(0,AP) == 1 && unit(0,FATIGUE) == prior + 15);
    compare();
    checkpoint("contact",0);
    assert(act(ATTACK,0,36,0) && itemInfo(0,MODULE,CONDITION) == 77);
    assert(itemInfo(15,SUIT,CONDITION) == 65 && itemInfo(15,HELMET,CONDITION) == 100);
    compare();
    checkpoint("reaction",0);
    assert(act(MOVE,0,47,0) && itemInfo(15,MODULE,CONDITION) == 77 && unit(15,CHARGES) == 10);
    compare();
    checkpoint("contact",6);
    assert(act(ATTACK,0,36,0) && itemInfo(15,MODULE,DISPOSITION) == LEFT_BEHIND);
    assert(unit(15,ELIMINATED_BY) == 0 && !read(TROPHIES));
    compare();
}

void outcome(bool fight) {
    start(42,TACTICAL);
    int swaps = 0;
    while (!read(OUTCOME)) {
        assert(read(REVISION) < 1000 && !read(TROPHIES) && !read(RETURNED));
        const int actor = read(ACTIVE);
        if (read(AUTOMATIC)) {
            if (read(AUTO_EQUIP) >= 0) ++swaps;
            assert(act(AUTO_STEP,actor,0,0));
            continue;
        }
        double best = -1;
        int target = -1;
        if (fight) for (int id = field::crew; id < field::units; ++id) {
            const int cell = unit(id,CELL);
            if (previewAttack(actor,cell) && actionInfo(PROBABILITY)>best) {
                best = actionInfo(PROBABILITY);
                target = cell;
            }
        }
        if (target >= 0) assert(act(ATTACK,actor,target,0));
        else assert(act(END_TURN,actor,0,0));
    }
    assert(swaps);
    int evacuated=0,fallen=0;
    for(int id=0;id<field::crew;++id){
        const bool dead=unit(id,HP)==0;
        evacuated+=unit(id,EVACUATED);
        fallen+=dead;
        for(int slot=MODULE;slot<SLOT_COUNT;++slot)
            assert(itemInfo(id,slot,DISPOSITION)==(dead ? (fight ? RECOVERED : FORFEIT) : CARRIED));
    }
    if (fight) {
        assert(read(OUTCOME)==VICTORY && read(ROUND)==23 && fallen==9 && !evacuated);
        assert(read(TROPHIES)==15 && read(RETURNED)==fallen*SLOT_COUNT && !read(LOST_ITEMS));
        assert(read(USED_CHARGES)==72);
    }else{
        assert(read(OUTCOME)==DEFEAT && read(ROUND)==12 && fallen==10 && evacuated==2);
        assert(read(LOST_ITEMS)==fallen*SLOT_COUNT && !read(TROPHIES) && !read(RETURNED));
        assert(!read(USED_CHARGES));
    }
    compare();
    for (int id = 0; id < field::units; ++id)
        for (int slot = MODULE; slot < SLOT_COUNT; ++slot)
            for (int key = SERIAL; key <= SALVAGE_ROLL; ++key) {
                const int value = itemInfo(id,slot,key);
                assert(std::fprintf(out,"%d ",value) > 0);
            }
    assert(std::fputc('\n',out) != EOF);
}
}
int main() {
    out = std::fopen("build/gear.snapshots","wb");
    assert(out);
    rules();
    training();
    outcome(false);
    outcome(true);
    assert(!std::fclose(out));
    std::puts("Gear C++: swaps, control, fatigue, wear, resources, migration, losses and loot OK");
}
