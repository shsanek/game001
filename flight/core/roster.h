#pragma once
#include "growth.h"
#include "traits.h"

// Р1–Р2. A roster holds identities and pre-battle inventories. The two
// teams' tactical slot numbers never serve as persistent character ids.
namespace roster {
constexpr int ordinaryCapacity = 20;
constexpr int storageCapacity = 28; // allocated records, independent of the current hull
constexpr int identityLimit = (1<<30)/SLOT_COUNT - field::units; // leave room for trophy serials
constexpr int normalRaises = growth::regular-1; // ranks 2..11
struct Range {
    int low, high;
    constexpr bool contains(int x) const { return x >= low && x <= high; }
};
struct BackgroundData {
    Range ranges[ATTRIBUTE_COUNT];
    unsigned excluded = 0;
};
// Published starting ranges mapped to original professions. Sources,
// restrictions and assumptions are documented in progress-07A.md.
constexpr BackgroundData origins[] = {
    {{{60,65},{95,105},{40,45},{95,110},{57,62},{32,42},{2,5},{2,5}}},
    {{{50,60},{95,105},{40,45},{100,110},{57,62},{37,47},{5,10},{5,10}}},
    {{{50,60},{90,100},{35,45},{105,115},{52,57},{48,52},{0,5},{0,5}}},
    {{{50,60},{90,100},{30,40},{100,110},{47,57},{32,42},{0,5},{0,5}}},
    {{{53,65},{95,107},{33,43},{100,110},{51,57},{32,42},{0,5},{0,5}}},
    {{{62,70},{100,120},{28,37},{100,110},{47,57},{32,42},{0,5},{0,5}}},
    {{{55,60},{95,105},{35,40},{100,115},{47,57},{32,42},{0,5},{0,5}}},
    {{{40,50},{80,90},{20,35},{100,110},{47,57},{32,42},{0,5},{0,5}}, 1u << HEALTH}
};
static_assert(sizeof(origins)/sizeof(*origins) == REFUGEE+1);
constexpr bool known(int background) { return background >= DOCKER && background <= REFUGEE; }
constexpr int starCount(int roll) { return roll <= 60 ? 1 : roll <= 90 ? 2 : 3; }
constexpr Range increase(int attr, int stars) {
    const int low = attr == SPEED ? 3 : attr == CLOSE_SKILL || attr == CLOSE_DEFENSE ? 1 : 2;
    return {low + (stars < 2 ? stars : 2), low + 2 + (stars == 3)};
}
constexpr int traitBonus(int traits, int attr) {
    return character::bonus(traits,attr);
}
constexpr int dockValue(int id, int attr) {
    const auto stats = turns::fixture(id);
    const field::Profile dock{};
    const int values[] = {dock.health,stats.stamina,dock.will,stats.initiative,
        dock.closeSkill,dock.rangedSkill,dock.closeDefense,dock.rangedDefense};
    return values[attr];
}

struct Member {
    int id, background, traits, level, xp, hp;
    int recruit=0; // identity from the port roster, stored in the campaign extension
    int profile() const {return recruit ? recruit : id;}
    int base[ATTRIBUTE_COUNT], stars[ATTRIBUTE_COUNT];
    // Exactly eight four-bit results per normal level, kept even after a
    // level-up. Pre-rolling never touches combat or map generation.
    unsigned offers[normalRaises];
    gear::Loadout kit;

    growth::Record history;
    perks::Tree perks;

