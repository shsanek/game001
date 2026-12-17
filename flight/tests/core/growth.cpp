#include "roster.h"
#include "combat.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
int read(int k) { return int(readGame(GAME,0,k)); }
int person(int slot,int k) { return int(readGame(PERSON,slot,k)); }
using Bytes = std::vector<unsigned char>;
Bytes save() {
    auto* p = savePtr();
    return {p,p+saveSize()};
}
bool load(const Bytes& data) {
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
void put(Bytes& data,int index,unsigned value) {
    for (int i = 0; i < 4; ++i) data[index+i] = value >> (8*i);
}
void sign(Bytes& data) {
    unsigned hash = 2166136261u;
    for (unsigned i = 0; i < data.size()-4; ++i) hash = (hash ^ data[i])*16777619u;
    put(data,int(data.size())-4,hash);
}
std::FILE* out;
void checkpoint() {
    const auto bytes = save();
    assert(load(bytes) && bytes == save());
    assert(std::fwrite(bytes.data(),1,bytes.size(),out) == bytes.size());
}
void shares() {
    using namespace growth;
    static_assert(share(150,12,true) == 40*scale && share(150,12,false) == 10*scale);
    static_assert(share(150,1,true) == 150*scale);
    for (int size = 1; size <= field::crew; ++size)
        for (int n : {1,25,150,151})
            assert(share(n,size,true)+(size-1)*share(n,size,false) == n*scale);
    assert(!share(10,0,true));
    static_assert(Modifiers{3}.apply(40*scale) == 34);
    static_assert(Modifiers{1}.apply(1000*scale) == 595);
    static_assert(Modifiers{2}.apply(1000*scale) == 722);
    static_assert(Modifiers{3,110}.apply(1000*scale) == 935);
    static_assert(Modifiers{3,100,120}.apply(1000*scale) == 1020);
    static_assert(Modifiers{3,100,100,true}.apply(1000*scale) == 935);
    static_assert(Modifiers{3,100,100,false,85,150}.apply(1000*scale) == 1083);

    turns::Schedule queue{};
    queue.reset();
    Ledger ledger{};
    const auto award = [&](int id) { return ledger.credit(id,queue,[](int){return 150;}); };
    const auto finish = [&](int victim, int by) {
        queue.people[victim].vitals.hp = 0;
        queue.people[victim].gear.eliminatedBy = by;
        ledger.record(victim,queue);
    };
    finish(12,1);
    assert(award(1).raw == 40*scale && award(1).finishes == 1 && award(0).raw == 10*scale);
    assert(!award(12).raw && !award(-1).raw);
    queue.people[1].evacuated = true;
    finish(0,12);
    finish(13,2);
    ledger.record(13,queue);
    finish(14,15); // Friendly loss on the opposing team.
    assert(award(0).raw == 10*scale && award(1).raw == 40*scale);
    assert(award(2).raw == 52*scale && award(2).finishes == 1 && award(3).raw == 22*scale);
    assert(ledger.valid(queue));
    ledger.eligible[1] ^= 1u<<2;
    assert(!ledger.valid(queue));
}
void thresholds() {
    const int expected[] = {0,0,200,500,1000,2000,3500,5000,7000,9000,12000,15000,19000,24000};
    for (int rank = 1; rank <= 33; ++rank) {
        const int xp = growth::threshold(rank);
        if (rank <= 13) assert(xp == expected[rank]);
        if (rank > 11) assert(xp-growth::threshold(rank-1) == 4000+1000*(rank-12));
        if (rank > 1) assert(growth::levelFor(xp-1) == rank-1);
        assert(growth::levelFor(xp) == rank);
    }
    assert(growth::threshold(33) == 334000 && growth::threshold(34) == -1);
    roster::Company team{};
    team.reset(TRAINING,[](int){return 1;},true);
    auto& m = team.at(11);
    assert(m.earn(199) == 199 && !m.raise(7) && !m.earn(-10));
    assert(m.earn(1) == 1 && m.level == 2 && m.raise(7));
    assert(m.value(HEALTH)-m.hp == 24);
    assert(m.earn(0x7fffffff) == 333800 && !m.earn(1) && m.level == 33);
    auto& veteran = team.at(2);
    assert(veteran.earn(14999) == 14999 && veteran.level == 10);
    for (int i=0;i<9;++i) assert(veteran.raise(7));
    assert(veteran.perks.points(veteran.level) == 9 && !veteran.raise(7));
    assert(veteran.earn(1) == 1 && veteran.level == 11);
    assert(veteran.perks.points(veteran.level) == 10 && veteran.raise(7));
    assert(veteran.earn(3999) == 3999 && veteran.level == 11 && !veteran.raise(7));
    assert(veteran.earn(1) == 1 && veteran.level == 12);
    const int hp = veteran.hp;
    assert(veteran.perks.points(veteran.level) == 10 && veteran.raise(7) && veteran.hp == hp+1);
    assert(team.valid(TRAINING));
}
void migration() {
    for (int kind : {TRAINING,FOUNDERS}) {
        assert(startCrew(42,kind));
        const auto initial = save();
        auto old = initial;
        const int count = read(ROSTER_COUNT);
        const int extra = kind == TRAINING ? perks::battleBytes + 4*growth::enemies : 0;
        old.erase(old.end()-4-extra,old.end()-4);
        const int journal = kind == TRAINING ? 8*combat::Journal::limit : 0;
        const int extension = roster::Company::bytes(count)-roster::Company::bytes(count,true);
        old.erase(old.end()-4-journal-extension,old.end()-4-journal);
        put(old,4,kind == TRAINING ? 9 : 10);
        sign(old);
        assert(load(old) && save() == initial);
    }
}
void veterans() {
    // Test-only COMPANY fixture. Only the test can synthesize earned ranks.
    // The exported game commands cannot set XP or replace a stored offer.
    assert(startCrew(42,FOUNDERS));
    assert(!exercise());
    auto fixture = save();
    constexpr int first = 16+6*4;
    put(fixture,first+3*4,33);
    put(fixture,first+4*4,334000);
    sign(fixture);
    assert(load(fixture));
    checkpoint();
    for (int i=0; i<32; ++i) {
        assert(person(0,UNSPENT_RANKS)==32-i && person(0,PERK_POINTS)==10);
        const int amount = attributeInfo(0,HEALTH,GAIN);
        if (i>=10) for (int a=0;a<8;++a) assert(attributeInfo(0,a,GAIN)==1);
        const int before=person(0,MAX_HP);
        assert(act(RAISE,0,7,0) && person(0,MAX_HP)==before+amount);
        checkpoint();
    }
    assert(!person(0,UNSPENT_RANKS) && !act(RAISE,0,7,0) && !attributeInfo(0,SPEED,GAIN));
    const auto complete = save();
    for (int off : {first+3*4,first+4*4,first+6*4,16+roster::Company::bytes(3,true)}) {
        auto corrupted = complete;
        put(corrupted,off,0);
        sign(corrupted);
        assert(!load(corrupted) && save()==complete);
    }
    for (int rank : {10,11,12,13}) {
        put(fixture,first+3*4,rank);
        put(fixture,first+4*4,growth::threshold(rank));
        sign(fixture);
        assert(load(fixture) && person(0,PERK_POINTS)==(rank==10?9:10));
        checkpoint();
    }
}
void training() {
    assert(startCrew(42,TRAINING));
    assert(!act(RAISE,4,7,0) && !act(LEARN_PERK,4,PERK_ARCHIVE,0));
    const int offered = attributeInfo(4,HEALTH,GAIN);
    for (int i=1;i<=3;++i) {
        assert(exercise() && read(CAN_REORDER));
        assert(person(4,BATTLES)==i && attributeInfo(4,HEALTH,GAIN)==offered);
        for (int slot=12;slot<20;++slot) {
            assert(!person(slot,XP) && !person(slot,BATTLES) && !person(slot,FINISHES));
        }
        checkpoint();
    }
    const auto before=save();
    assert(person(4,XP)==208 && person(4,RANK)==2 && person(4,PERK_POINTS)==1 && person(4,UNSPENT_RANKS)==1);
    for (int mask : {-1,0,1,3,15,259}) assert(!act(RAISE,4,mask,0));
    assert(!act(RAISE,4,7,1) && !act(RAISE,12,7,0) && save()==before);
    const int health=person(4,HP);
    assert(act(RAISE,4,7,0) && !act(RAISE,4,7,0));
    assert(person(4,HP)==health+offered && readGame(UNIT,4,HP)==health+offered);
    assert(act(LEARN_PERK,4,PERK_ARCHIVE,0) && !person(4,PERK_POINTS));
    checkpoint();
    const int finishes=person(4,FINISHES);
    assert(act(REORDER,4,15,0) && exercise() && person(15,XP)==208 && person(15,FINISHES)==finishes);
    assert(person(4,BATTLES)==1 && person(15,BATTLES)==3 && perkInfo(15,PERK_ARCHIVE,PERK_KNOWN)==1);
    checkpoint();
    assert(act(END_TURN,read(ACTIVE),0,0));
    const auto live = save();
    assert(!exercise() && !act(RAISE,15,7,0) && save()==live);
}
}
int main() {
    out=std::fopen("build/growth.snapshots","wb");
    assert(out);
    shares();
    thresholds();
    migration();
    veterans();
    training();
    assert(!std::fclose(out));
    std::puts("Growth C++: exact shares, modifiers, eligibility, migration, 32 choices and training OK");
}
