#include "voyage.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
int read(int key) { return int(readGame(GAME,0,key)); }
int person(int slot, int key) { return int(readGame(PERSON,slot,key)); }
using Data = std::vector<unsigned char>;
Data save() {
    auto* p = savePtr();
    return {p,p+saveSize()};
}
bool load(const Data& data) {
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
std::FILE* out;
void checkpoint() {
    auto before = save();
    assert(load(before) && save()==before);
    assert(std::fwrite(before.data(),1,before.size(),out)==before.size());
}
void reject(int at, unsigned value) {
    const auto before = save();
    auto bad = before;
    auto put = [&](int pos,unsigned x) {
        for (int i=0; i<4; ++i) bad[pos+i] = x >> (8*i);
    };
    put(at,value);
    unsigned hash = 2166136261u;
    for (unsigned i=0; i<bad.size()-4; ++i) hash = (hash ^ bad[i])*16777619u;
    put(int(bad.size())-4,hash);
    assert(bad != before && !load(bad) && save() == before);
}

void rules() {
    using namespace injury;
    constexpr perks::Tree plain{}, fracture{perks::bit(PERK_FRACTURE)};
    static_assert(fracture.injuryLimit(9,20,false,false) == 0);
    static_assert(plain.injuryLimit(10,60,false,false) == 16);
    static_assert(fracture.injuryLimit(10,60,false,false) == 25);
    static_assert(fracture.injuryLimit(10,60,true,false) == 20);
    static_assert(fracture.injuryLimit(10,60,false,true) == 20);
    static_assert(fracture.injuryLimit(10,60,true,true) == 16);
    static_assert(fracture.injuryLimit(33,100,false,false) == 50);
    static_assert(!candidates(CONTACT,false,24,0));
    static_assert(!(candidates(CONTACT,true,59,0)&bit(SKULL_CRACK)));
    static_assert(candidates(CONTACT,true,60,0)&bit(SKULL_CRACK));
    static_assert(candidates(PULSE,true,25,0)==bit(FACE_BURN));
    static_assert(candidates(FOCUSED,false,50,bit(LEG_BURN))==bit(HAND_BURN));

    unsigned seen = 0;
    for (int action : {CONTACT,PULSE}) for (bool head : {false,true}) {
        const auto all = candidates(action,head,60,0);
        const int n = perks::count(all);
        for (int die=1; die<=n; ++die) {
            Record record{};
            int throws = 0;
            const int i = record.inflict(action,head,60,[&](int sides){
                if (!throws++) { assert(sides==n); return die; }
                return sides;
            });
            assert(i>=0 && throws==2 && !((seen & bit(i))) && record.valid());
            seen |= bit(i);
            assert(record.days[i]==injury::rules[i].maxDays);
            int medicine = record.days[i];
            while (medicine) record.treat(medicine);
            assert(!record.mask && record.valid());
        }
    }
    assert(seen==temporaryMask);
    for (bool trait : {false,true}) {
        int survivors = 0;
        for (int die=1; die<=100; ++die) {
            const auto outcome = casualty(0,trait,false,false,false,[=](int n){return n==100 ? die : n;});
            assert(outcome.roll==die && outcome.chance==(trait ? 90 : 33));
            if (outcome.fate==RESCUED) {
                ++survivors;
                assert(outcome.permanent==WEAK_HEART);
            } else assert(outcome.fate==LOST && outcome.permanent==-1);
        }
        assert(survivors==(trait ? 90 : 33));
    }
    auto noRoll = [](int){assert(false); return 1;};
    assert(casualty(0,true,true,false,false,noRoll).fate==LOST);
    assert(casualty(0,true,false,true,false,noRoll).fate==LOST);
    assert(casualty(0,true,false,false,true,noRoll).fate==LOST);
    assert(casualty(permanentMask,true,false,false,false,noRoll).fate==LOST);
    for (int i=temporary; i<INJURY_TYPES; ++i)
        assert(casualty(permanentMask^bit(i),false,false,false,false,[](int){return 1;}).permanent==i);
}

void effects() {
    using namespace injury;
    const auto stat = [](int i,int a) { return Effects{bit(i)}.attribute(a,100); };
    assert(stat(ARM_BREAK,CLOSE_SKILL)==50 && stat(LEG_BREAK,SPEED)==60 && stat(RIB_BREAK,STAMINA)==60);
    assert(stat(LEG_BRUISE,SPEED)==80 && stat(FINGER_BRUISE,RANGE_SKILL)==95);
    assert(stat(ELBOW_CRACK,CLOSE_DEFENSE)==75 && stat(HAND_CRACK,RANGE_SKILL)==80);
    assert(stat(RIB_CRACK,STAMINA)==70 && stat(HAND_CRUSH,RANGE_SKILL)==60 && stat(ANKLE_TWIST,SPEED)==80);
    assert(stat(THROAT_TRAUMA,STAMINA)==50 && stat(AIRWAY_BURN,STAMINA)==60);
    assert(stat(SKULL_CRACK,CLOSE_DEFENSE)==50 && stat(CONCUSSION,SPEED)==50);
    assert(stat(LEG_BURN,SPEED)==80 && stat(HAND_BURN,CLOSE_SKILL)==75 && stat(FACE_BURN,RANGE_DEFENSE)==75);
    assert(stat(MEMORY_LOSS,WILL)==115 && stat(MEMORY_LOSS,SPEED)==75);
    assert(stat(STIFF_ELBOW,RANGE_SKILL)==80 && stat(STIFF_ELBOW,CLOSE_DEFENSE)==70);
    assert(stat(STIFF_KNEE,SPEED)==60 && stat(STIFF_KNEE,RANGE_DEFENSE)==60 && stat(LUNG_SCAR,STAMINA)==60);
    assert(stat(LIMP,SPEED)==80 && stat(HEARING_LOSS,SPEED)==90 && stat(VISION_LOSS,RANGE_SKILL)==50);
    assert(stat(GRIP_LOSS,CLOSE_SKILL)==95 && stat(BREATH_LOSS,STAMINA)==90 && stat(SHOCK,WILL)==60);
    assert(stat(SHOCK,SPEED)==70 && stat(WEAK_HEART,HEALTH)==70);
    assert(Effects{bit(VISION_LOSS)|bit(FACE_BURN)}.sight()==3);
    assert(Effects{bit(STIFF_ELBOW)}.contentInReserve());
    assert(Effects{bit(MEMORY_LOSS)}.xp()==75);
    assert(Effects{bit(LIMP)|bit(LEG_BURN)|bit(LEG_BREAK)}.extraMove()==4);
    turns::Participant p{};
    p.injuries.mask = bit(SHOULDER_SHIFT)|bit(AIRWAY_BURN)|bit(NOSE_BREAK)|bit(THROAT_TRAUMA);
    p.ap = 9;
    p.adjustAfterInjury();
    assert(p.maxAP()==4 && p.ap==4 && p.recoveryRate()==0);
    p.perks.known = perks::bit(PERK_IMPETUS);
    p.kill(true);
    assert(p.ap==4);
    damage::Result hit{80,40,40,0,60};
    hit.mods.weakened = true;
    assert(hit.loss(damage::effect(CONTACT)).hp==20);
    field::Board board{};
    field::fixture(board);
    board.injuries[0].mask = bit(LIMP);
    assert(movement::price(board,54,55,0,0).ap==movement::price(board,54,55,0,1).ap+1);
}

void treatmentAndHiring() {
    using namespace injury;
    roster::Company team{};
    auto first = [](int n){assert(n>0); return 1;};
    team.reset(VOYAGE,first,true);
    auto& m = team.at(0);
    m.injuries.mask = bit(LEG_BURN)|bit(FACE_BURN)|bit(WEAK_HEART);
    m.injuries.days[LEG_BURN] = 2;
    m.injuries.days[FACE_BURN] = 3;
    m.hp = 1;
    m.healHours(3,Activity::Travel);
    m.healHours(1,Activity::Camp);
    m.healHours(1,Activity::Escort);
    assert(m.hp==8);
    int medicine = 0;
    m.injuries.treat(medicine);
    assert(m.injuries.days[LEG_BURN]==2 && m.injuries.days[FACE_BURN]==3);
    medicine = 3;
    m.injuries.treat(medicine);
    assert(medicine==1 && m.injuries.days[LEG_BURN]==1 && m.injuries.days[FACE_BURN]==2);
    m.injuries.treat(medicine);
    assert(!medicine && !m.injuries.has(LEG_BURN) && m.injuries.days[FACE_BURN]==2);
    medicine = 1;
    m.injuries.treat(medicine,2);
    assert(!medicine && m.injuries.mask==bit(WEAK_HEART));
    m.healHours(100,Activity::Travel);
    assert(m.hp==m.value(HEALTH) && m.hp<m.rawValue(HEALTH));
    m.earn(500);
    assert(m.learn(PERK_FRAME,0) && m.hp==m.value(HEALTH));
    assert(m.learn(PERK_FRACTURE,0) && m.valid(false,true));
    // Full deployed profile, with the perk on the attacker and the
    // target-specific threshold. A 10 HP loss qualifies only with Fracture.
    field::Board fieldWithCrew{};
    field::fixture(fieldWithCrew);
    turns::Schedule participants{};
    assert(team.deploy(fieldWithCrew,participants));
    combat::Entry impact{};
    impact.attempt.actor = 0;
    impact.attempt.victim = 12;
    impact.attempt.type = PULSE;
    impact.result = {80,40,40,62,60};
    assert(impact.result.loss(damage::effect(PULSE)).hp == 10);
    auto& pirate = participants.people[12];
    assert(pirate.injuries.inflict(PULSE,false,voyage::limit(impact,team,fieldWithCrew),first)==LEG_BURN);
    impact.attempt.actor = 2;
    assert(voyage::limit(impact,team,fieldWithCrew)==16);
    assert(team.swap(0,15) && team.release(0));
    assert(team.at(14).id==0 && team.at(14).injuries.has(WEAK_HEART));
    assert(team.enlist(OPERATOR,1<<SURVIVOR,first) && team.at(19).id==20);
    assert(team.at(19).kit.items[MODULE].serial==26*SLOT_COUNT);
    assert(team.valid(VOYAGE));
    while (team.count>1) assert(team.release(team.count-1));
    field::Board board{};
    field::fixture(board);
    turns::Schedule queue{};
    assert(team.deploy(board,queue) && queue.crewOnField==1 && queue.valid(0));
    for (int i=1;i<12;++i) assert(board.positions[i]==-1 && !queue.people[i].present());
    assert(team.release(0) && !team.release(0) && !team.deploy(board,queue));
    assert(team.enlist(INTERN,0,first) && team.at(0).id==21 && team.valid(VOYAGE));
}

void expedition() {
    assert(startCrew(42,VOYAGE) && read(CAN_DEPART) && read(MEDICINE)==20);
    checkpoint();
    const int health = 16+roster::Company::bytes(20);
    reject(health,1u<<INJURY_TYPES);
    reject(health+4,2);
    reject(health+4*injury::Record::words,101);
    reject(health+4*roster::Company::healthWords,21);
    reject(40,1);
    assert(!voyageAuto() && !exercise() && !act(RETURN_CREW,0,0,0));
    assert(restartEncounter(47,REEF,0));
    assert(!exercise() && !restartEncounter(47,REEF,0) && !act(REST_DAY,0,0,0));
    checkpoint();
    assert(voyageAuto() && read(OUTCOME)==VICTORY && read(TROPHIES)==16 && read(RETURNED)==6);
    assert(person(5,FATE)==RESCUED && person(6,FATE)==RESCUED && person(11,FATE)==RESCUED);
    assert(person(10,FATE)==LOST && person(10,SURVIVE_ROLL)==37);
    assert(person(5,SURVIVE_CHANCE)==33 && person(5,SURVIVE_ROLL)==17);
    assert(person(5,INJURY_COUNT)==3 && person(5,RETURN_HP)==1);
    assert(injuryInfo(5,2,INJURY_TYPE)==LIMP && injuryInfo(5,2,NEW_INJURY));
    assert(injuryInfo(5,1,DAYS_LEFT)==3 && injuryInfo(5,3,DAYS_LEFT)==-1);
    assert(!voyageAuto() && !read(CARGO_COUNT));
    const auto report = save();
    checkpoint();
    reject(saveSize()-4-4*voyage::battleWords,1u<<INJURY_TYPES);
    reject(saveSize()-4-4*combat::Journal::limit,INJURY_TYPES);
    int gearBefore[12][SLOT_COUNT];
    for (int i=0;i<12;++i) for (int slot=0;slot<SLOT_COUNT;++slot)
        gearBefore[i][slot] = personItem(i,slot,CONDITION);
    assert(act(RETURN_CREW,0,0,0));
    const auto once = save();
    assert(load(report) && act(RETURN_CREW,0,0,0) && save()==once);
    assert(read(SCENARIO)==COMPANY && read(ROSTER_COUNT)==19 && read(CARGO_COUNT)==22);
    assert(person(10,PERSON_ID)==11 && person(11,PERSON_ID)==12);
    for (int i=0;i<11;++i) for (int slot=0;slot<SLOT_COUNT;++slot)
        assert(personItem(i,slot,CONDITION)==gearBefore[person(i,PERSON_ID)][slot]);
    assert(!act(RETURN_CREW,0,0,0) && save()==once);
    checkpoint();
    assert(act(REORDER,5,12,0) && act(REST_DAY,0,0,0));
    assert(person(12,PERSON_ID)==5 && person(12,HP)==49 && read(MEDICINE)==16);
    assert(injuryInfo(12,0,DAYS_LEFT)==1 && injuryInfo(12,1,DAYS_LEFT)==2);
    assert(!injuryInfo(12,2,NEW_INJURY) && injuryInfo(12,2,PERMANENT));
    checkpoint();
    assert(act(REST_DAY,0,0,0) && read(MEDICINE)==12 && person(12,INJURY_COUNT)==2);
    assert(act(REST_DAY,0,0,0) && read(MEDICINE)==10 && person(12,INJURY_COUNT)==1);
    assert(!act(REST_DAY,0,0,0) && person(12,HP)==person(12,MAX_HP));
    assert(injuryInfo(12,0,INJURY_TYPE)==LIMP && injuryInfo(12,0,DAYS_LEFT)==0);
    checkpoint();
    assert(act(REORDER,5,12,0) && restartEncounter(48,REEF,0));
    assert(readGame(UNIT,5,BASE_INITIATIVE)==attributeInfo(5,SPEED,VALUE));
    assert(itemInfo(5,SUIT,CONDITION)==gearBefore[5][SUIT]);
    checkpoint();
    assert(voyageAuto());
    checkpoint();
    assert(act(RETURN_CREW,0,0,0));
    checkpoint();
    assert(startCrew(42,TRAINING) && !voyageAuto() && !act(REST_DAY,0,0,0) && exercise());
    assert(person(11,HP)==36 && !person(11,INJURY_COUNT) && read(ROSTER_COUNT)==20);
    checkpoint();
}
} // namespace

int main() {
    out = std::fopen("build/injuries.snapshots","wb");
    assert(out);
    rules();
    effects();
    treatmentAndHiring();
    expedition();
    assert(!std::fclose(out));
    std::puts("Injuries C++: 19 temporary and 11 permanent effects, treatment, transfers, recruitment, rescue and loss OK");
}