    injury::Record injuries{};
    int body = damage::fixture().body, head = damage::fixture().head;
    int rawValue(int attr, int delta = 0) const {
        const int raw = base[attr] + traitBonus(traits,attr) + delta;
        return raw + perks.bonus(attr,raw);
    }
    int value(int attr, int delta = 0) const {
        return injuries.attribute(attr,rawValue(attr,delta));
    }
    void healHours(int hours, injury::Activity activity, int additionalPerHour = 0) {
        if (hours <= 0 || additionalPerHour < 0) return;
        const int room = value(HEALTH)-hp;
        const auto gain = hours*(1LL*injury::hourlyHP(activity)+additionalPerHour);
        hp += gain < room ? int(gain) : room;
    }
    int offered(int attr, int row) const {
        return row < normalRaises ? gain(attr,row) : row < growth::maximum-1 ? 1 : 0;
    }
    bool raise(unsigned mask) {
        const int row = history.allocated(), old = value(HEALTH);
        if (!history.choose(level,mask)) return false;
        for (int a = 0; a < ATTRIBUTE_COUNT; ++a)
            if (mask & (1u<<a)) base[a] += offered(a,row);
        hp += value(HEALTH)-old;
        return true;
    }
    bool learn(int id, int mask) {
        const int old = value(HEALTH);
        if (!perks.learn(level,id,mask)) return false;
        hp += value(HEALTH)-old;
        return true;
    }
    int creditable(int amount) const {
        const int room = growth::threshold(growth::maximum)-xp;
        return amount <= 0 ? 0 : amount < room ? amount : room;
    }
    int earn(int amount) {
        const int credited = creditable(amount);
        xp += credited;
        level = growth::levelFor(xp);
        return credited;
    }
    growth::Modifiers modifiers(int count) const {
        return {count,background == INTERN ? 110 : 100,perks.xpPercent(level),false,injuries.xp()};
    }
    int gain(int attr, int row) const { return int((offers[row] >> (4*attr)) & 15u); }
    int read(int attr, int key) const {
        if (attr < 0 || attr >= ATTRIBUTE_COUNT) return -1;
        const int row = history.allocated();
        switch (key) {
            case BASE_VALUE: return base[attr];
            case VALUE: return value(attr);
            case STARS: return stars[attr];
            case TRAIT_BONUS: return traitBonus(traits,attr);
            case GAIN_MIN: return row < normalRaises ? increase(attr,stars[attr]).low : offered(attr,row);
            case GAIN_MAX: return row < normalRaises ? increase(attr,stars[attr]).high : offered(attr,row);
            case GAIN: return offered(attr,row);
            case RAISED_VALUE: return value(attr,offered(attr,row));
        }
        return -1;
    }

    // Preserve the v8 serial range of the six pirates. Kit ownership
    // stays constant across all moves, including reserve-to-reserve.
    int owner() const { return id < field::crew ? id : id + field::units - field::crew; }
    template<class Die> void roll(Die die, bool founders) {
        const auto& data = origins[background];
        int eligible[ATTRIBUTE_COUNT], count = 0;
        for (int a = 0; a < ATTRIBUTE_COUNT; ++a) {
            const auto r = data.ranges[a];
            base[a] = r.low - 1 + die(r.high - r.low + 1);
            if (!(data.excluded & (1u<<a))) eligible[count++] = a;
        }
        if (founders) {
            // Fixed demo talents are separate from regular recruitment.
            constexpr int presets[3][ATTRIBUTE_COUNT] = {
                {1,0,1,0,2,0,0,0}, {0,1,0,0,1,0,2,0}, {0,0,0,1,0,2,0,1}
            };
            for (int a = 0; a < ATTRIBUTE_COUNT; ++a) stars[a] = presets[background][a];
        } else {
            for (int n = 0; n < 3; ++n) {
                const int choice = die(count)-1;
                stars[eligible[choice]] = starCount(die(100));
                eligible[choice] = eligible[--count];
            }
        }
        for (auto& row : offers) {
            row = 0;
            for (int a = 0; a < ATTRIBUTE_COUNT; ++a) {
                const auto r = increase(a,stars[a]);
                row |= unsigned(r.low - 1 + die(r.high-r.low+1)) << (4*a);
            }
        }
        level = 1;
        hp = value(HEALTH);
        kit = gear::fixture(owner());
    }

    bool valid(bool trainingFixture, bool voyage = false, bool traded=false, bool formation=false) const {
        if (id < 0 || id >= identityLimit || !known(background) || traits < 0 ||
            (!voyage && traits >= (2<<BALANCED)) || !character::compatible(traits) || !injuries.valid() ||
            body < 0 || body > kit.maximum(SUIT) || head < 0 || head > kit.maximum(HELMET) ||
            (!voyage && (injuries.mask || head != damage::fixture().head || body != damage::fixture().body)) ||
            !history.valid(level,xp) || !perks.valid(level)) return false;
        int marked = 0;
        for (int a = 0; a < ATTRIBUTE_COUNT; ++a) {
            if (stars[a] < 0 || stars[a] > 3) return false;
            if (stars[a]) {
                if (origins[background].excluded & (1u<<a)) return false;
                ++marked;
            }
            if (base[a] < 0) return false;
            int hired = base[a];
            for (int r = 0; r < history.allocated(); ++r)
                if (history.mask(r) & (1u<<a)) hired -= offered(a,r);
            if (trainingFixture) {
                if (hired != dockValue(id,a) - traitBonus(traits,a)) return false;
            } else if (!origins[background].ranges[a].contains(hired)) return false;
            for (int r = 0; r < normalRaises; ++r)
                if (!increase(a,stars[a]).contains(gain(a,r))) return false;
        }
        const auto grant=formation ? gear::trainingKit(owner()) : gear::Loadout{};
        return marked == 3 && hp >= 1 && hp <= value(HEALTH) && kit.valid(id,false,owner(),traded,formation ? &grant : nullptr) &&
               kit.roundLoad == kit.load() &&
               (voyage || (kit.items[MODULE].condition == gear::spec(kit.items[MODULE].kind).maximum &&
                           kit.items[BACKUP].condition == gear::spec(kit.items[BACKUP].kind).maximum));
    }

