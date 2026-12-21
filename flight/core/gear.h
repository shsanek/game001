#pragma once
#include "goods.h"
#include "damage.h"
#include "field.h"
#include "intercept.h"

// Б6. The training roster supplies item instances, not character defaults.
// The personal inventory moves with a participant, never a hex or queue index.
// Each bag slot holds one item at half its usual load. Only the two bag
// slots can be exchanged during combat. Armor uses Vitals as its only store.
namespace gear {
constexpr int swapAP = 4;
constexpr int wear(int armorBefore) { return armorBefore >= 50 ? 3 : 0; }
// New stock actions follow the specialist techniques above bit 32.
constexpr unsigned long long bit(int action) { return 1ull << action; }
constexpr bool bag(int slot) { return slot == BACKUP || slot == SPARE; }
constexpr bool validSlot(int slot) { return slot >= MODULE && slot < SLOT_COUNT; }
struct Item { int serial, kind, condition; };
constexpr Item empty{-1,EMPTY_GEAR,0};
constexpr bool fits(int slot, int kind) {
    return validSlot(slot) && known(kind) && spec(kind).slot==(bag(slot)?slot-1:slot);
}

struct Loadout {
    Item items[SLOT_COUNT];
    int eliminatedBy;
    int roundLoad;
    // Rebuilt from the planet's pack on deployment and restore. Wildlife
    // has no item instances. Only the remaining seed volleys use the
    // existing charge counter, with no serial, weight or salvage value.
    int species = NO_SPECIES;
    int form = WILD_COMMON, phase = WILD_IDLE;
    bool dome() const { return species==SHELLBACK && form==WILD_SPECIAL; }
    static constexpr int volleys = 5;
    void wildlife(int kind,int variety=WILD_COMMON) {
        form=variety;phase=WILD_IDLE;
        species = kind;
        for (auto& item : items) item = empty;
        items[BATTERY].condition = (species == NEEDLEBLOOM || species == SUNCROWN) ? volleys : 0;
        roundLoad = 0;
    }

