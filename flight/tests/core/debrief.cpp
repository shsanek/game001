#include "debrief.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <set>
#include <vector>

namespace {
int read(int key) { return int(readGame(GAME,0,key)); }
int person(int slot,int key) { return int(readGame(PERSON,slot,key)); }
int cargo(int id,int key) { return int(readGame(CARGO,id,key)); }
void command(int cmd,int a=0,int b=0) { assert(act(cmd,a,b,0)); }
using Snapshot = std::vector<unsigned char>;
Snapshot snapshot() {
    const auto *p = savePtr();
    return {p,p+saveSize()};
}
void restoreSnapshot(const Snapshot& data) {
    std::memcpy(savePtr(),data.data(),data.size());
    assert(restore(int(data.size())) && snapshot() == data);
}
FILE *out;
void compare() {
    const auto s = snapshot();
    restoreSnapshot(s);
    assert(std::fwrite(s.data(),1,s.size(),out) == s.size());
}

void storeChecks() {
    debrief::Cargo hold{};
    assert(hold.valid() && hold.canDepart());
    assert(hold.read(-1,SERIAL) == -1 && hold.read(0,SERIAL) == -1);
    // Two different encounters using the same pirate fixture give different
    // persistent serials. Exchanging a backup preserves its real item kind.
    turns::Schedule queue{};
    queue.reset();
    gear::Drop drops[field::units][SLOT_COUNT]{};
    queue.people[field::crew].gear.exchange(BACKUP);
    drops[field::crew][MODULE] = {TROPHY,80,0,0};
    hold.collect(queue,drops,1);
    hold.collect(queue,drops,1);
    assert(hold.valid() && hold.read(0,KIND) == LENS && hold.read(0,SERIAL) != hold.read(1,SERIAL));
    hold.items[0].condition = 11;
    assert(!hold.valid());
    hold.items[0].condition = 80;
    hold.items[0].source = -1;
    assert(!hold.valid());
    hold.items[0].source = 0;
    roster::Company squad{};
    squad.reset(VOYAGE,[](int){return 1;},true);
    assert(hold.valid() && !hold.valid(squad));
    hold.items[1].source = 0;
    assert(!hold.valid());
    hold.count = hold.limit-field::units*SLOT_COUNT;
    assert(hold.canDepart());
    ++hold.count;
    assert(hold.canDepart());
    hold.count=hold.limit-1;
    assert(hold.canDepart());
    drops[0][MODULE]={RECOVERED,70,0,0};
    int next=7;
    hold.collect(queue,drops,1,&next);
    assert(hold.count==hold.limit && hold.canDepart() && next==7);
    assert(hold.items[hold.count-1].source==queue.people[0].gear.items[MODULE].serial);
    debrief::Cargo::Space space{2,debrief::Cargo::expandedLimit};
    assert(!space.take(MOD_TICK,true) && space.free==2);
    assert(space.take(DUPLEX,true) && space.free==1);
    space.next=debrief::Cargo::serialLimit-field::units*SLOT_COUNT;
    assert(!space.take(DUPLEX,true) && space.free==1);
    assert(space.take(DUPLEX,false) && space.free==0);
    const int count = hold.count;
    hold.collect(queue,drops,1);
    assert(hold.count == count);
    hold.count = hold.limit+1;
    assert(!hold.valid() && !hold.canDepart());
}

void fight(bool withdraw) {
    if (withdraw) command(RETREAT,read(ACTIVE));
    while (!read(OUTCOME)) {
        assert(read(REVISION)<1024);
        const int actor = read(ACTIVE);
        if (read(AUTOMATIC)) {
            command(AUTO_STEP,actor);
            continue;
        }
        int target = -1;
        double best = -1;
        for (int id=read(BATTLE_LIMIT); id<read(UNITS); ++id) {
            const int cell = int(readGame(UNIT,id,CELL));
            if (previewAttack(actor,cell) && actionInfo(PROBABILITY)>best) {
                best = actionInfo(PROBABILITY);
                target = cell;
            }
        }
        if (target>=0) command(ATTACK,actor,target);
        else command(END_TURN,actor);
    }
}
struct Item {
    int serial,kind,amount;
    bool operator==(const Item& b) const { return serial==b.serial && kind==b.kind && amount==b.amount; }
};
Item stored(int i) { return {cargo(i,SERIAL),cargo(i,KIND),cargo(i,CONDITION)}; }
Item personal(int i,int slot) {
    return {personItem(i,slot,SERIAL),personItem(i,slot,KIND),personItem(i,slot,CONDITION)};
}
std::vector<int> medical(int i) {
    std::vector<int> values;
    for (int n=0; n<person(i,INJURY_COUNT); ++n)
        for (int k : {INJURY_TYPE,DAYS_LEFT,PERMANENT}) values.push_back(injuryInfo(i,n,k));
    return values;
}
void battle(unsigned seed,int result) {
    const int before=read(CARGO_COUNT);
    assert(read(CAN_DEPART) && restartEncounter(seed,REEF,0));
    compare();
    assert(!act(RETURN_CREW,0,0,0) && !restartEncounter(42,DECK,0));
    fight(result==RETREATED);
    assert(read(OUTCOME)==result && read(CARGO_COUNT)==before);
    compare();
    const auto report=snapshot();
    int lost=0,rescued=0;
    std::vector<int> survivors,hp,xp,played;
    std::vector<std::vector<int>> injuries;
    std::vector<Item> kits,chest;
    for (int i=0; i<before; ++i) chest.push_back(stored(i));
    for (int i=0; i<read(ROSTER_COUNT); ++i) {
        if (person(i,FATE)==LOST) { ++lost; continue; }
        if (person(i,FATE)==RESCUED) ++rescued;
        if (i>=read(CREW_COUNT)) assert(!person(i,BATTLE_XP));
        survivors.push_back(person(i,PERSON_ID));
        hp.push_back(person(i,RETURN_HP));
        xp.push_back(person(i,XP));
        played.push_back(person(i,BATTLES));
        injuries.push_back(medical(i));
        for (int slot=0; slot<SLOT_COUNT; ++slot) kits.push_back(personal(i,slot));
    }
    for (int i=0; i<read(UNITS); ++i) {
        if (i>=read(CREW_COUNT) && i<read(BATTLE_LIMIT)) continue;
        for (int slot=0; slot<SLOT_COUNT; ++slot) {
            const auto disposition=itemInfo(i,slot,DISPOSITION);
            if (disposition!=RECOVERED && disposition!=TROPHY) continue;
            const int serial = disposition==RECOVERED ? itemInfo(i,slot,SERIAL) :
                debrief::Cargo::trophyBase+int(chest.size());
            chest.push_back({serial,itemInfo(i,slot,KIND),itemInfo(i,slot,RECOVERED_CONDITION)});
        }
    }
    if (result==VICTORY) {
        assert(lost && rescued && read(TROPHIES) && read(RETURNED));
    } else assert(!read(RETURNED) && !read(TROPHIES));
    assert(int(chest.size())==before+read(RETURNED)+read(TROPHIES));
    assert(!act(RETURN_CREW,1,0,0) && !act(RETURN_CREW,0,1,0) && !act(RETURN_CREW,0,0,1));
    assert(!act(AUTO_STEP,-1,0,0) && snapshot()==report);
    command(RETURN_CREW);
    assert(read(SCENARIO)==COMPANY && read(ROSTER_COUNT)==int(survivors.size()));
    assert(read(CARGO_COUNT)==int(chest.size()) && cargo(read(CARGO_COUNT),KIND)==-1);
    compare();
    const auto returned=snapshot();
    std::set<int> serials,persons;
    for (int i=0; i<read(CARGO_COUNT); ++i) {
        assert(stored(i)==chest[i]);
        assert(serials.insert(cargo(i,SERIAL)).second);
    }
    for (int i=0; i<read(ROSTER_COUNT); ++i) {
        assert(person(i,PERSON_ID)==survivors[i] && persons.insert(survivors[i]).second);
        assert(person(i,HP)==hp[i] && person(i,XP)==xp[i] && person(i,BATTLES)==played[i]);
        assert(medical(i)==injuries[i]);
        for (int slot=0; slot<SLOT_COUNT; ++slot) {
            assert(personal(i,slot)==kits[i*SLOT_COUNT+slot]);
            assert(serials.insert(personal(i,slot).serial).second);
        }
    }
    for (int i=0; i<3; ++i) {
        assert(!act(RETURN_CREW,0,0,0) && snapshot()==returned);
        restoreSnapshot(report);
        command(RETURN_CREW);
        assert(snapshot()==returned);
        restoreSnapshot(returned);
    }
    std::printf("Debrief C++: %d, lost %d, rescued %d, roster %d, cargo %d\n",
                result,lost,rescued,read(ROSTER_COUNT),read(CARGO_COUNT));
}
}
int main() {
    storeChecks();
    out=std::fopen("build/debrief.snapshots","wb");
    assert(out && startCrew(42,VOYAGE));
    for (int i=0; i<11; ++i) command(PREPARE,i,BACKUP);
    compare();
    battle(12,VICTORY);
    command(REST_DAY);
    for (int i=0; i<read(CREW_COUNT); ++i)
        if (personItem(i,BACKUP,KIND)==LENS) command(PREPARE,i,BACKUP);
    battle(0,DEFEAT);
    assert(read(CREW_COUNT)<read(BATTLE_LIMIT));
    battle(42,RETREATED);
    assert(!std::fclose(out));
}