    static constexpr int oldWords = 6 + 2*ATTRIBUTE_COUNT + normalRaises + gear::Loadout::words;
    static constexpr int words = oldWords + growth::Record::words + perks::Tree::words;
    template<class Visit> void fields(Visit v) {
        v(id); v(background); v(traits); v(level); v(xp); v(hp);
        for (int& x : base) v(x);
        for (int& x : stars) v(x);
        for (unsigned& x : offers) v(x);
        kit.fields(v);
    }
    template<class Visit> void development(Visit v) {
        history.fields(v);
        perks.fields(v);
    }
};

// The board generates pairs from the centre out, sometimes reflected.
// The planner always reads from the smallest board row to the largest.
// Keep a permutation including the empty seats so that the next recruit
// can take a free place without moving anyone already in the company.
struct Formation {
    static constexpr int width=field::crew/2;
    static constexpr int centre(int i) {
        return width/2+(i%2 ? -(i+1)/2 : i/2);
    }
    static constexpr int original(int slot,bool reflected) {
        const int file=centre(slot/2);
        return (reflected ? width-1-file : file)+width*(slot%2);
    }
    bool fixed=false;
    int seats[field::crew]{};
    int seat(int slot,bool reflected) const {
        return fixed ? seats[slot] : original(slot,reflected);
    }
    void pin(bool reflected) {
        if(fixed)return;
        for(int i=0;i<field::crew;++i)seats[i]=original(i,reflected);
        fixed=true;
    }
    bool valid() const {
        unsigned seen=0;
        for(int seat:seats) {
            if(unsigned(seat)>=field::crew)return false;
            seen|=1u<<seat;
        }
        return seen==(1u<<field::crew)-1;
    }
    int cell(const field::Board& b,int slot) const {
        if(!fixed)return b.entry[slot];
        const bool reflected=b.entry[2]>b.entry[0];
        for(int i=0;i<field::crew;++i)
            if(original(i,reflected)==seats[slot])return b.entry[i];
        return -1;
    }
};

// Capacity is a property of the ship. All tactical limits remain in
// field::crew. The concrete hull profile for upgrades belongs to stage 13.
template<int Berths = ordinaryCapacity> struct Roster {
    static_assert(Berths >= ordinaryCapacity);
    int origin, capacity, count, nextId, legacyDrill;
    // The existing drill word also identifies the fixed grant in both
    // hands, including reserves, when restoring a formation exercise.
    bool formationDrill() const { return origin==TRAINING && legacyDrill==2; }
    void trainFormation(){
        legacyDrill=2;
        for(int i=0;i<count;++i)members[i].kit=gear::trainingKit(members[i].owner());
    }
    int order[Berths];
    Member members[Berths];
    Formation formation{};

    bool slot(int n) const { return n >= 0 && n < count; }
    int deployed() const { return count < field::crew ? count : field::crew; }
    const Member& at(int n) const { return members[order[n]]; }
    Member& at(int n) { return members[order[n]]; }
    bool swap(int a, int b) {
        if (a == b || !slot(a) || !slot(b)) return false;
        const int prior = order[a];
        order[a] = order[b];
        order[b] = prior;
        return true;
    }
    bool place(int slotIndex,int target,bool reflected) {
        if(!slot(slotIndex) || unsigned(target)>=field::crew)return false;
        for(int i=0;i<field::crew;++i)if(formation.seat(i,reflected)==target) {
            if(i==slotIndex || (i>=deployed() && slotIndex>=deployed()))return false;
            formation.pin(reflected);
            if(i<deployed())return swap(slotIndex,i);
            formation.seats[i]=formation.seats[slotIndex];
            formation.seats[slotIndex]=target;
            return true;
        }
        return false;
    }
    void arrange() {
        // Fill each line from its centre, keeping the order within a role.
        // With a small party even a lone shooter gets a back-row position.
        const int roles[]={ROLE_GUARD,ROLE_CLOSE,ROLE_HYBRID,ROLE_REACH,ROLE_RANGED,ROLE_NONE};
        int front=0,back=0;
        for(int role:roles)for(int i=0;i<deployed();++i) {
            if(at(i).kit.role()!=role)continue;
            const bool rear=role==ROLE_REACH || role==ROLE_RANGED || role==ROLE_NONE;
            const bool second=(rear && back<Formation::width) || front==Formation::width;
            formation.seats[i]=second ? Formation::width+Formation::centre(back++) : Formation::centre(front++);
        }
        for(int i=deployed();i<field::crew;++i)
            formation.seats[i]=front<=back ? Formation::centre(front++) : Formation::width+Formation::centre(back++);
        formation.fixed=true;
    }
    template<class Die> bool enlist(int background, int traits, Die die, bool founder = false) {
        if (!known(background) || count >= capacity || count >= Berths || !character::compatible(traits) ||
            (founder && background > OPERATOR) || nextId >= identityLimit) return false;
        auto& m = members[count];
        m = {};
        m.id = nextId++;
        m.background = background;
        m.traits = traits;
        m.roll(die,founder);
        order[count] = count;
        ++count;
        return true;
    }
    template<class Die> void reset(int start, Die die, bool woundedOnDuty) {
        *this = {};
        origin = start;
        capacity = ordinaryCapacity;
        if (origin == FOUNDERS) {
            for (int i = DOCKER; i <= OPERATOR; ++i) enlist(i,1<<i,die,true);
            return;
        }
        if (origin == VOYAGE) woundedOnDuty = true;
        legacyDrill = !woundedOnDuty;
        for (int i = 0; i < ordinaryCapacity; ++i) {
            // Test roles and traits only. The crew screen starts with one
            // injured participant and a fast leader. Both fixed attributes
            // remain within the ranges for their professions.
            const bool leader = !legacyDrill && i == 0;
            const int trait = leader ? QUICK : legacyDrill && i < field::crew ? i%3 : i%4;
            enlist(leader ? RESCUER : INTERN + i%5,1<<trait,die);
            auto& m = members[i];
            if (origin == VOYAGE && i == 0) m.traits |= 1<<SURVIVOR;
            if (origin == VOYAGE && i == 1) m.traits |= 1<<RESISTANT;
            if (leader) m.base[SPEED] = origins[RESCUER].ranges[SPEED].high;
            if (legacyDrill && i < field::crew) {
                // Exact 01–06 test inputs, including the trait bonuses.
                for (int a = 0; a < ATTRIBUTE_COUNT; ++a)
                    m.base[a] = dockValue(i,a) - traitBonus(m.traits,a);
                m.hp = m.value(HEALTH);
            }
            if (woundedOnDuty && i == field::crew-1) m.base[HEALTH] = 60;
            if (i == (woundedOnDuty ? field::crew-1 : field::crew)) m.hp = 36;
            if (woundedOnDuty && (i == field::crew-1 || i == field::crew))
                m.kit.items[BATTERY].condition = 7;
        }
    }

    // Members stay sorted by their permanent id. Compact both tables, never
    // recycle identities, and keep the relative order of every survivor.
    bool release(int slotIndex) {
        if (!slot(slotIndex)) return false;
        if(formation.fixed && slotIndex<deployed()){
            // Advance the first reserve into the vacated seat. If there is
            // no reserve this becomes the first vacancy for a new recruit.
            const int empty=formation.seats[slotIndex];
            for(int i=slotIndex+1;i<deployed();++i)formation.seats[i-1]=formation.seats[i];
            formation.seats[deployed()-1]=empty;
        }
        const int index = order[slotIndex];
        --count;
        for (int i = index; i < count; ++i) members[i] = members[i+1];
        members[count] = {};
        for (int i = 0; i < count; ++i) {
            if (i >= slotIndex) order[i] = order[i+1];
            if (order[i] > index) --order[i];
        }
        order[count] = 0;
        return true;
    }
    static constexpr unsigned allPirates=(1u<<(field::units-field::crew))-1;
    bool deploy(field::Board& b, turns::Schedule& schedule, unsigned pirates=allPirates, gear::Patrol patrol={}, bool mission=false) const {
        if (!deployed() || (!pirates && !mission) || pirates>=(1u<<(b.extent-field::crew)) ||
            ((deployed()!=field::crew || pirates!=allPirates) && origin!=VOYAGE)) return false;
        schedule.reset([&](int slot, turns::Participant& p){
            if (slot>=field::crew && (pirates & (1u<<(slot-field::crew)))) {
                if (origin == VOYAGE) b.profiles[slot].moraleValue = growth::trainingReward;
                if(formationDrill()){
                    p.gear=gear::trainingKit(slot);
                    p.initial.load=p.gear.load();
                }
                if(patrol.count) {
                    p.gear=patrol.grant(slot);
                    p.patrolGrant(p.gear,b.profiles[slot],patrol,slot);
                    if(patrol.specialists)p.vitals.hp=p.startingHP;
                    p.vitals.body=p.startingBody;
                    p.vitals.head=p.startingHead;
                }
                return;
            }
            if (slot >= deployed()) {
                b.remove(slot);
                p.vitals = {};
                return;
            }
            const auto& m = at(slot);
            p.gear = m.kit;
            p.perks = m.perks;
            p.gearOwner = m.owner();
            p.initial = {m.rawValue(SPEED),p.gear.load(),m.rawValue(STAMINA)};
            p.vitals = {m.hp,m.body,m.head};
            p.maxHP = m.value(HEALTH);
            p.injuries = m.injuries;
            b.injuries[slot] = m.injuries;
            b.profiles[slot] = {p.maxHP,m.value(WILL),m.rawValue(CLOSE_SKILL),m.rawValue(RANGE_SKILL),
                                m.rawValue(CLOSE_DEFENSE),m.rawValue(RANGE_DEFENSE)};
            b.profiles[slot].moraleValue = 100 + 30*(m.level-1);
            b.profiles[slot].perks = m.perks;
            b.profiles[slot].vision = p.gear.vision();
        },b.extent,mission);
        if (origin == VOYAGE) b.refreshVisibility();
        return true;
    }

    bool valid(int kind, bool legacy = false, bool traded=false, int expected=ordinaryCapacity) const {
        const bool voyage = kind == VOYAGE;
        if (origin != kind || count < 0 || count > capacity || capacity > Berths ||
            capacity != (voyage && traded ? expected : ordinaryCapacity) ||
            nextId < count || nextId > identityLimit || legacyDrill < 0 || legacyDrill > (kind == TRAINING ? 2 : 0) ||
            (legacy && formationDrill()) ||
            (!voyage && (count != (kind == TRAINING ? ordinaryCapacity : 3) || nextId != count))) return false;
        bool seen[Berths]{};
        for (int i = 0; i < count; ++i) {
            if (!slot(order[i]) || seen[order[i]] || members[i].id >= nextId ||
                (i && members[i-1].id >= members[i].id) ||
                !members[i].valid(legacyDrill && i < field::crew,voyage,traded,formationDrill())) return false;
            seen[order[i]] = true;
            if (voyage) continue;
            if (legacy && members[i].xp) return false;
            if (kind == FOUNDERS && members[i].background != i) return false;
            const bool partial = kind == TRAINING && !legacyDrill && (i == field::crew-1 || i == field::crew);
            for (int j = BATTERY; j <= SPARE; ++j) {
                const auto& cell = members[i].kit.items[j];
                if(formationDrill() && cell.kind==EMPTY_GEAR)continue;
                if (cell.condition != (partial && cell.serial%SLOT_COUNT == BATTERY ? 7 : 10)) return false;
            }
        }
        return true;
    }

    // Keep the entire v13/v14 payload unchanged. Extra records and their
    // order entries live together after the ship activities in v23/v24.
    static constexpr int healthWords = ordinaryCapacity*(injury::Record::words+2);
    static constexpr int extraWords = (Berths-ordinaryCapacity)*(1+Member::words+injury::Record::words+2);
    template<class Visit> void extension(Visit v,int slots=Berths) {
        for(int i=ordinaryCapacity;i<slots;++i){
            auto& m=members[i];
            v(order[i]);m.fields(v);m.development(v);
            m.injuries.fields(v);v(m.body);v(m.head);
        }
    }
    template<class Visit> void health(Visit v) {
        for(int i=0;i<ordinaryCapacity;++i){
            auto& m=members[i];
            m.injuries.fields(v);
            v(m.body); v(m.head);
        }
    }

    // The v9 format stores fixed-size rosters with only occupied members
    // on the wire. The enclosing scenario determines the wire count.
    static constexpr int bytes(int slots, bool legacy = false) {
        return 4*(5 + slots*(1 + (legacy ? Member::oldWords : Member::words)));
    }
    template<class Visit> void fields(int slots, Visit v, bool legacy = false) {
        v(origin); v(capacity); v(count); v(nextId); v(legacyDrill);
        for (int i = 0; i < slots; ++i) {
            v(order[i]);
            members[i].fields(v);
        }
        if (!legacy)
            for (int i = 0; i < slots; ++i) members[i].development(v);
    }
};
using Company = Roster<storageCapacity>;
} // namespace roster