    int condition(int slot, const damage::Vitals& v) const {
        if (species) return 0;
        return slot == SUIT ? v.body : slot == HELMET ? v.head : items[slot].condition;
    }
    int burden(int slot, bool lift = false) const {
        const auto& item = items[slot];
        if (slot <= BACKUP && !item.condition) return 0;
        const int weight = spec(item.kind).load;
        // The two zones round separately. Round load up only on the suit.
        if (lift && slot >= HELMET) return (7*weight + (slot == SUIT ? 9 : 0))/10;
        return weight / (bag(slot) ? 2 : 1);
    }
    int load(bool lift = false) const {
        int result = 0;
        for (int i = 0; i < SLOT_COUNT; ++i) result += burden(i,lift);
        return result;
    }
    int protectionLoad() const { return burden(HELMET)+burden(SUIT); }
    int maximum(int slot) const { return spec(items[slot].kind).maximum; }
    int vision() const { return spec(items[HELMET].kind).vision; }
    int charges() const { return items[BATTERY].condition; }
    int totalCharges() const { return charges() + items[SPARE].condition; }
    int role() const {
        return items[MODULE].condition ? gear::role(items[MODULE].kind) : ROLE_NONE;
    }
    itemskills::Mask actions() const {
        if (species) return bit(CONTACT) | (charges() ? bit(species == SUNCROWN && phase != WILD_RELEASE ? FOCUSED : PULSE) : 0);
        if (!items[MODULE].condition) return 0;
        const auto offered = spec(items[MODULE].kind).actions;
        return charges() ? offered : offered & itemskills::contactMask;
    }
    unsigned long long technique(int role) const {
        const int id=itemskills::technique(role);
        return id>=0 && items[MODULE].kind==itemskills::profile(id).module && actions() ? bit(id) : 0;
    }
    void control(field::Board& b, int id) const {
        if (actions() & itemskills::contactMask) b.noContact &= ~(1u<<id);
        else b.noContact |= 1u<<id;
    }
    int strain(int armorBefore) {
        auto& current = items[MODULE].condition;
        const int loss = wear(armorBefore) < current ? wear(armorBefore) : current;
        current -= loss;
        return loss;
    }
    void exchange(int slot) {
        if (!bag(slot)) return;
        const Item original = items[slot-1];
        items[slot-1] = items[slot];
        items[slot] = original;
    }
    int after(int slot, bool lift = false) const {
        if (!bag(slot)) return -1;
        auto future = *this;
        future.exchange(slot);
        return future.load(lift);
    }
    ActionReason reason(int slot, int ap, int fatigue, int stamina, int price = swapAP, bool lift = false) const {
        if (!bag(slot)) return INVALID_SLOT;
        if (items[slot].kind == EMPTY_GEAR) return SLOT_EMPTY;
        if (!items[slot].condition) return slot == SPARE ? EMPTY_CELL : BROKEN_MODULE;
        if (slot == SPARE && items[slot].condition == charges()) return SAME_CHARGE;
        if (ap < price) return NO_AP;
        return after(slot,lift) + fatigue > stamina ? TIRED : READY;
    }
    // Armor condition is already part of v6. Exclude its unused storage.
    static constexpr int words = 2*SLOT_COUNT + 4 + 2;
    template<class Visit> void fields(Visit v) {
        for (int i = 0; i < SLOT_COUNT; ++i) {
            v(items[i].serial);
            v(items[i].kind);
            if (i < HELMET) v(items[i].condition);
        }
        v(eliminatedBy);
        v(roundLoad);
    }
    bool valid(int id, bool fallen, int owner, bool traded=false, const Loadout* grant=nullptr) const;
};

// Training fixtures only. Two operators start with no contact module.
// Both layouts preserve the stage 03 total load of 20.
constexpr Loadout fixture(int id) {
    const bool remote = id == field::crew-1 || id == field::units-1;
    const int first = id * SLOT_COUNT;
    return {{{first,remote ? COIL : DUPLEX,80},
             {first+1,remote ? ARC : LENS,80},
             {first+2,POWER_CELL,10},{first+3,POWER_CELL,10},
             {first+4,VISOR,0},{first+5,CASING,0}},-1,20};
}
// Practice retains ownership across reserve swaps, restarts and drills.
// The six opposing pilots have their own serial range (12..17).
inline Loadout trainingKit(int owner) {
    struct Pair {int main,backup;};
    constexpr Pair sets[]={
        {MOD_GUARD,MOD_COMB},{MOD_PIKE,MOD_TICK},
        {MOD_TICK,MOD_GUARD},{MOD_GLINT,MOD_TICK},
        {MOD_GUARD,MOD_PIKE},{MOD_PIKE,MOD_WHIP},
        {MOD_WHIP,MOD_GUARD},{MOD_RIPPLE,MOD_COMB},
        {MOD_CORE,MOD_TICK},{MOD_PRISM,MOD_FORK},
        {MOD_COMB,MOD_GUARD},{MOD_TIDE,MOD_TICK},
        {MOD_GUARD,MOD_TICK},{MOD_TICK,MOD_WHIP},
        {MOD_FORK,MOD_TICK},{MOD_CORE,MOD_TICK},
        {MOD_GLINT,MOD_TICK},{MOD_PIKE,MOD_COMB}
    };
    static_assert(sizeof(sets)/sizeof(*sets)==field::units);
    auto kit=fixture(owner);
    const auto set=sets[owner%field::units];
    kit.items[MODULE]={owner*SLOT_COUNT,set.main,spec(set.main).maximum};
    kit.items[BACKUP]={owner*SLOT_COUNT+1,set.backup,spec(set.backup).maximum};
    if(role(set.main)!=ROLE_RANGED)kit.items[BATTERY]=kit.items[SPARE]=empty;
    kit.roundLoad=kit.load();
    return kit;
}
// The route and formation determine salvage, independently of the player's
// inventory, strength or combat rolls. A zero count selects the old grant.
struct Patrol {
    unsigned seed=0;
    int count=0;
    bool specialists=false, formations=false;
    // A site specialist occupies one existing berth. The first lookout,
    // lone scouts and veteran flagships keep their original assignments.
    // Walk the mask, not the headcount, for non-contiguous formations.
    int berth=-1, local=RAIDER_NONE;
    int choir=-1, sweep=-1;
    void assign(int site,unsigned mask){
        if(!specialists || !formations || count<2 || count>=9 || !mask)return;
        if(site==ASTEROID)local=RAIDER_MINER;
        else if(site==SURFACE)local=RAIDER_STEVEDORE;
        else if(site==DECK && count>=3)local=RAIDER_ELECTRICIAN;
        else return;
        berth=field::crew+31-__builtin_clz(mask);
    }
    struct RaiderKit {
        int role, module, backup, helmet, suit, value, speed;
        field::Profile stats;
    };
    RaiderKit member(int id) const {
        const int n=id-field::crew;
        if(choir>=0){
            // The very same berth and occupation as on the radio. Armour
            // grade follows the vessel, never the number of survivors.
            int tier=intercept::irt::hull(choir)==IRT_MANTLE;
            switch(intercept::irt::role(seed,choir,n)){
                case IRT_VOICE:return {CHOIR_VOICE,MOD_RIPPLE,MOD_COMB,HELM_1+tier,SUIT_1+tier,185,94,{40,61,41,60,2,7}};
                case IRT_WEAVER:return {CHOIR_WEAVER,MOD_TICK,MOD_COMB,HELM_1+tier,SUIT_1+tier,155,100,{42,52,54,39,6,6}};
                default:return {CHOIR_SENTINEL,MOD_GUARD,MOD_TICK,HELM_2+tier,SUIT_2+tier,185,87,{55,63,55,36,4,0}};
            }
        }
        const int lead=int((seed>>8)%3);
        // The small patrols alternate between a pair of skirmishers and
        // a guard plus observer. Each larger company has its own vanguard.
        // Stable roles from intercept_api.h.
        // G guard, F flank, R relay, S sentry, B breaker, E echo, P prism.
        constexpr int G=RAIDER_GUARD,F=RAIDER_FLANK,R=RAIDER_RELAY,S=RAIDER_SENTRY;
        constexpr int B=RAIDER_BREAKER,E=RAIDER_ECHO,P=RAIDER_PRISM;
        constexpr int companies[][12]={
            {G,F,R,S,B,G,P,E,F,R,S,P},
            {S,G,F,R,E,F,B,P,G,S,E,R},
            {F,R,G,B,S,R,E,S,G,P,F,B}
        };
        int role=companies[lead][n];
        if(count>=9 && n==0)role=RAIDER_CAPTAIN;
        if(count<3){
            constexpr int scouts[][2]={{G,R},{F,G},{R,F}};
            role=scouts[lead][n%2];
        }
        // The small beacon is a muster point. A full but lightly equipped
        // watch here is an accessible step between scouts and veterans.
        const bool watch=count==7 || count==8;
        if(watch && role>RAIDER_SENTRY)role=1+(n+lead)%3;
        const bool veteran=count>=11;
        const int tier=count<=2 || watch ? 0 : count<11 ? 1 : 2;
        const int grade=tier+int((seed>>(n+3))&1);
        RaiderKit k{};
        switch(role){
            case RAIDER_GUARD:
                k={role,MOD_TICK,COIL,HELM_2+grade,SUIT_2+grade,150,90,{52,62,54,49,6,2}};break;
            case RAIDER_FLANK:
                k={role,MOD_COMB,MOD_RIPPLE,HELM_1+grade,SUIT_1+grade,155,108,{46,49,59,48,8,7}};break;
            case RAIDER_RELAY:
                k={role,lead==1 ? MOD_RIPPLE : MOD_GLINT,MOD_TICK,HELM_1+grade,SUIT_1+grade,160,91,{42,48,46,54,1,5}};break;
            case RAIDER_SENTRY:
                k={role,MOD_FORK,ARC,HELM_2+grade,SUIT_3+grade,195,81,{62,62,59,42,4,2}};break;
            case RAIDER_BREAKER:
                k={role,MOD_CORE,MOD_TICK,HELM_3+grade,SUIT_3+grade,215,76,{68,68,61,44,2,1}};break;
            case RAIDER_ECHO:
                k={role,MOD_WHIP,DUPLEX,HELM_2+grade,SUIT_2+grade,225,100,{52,64,62,54,12,5}};break;
            case RAIDER_PRISM:
                k={role,lead==2 ? MOD_TIDE : MOD_PRISM,MOD_COMB,HELM_2+grade,SUIT_2+grade,210,90,{49,57,51,66,2,6}};break;
            default:
                k={role,MOD_NOVA,MOD_WHIP,HELM_6,SUIT_7,340,104,{75,82,71,73,9,10}};break;
        }
        // Variants of the long range and support posts in larger patrols.
        // The second relay can carry a hybrid that covers close contact.
        if(count>=9){
            if(role==RAIDER_PRISM && lead==0)k.module=LENS;
            if(role==RAIDER_RELAY){
                k.backup=ARC;
                if(n>=5)k.module=lead==2 ? DUPLEX : COIL;
            }
        }
        // Existing patrol saves reproduce the exact grant that was in play.
        // New groups field a defender and a second-line operator. Keep
        // the smallest scouts and historical XP weights unchanged.
        if(formations && count>=3 && n<5){
            if(role==RAIDER_GUARD)k.module=MOD_GUARD;
            if(role==RAIDER_SENTRY)k.module=MOD_PIKE;
        }
        // Preserve the berth's XP, morale weight and armour grade. The
        // assigned pair of modules also identifies this edition on reload.
        if(id==berth){
            k.role=local;
            if(local==RAIDER_MINER){
                k.module=MOD_COMB;k.backup=MOD_TICK;
                k.stats={58,59,59,38,5,1};k.speed=88;
            }else if(local==RAIDER_STEVEDORE){
                k.module=MOD_TICK;k.backup=MOD_COMB;
                k.stats={50,55,56,40,4,4};k.speed=93;
            }else{
                k.module=MOD_GLINT;k.backup=MOD_COMB;
                k.stats={43,50,45,57,1,5};k.speed=94;
            }
        }
        if(id==sweep){
            k.backup=k.module;
            k.module=count>=9 ? MOD_BEAM : count>=5 ? MOD_SHEAR : MOD_FAN;
        }
        if(watch){
            k.stats.health-=6;
            k.stats.will-=6;
            k.stats.closeSkill-=5;
            k.stats.rangedSkill-=5;
        }
        if(veteran){
            k.value+=45;
            k.stats.closeSkill+=4;
            k.stats.rangedSkill+=4;
        }
        return k;
    }
    // A flanker in a district or a boarding party carries a light
    // scatter module. Do not displace a specialist or a Choir assignment.
    // Grant selection is deterministic and independent of roster strength.
    void assignSweep(unsigned mask){
        if(!specialists || !formations || choir>=0 || count<3)return;
        for(int i=0;i<field::slots-field::crew;++i){
            if(!(mask&(1u<<i)))continue;
            const int id=field::crew+i;
            if(id!=berth && member(id).role==RAIDER_FLANK){
                sweep=id;
                break;
            }
        }
    }
    void matchSweep(const Loadout& saved){
        const int first=saved.items[MODULE].serial==sweep*SLOT_COUNT ? MODULE : BACKUP;
        if(saved.items[first].kind!=member(sweep).module)sweep=-1;
    }
    // Old campaigns may already be on this field. Infer the grant from
    // both serials, even after a swap or break. The ordinary validator then
    // checks every original serial, condition, profile and combat record.
    void matchGrant(const Loadout& saved){
        const auto expected=member(berth);
        const int first=saved.items[MODULE].serial==berth*SLOT_COUNT ? MODULE : BACKUP;
        if(saved.items[first].kind!=expected.module || saved.items[first^1].kind!=expected.backup){
            berth=-1;local=RAIDER_NONE;
        }
    }
    int reward(unsigned mask) const {
        int total=0;
        for(int i=field::crew;i<field::slots;++i)
            if(mask&(1u<<(i-field::crew)))total+=member(i).value;
        return total;
    }
    Loadout grant(int id) const {
        auto result=fixture(id);
        if(!count)return result;
        unsigned state=seed^((unsigned(id)+1)*0x9e3779b9u);
        auto pick=[&](int size){
            state=state*1664525u+1013904223u;
            return int((state>>8)%unsigned(size));
        };
        auto equip=[&](int slot,int kind){
            result.items[slot].kind=kind;
            result.items[slot].condition=slot<HELMET ? spec(kind).maximum : 0;
        };
        if(specialists){
            const auto k=member(id);
            equip(MODULE,k.module);
            equip(BACKUP,k.backup);
            equip(HELMET,k.helmet);
            equip(SUIT,k.suit);
            result.roundLoad=result.load();
            return result;
        }
        // Larger patrols have access to more grades. Carry complementary
        // tools so even a distant specialist can switch when cornered.
        const int range=count<3 ? 2 : count<5 ? 4 : 5;
        const int close=MOD_TICK+pick(range), far=MOD_GLINT+pick(range);
        const bool remote=pick(2);
        equip(MODULE,remote?far:close);
        equip(BACKUP,remote?close:far);
        equip(HELMET,HELM_3+pick(count+2));
        equip(SUIT,SUIT_3+pick(count+2));
        // Even a full group needs enough stamina left for one action.
        if(result.load()>60)equip(SUIT,SUIT_7);
        result.roundLoad=result.load();
        return result;
    }
};
inline bool Loadout::valid(int id, bool fallen, int owner, bool traded, const Loadout* grant) const {
    // Migrations from pre-equipment battles can have unknown eliminators.
    if (eliminatedBy != -1 && (!fallen || !field::validUnit(eliminatedBy) || eliminatedBy == id)) return false;
    if (species) {
        if (id < field::crew || species < SPARKPAW || species > SUNCROWN || roundLoad) return false;
        for (int i = 0; i < SLOT_COUNT; ++i) {
            const auto& item = items[i];
            const int limit = i == BATTERY && (species == NEEDLEBLOOM || species == SUNCROWN) ? volleys : 0;
            if (item.serial != -1 || item.kind != EMPTY_GEAR ||
                item.condition < 0 || item.condition > limit) return false;
        }
        return true;
    }
    if (traded) {
        // The manifest checks ownership and uniqueness. A broken module
        // may have contributed to load before either swap this round.
        for(int i=0;i<SLOT_COUNT;++i){
            const auto& item=items[i];
            if(item.kind==EMPTY_GEAR && item.serial==-1 && !item.condition)continue;
            if(item.serial==-1 || !fits(i,item.kind) || item.condition<0 ||
               item.condition>(i>=HELMET ? 0 : spec(item.kind).maximum))return false;
        }
        for(int mask=0;mask<4;++mask){
            auto initial=*this;
            for(int i=0;i<2;++i)if(mask&(1<<i)) initial.items[i].condition=1;
            if(roundLoad==initial.load() || roundLoad==initial.after(BACKUP))return true;
        }
        return false;
    }
    // The tactical actor can change between deployments. Serial numbers
    // belong to the initial equipment grant, not the current battle slot.
    const auto initial = grant ? *grant : fixture(owner);
    unsigned seen = 0;
    for (int i = 0; i < SLOT_COUNT; ++i) {
        const auto& item = items[i];
        if(initial.items[i].kind==EMPTY_GEAR){
            if(item.kind!=EMPTY_GEAR || item.condition || item.serial!=-1)return false;
            continue;
        }
        if (item.serial < owner*SLOT_COUNT || item.serial >= (owner+1)*SLOT_COUNT) return false;
        const int source = item.serial - owner*SLOT_COUNT;
        if ((source != i && (i >= HELMET || (source^1) != i)) || (seen & (1u<<source))) return false;
        seen |= 1u<<source;
        const auto& original = initial.items[source];
        if (item.kind != original.kind || item.condition < 0 || item.condition > original.condition) return false;
        if (i <= BACKUP && item.condition != original.condition) {
            const bool contact=spec(item.kind).actions & itemskills::contactMask;
            if (!contact && item.kind<MOD_TICK) return false;
            if (item.condition && (original.condition-item.condition)%(contact ? 3 : 2)) return false;
        }
    }
    return roundLoad == initial.load() || roundLoad == initial.after(BACKUP) ||
        ((!items[MODULE].condition || !items[BACKUP].condition) &&
         (roundLoad == load() || roundLoad == after(BACKUP)));
}

// The result is a view over the original item instances. Roll it once
// from an isolated copy of the final random state and reconstruct it on
// import. Reading rewards cannot duplicate items or consume combat rolls.
struct Drop { int disposition, condition, roll, salvage; };
constexpr bool eligible(int slot, int amount, int maximum) {
    return slot == MODULE ? amount > 11 : slot == BATTERY ||
        ((slot == HELMET || slot == SUIT) && amount > 30 && 4*amount >= maximum);
}
template<class Die>
Drop classify(bool ally, bool fallen, bool credited, int outcome, int slot,
              int condition, int maximum, Die die) {
    if (!condition && slot <= BACKUP) return {BROKEN_ITEM,0,0,0};
    if (!fallen) return {CARRIED,condition,0,0};
    if (outcome == ONGOING) return {LEFT_BEHIND,condition,0,0};
    if (outcome != VICTORY) return {FORFEIT,0,0,0};
    if (ally) return {RECOVERED,condition,0,0};
    if (!credited || !eligible(slot,condition,maximum)) return {FORFEIT,0,0,0};
    const int chance = slot == MODULE ? 90 : slot == HELMET ? 70 : 100;
    const int test = chance == 100 ? 0 : die(100);
    if (test > chance) return {FORFEIT,0,test,0};
    int salvage = 0;
    if ((slot == HELMET || slot == SUIT) && condition*100 > maximum*66) {
        salvage = die(100);
        const int low = maximum*35/100;
        if (salvage <= 50) condition = low - 1 + die(condition - low + 1);
    }
    return {TROPHY,condition,test,salvage};
}
static_assert(!eligible(MODULE,11,80) && eligible(MODULE,12,80));
static_assert(!eligible(SUIT,30,100) && !eligible(HELMET,31,128) && eligible(HELMET,32,128));
} // namespace gear
