#include "api.h"
#include "roster.h"
#include "combat.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
int read(int key) { return int(readGame(GAME,0,key)); }
int person(int slot, int key) { return int(readGame(PERSON,slot,key)); }
int unit(int id, int key) { return int(readGame(UNIT,id,key)); }
using Bytes = std::vector<unsigned char>;
Bytes save() {
    auto* p = savePtr();
    return {p,p+saveSize()};
}
bool load(const Bytes& data) {
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
std::FILE* out;
void checkpoint() {
    auto before = save();
    assert(load(before) && save() == before);
    assert(std::fwrite(before.data(),1,before.size(),out) == before.size());
}
void reject(int word, unsigned value) {
    const auto before = save();
    auto bad = before;
    auto put = [&](int pos,unsigned x) {
        for (int i = 0; i < 4; ++i) bad[pos+i] = x >> (8*i);
    };
    put(word*4,value);
    unsigned hash = 2166136261u;
    for (unsigned i = 0; i < bad.size()-4; ++i) hash = (hash ^ bad[i])*16777619u;
    put(int(bad.size())-4,hash);
    assert(bad != before && !load(bad) && save() == before);
}

void rules() {
    int weight[4]{};
    for (int roll = 1; roll <= 100; ++roll) ++weight[roster::starCount(roll)];
    assert(weight[1] == 60 && weight[2] == 30 && weight[3] == 10);
    // All three rows and four columns in Р1, without statistical tolerance.
    const int low[] = {2,2,2,3,1,2,1,2};
    const int ld[] = {0,1,2,2}, hd[] = {2,2,2,3};
    for (int a = 0; a < ATTRIBUTE_COUNT; ++a) {
        for (int n = 0; n <= 3; ++n) {
            const auto r = roster::increase(a,n);
            assert(r.low == low[a]+ld[n] && r.high == low[a]+hd[n]);
        }
    }
    // A larger test hull is not a change to the default capacity or line.
    roster::Roster<21> extension{};
    auto first = [](int sides){ assert(sides > 0); return 1; };
    extension.reset(FOUNDERS,first,false);
    field::Board board{};
    field::fixture(board);
    turns::Schedule queue{};
    assert(!extension.deploy(board,queue));
    while (extension.count < 20) assert(extension.enlist(REFUGEE,0,first));
    assert(!extension.enlist(INTERN,0,first));
    extension.capacity = 21;
    assert(extension.enlist(INTERN,0,first) && extension.at(20).id == 20 && extension.deployed() == 12);
    assert(extension.swap(20,0) && extension.at(0).id == 20 && extension.at(20).id == 0);
    for (const auto& m : extension.members) {
        assert(m.valid(false));
        if (m.background == REFUGEE) assert(!m.stars[HEALTH]);
        for (int a = 0; a < ATTRIBUTE_COUNT; ++a)
            for (int r = 0; r < 10; ++r) assert(m.gain(a,r) == m.read(a,GAIN_MIN));
    }
    // Both actor and defender must use the profile at their current slot.
    assert(extension.deploy(board,queue));
    const hit::Attempt contact{0,54,53,53,1,CONTACT,1,0};
    assert(contact.read(board,SKILL,ATTACKED) == extension.at(0).value(CLOSE_SKILL));
    assert(contact.read(board,DEFENSE,ATTACKED) == extension.at(1).value(CLOSE_DEFENSE));
    const hit::Attempt redirected{0,54,53,62,12,PULSE,0,1,STEADY,STEADY,1,STEADY};
    assert(redirected.read(board,SKILL,ATTACKED) == extension.at(0).value(RANGE_SKILL));
    assert(redirected.read(board,DEFENSE,ATTACKED) == 0);
    assert(redirected.read(board,AIM_CHANCE,ATTACKED) ==
           extension.at(0).value(RANGE_SKILL)-extension.at(1).value(RANGE_DEFENSE));
}

void company() {
    assert(startCrew(42,FOUNDERS));
    assert(read(SCENARIO) == COMPANY && read(CREW_COUNT) == 3 && read(ROSTER_COUNT) == 3);
    assert(read(ROSTER_LIMIT) == 20 && read(BATTLE_LIMIT) == 12 && read(CAN_REORDER));
    const auto initial = save();
    assert(!startCrew(0,-1) && !restartEncounter(42,REEF,0) && !act(REORDER,1,3,0));
    assert(!act(MOVE,0,55,0) && person(3,HP) == -1 && initial == save());
    checkpoint();
    assert(act(REORDER,0,2,0) && act(PREPARE,2,BACKUP,0));
    assert(person(2,PERSON_ID) == 0 && personItem(2,MODULE,SERIAL) == 1);
    checkpoint();
    const auto changed = save();
    start(0,ORBIT);
    assert(!act(REORDER,0,1,0) && attributeInfo(0,HEALTH,VALUE) == -1);
    assert(load(changed) && save() == changed);
    assert(startCrew(42,FOUNDERS) && save() == initial);
    assert(startCrew(43,FOUNDERS) && save() != initial);
}

void formation() {
    assert(startCrew(42,TRAINING));
    assert(read(CREW_COUNT) == 12 && read(ROSTER_COUNT) == 20 && read(CAN_REORDER));
    assert(read(ROSTER_ORIGIN) == TRAINING && !read(USED_CHARGES));
    assert(person(11,HP) == 36 && person(11,MAX_HP) == 60 && person(12,HP) == 66);
    const auto initial = save();
    assert(!act(REORDER,-1,12,0) && !act(REORDER,0,20,0) && !act(REORDER,3,3,0));
    assert(!act(PREPARE,11,SUIT,0) && !act(PREPARE,0,SPARE,0) && !act(PREPARE,12,SPARE,1));
    assert(attributeInfo(0,8,VALUE) == -1 && personItem(20,MODULE,SERIAL) == -1 && initial == save());
    const int rosterStart = (saveSize()-4-perks::battleBytes-4*growth::enemies-8*combat::Journal::limit-roster::Company::bytes(20))/4;
    const int member = rosterStart+6;
    reject(rosterStart+2,21); // invalid size
    reject(member-1,1);       // duplicate slot
    reject(member,1);         // duplicate id
    reject(member+1,99);      // unknown background
    reject(member+14,4);      // four stars
    reject(member+22,0);      // impossible first offer
    reject(member+31,0);      // impossible last offer
    reject(member+32,6);      // stolen serial
    checkpoint();
    assert(act(PREPARE,12,BACKUP,0) && act(PREPARE,12,SPARE,0));
    assert(act(REORDER,11,12,0) && act(REORDER,0,1,0));
    assert(read(ACTIVE) == 1 && read(FOCUS) == 1 && read(SELECTED) == unit(1,CELL));
    assert(person(12,PERSON_ID) == 11 && person(12,HP) == 36);
    assert(unit(11,PERSON_ID) == 12 && unit(11,MAX_HP) == 66 && unit(11,HP) == 66);
    assert(unit(11,RESOLVE) == 43 && unit(11,BASE_INITIATIVE) == 103);
    assert(unit(11,MAX_FATIGUE) == 87 && unit(11,LOAD) == 19);
    assert(unit(11,CHARGES) == 10 && !unit(11,CHARGES_USED) && !read(USED_CHARGES));
    assert(itemInfo(11,SPARE,CONDITION) == 7 && itemInfo(11,MODULE,SERIAL) == 109);
    assert(unit(11,AVAILABLE_ACTIONS) == (1<<FOCUSED));
    checkpoint();
    assert(restartEncounter(99,DECK,12));
    assert(read(ACTIVE) == 1 && unit(11,PERSON_ID) == 12 && itemInfo(11,MODULE,SERIAL) == 109);
    checkpoint();
    assert(act(WAIT,1,0,0));
    const auto moved = save();
    assert(!read(CAN_REORDER) && !act(PREPARE,0,BACKUP,0) && !act(REORDER,11,12,0) && moved == save());
    checkpoint();
    // End every player turn. Enemies exercise both defenses, HP, resolve
    // and damage journals. Read, reload and verify each intermediate state.
    bool defended = false, tested = false;
    while (!read(OUTCOME)) {
        const int actor = read(ACTIVE);
        assert(read(REVISION) < 1000 && act(read(AUTOMATIC) ? AUTO_STEP : END_TURN,actor,0,0));
        checkpoint();
        if (read(ATTEMPTS) && readGame(ACTION,0,SEQUENCE) == read(REVISION)) {
            const int target = int(readGame(ACTION,0,VICTIM));
            if (target >= 0 && target < 12 && unit(target,MORALE) == STEADY) {
                const int attr = readGame(ACTION,0,ACTION_TYPE) ? RANGE_DEFENSE : CLOSE_DEFENSE;
                if (readGame(ACTION,0,DEFENSE) == attributeInfo(target,attr,VALUE) &&
                    readGame(ACTION,0,DEFENSE) > 0) defended = true;
            }
        }
        if (read(CHECKS)) {
            const int who = int(readGame(CHECK,0,ACTOR));
            if (who < 12 && readGame(CHECK,0,BEFORE) == STEADY) {
                assert(readGame(CHECK,0,RESOLVE) == attributeInfo(who,WILL,VALUE));
                tested = true;
            }
        }
    }
    assert(defended && tested && read(OUTCOME) == DEFEAT && person(12,HP) == 36);
    assert(restartEncounter(42,REEF,0) && person(11,HP) == 66 && unit(11,CHARGES) == 10);
    checkpoint();
    assert(startCrew(42,TRAINING) && save() == initial);
}
}
int main() {
    out = std::fopen("build/roster.snapshots","wb");
    assert(out);
    rules();
    company();
    formation();
    assert(!std::fclose(out));
    std::puts("Roster C++: Р1 ranges, 10 offers, identities, gear, crew sizes, battle, saves OK");
}
