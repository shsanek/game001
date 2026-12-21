#include "api.h"
#include "naval_state31.h"
#include "orbit.inc"
#include "intercept.h"
#include "projection.h"
#include "combat.h"
#include "morale.h"
#include "pirates.h"
#include "retreat.h"
#include "roster.h"
#include "voyage.h"
#include "world.h"
#include "approach.h"
#include "choir_deck.h"
#include "vessels27.h"
#include "download.h"
#include "shuttle.h"
#include "salvage26.h"
#include "shift26.h"
#include "street28.h"
#include "story_stage29.h"
#include "mine31.h"

namespace {
using U32 = unsigned;
static_assert(sizeof(U32) == 4 && __CHAR_BIT__ == 8, "Flight requires 32-bit unsigned integers");

// Stage 01 fixtures. These coordinates and test rolls have no campaign effects.
struct Waypoint { double x, z; };
constexpr Waypoint points[] = {{-4, 1}, {0, 0}, {4, 1}};
constexpr int pointCount = sizeof(points) / sizeof(*points);
constexpr U32 historyLimit = 64;
constexpr U32 origin = 1;

struct Record {
    U32 sequence, event, target, value;
    // Tactical records keep the four-word layout of v3. A move or attack
    // uses one byte each for the actor, AP, fatigue and committed intent.
    int actor() const { return value & 255; }
    int ap() const { return event==SALVAGE_TAKEN || event==SALVAGE_STOWED ? 0 : (value >> 8) & 255; }
    int fatigue() const {
        return event == EQUIPPED ? 0 : event == ACTIVATED_PERK ? perks::actionFatigue(slot()) : int((value >> 16)&255);
    }
    int intent() const {
        return event==MOVED || event==INTERRUPTED || event==USED_PIPE || event==ATTACKED ? int(value>>24) : INTENT_NONE;
    }
    int slot() const { return event==SALVAGE_TAKEN || event==SALVAGE_STOWED ? int(value>>8) :
                              event == EQUIPPED ? int(value >> 16) :
                              event == ACTIVATED_PERK ? int((value >> 16)&255) : -1; }
    int challenged() const { return event == ACTIVATED_PERK ? int(value >> 24)-1 : -1; }
};
// A choice can be saved before the player picks a legal target. Its cost
// and availability at the destination are checked again on execution.
struct PlannedOrder {
    int command = -1, action = 0;
    bool valid(const field::Board& b, const turns::Schedule& queue, bool retreating) const {
        const int actor=queue.active();
        if (retreating || actor<0 || actor>=field::crew || b.spirit[actor]==FLEEING) return false;
        const auto& p=queue.people[actor];
        if (command==MOVE) return action==0;
        if (command==USE_PIPE) return action>=0 && action==b.pipeExit(actor);
        if (command==USE_PERK) return p.perks.has(action) && perks::actionAP(action)>=0;
        return command==ATTACK_SKILL && unsigned(action)<ACTION_COUNT &&
               (p.gear.actions() & gear::bit(action));
    }
};
struct State {
    U32 seed, rng, sequence, selected, count;
    Record history[historyLimit];
    PlannedOrder order{};
    approach::Watch watch{};
    mine31::Run mine{};
    download::Raid raid{};
    shuttle::Sortie pickup{};
    shift::Rescue rescue{};
    salvage::Run scrap{};
    street28::Battle street{};
    naval31::Breaches rival{};
    // A district supplies the terrain. Only drills and pre-existing
    // street contracts end when the operator holds a console.
    bool secureConsole() const {return street.active() && !raid.active() && !pickup.active();}
    bool sortie() const {return mine.active() || street.active() || scrap.active() || raid.active() || pickup.active() || rescue.active();}
};
State game{};
field::Board board{};
turns::Schedule schedule{};
roster::Company squad{};
voyage::Stores stores{};
voyage::Report report{};
growth::Ledger awards{};
movement::Path preview{};
bool allyBlock=false;
hit::Preview prediction{};
bool zone[field::capacity]{};
bool exposure[field::capacity]{};
combat::Journal journal{};
morale::Journal checks{};
bool withdrawing;
gear::Drop drops[field::slots][SLOT_COUNT];
int mode = DRILL;
bool worldActive, chartPreview;
world::Clock travel{};
bool worldMap() { return worldActive && (mode == COMPANY || chartPreview); }

bool specialField() { return mode==TACTICAL && (board.infiltration || game.watch.boarding); }
int mineSteps[field::capacity],mineGoal=-1;
void updateExposure() {
    if(game.mine.active()){
        for(int i=0;i<board.cells;++i)mineSteps[i]=-1;
        mineGoal=game.mine.destination(board,schedule.active(),mineSteps);
    }
    if (!board.infiltration) return;
    for (int i=0;i<board.cells;++i)
        exposure[i]=game.watch.quiet(board) && approach::warning(board,i);
}
void issueBeacon() {
    for(int id=field::crew;id<board.extent;++id)if(board.positions[id]>=0){
        game.watch.beacon=board.positions[id];
        break;
    }
}
void alarm() {
    if (!game.watch.quiet(board))return;
    game.watch.alarm=game.sequence+1;
    if(worldActive && board.district())issueBeacon();
}
int exposureStep(const movement::Path& path) {
    if (game.watch.quiet(board) && schedule.active()<field::crew)
        for (int i=1;i<=path.steps;++i) if (exposure[path.cells[i]]) return i;
    return 0;
}

void clearPreviews() {
    for (auto& cell : zone) cell = false;
    preview = {};
    allyBlock=false;
    prediction = {};
    prediction.reason = BAD_ACTOR;
}

// Advance a full-period 32-bit counter and permute the output. Zero is a valid seed.
U32 nextRandom(State &s) {
    U32 x = (s.rng += 0x9e3779b9u);
    x = (x ^ (x >> 16)) * 0x7feb352du;
    x = (x ^ (x >> 15)) * 0x846ca68bu;
    return x ^ (x >> 16);
}

U32 roll(State &s, U32 sides) {
    const U32 skip = (0u - sides) % sides;
    U32 x;
    do { x = nextRandom(s); } while (x < skip);
    return 1 + x % sides;
}

void recruit(roster::Company& company, U32 seed, int kind, bool woundedOnDuty) {
    State creation{};
    creation.rng = seed ^ 0x7d47c82bu;
    company.reset(kind,[&](int sides){ return int(roll(creation,sides)); },woundedOnDuty);
}

bool hasRoster() { return mode == TACTICAL || mode == COMPANY; }
bool campaign() { return hasRoster() && squad.origin == VOYAGE; }
bool canDepart() { return mode == COMPANY && campaign() && (!worldActive || travel.hull.integrity) && squad.count && stores.cargo.canDepart(); }
bool canRest() { return !worldActive && mode == COMPANY && campaign() && stores.canRest(squad); }
bool vacantSlot(int id) { return !schedule.people[id].startingHP; }
unsigned pirateSurvivors() {
    unsigned mask = 0;
    for (int i=field::crew; i<board.extent; ++i)
        if (schedule.people[i].vitals.hp) mask |= 1u<<(i-field::crew);
    return mask;
}
bool canPrepare() {
    if (chartPreview) return false;
    return mode == COMPANY || (mode == TACTICAL && !game.mine.started && schedule.round == 1 && !schedule.cursor &&
        !withdrawing && !journal.count && !checks.count && schedule.active() >= 0 &&
        !schedule.people[schedule.active()].switched && schedule.people[schedule.active()].ap == schedule.people[schedule.active()].maxAP());
}

void record(Event event, U32 value) {
    if (event!=SELECTED_CELL) game.order={};
    game.history[game.sequence % historyLimit] = {game.sequence, U32(event), game.selected, value};
    if (game.count < historyLimit) ++game.count;
}

int encounter(U32,int,int,bool,bool,U32,bool,const fauna::Packs*,bool,approach::Start,int,int);
#include "convoy31_battle.inc"
#include "encounter31.inc"

// Explicit little-endian wire format. Never copy a struct's padding or expose
// pointers to the live state in the browser snapshot.
constexpr U32 signature = 0x544c4641u;
constexpr U32 drillVersion = 1;
constexpr int drillBytes = (2 + 5 + 4 * historyLimit + 1) * 4;
constexpr U32 oldOrbitVersion = 2;
constexpr U32 orbitVersion = 4;
constexpr int orbitBytes = 12 + orbit::bytes;
constexpr U32 oldFieldVersion = 3;
constexpr int oldFieldBytes = drillBytes + (1 + field::units) * 4;
constexpr U32 turnsVersion = 5;
constexpr int turnsBytes = oldFieldBytes + (2 + 4 * field::units) * 4;
constexpr U32 combatVersion = 6;
constexpr int combatBytes = turnsBytes + 3 * field::units * 4 + combat::Journal::bytes;
constexpr U32 moraleVersion = 7;
constexpr U32 gearVersion = 8;
constexpr U32 rosterVersion = 9;
constexpr U32 oldCompanyVersion = 10;
constexpr U32 fieldVersion = 11;
constexpr U32 companyVersion = 12;
constexpr U32 voyageBattleVersion = 13;
constexpr U32 voyageCompanyVersion = 14;
// v6 prefix, followed by retreat flag, personal states, the actual queue
// (panic can change its order), historic modifiers and the resolve checks.
constexpr int moraleBytes = combatBytes + (1 + 7 * field::units + 2 * combat::Journal::limit) * 4
                         + morale::Journal::bytes;
constexpr int gearBytes = (1 + field::units * gear::Loadout::words + combat::Journal::limit) * 4;
constexpr int equippedBytes = moraleBytes + gearBytes;
constexpr int rosterBytes = equippedBytes + roster::Company::bytes(roster::ordinaryCapacity,true)
                          + 8*combat::Journal::limit;
constexpr int fieldBytes = equippedBytes + roster::Company::bytes(roster::ordinaryCapacity)
                         + 8*combat::Journal::limit + 4*(field::units-field::crew) + perks::battleBytes;
constexpr int companyBytes = 20 + roster::Company::bytes(3);
constexpr int voyageExtra = 4*(roster::Company::healthWords + voyage::Stores::words);
constexpr int voyageCompanyBytes = 20 + roster::Company::bytes(roster::ordinaryCapacity) + voyageExtra;
constexpr int voyageBattleBytes = fieldBytes + voyageExtra + 4*voyage::battleWords;
// Only a generated battle whose actual enemy mask reaches the second
// rank uses the wider payload. The v39–41 trailers remain unchanged.
// Per additional unit: position, turn, vitals, morale and order queue,
// then gear, XP eligibility, perk state and injury state respectively.
struct BattleLayout {
    int units;
    constexpr int extra() const { return units-field::units; }
    constexpr int mapOffset() const { return moraleBytes-4 + 4*extra()*15; }
    constexpr int rosterOffset() const { return mapOffset()+gearBytes+4*extra()*gear::Loadout::words; }
    constexpr int healthOffset() const { return rosterOffset()+fieldBytes-equippedBytes+4*extra()*4; }
    constexpr int size() const { return healthOffset()+4+voyageExtra+4*voyage::battleWords+4*extra()*(injury::Record::words+1); }
};
constexpr int largeBattleBytes=BattleLayout{field::slots}.size();
static_assert(BattleLayout{field::units}.size()==voyageBattleBytes);
constexpr U32 worldVersion = 15;
// Keep the v13/v14 payload offsets stable. The v15 tail stores the entire
// world under the same checksum as the company or its unresolved battle.
constexpr int worldExtra = orbit::bytes + 4*(world::Clock::words + intercept::Fleet::words);
constexpr U32 galaxyVersion = 16;
// The board version selects the generator, not the current dimensions of
// the browser. The rest of the payload keeps all v11 and v16 field offsets.
constexpr U32 battleVersion = 17, galaxyBattleVersion = 18;
constexpr int galaxyExtra = worldExtra + 4*galaxy::Cluster::words;
constexpr U32 commerceVersion = 19, commerceBattleVersion = 20;
constexpr int commerceExtra = 4*(jobs::Board::words+economy::Account::words);
constexpr U32 shipVersion=21, shipBattleVersion=22;
constexpr U32 hullVersion=23, hullBattleVersion=24;
constexpr U32 yardVersion=25, yardBattleVersion=26;
// Only worlds with a surface visit pay the extra storage. All prior
// campaign snapshots retain their original bytes up to that first descent.
constexpr U32 districtVersion=27, districtBattleVersion=28;
constexpr U32 groundVersion=29, groundBattleVersion=30;
// Named departures carry an origin word. Existing slots keep
// their wire format and checksums, including an untouched founders game.
constexpr U32 startVersion=31, startBattleVersion=32;
constexpr U32 startGroundVersion=33, startGroundBattleVersion=34;
// New recruiting records add one identity per berth and the cumulative
// inspection expense. Both departure variants share the same extension.
constexpr U32 recruitVersion=35, recruitBattleVersion=36;
constexpr U32 recruitGroundVersion=37, recruitGroundBattleVersion=38;
// v39 adds three words before the checksum of a generated battle with an
// explicit, uncommitted order. The first selects its existing board and
// roster layout. Clearing the order recovers the original bytes exactly.
constexpr U32 orderVersion=39;
// v40 wraps one generated campaign layout (including a possible v39
// order). The trailer also marks a new transfer clock or a signed risk.
constexpr U32 tradeVersion=40;
constexpr int tradeBytes=4*(1+commerce::Book::words);
bool tradeFormat(){return travel.bank.goodsBook.issued || (!pace::historical && (travel.cluster.flying() || travel.jobs.active.risk));}
// v41 wraps any current galaxy layout, including v39/v40. A world with
// neither a story nor training keeps its previous byte representation.
constexpr U32 storyVersion=41;
// v54 extends the v41 trailer in place, below formation and battle layers.
// Existing stories and training alone still write the four original rows.
constexpr U32 expandedStoryVersion=54;
// v61 keeps all six rows, adding each original contract and its dated
// lead. Untouched v41/v54 stories retain their original format.
constexpr U32 followupVersion=61;
constexpr bool storyLayout(U32 version){return version==storyVersion || version==expandedStoryVersion || version==followupVersion;}
// Only these battle snapshots need a generator tag, the first alarm
// sequence and the three circuit cursors. Preserve all nested trailers.
constexpr U32 approachVersion=42;
constexpr int approachBytes=3*4;
constexpr U32 boardingFlag=1u<<7; // above the three two-bit patrol cursors
// A pinned plan wraps the previous wire layout, including an optional
// v42 approach. An untouched exercise or campaign retains its old bytes.
constexpr U32 formationVersion=43;
constexpr int formationBytes=(1+field::crew)*4;
// v44 wraps any new district, including alarms and pinned ranks. Only
// surveyed ground needs storage. Geometry and current LOS are rebuilt.
constexpr U32 estateVersion=44;
// Same envelope as v44. Up to six independent survey bits fit in its
// last word. The generator is selected by the header, never by save size.
constexpr U32 galleryVersion=50;
// The v58 board uses the same survey size. Mine 5/6 implies a gallery.
// Keep v44/v50 for existing encounters including all nested order wrappers.
constexpr U32 plannedVersion=58;
// v63 has the same survey size. Rebuild v58 decks with solid partitions
// so a saved fog boundary, patrol or interrupted action cannot change.
constexpr U32 screenVersion=63;
constexpr bool districtMap(U32 v){return v==estateVersion || v==plannedVersion || v==screenVersion;}
int cameraFloor=1;
// v52 wraps a surveyed district only while its geometry differs from
// the generator. Slot numbers are fixed before occupancy is restored.
constexpr U32 propVersion=52;
constexpr int propBytes=8;
// Outermost battle wrapper. The boarding area is derived from the dock.
// Only the selected district is stored. Its map, objective and patrol
// are derived again from the signed order or the training seed.
constexpr U32 urbanVersion=60;
constexpr int urbanBytes=8;
constexpr U32 salvageVersion=57;
constexpr U32 shuttleVersion=53;
constexpr int shuttleBytes=4*4;
constexpr U32 shiftVersion=56;
constexpr int shiftBytes=7*4;
bool shiftFormat(){return worldActive && travel.cluster.enabled && (travel.jobs.rescued || game.rescue.active());}
// A local terminal raid wraps a surveyed district. The two entrances
// and the terminal itself come from the deterministic map, not the save.
constexpr U32 raidVersion=47;
constexpr int raidBytes=4*4;
// Extra patrols and packs wrap the named departure, below all optional
// trade, story, planned order and battle records.
constexpr U32 outpostVersion=45;
// v46 nests above v45, beneath plans and optional battle wrappers.
// Never insert a new patrol into the path of a restored older flight.
constexpr U32 choirVersion=46;
constexpr int choirBytes=4*(1+world::Clock::choirWords);
// v70 sits immediately above the fleets, below every signed order,
// story, trade and battle record. Legacy campaigns begin neutral.
constexpr U32 reputationVersion=70;
constexpr int reputationBytes=4*(1+reputation31::Ledger::words);
constexpr bool fleetFormat(U32 v){return v==outpostVersion || v==choirVersion || v==reputationVersion;}
constexpr int outpostBytes(bool explored){return 4*(1+world::Clock::extraWords(explored));}
constexpr int estateWords=(field::estateGrid.cells+31)/32;
static_assert(estateWords*32>=field::capacity);
constexpr int estateBytes=(1+estateWords)*4;
bool estateBattle() { return mode==TACTICAL && board.district(); }
constexpr int storyBytes(bool full,bool linked=false){
    return 4*(1+(linked ? jobs::Stories::leadWords : 0)+(full ? jobs::Stories::expandedWords : jobs::Stories::words)+studies::School::trainingWords);
}
bool storyFormat(){return travel.jobs.stories.used() || travel.school.trained();}
U32 wireVersion(U32 layout){return travel.jobs.stories.linked() ? followupVersion : travel.jobs.stories.expanded() ? expandedStoryVersion : storyFormat() ? storyVersion : tradeFormat() ? tradeVersion : layout;}
constexpr int orderBytes=3*4;
constexpr bool hiringFormat(U32 version){return version>=recruitVersion && version<=recruitGroundBattleVersion;}
constexpr bool namedStart(U32 version){return version>=startVersion && version<=recruitGroundBattleVersion;}
constexpr int recruitExtra=4*(1+roster::storageCapacity);
bool hasRecruits(){
    return travel.bank.tryouts || squad.nextId>travel.bank.firstProfile();
}
constexpr int districtExtra=4*(ground::districtWords+7*ground::legacyTowns);
constexpr int groundExtra=4*(ground::Layer::words+economy::Account::groundWords+jobs::Board::groundWords);
constexpr bool districtFormat(U32 version){return version==districtVersion || version==districtBattleVersion;}
constexpr bool groundFormat(U32 version){return districtFormat(version) || version==recruitGroundVersion || version==recruitGroundBattleVersion || version==startGroundVersion || version==startGroundBattleVersion || version==groundVersion || version==groundBattleVersion;}
constexpr int legacyShipExtra=4*(workshop::Queue::words+studies::School::legacyWords);
constexpr int hullSeats=24;
constexpr int hullExtra=4*(workshop::Queue::words+(2+STUDY_COUNT)*hullSeats+
    hull::Vessel::legacyWords+ward::Ward::words+roster::Roster<hullSeats>::extraWords);
constexpr int shipExtra=4*(workshop::Queue::words+studies::School::words+hull::wireWords);
constexpr bool yardFormat(U32 version){return namedStart(version) || groundFormat(version) || version==yardVersion || version==yardBattleVersion;}
constexpr bool outfitted(U32 version){return yardFormat(version) || version==hullVersion || version==hullBattleVersion;}
constexpr bool wideGalaxy(U32 version){
    return version==recruitBattleVersion || version==recruitGroundBattleVersion ||
           version==startBattleVersion || version==startGroundBattleVersion ||
           version==galaxyBattleVersion || version==commerceBattleVersion || version==shipBattleVersion ||
           version==hullBattleVersion || version==yardBattleVersion || version==districtBattleVersion || version==groundBattleVersion;
}
constexpr U32 damageVersion=48;
constexpr int damageBytes=4*(1+hull::Damage::words);
// Only campaigns with wear or refits, a past result, or a suspended
// engagement use these wrappers. Every older nested offset stays fixed.
constexpr U32 oldRigVersion=64, reportVersion=65, oldNavalVersion=66;
constexpr U32 rigVersion=67, navalVersion=68; // Separate maneuvering thrusters
constexpr int rigBytes=4*(1+decltype(travel.hull.armory)::words);
constexpr int reportBytes=4*(1+Engagement::words);
int navalBytes(naval31::Layout layout=naval31::Layout::Current){return 4+naval31::bytes(layout);}
// v69 wraps the current hull, fresh impacts in a suspended engagement
// and/or a boarded opponent. A drill never owns this record.
constexpr U32 breachVersion=69;
constexpr int breachBytes=4*(3+3*naval31::Breaches::words);
bool breachFormat(){
    return travel.hull.breaches.any() || game.rival.any() ||
           (engaged() && (naval31::impacts(0).any() || naval31::impacts(1).any()));
}
// Only campaigns that acquired a survey need this trailer. A reused
// hostile berth keeps its earlier combat modifiers in the attack history.
constexpr U32 mineVersion=72;
constexpr int mineBytes=4*(1+mine31::Claim::words+mine31::Run::words+3*combat::Journal::limit);
constexpr int capacity = mineBytes + reputationBytes + breachBytes + rigBytes + reportBytes + 4 + naval31::maxBytes + urbanBytes + salvage::bytes + shiftBytes + shuttleBytes + propBytes + damageBytes + largeBattleBytes + galaxyExtra + commerceExtra + shipExtra + groundExtra + recruitExtra + 4 + orderBytes + tradeBytes + storyBytes(true,true) + approachBytes + formationBytes + estateBytes + outpostBytes(true) + choirBytes + raidBytes;
U32 campaignLayout() {
    if (!travel.cluster.enabled) return worldVersion;
    if(hasRecruits()){
        if(travel.ground.explored())return mode==TACTICAL ? recruitGroundBattleVersion : recruitGroundVersion;
        return mode==TACTICAL ? recruitBattleVersion : recruitVersion;
    }
    if(travel.bank.originHeader()!=0){
        if(travel.ground.explored())return mode==TACTICAL ? startGroundBattleVersion : startGroundVersion;
        return mode==TACTICAL ? startBattleVersion : startVersion;
    }
    if(travel.ground.explored())return mode==TACTICAL ? groundBattleVersion : groundVersion;
    return mode == TACTICAL && board.wide() ? yardBattleVersion : yardVersion;
}
U32 campaignVersion(){
    if(travel.jobs.reputation.used())return reputationVersion;
    if(travel.cluster.fleet().choir)return choirVersion;
    return travel.ground.packs.expanded ? outpostVersion : campaignLayout();
}
unsigned char buffer[capacity];

U32 checksum(int size) {
    U32 hash = 2166136261u;
    for (int i = 0; i < size - 4; ++i) hash = (hash ^ buffer[i]) * 16777619u;
    return hash;
}

void put(int &offset, U32 value) {
    for (int shift = 0; shift < 32; shift += 8)
        buffer[offset++] = static_cast<unsigned char>(value >> shift);
}
U32 get(int &offset) {
    U32 value = 0;
    for (int shift = 0; shift < 32; shift += 8)
        value |= U32(buffer[offset++]) << shift;
    return value;
}

// Passage through a narrow hatch costs the same in either direction.
// An enemy controlling the entrance prevents the descent.
constexpr int pipeAP=3,pipeFatigue=8,panelAP=2;
bool valid(const State &s, const field::Board *savedBoard, const turns::Schedule& queue, bool legacy, bool rolled) {
    const int active = queue.active();
    const U32 limit = savedBoard ? savedBoard->cells : pointCount;
    const auto &last = s.history[s.sequence % historyLimit];
    if (savedBoard && !rolled && s.rng != s.seed) return false;
    if (s.count != (s.sequence >= historyLimit ? historyLimit : s.sequence + 1)) return false;
    if (s.selected >= limit) return false;
    if (s.selected != last.target &&
        (!savedBoard || active < 0 || (last.event != INTERRUPTED && last.event != ATTACKED &&
         last.event != MOVED && last.event != USED_PIPE && last.event!=DOOR_OPENED && last.event!=DOOR_CLOSED && last.event != EVACUATION) ||
         savedBoard->positions[active] != int(s.selected))) return false;

    unsigned changes=savedBoard ? savedBoard->changedProps : 0;
    for (U32 age = 0; age < s.count; ++age) {
        U32 seq = s.sequence - age;
        const auto &r = s.history[seq % historyLimit];
        if (r.sequence != seq || r.target >= limit) return false;
        if (seq == 0) {
            if (r.event != STARTED || (!savedBoard && r.value != 0)) return false;
            if (!savedBoard && r.target != origin) return false;
        } else if (r.event == SELECTED_CELL) {
            const auto& prior = s.history[(seq - 1) % historyLimit];
            if (age + 1 < s.count && r.target == prior.target &&
                (!savedBoard || prior.event == SELECTED_CELL || prior.event == STARTED)) return false;
        } else if (legacy || !savedBoard) return false;
        if (!savedBoard) {
            if (seq && (r.value < 1 || r.value > 100)) return false;
            continue;
        }
        if (!field::validUnit(r.actor()) || !queue.people[r.actor()].startingHP) return false;
        if ((r.event == WAITED || r.event == SELECTED_CELL || r.event == WITHDREW) &&
            r.actor() >= field::crew) return false;
        const bool turn = r.event == WAITED || r.event == TURN_ENDED;
        const bool move = r.event == MOVED || r.event == INTERRUPTED || r.event == USED_PIPE || r.event == EVACUATION;
        const bool attack = r.event == ATTACKED;
        if(r.intent() && (!savedBoard->district() || r.intent()>INTENT_TAKEN ||
           (r.actor()<field::crew)!=(r.intent()==INTENT_TAKEN) ||
           (r.intent()==INTENT_TAKEN && !move) ||
           ((r.intent()<=INTENT_RETAKE || r.intent()==INTENT_TAKEN)!=(savedBoard->infiltration || s.watch.boarding)) ||
           ((r.intent()==INTENT_DEN || r.intent()==INTENT_DRIVE_OFF)!=savedBoard->wild))) return false;
        if(r.event==EVACUATION && (r.value>>24))return false;
        const bool scrapping=r.event>=SALVAGE_AGREED && r.event<=SALVAGE_LEFT;
        if(scrapping){
            const auto& run=s.scrap;
            const int item=r.value>>8;
            if(!run.active() || item>=salvage::parts ||
               (r.event==SALVAGE_AGREED && (item || r.actor()>=field::crew || !run.pact())) ||
               (r.event==SALVAGE_LEFT && (age || item || r.actor()>=field::crew || !queue.objectiveWon)) ||
               (r.event==SALVAGE_TAKEN && !age && run.load[item].carrier!=r.actor()) ||
               (r.event==SALVAGE_STOWED && (!run.pad(*savedBoard,r.target,r.actor()>=field::crew) ||
                   !(run.hold(r.actor()>=field::crew)&(1<<item)))))return false;
        }
        const bool mining=r.event==DRILL_STARTED || r.event==MINE_LIFTED;
        if(mining && (!s.mine.active() || r.actor()>=field::crew ||
           (r.event==DRILL_STARTED && (seq!=s.mine.sequence || int(r.target)!=s.mine.drill)) ||
           (r.event==MINE_LIFTED && (age || !queue.objectiveWon || !s.mine.pad(*savedBoard,int(r.target)))) ||
           (!age && savedBoard->positions[r.actor()]!=int(r.target))))return false;
        const bool rescue=r.event>=SHIFT_POWERED && r.event<=SHIFT_SAVED;
        if(rescue && (!s.rescue.active() || r.actor()>=field::crew ||
           (r.event==SHIFT_POWERED && (seq!=s.rescue.power || int(r.target)!=s.rescue.lower(*savedBoard))) ||
           (r.event==SHIFT_LIFTED && (seq!=s.rescue.lift || int(r.target)!=savedBoard->base())) ||
           (r.event==SHIFT_SAVED && (age || !queue.objectiveWon || int(r.target)!=s.rescue.exit(*savedBoard))) ||
           (!age && savedBoard->positions[r.actor()]!=int(r.target))))return false;
        const bool loading=r.event>=CRATE_TAKEN && r.event<=SHUTTLE_LAUNCHED;
        if(loading && (!s.pickup.active() || r.actor()>=field::crew ||
           (r.event==SHUTTLE_CALLED_IN && (!s.pickup.called ||
             (!age && (s.pickup.called!=queue.round || s.pickup.carrier<0)))) ||
           (r.event==SHUTTLE_LAUNCHED && (age || !queue.objectiveWon)) ||
           (!age && r.event==CRATE_TAKEN && s.pickup.carrier!=r.actor())))return false;
        if(r.event==LINKED_TERMINAL){
            const int terminal=s.raid.active() && s.raid.linked ? s.raid.terminal :
                s.pickup.packed ? s.pickup.spare : s.pickup.index;
            if(terminal<0 || r.target!=unsigned(terminal) || r.actor()>=field::crew)return false;
        }
        if (attack) {
            bool known = false;
            for (int type = CONTACT; type < ACTION_COUNT; ++type) {
                const auto cost = hit::action(type,savedBoard->profiles[r.actor()].perks);
                if (r.ap() == cost.ap && r.fatigue() == cost.fatigue) known = true;
            }
            if (!rolled || !known) return false;
        } else if (r.event == EQUIPPED) {
            if (!gear::bag(r.slot()) || (r.ap() != gear::swapAP &&
                (r.ap() || !queue.people[r.actor()].perks.has(PERK_SWITCH)))) return false;
        } else if (r.event == ACTIVATED_PERK) {
            if (r.actor() >= field::crew || !queue.people[r.actor()].perks.has(r.slot()) ||
                r.ap() != perks::actionAP(r.slot())) return false;
            const int target = r.challenged();
            if (r.slot() == PERK_TAUNT ? target < field::crew || !field::validUnit(target) ||
                !queue.people[target].startingHP : target != -1) return false;
        } else if(r.event==DOOR_OPENED || r.event==DOOR_CLOSED){
            const int i=savedBoard->fixtureIndex(r.target);
            if(i<0 || i>=field::Board::doors || savedBoard->fixtureCell[i]!=int(r.target) ||
               !savedBoard->explored(r.target) || !savedBoard->explored(savedBoard->panel[i]) ||
               r.actor()>=field::crew || (r.value>>8)!=panelAP ||
               bool(changes&(1u<<i))!=(r.event==DOOR_OPENED))return false;
            changes^=1u<<i;
        } else if (r.event==USED_PIPE) {
            // A later wound may have increased the cost since this move.
            if (r.actor()>=field::crew || savedBoard->pipeEnd(int(r.target))<0 ||
                r.ap()<pipeAP || r.ap()>pipeAP+savedBoard->injuries[r.actor()].extraMove() || r.fatigue()!=pipeFatigue) return false;
        } else if (move) {
            if (r.ap() > turns::allowance || r.fatigue() > queue.people[r.actor()].initial.stamina ||
                (r.event == MOVED && !r.ap())) return false;
        } else if (!scrapping && (r.value >= unsigned(savedBoard->extent) ||
                   (!loading && !rescue && !mining && !turn && r.event != SELECTED_CELL && r.event != STARTED && r.event != REFORMED &&
                    r.event != WITHDREW && r.event != EVACUATION && r.event != LINKED_TERMINAL))) return false;
        if (!age && savedBoard->focus != (r.event == SELECTED_CELL || active < 0 ? r.actor() : active)) return false;
        // A later move, panic or casualty can invalidate past occupancy.
        if (age) continue;
        const int occupant = savedBoard->tiles[r.target].occupant;
        if ((turn || loading || scrapping || r.event == STARTED || r.event == REFORMED || r.event==LINKED_TERMINAL) &&
            occupant != active && !queue.objectiveWon) return false;
        if (move && savedBoard->positions[r.actor()] >= 0 && occupant != r.actor()) return false;
        if (r.event == EVACUATION && (savedBoard->positions[r.actor()] >= 0 || !savedBoard->perimeter(r.target))) return false;
        if (r.event == SELECTED_CELL && occupant >= 0 && occupant < field::crew && r.actor() != occupant) return false;
    }
    return s.count==historyLimit || !(changes&((1u<<field::Board::doors)-1));
}

// Movement hover, the action overlay and the committed order all use the
// same visible patrols and price the same possible detour.
bool crewPath(movement::Path& path,const field::Board& known,int actor,int destination,
              const movement::detail::Routes* routes=nullptr) {
    const int ap=schedule.people[actor].ap, stamina=schedule.availableFatigue();
    if (!movement::preview(path,known,actor,destination,ap,stamina,movement::dockControl,routes)) return false;
    const int first=exposureStep(path);
    if (first && first<path.steps) {
        // A reachable safe detour beats a cheaper shortcut across a
        // warning. The destination itself remains the player's choice.
        auto safe=known;
        for (int i=0;i<safe.cells;++i)
            if (i!=destination && exposure[i]) safe.tiles[i].cover=HIGH_COVER;
        movement::Path alternative{};
        if (movement::preview(alternative,safe,actor,destination,ap,stamina)) path=alternative;
    }
    return true;
}

bool plan(movement::Path &path, int actor, int destination) {
    if (mode != TACTICAL || actor < 0 || actor != schedule.active() || !board.validCell(destination)) return false;
    const int ap = schedule.people[actor].ap, stamina = schedule.availableFatigue();
    if (board.wide() && actor < field::crew && !withdrawing && board.spirit[actor] != FLEEING) {
        // Do not leak a hidden unit through "occupied", path detours or a
        // control warning. Execution still checks each step on the real map.
        auto known = board;
        known.conceal();
        return crewPath(path,known,actor,destination);
    }
    if (actor>=field::crew && game.watch.quiet(board)) {
        auto known=board;
        approach::unaware(known);
        return movement::preview(path,known,actor,destination,ap,stamina);
    }
    return movement::preview(path,board,actor,destination,ap,stamina);
}

hit::Preview predict(int actor, int target, int type = -1, bool reachOnly = false) {
    if (mode != TACTICAL || actor < 0 || actor != schedule.active()) return {{},{},BAD_ACTOR};
    if (board.wide() && actor < field::crew && board.validCell(target) && !board.tiles[target].visible)
        return {{},{},BAD_TARGET};
    return hit::preview(board,actor,target,schedule.people[actor].ap,schedule.availableFatigue(),
                        &schedule.people[actor].gear,&schedule,type,reachOnly);
}

int die(int sides) { return int(roll(game,U32(sides))); }
combat::Resolution resolve() {
    return {board,schedule,journal,game.sequence+1,die};
}

morale::Resolution moraleRolls() {
    return {board,schedule,checks,game.sequence+1,die};
}

bool fleeing(int actor) {
    return (withdrawing && actor < field::crew) || board.spirit[actor] == FLEEING;
}
bool automatic() {
    const int actor = schedule.active();
    return actor >= 0 && (actor >= field::crew || fleeing(actor) || schedule.people[actor].stunned);
}
int outcome() {
    if (!schedule.ended()) return ONGOING;
    if (schedule.crewOnField) {
        if(game.scrap.active() && game.scrap.expired(schedule.round))return RETREATED;
        if(game.pickup.active() && game.pickup.expired(schedule.round))return RETREATED;
        return VICTORY;
    }
    if (withdrawing)
        for (int i = 0; i < field::crew; ++i)
            if (schedule.people[i].evacuated) return RETREATED;
    return DEFEAT;
}

int samples(){
    if(!worldActive || !travel.ground.active() || game.sortie() || mode!=TACTICAL)return 0;
    const int reserved=travel.bank.workshop.pending(CRAFT_MEDICINE);
    return fauna::samples(schedule,outcome(),stores.medicine+reserved);
}

// Rebuild the end-of-battle manifest deterministically from the exact
// saved RNG position. No campaign stash is mutated in a training scene.
void manifest(const world::Clock* clock=worldActive ? &travel : nullptr) {
    auto random = game;
    const auto die = [&](int n) { return int(roll(random,U32(n))); };
    // A successful extraction under fire leaves the field in enemy
    // hands. Nobody absent from the manifest can be rescued there.
    const bool held=(game.mine.active() || game.pickup.active() || game.rescue.active() || game.scrap.active()) && schedule.firstPass>schedule.crewOnField;
    const int result=held && outcome()==VICTORY ? RETREATED : outcome();
    report.resolve(squad,schedule,result,die);
    // On restore the snapshot's clock has not yet replaced the live one.
    const auto* bank=clock && clock->cluster.enabled ? &clock->bank : nullptr;
    debrief::Cargo::Space space{debrief::Cargo::limit-stores.cargo.count-
        (bank ? bank->workshop.pending(CRAFT_CELL) : 0),bank ? bank->next : -1};
    for (int id = 0; id < board.extent; ++id) {
        const auto& p = schedule.people[id];
        if (vacantSlot(id)) continue;
        const int by = p.gear.eliminatedBy;
        const bool rescued = id < field::crew && report.fate[id].fate == RESCUED;
        for (int slot = 0; slot < SLOT_COUNT; ++slot) {
            if (p.gear.items[slot].kind == EMPTY_GEAR) {
                drops[id][slot] = {CARRIED,0,0,0};
                continue;
            }
            const int condition = p.gear.condition(slot,p.vitals);
            const int maximum = gear::spec(p.gear.items[slot].kind).maximum;
            auto& drop=drops[id][slot];
            drop = gear::classify(id < field::crew,!p.vitals.hp && !rescued,
                by >= 0 && by < field::crew,result,slot,condition,maximum,die);
            if((drop.disposition==RECOVERED || drop.disposition==TROPHY) &&
               !space.take(p.gear.items[slot].kind,drop.disposition==TROPHY))
                drop.disposition=NO_STORAGE;
        }
    }
}

int total(int key) {
    int count = 0;
    for (int id = 0; id < board.extent; ++id) {
        if (vacantSlot(id)) continue;
        if (key == USED_CHARGES) {
            if (id < field::crew) count += schedule.people[id].spent();
            continue;
        }
        for (const auto& item : drops[id]) {
            if (key == TROPHIES && item.disposition == TROPHY) ++count;
            if (key == RETURNED && item.disposition == RECOVERED) ++count;
            if (key == LOST_ITEMS && id < field::crew &&
                (item.disposition == FORFEIT || item.disposition == BROKEN_ITEM || item.disposition == NO_STORAGE)) ++count;
        }
    }
    return count;
}

ActionReason swapReason(int id, int slot) {
    if (id != schedule.active() || fleeing(id)) return BAD_ACTOR;
    const auto& p = schedule.people[id];
    return p.gear.reason(slot,p.ap,p.fatigue,schedule.statsFor(id).stamina,p.swapAP(),p.perks.has(PERK_LIFT));
}

ActionReason preparationReason(int slot, int itemSlot) {
    if (!canPrepare()) return BAD_ACTOR;
    const auto& m = squad.at(slot);
    return m.kit.reason(itemSlot,turns::allowance,0,m.value(STAMINA),gear::swapAP,m.perks.has(PERK_LIFT));
}

// Until the first edit, show the current generator's exact orientation.
// These map-local streams are independent from combat and campaign rolls.
bool reflectedRanks() {
    if(squad.formation.fixed)return false;
    if(mode==TACTICAL)return board.entry[2]>board.entry[0];
    if(!worldActive || travel.pending()<0 || travel.irtContact())return false;
    const auto place=approach::meeting(travel);
    const auto key=field::mapKey(place.site,place.location);
    const auto seed=field::layout::mix(place.seed^field::layout::mix(key));
    if(!travel.cluster.enabled)return key && (seed&1);
    if(place.site!=REEF)return field::estate19::reflected(key,place.seed);
    if(approach::assigned(travel)){
        field::estate::Plan plan{};
        plan.design(key,place.seed);
        return plan.side<0;
    }
    field::Board preview{};
    field::battlelands::Stream stream{seed};
    field::battlelands::ranks(preview,stream);
    return preview.entry[2]>preview.entry[0];
}

void deploy(Event event, U32 pirates, const fauna::Packs* packs=nullptr) {
    awards = {};
    auto patrol=worldActive ? travel.patrol(game.seed,pirates) : gear::Patrol{};
    if((game.street.active() && squad.origin==VOYAGE) || (game.pickup.active() && !convoy31::dispatch::filters(travel)) || game.rescue.active() || game.scrap.active())patrol={game.seed,__builtin_popcount(pirates),true,true};
    if(board.district())patrol.assign(board.site(),pirates);
    if(game.street.active() && worldActive && patrol.berth>=0)patrol.local=travel.jobs.active.specialist();
    if(worldActive && !game.raid.active() && !game.rescue.active() && !game.scrap.active() &&
       ((!game.pickup.active() && board.site()==DECK) || (game.street.active() && travel.jobs.active.kind()==JOB_SHUTTLE))){
        patrol.assignSweep(pirates);
        if(event==REFORMED && patrol.sweep>=0)patrol.matchSweep(schedule.people[patrol.sweep].gear);
    }
    if(event==REFORMED && patrol.berth>=0)patrol.matchGrant(schedule.people[patrol.berth].gear);
    if(event==REFORMED && patrol.count && !patrol.specialists &&
       schedule.people[field::crew+__builtin_ctz(pirates)].gear.items[HELMET].kind==VISOR)patrol={};
    // Keep the generator's anchors intact for terrain and AI. Only initial
    // deployment moves the actors. Restore uses their live cells as saved.
    if(squad.formation.fixed){
        for(int i=0;i<field::crew;++i)
            board.positions[i]=i<squad.deployed() ? squad.formation.cell(board,i) : -1;
        board.rebuild();
    }
    if(game.raid.arrived)patrol=game.raid.patrol(story_stage::terms(travel),game.seed);
    squad.deploy(board,schedule,game.mine.active() ? 0 : game.raid.active() ? game.raid.arrived : pirates,patrol,game.sortie());
    if(packs)packs->deploy(board,schedule);
    // The generator reserves twelve berths before the roster is known.
    // Neither unfilled berths nor temporary gear may scout for this party.
    if(board.district())board.refreshVisibility(true);
    // The breaker yard supplies a deck plan. Rival positions still need
    // actual line of sight. Free movement never selects through a wall.
    if(game.mine.active() || game.scrap.active() || game.street.active())for(auto& t:board.tiles)if(t.part!=LOT_VOID)t.explored=true;
    if(game.rescue.active())game.rescue.survey(board);
    for (int id = 0; id < board.extent; ++id) schedule.people[id].control(board,id);
    board.focus = schedule.active();
    game.selected = U32(board.positions[board.focus]);
    updateExposure();
    clearPreviews();
    manifest();
    record(event,U32(board.focus));
}

int prepare(int cmd, int slot, int other, int mask) {
    if (!canPrepare() || !squad.slot(slot)) return 0;
    if(cmd==ARRANGE_ROLES){
        if(slot || other)return 0;
        squad.arrange();
    } else if(cmd==PLACE_MEMBER) {
        if(!squad.place(slot,other,reflectedRanks()))return 0;
    } else if (cmd == REORDER) {
        if (!squad.swap(slot,other)) return 0;
    } else if (cmd == RAISE) {
        if (!squad.at(slot).raise(unsigned(other))) return 0;
    } else if (cmd == LEARN_PERK) {
        if (!squad.at(slot).learn(other,mask)) return 0;
    } else {
        if (preparationReason(slot,other) != READY) return 0;
        auto& kit = squad.at(slot).kit;
        kit.exchange(other);
        kit.roundLoad = kit.load();
    }
    ++game.sequence;
    if (mode == TACTICAL) deploy(REFORMED,pirateSurvivors(),
        worldActive && travel.ground.active() && !game.sortie() ? &travel.ground.packs : nullptr);
    return 1;
}

int encounter(U32 seed, int site, int location, bool keepCrew, bool woundedOnDuty = false,
              U32 pirates = roster::Company::allPirates, bool wide = false, const fauna::Packs* packs=nullptr,
              bool formation=false, approach::Start start=approach::STANDARD, int localJob=-1,int district=-1) {
    const int extent=pirates>roster::Company::allPirates ? field::slots : field::units;
    if (!pirates || pirates>=(1u<<(extent-field::crew)) || (!wide && extent>field::units)) return 0;
    const auto key = field::mapKey(site,location);
    const bool mining=localJob==mine31::kind;
    const bool planned=wide && site!=REEF && !packs && !mining;
    street28::Battle street{district};
    if(street.active()){
        if(!field::urban28::generate(board,key,seed,extent,pirates,district,street.goal))return 0;
    }else if(planned && site==DECK){
        // A pre-refit salvage contract already includes a shipyard plan.
        const bool screens=localJob!=JOB_SALVAGE || jobs::SalvageTerms(travel,travel.jobs.active).priority>=0;
        if(!vessels27::generate(board,worldActive && keepCrew ? &travel : nullptr,key,seed,extent,
                                 start==approach::QUIET,pirates,localJob,screens))return 0;
    }else if(worldActive && keepCrew && travel.irtContact()){
        if(!choirDeck::Plan{board}.build(travel,key))return 0;
    }else if (key == ~0u || !field::generate(board,key,seed,wide,extent,start==approach::QUIET,
            wide && site!=REEF,packs!=nullptr || mining,pirates,planned)) return 0;
    if (!keepCrew) {
        recruit(squad,seed,TRAINING,woundedOnDuty);
        if(formation)squad.trainFormation();
        stores = {};
    }
    mode = TACTICAL;
    game = {};
    game.seed = game.rng = seed;
    game.street=street;
    journal = {};
    checks = {};
    withdrawing = false;
    if(localJob==JOB_SHIFT){
        if(!field::gallery24::install(board,seed,true))return 0;
        game.rescue.stage=0;
    }else if(field::gallery24::site(board) && !field::gallery24::install(board,seed))return 0;
    cameraFloor=localJob==JOB_SHIFT || street.active() ? 0 : 1;
    if(mining && !game.mine.layout(board))return 0;
    if(localJob==JOB_DOWNLOAD){
        game.raid.layout(board,street.goal);
        game.raid.arrived=(1u<<story_stage::terms(travel).posted)-1;
    }
    if(localJob==JOB_SHUTTLE || localJob==JOB_HUNT){
        story_stage::layout(game.pickup,board,travel);
        game.pickup.crate=street.active() ? street.goal : game.pickup.index>=0 ?
            game.pickup.index : shuttle::Sortie::locker(board);
    }
    if(localJob==JOB_SALVAGE)game.scrap.start(board,travel,seed);
    deploy(STARTED,pirates,packs);
    if(start==approach::BOARDING){
        game.watch.boarding=true;
        issueBeacon();
    }
    return 1;
}

pirates::Decision choose() {
    const int actor = schedule.active();
    if (!automatic()) return {END_TURN,0};
    if (schedule.people[actor].stunned) return {END_TURN,0};
    if (actor>=field::crew && game.watch.quiet(board)) return game.watch.choose(board,schedule);
    if (!fleeing(actor)) {
        if(game.scrap.active() && withdrawing)return {END_TURN,0};
        if(game.scrap.active())
            return game.scrap.decision(board,schedule,travel);
        objective::Order order;
        if(game.mine.active())order.goal=board.entry[0];
        else if(game.secureConsole())order=game.street.orders(board,schedule);
        else if(worldActive && board.district()){
            if(game.raid.active())order=game.raid.defend(board,actor);
            else if(game.pickup.active()){
                const int target=game.pickup.carrier;
                // The watch covers the warehouse. Once the seal moves,
                // pursue it only while the carrier remains in sight.
                if(target>=0 && board.visibleTo(PIRATES,board.positions[target]))order.priority=target;
                else order.hold=true;
            }
            else if(board.wild)order=objective::den(board,schedule);
            else if(game.watch.beacon>=0)order=objective::hunt(board,schedule,game.watch.beacon);
            else if(!board.infiltration)order=objective::regroup(board,schedule);
        }
        return pirates::choose(board,schedule,false,false,order);
    }
    if (board.perimeter(board.positions[actor])) return {EVACUATION,0};
    const int dest = retreat::destination(board,schedule);
    return dest < 0 ? pirates::Decision{END_TURN,0} : pirates::Decision{MOVE,dest};
}

void checkHealth() {
    auto& row = journal.rows[0];
    if (!row.hit()) return;
    const int id = row.attempt.victim;
    auto& p = schedule.people[id];
    if (!p.vitals.hp) return;
    if (campaign()) {
        row.injury = p.injuries.inflict(row.attempt.type,row.result.critical(),
                                        voyage::limit(row,squad,board),die);
        if (row.injury >= 0) {
            p.adjustAfterInjury();
            board.injuries[id] = p.injuries;
            if (id < field::crew && p.injuries.sight() < 7) board.refreshVisibility();
        }
    }
    moraleRolls().damage(id,row.attempt.actor,row.result.hpBefore - p.vitals.hp);
}

int react(int controller, int mover, int from, int) {
    if (!schedule.people[mover].vitals.hp) return 1;
    const bool hit = resolve().apply(hit::contact(board,controller,from,schedule.people[controller].gear,mover),REACTED);
    if (hit) checkHealth();
    return hit;
}

bool spendStep(int actor, int ap, int fatigue) {
    return schedule.spend(actor,ap,fatigue);
}

bool arrive(int id) {
    const bool noticed=game.watch.quiet(board) && approach::spotted(board);
    if (noticed) alarm();
    moraleRolls().entered(id,withdrawing);
    return !noticed && (!fleeing(id) || !board.perimeter(board.positions[id]));
}

void evacuate(int id) {
    game.pickup.drop(board,id);
    if(game.scrap.active())game.scrap.leave(board,schedule,id,withdrawing);
    schedule.people[id].evacuated = true;
    board.remove(id);
    schedule.remove(id);
}

void removeFallen() {
    for (int id = 0; id < board.extent; ++id) {
        if (board.positions[id] < 0 || schedule.people[id].vitals.hp) continue;
        const int cell = board.positions[id];
        game.pickup.drop(board,id);
        if(game.scrap.active())game.scrap.leave(board,schedule,id,withdrawing);
        awards.record(id,schedule);
        board.remove(id);
        moraleRolls().lost(id,cell,journal.rows[0].attempt.actor);
        schedule.remove(id);
    }
}

int foeExperience(int id) {
    const auto& profile=board.profiles[id];
    return profile.role || schedule.people[id].gear.species ? profile.moraleValue : growth::trainingReward;
}
growth::Credit battleCredit(int slot) {
    return awards.credit(slot,schedule,foeExperience);
}

int battleExperience(const roster::Member& m,growth::Wide raw,bool settle){
    if(worldActive && travel.cluster.enabled)return travel.school.experience(m,squad.count,raw,settle);
    return m.creditable(m.modifiers(squad.count).apply(raw));
}

// Only an accepted command can take a live fight to its terminal state.
// Restoring, viewing, or restarting it never runs the settlement a second time.
void settleGrowth(int result) {
    for (int i = 0; i < squad.deployed(); ++i) {
        auto& m = squad.at(i);
        auto& h = m.history;
        const auto earned = battleCredit(i);
        h.lastXP = m.earn(battleExperience(m,earned.raw,true));
        h.lastOutcome = result;
        h.lastFinishes = earned.finishes;
        if (h.battles < 0x7fffffff) ++h.battles;
        if (result == VICTORY && h.victories < 0x7fffffff) ++h.victories;
        h.finishes += earned.finishes <= 0x7fffffff-h.finishes ? earned.finishes : 0x7fffffff-h.finishes;
    }
}

int perkFrom(field::Board& b,turns::Schedule& turn,int actor, int id, int to) {
    if (actor < 0 || actor >= field::crew || actor != turn.active() || fleeing(actor)) return BAD_ACTOR;
    const auto& p = turn.people[actor];
    if (!p.perks.has(id) || perks::actionAP(id) < 0) return BAD_ACTOR;
    if ((id == PERK_IGNITION && p.first) || (id == PERK_AEGIS && p.shielded) ||
        (id == PERK_REST && !p.fatigue)) return BAD_TARGET;
    if (id == PERK_RALLY && !morale::Resolution{b,turn,checks,game.sequence+1,die}.rally(actor,false)) return BAD_TARGET;
    if (id == PERK_TAUNT) {
        if(b.truce)return BAD_TARGET;
        if (!b.validCell(to) || !b.tiles[to].visible) return BAD_TARGET;
        if (b.distance(b.positions[actor],to) > perks::range(id)) return TOO_FAR;
        if(b.storey(b.positions[actor])!=b.storey(to) &&
           b.line(b.positions[actor],to)==BLOCKED_LINE)return OBSCURED;
        const int other = b.tiles[to].occupant;
        if (other < field::crew || fleeing(other)) return BAD_TARGET;
        if (turn.people[other].tauntedBy == actor) return ALREADY_TAUNTED;
    }
    if (id == PERK_PASSAGE || id == PERK_EXCHANGE) {
        const int from = b.positions[actor];
        if (!b.inContact(from,to)) return TOO_FAR;
        if (id == PERK_PASSAGE && !b.vacant(to)) return BAD_TARGET;
        if (id == PERK_EXCHANGE) {
            const int other = b.tiles[to].occupant;
            if (other < 0 || other >= field::crew || fleeing(other)) return BAD_TARGET;
        }
    }
    if (p.ap < perks::actionAP(id)) return NO_AP;
    return turn.availableFatigue() < perks::actionFatigue(id) ? TIRED : READY;
}

int activationReason(int actor, int id, int to) {
    return perkFrom(board,schedule,actor,id,to);
}

// A legal option, independent of the selected cell and any pending order.
int pipeCost(int actor) { return pipeAP+board.injuries[actor].extraMove(); }
ActionReason pipeReason(int actor,int destination) {
    if (actor<0 || actor>=field::crew || actor!=schedule.active() || automatic()) return BAD_ACTOR;
    if (destination<0 || board.pipeExit(actor)!=destination || !board.vacant(destination)) return NO_LANDING;
    if (movement::controllers(board,actor,board.positions[actor],movement::dockControl)) return ENGAGED;
    if (schedule.people[actor].ap<pipeCost(actor)) return NO_AP;
    return schedule.availableFatigue()<pipeFatigue ? TIRED : READY;
}

ActionReason panelFrom(const field::Board& b,const turns::Schedule& turn,int actor,int panel){
    if(actor<0 || actor>=field::crew || actor!=turn.active() || automatic())return BAD_ACTOR;
    if(b.prop(panel)!=CONTROL_PANEL || !b.tiles[panel].visible)return BAD_TARGET;
    const int door=b.linked(panel);
    if(!b.tiles[door].visible)return OBSCURED;
    if(!b.inContact(b.positions[actor],panel))return TOO_FAR;
    if(b.tiles[door].occupant>=0 || game.watch.beacon==door || game.pickup.crate==door ||
       (game.scrap.active() && game.scrap.loose(door)))return NO_LANDING;
    return turn.people[actor].ap<panelAP ? NO_AP : READY;
}

ActionReason panelReason(int actor,int panel){
    return panelFrom(board,schedule,actor,panel);
}

// Keep the public previews and their scratch buffers intact.
struct TurnOption { int command, action; };
TurnOption suggestOption(field::Board& b,turns::Schedule& turn,bool projected) {
    const int actor=turn.active();
    if(game.mine.active() && !withdrawing){
        const int action=game.mine.action(b,turn);
        if(action!=MINE_NONE)return {MINE_ORDER,action};
    }
    if(game.scrap.active() && !withdrawing){
        int action=game.scrap.action(b,turn);
        if(action!=JOB_NONE)return {JOB_ORDER,action};
    }
    if(game.rescue.active() && !withdrawing){
        const int action=game.rescue.action(b,turn);
        if(action!=JOB_NONE)return {JOB_ORDER,action};
    }
    if (game.pickup.active() && !withdrawing){
        int action=game.pickup.action(b,turn);
        if(action!=JOB_NONE)return {JOB_ORDER,action};
    }
    if (game.raid.active() && !game.raid.linked && game.raid.holder(b,withdrawing)==actor)
        return {JOB_ORDER,JOB_CONNECT};
    const auto& p=turn.people[actor];
    const int fatigue=turn.availableFatigue();
    // Only the person on the hatch can read its far-end interlock.
    if (!projected && pipeReason(actor,b.pipeExit(actor))==READY) return {USE_PIPE,b.pipeExit(actor)};
    for (int panel:b.panel)
        if (panelFrom(b,turn,actor,panel)==READY) return {USE_PANEL,panel};
    const bool walk=movement::canWalk(b,actor,p.ap,fatigue);
    // When hovering a path, show a follow-up skill before another walk.
    // The usual end-turn check still returns immediately for a free step.
    if (!projected && walk) return {MOVE,0};
    const auto mask=p.gear.actions();
    for (int type=CONTACT;type<ACTION_COUNT;++type) {
        if (!(mask & gear::bit(type)) || hit::action(type).ap>p.ap) continue;
        const auto canUse=[&](int to){
            return to>=0 && (!b.wide() || b.tiles[to].visible) &&
                hit::preview(b,actor,to,p.ap,fatigue,&p.gear,&turn,type).reason==READY;
        };
        if (itemskills::ranged(type)) for (int i=field::Board::doors;i<field::Board::props;++i) {
            const int to=b.fixtureCell[i];
            if (b.prop(to)==PULSE_DRUM && canUse(to)) return {ATTACK_SKILL,type};
        }
        for (int i=0;i<b.extent;++i)
            if (canUse(b.positions[i])) return {ATTACK_SKILL,type};
    }
    for (int id=0;id<PERK_COUNT;++id) {
        if (!p.perks.has(id) || perks::actionAP(id)<0 || perks::actionAP(id)>p.ap) continue;
        if (id==PERK_PASSAGE || id==PERK_EXCHANGE || id==PERK_TAUNT) {
            for (int to=0;to<b.cells;++to)
                if (perkFrom(b,turn,actor,id,to)==READY) return {USE_PERK,id};
        } else if (perkFrom(b,turn,actor,id,-1)==READY) return {USE_PERK,id};
    }
    if (walk) return {MOVE,0};
    // The first exchange can cost zero, even after spending the last AP.
    constexpr int slots[]={BACKUP,SPARE};
    for (int slot:slots)
        if (p.gear.reason(slot,p.ap,p.fatigue,turn.statsFor(actor).stamina,p.swapAP(),p.perks.has(PERK_LIFT))==READY)
            return {EQUIP,slot};
    if(game.scrap.active() && !withdrawing && game.scrap.split(turn))return {JOB_ORDER,JOB_SPLIT};
    return {END_TURN,-1};
}
TurnOption remainingOption() {
    if (mode!=TACTICAL || chartPreview || schedule.active()<0 || automatic() || game.sequence==~0u)
        return {-1,-1};
    return suggestOption(board,schedule,false);
}

#include "tempo.inc"

bool tacticalAction(int cmd, int actor, int destination, int requested = -1, int intent=INTENT_NONE) {
    if (actor < 0 || actor != schedule.active()) return false;
    int carrier=game.watch.carrier(board);
    const unsigned priorRound = schedule.round;
    Event event;
    U32 detail = U32(actor);
    if(cmd==MINE_ORDER){
        auto& run=game.mine;
        if(!run.active() || withdrawing || destination==MINE_NONE || destination!=run.action(board,schedule))return false;
        game.selected=U32(board.positions[actor]);
        if(destination==MINE_START){
            run.started=schedule.round;
            run.sequence=game.sequence+1;
            run.advance(board,schedule,awards);
            moraleRolls().resetPressure();
            event=DRILL_STARTED;
        }else{
            shuttle::Sortie::stop(schedule);
            event=MINE_LIFTED;
        }
    }else if(cmd==JOB_ORDER && game.scrap.active()){
        if(withdrawing)return false;
        event=game.scrap.issue(board,schedule,travel.jobs,destination,detail);
        if(event==STARTED)return false;
        game.selected=U32(board.positions[actor]);
    }else if(cmd==JOB_ORDER && game.rescue.active()){
        if(withdrawing || destination==JOB_NONE || destination!=game.rescue.action(board,schedule))return false;
        game.selected=U32(board.positions[actor]);
        event=game.rescue.operate(board,schedule,game.sequence+1);
    }else if(cmd==JOB_ORDER && game.pickup.active()){
        auto& flight=game.pickup;
        if(withdrawing || destination==JOB_NONE || destination!=flight.action(board,schedule))return false;
        game.selected=U32(board.positions[actor]);
        if(destination==JOB_PICKUP && flight.atSpare(board,actor)){
            auto& stories=travel.jobs.stories;
            ++stories.lead[stories.active()].result;
            flight.packed=true;
            event=LINKED_TERMINAL;
        }else if(destination==JOB_PICKUP && flight.index>=0 &&
           travel.jobs.stories.lead[STORY_DEBT].result==jobs::narrative::echo31::signedOrder){
            travel.jobs.stories.lead[STORY_DEBT].result=jobs::narrative::echo31::indexed;
            flight.crate=flight.volume;
            event=LINKED_TERMINAL;
        }else if(destination==JOB_PICKUP){
            convoy31::openPods();
            flight.carrier=actor;
            event=CRATE_TAKEN;
        }else if(destination==JOB_CALL){
            flight.called=schedule.round;
            event=SHUTTLE_CALLED_IN;
        }else{
            shuttle::Sortie::stop(schedule);
            event=SHUTTLE_LAUNCHED;
        }
    } else if(cmd==JOB_ORDER){
        if(!game.raid.active() || game.raid.linked || destination!=JOB_CONNECT ||
           game.raid.holder(board,withdrawing)!=actor)return false;
        game.raid.linked=schedule.round;
        game.raid.reinforce(board,schedule,story_stage::terms(travel),game.seed);
        game.selected=U32(game.raid.terminal);
        event=LINKED_TERMINAL;
    } else if (cmd == USE_PERK) {
        const int id = destination;
        if (activationReason(actor,id,int(game.selected)) != READY ||
            !schedule.spend(actor,perks::actionAP(id),perks::actionFatigue(id))) return false;
        auto& p = schedule.people[actor];
        if (id == PERK_RALLY) moraleRolls().rally(actor,true);
        if (id == PERK_TAUNT) {
            alarm();
            const int other = board.tiles[game.selected].occupant;
            if(game.scrap.active())game.scrap.anger(board);
            schedule.people[other].tauntedBy = actor;
            detail |= U32(other+1) << 24;
        }
        if (id == PERK_REST) p.fatigue /= 2;
        if (id == PERK_IGNITION) p.first = true;
        if (id == PERK_AEGIS) p.shielded = true;
        if (id == PERK_EXCHANGE) {
            const int other = board.tiles[game.selected].occupant;
            board.positions[other] = board.positions[actor];
            board.positions[actor] = int(game.selected);
            board.rebuild();
            arrive(other);
            arrive(actor);
        }
        if (id == PERK_PASSAGE) {
            board.step(actor,int(game.selected));
            arrive(actor);
        }
        game.selected = U32(board.positions[actor]);
        event = ACTIVATED_PERK;
        detail |= (U32(perks::actionAP(id)) << 8) | (U32(id) << 16);
    } else if (cmd == EQUIP) {
        auto& p = schedule.people[actor];
        const int cost = p.swapAP();
        if (swapReason(actor,destination) != READY || !schedule.spend(actor,cost,0)) return false;
        if (!cost) p.switched = true;
        auto& kit = schedule.people[actor].gear;
        kit.exchange(destination);
        if (destination == BACKUP) p.lowerStances();
        p.control(board,actor);
        event = EQUIPPED;
        const int selected = board.tiles[game.selected].occupant;
        if (selected >= 0 && selected < field::crew) game.selected = U32(board.positions[actor]);
        detail |= (U32(cost) << 8) | (U32(destination) << 16);
    } else if (cmd == ATTACK) {
        const auto p = predict(actor,destination,requested);
        if (p.reason != READY) return false;
        const auto cost = hit::action(p.attempt.type,schedule.people[actor].perks);
        if (!schedule.spend(actor,cost.ap,cost.fatigue)) return false;
        if(game.scrap.active() && actor<field::crew && !itemskills::self(p.attempt.type))game.scrap.anger(board);
        if (!itemskills::self(p.attempt.type)) alarm();
        carrier=game.watch.carrier(board);
        if(itemskills::spread(p.attempt.type)){
            hit::Attempt rays[field::slots];
            rays[0]=p.attempt;
            int n=1;
            // Snapshot every test so a guard falling or a morale change
            // cannot invalidate the odds shown for a later impact.
            for(int i=0;i<board.extent;++i){
                if(i==actor || i==p.attempt.victim || board.positions[i]<0)continue;
                if(hit::sectorRay(board,schedule,p.attempt,board.positions[i],rays[n]))++n;
            }
            bool hit=false;
            for(int i=0;i<n;++i){
                hit|=resolve().apply(rays[i],i ? SECTOR_IMPACT : ATTACKED);
                checkHealth();
            }
            if(!hit && schedule.people[actor].perks.has(PERK_TUNING))++schedule.people[actor].misses;
        }else{
            resolve().apply(p.attempt,ATTACKED,&p.cover);
            checkHealth();
        }
        event = ATTACKED;
        detail |= (U32(cost.ap) << 8) | (U32(cost.fatigue) << 16);
        removeFallen();
        // A defeated target must not arm a move to its newly empty tile.
        // The actual impact cell remains in the combat journal.
        game.selected = U32(board.vacant(destination) && board.positions[actor]>=0 ? board.positions[actor] : destination);
    } else if(cmd==USE_PANEL){
        if(panelReason(actor,destination)!=READY || !schedule.spend(actor,panelAP,0))return false;
        const int door=board.linked(destination);
        field::props::change(board,board.fixtureIndex(door));
        board.refreshVisibility();
        if(game.watch.quiet(board) && approach::spotted(board))alarm();
        game.selected=U32(door);
        event=board.prop(door)==DOOR_OPEN ? DOOR_OPENED : DOOR_CLOSED;
        detail|=U32(panelAP)<<8;
    } else if (cmd == USE_PIPE) {
        if (pipeReason(actor,destination)!=READY) return false;
        const int ap=pipeCost(actor);
        if (!schedule.spend(actor,ap,pipeFatigue)) return false;
        board.positions[actor]=destination;
        board.rebuild();
        arrive(actor);
        game.selected=U32(destination);
        event=USED_PIPE;
        detail|=(U32(ap)<<8)|(U32(pipeFatigue)<<16);
    } else if (cmd == MOVE) {
        movement::Path path{};
        if (!plan(path, actor, destination)) return false;
        // Resolve reactions on the exact board reached by each prior step.
        // Retain the stopping cell even if the actor was removed there.
        const auto result = movement::execute(path,board,actor,react,movement::dockControl,spendStep,arrive);
        if(game.rescue.active() && actor<field::crew && !fleeing(actor))
            game.rescue.follow(board,path,board.positions[actor],game.sequence+1);
        if (game.watch.quiet(board)) game.watch.arrived(board,schedule,actor);
        game.selected = U32(board.positions[actor]);
        removeFallen();
        const bool reachedAlarm=game.watch.alarm==game.sequence+1 && board.positions[actor]==destination;
        event = result.interrupted && !reachedAlarm ? INTERRUPTED : MOVED;
        if (board.perimeter(board.positions[actor]) && fleeing(actor)) {
            evacuate(actor);
            event = EVACUATION;
        }
        detail |= (U32(result.ap) << 8) | (U32(result.fatigue) << 16);
    } else if (cmd == RETREAT) {
        if (destination || withdrawing) return false;
        withdrawing = true;
        event = WITHDREW;
        for (int i = 0; i < field::crew; ++i)
            if (board.perimeter(board.positions[i])) evacuate(i);
        if (schedule.active() >= 0) game.selected = U32(board.positions[schedule.active()]);
    } else if (cmd == EVACUATION) {
        game.selected = U32(board.positions[actor]);
        evacuate(actor);
        event = EVACUATION;
    } else {
        if (destination || !schedule.advance(actor, cmd == WAIT)) return false;
        schedule.people[actor].control(board,actor);
        event = cmd == WAIT ? WAITED : TURN_ENDED;
        game.selected = U32(board.positions[schedule.active()]);
    }
    // Track the actual cell after a swap, push or intercepted step. A lost
    // carrier leaves the beacon on the field. A pickup requires ending on it.
    if(carrier>=0 && board.positions[carrier]>=0)game.watch.beacon=board.positions[carrier];
    else if(carrier==actor && cmd==MOVE)game.watch.beacon=int(game.selected);
    if((event==MOVED || event==INTERRUPTED || event==USED_PIPE) && actor<field::crew && carrier<0 && game.watch.carrier(board)==actor)
        intent=INTENT_TAKEN;
    if(event==MOVED || event==INTERRUPTED || event==USED_PIPE || event==ATTACKED)detail|=U32(intent)<<24;
    if (schedule.round != priorRound) {
        if(game.secureConsole() && !withdrawing)game.street.advance(board,schedule);
        if(game.mine.active())game.mine.advance(board,schedule,awards);
        if(game.raid.active())game.raid.advance(board,schedule,story_stage::terms(travel),game.seed,withdrawing);
        moraleRolls().resetPressure();
    }
    if (schedule.active() != actor || schedule.round != priorRound) moraleRolls().recover();
    if(game.scrap.active())game.scrap.track(board,schedule,withdrawing);
    if(game.pickup.active())game.pickup.track(board,schedule,withdrawing);
    fauna::signals(board,schedule,schedule.round!=priorRound,schedule.active()!=actor || schedule.round!=priorRound);
    board.focus = schedule.active() < 0 ? actor : schedule.active();
    ++game.sequence;
    record(event, detail);
    updateExposure();
    if (schedule.ended()) settleGrowth(outcome());
    manifest();
    if (schedule.active() >= 0 && (actor != schedule.active() || cmd==USE_PANEL))
        game.selected = U32(board.positions[board.focus]);
    clearPreviews();
    return true;
}
} // namespace

static void depart(unsigned seed,int id,bool galaxy) {
    const bool modern=galaxy && !pace::historical;
    const auto& initial=departure::manifest(id,modern);
    worldActive=chartPreview=false;
    mode=COMPANY;
    game={};
    game.seed=seed;
    clearPreviews();
    travel={};
    travel.bank.origin=id;
    travel.bank.modern=modern;
    travel.bank.pressure=modern;
    travel.bank.credits=initial.credits;
    travel.bank.kits=initial.tools*15;
    travel.bank.food=initial.provisions;
    travel.bank.ammo=initial.ammo;
    travel.hull.kind=initial.hull;
    travel.hull.armory.reset(initial.hull);
    recent={};
    naval31::clear();
    stores={};
    stores.medicine=initial.medicine;
    squad={};
    squad.origin=VOYAGE;
    squad.capacity=travel.hull.capacity();
    State creation{};
    creation.rng=seed ^ 0x7d47c82bu;
    departure::assemble(squad,id,[&](int sides){return int(roll(creation,sides));},modern ? &travel.bank.next : nullptr);
    travel.cluster.reset(seed,galaxy,modern);
    travel.ground.packs.expanded=modern;
    if(galaxy)travel.jobs.init(travel,squad);
    worldActive=true;
}

int startCampaign(unsigned seed,int id){
    if(!departure::known(id))return 0;
    depart(seed,id,true);
    return 1;
}

void start(unsigned seed, int scenario) {
    if (scenario == CAMPAIGN || scenario == GALAXY) {
        depart(seed,START_FOUNDERS,scenario==GALAXY);
        return;
    }
    if (scenario == ORBIT) {
        chart::active=chart::classic();
        worldActive = chartPreview = false;
        orbit::reset(seed);
        mode = ORBIT;
        return;
    }
    if (scenario == TACTICAL) {
        startEncounter(seed,REEF,0);
        return;
    }
    if (scenario == COMPANY) {
        startCrew(seed,FOUNDERS);
        return;
    }
    if (scenario != DRILL) return;
    worldActive = chartPreview = false;
    mode = scenario;
    game = {};
    game.seed = game.rng = seed;
    game.selected = origin;
    record(STARTED, 0);
}

int startEncounter(unsigned seed, int site, int location) {
    if (!encounter(seed,site,location,false)) return 0;
    worldActive = chartPreview = false;
    return 1;
}

int restartEncounter(unsigned seed, int site, int location) {
    if (worldActive) return 0;
    return canDepart() || (mode == TACTICAL && squad.origin == TRAINING)
        ? encounter(seed,site,location,true) : 0;
}

int startBattle(unsigned seed, int site, int location) {
    if (!encounter(seed,site,location,false,false,roster::Company::allPirates,true)) return 0;
    worldActive = chartPreview = false;
    return 1;
}

int startUrban(unsigned seed,int kind,int keepCrew){
    if(unsigned(kind)>7 || unsigned(keepCrew)>1 ||
       (keepCrew && (worldActive || mode!=TACTICAL || squad.origin!=TRAINING)))return 0;
    if(!encounter(seed,SURFACE,0,keepCrew,false,roster::Company::allPirates,true,
                  nullptr,false,approach::STANDARD,-1,kind))return 0;
    worldActive=chartPreview=false;
    return 1;
}

int startFormation(unsigned seed,int site,int location){
    if(!encounter(seed,site,location,false,false,roster::Company::allPirates,true,nullptr,true))return 0;
    worldActive=chartPreview=false;
    return 1;
}

int restartBattle(unsigned seed, int site, int location) {
    if (worldActive || mode != TACTICAL || squad.origin != TRAINING) return 0;
    return encounter(seed,site,location,true,false,roster::Company::allPirates,true);
}

int restartApproach(unsigned seed, int site, int location) {
    if (worldActive || mode!=TACTICAL || squad.origin!=TRAINING || !board.wide() || site==REEF) return 0;
    return encounter(seed,site,location,true,false,roster::Company::allPirates,true,nullptr,false,approach::QUIET);
}

int startCrew(unsigned seed, int kind) {
    if (kind != TRAINING && kind != FOUNDERS && kind != VOYAGE) return 0;
    worldActive = chartPreview = false;
    if (kind == TRAINING) return encounter(seed,REEF,0,false,true);
    stores = {};
    recruit(squad,seed,kind,false);
    mode = COMPANY;
    game = {};
    game.seed = seed;
    clearPreviews();
    return 1;
}

int act(int cmd, int a, int b, int c) {
    if (mode == ORBIT) return orbit::act(cmd, a, b, c);
    if(engaged()){
        if(b || c)return 0;
        if(cmd==RESUME_NAVAL && !a){naval31::resume();return 1;}
        return cmd==END_NAVAL && settleEngagement(a);
    }
    if (worldActive && cmd == WORLD_VIEW) {
        if (mode != TACTICAL || b || c || (a!=0 && a!=1) || chartPreview == bool(a)) return 0;
        chartPreview = bool(a);
        return 1;
    }
    if (chartPreview) return 0;
    if(worldActive && mode==COMPANY && !travel.hull.integrity && cmd!=DIALOGUE)return 0;
    if (cmd==PLAN_ORDER) {
        if (!worldActive || !travel.cluster.enabled || mode!=TACTICAL ||
            a<0 || a!=schedule.active() || automatic()) return 0;
        const PlannedOrder order{b,c};
        if ((b==game.order.command && c==game.order.action) ||
            (b==-1 ? c!=0 : !order.valid(board,schedule,withdrawing))) return 0;
        game.order=order;
        return 1;
    }
    if(worldActive && mode==COMPANY && travel.cluster.enabled &&
       (cmd==HIRE || cmd==TRYOUT || cmd==BUY_CARGO || cmd==SELL_CARGO || cmd==FIT_CARGO || cmd==REPAIR_CARGO || cmd==STOW_ITEM))
        return travel.trade(cmd,a,b,c,squad,stores);
    if(worldActive && mode==COMPANY && travel.cluster.enabled && cmd==REPAIR_HULL){
        if(!travel.port || travel.pending()>=0 || travel.cluster.flying() || !squad.count ||
           !travel.hull.repair(a,b,c,travel.bank))return 0;
        travel.course=travel.preview={};
        return 1;
    }
    if(worldActive && mode==COMPANY && travel.cluster.enabled && (cmd==INSTALL || cmd==BERTH || cmd==BUY_HULL || cmd==RIG_ORDER)){
        if(travel.pending()>=0 || !squad.count)return 0;
        if(cmd==BERTH)return travel.ward.command(a,b,c,squad,travel.hull.working(INFIRMARY));
        if(cmd==RIG_ORDER)return travel.hull.rigOrder(a,b,c,travel.bank,travel.port,travel.cluster.flying());
        if(cmd==BUY_HULL)return !c && travel.hull.buy(a,b,squad,travel.bank,travel.port,travel.cluster.flying());
        return !b && !c && travel.hull.install(a,squad,travel.bank,travel.port,travel.cluster.flying());
    }
    if(worldActive && mode==COMPANY && (cmd==CRAFT || cmd==CANCEL_CRAFT || cmd==STUDY || cmd==TRAIN_FLIGHT)){
        if(!travel.shipOrders(squad))return 0;
        if(cmd==STUDY || cmd==TRAIN_FLIGHT)return travel.school.command(a,b,c,squad,cmd==TRAIN_FLIGHT);
        return travel.bank.workshop.command(cmd,a,b,c,travel.bank,stores);
    }
    if(worldActive && mode==COMPANY && travel.cluster.enabled && cmd==MINE_ORDER){
        if(c || !squad.count)return 0;
        if(a!=MINE_LAND)return mine31::transact(travel,a,b);
        if(!canDepart() || !mine31::allowed(travel,a,b))return 0;
        const auto group=mine31::meeting(travel);
        return encounter(group.seed,group.site,group.location,true,false,group.mask,true,nullptr,false,approach::STANDARD,mine31::kind);
    }
    if(worldActive && mode==COMPANY && travel.cluster.enabled && cmd==JOB_ORDER){
        if(a==JOB_SCRAP_SELL || a==JOB_SCRAP_FIT)
            return salvage::redeem(travel,squad,a,b,c);
        if(a!=JOB_LAND)return travel.jobs.command(travel,squad,cmd,a,b,c);
        const bool launchSite=travel.jobs.active.viaPad || travel.jobs.active.kind()==JOB_RAID ? !travel.port : travel.port;
        if(c || b!=travel.jobs.active.id || !launchSite || travel.dialogue ||
           !canDepart() || (!download::ready(travel,orbit::state) && !shuttle::ready(travel,orbit::state) &&
                            !shift::ready(travel,orbit::state) && !salvage::ready(travel,orbit::state) &&
                            !street28::ready(travel,orbit::state)))return 0;
        const int kind=travel.jobs.active.kind();
        const auto group=kind==JOB_URBAN ? street28::meeting(travel) : kind==JOB_SALVAGE ? salvage::meeting(travel) :
            kind==JOB_SHIFT ? shift::meeting(travel) : kind==JOB_SHUTTLE ? shuttle::meeting(travel) : download::meeting(travel);
        if(!encounter(group.seed,group.site,group.location,true,false,group.mask,true,nullptr,false,approach::STANDARD,
                      kind==JOB_RAID ? JOB_DOWNLOAD : kind,travel.jobs.active.district()))return 0;
        travel.port=false;
        return 1;
    }
    if(worldActive && mode==COMPANY && travel.cluster.enabled && cmd==STORY_ORDER){
        if(c!=STORY_LAND)return squad.count && travel.jobs.stories.command(travel,stores.cargo,a,b,c);
        const story_stage::Stage stage(travel);
        if(a!=stage.story || b!=stage.phase || !travel.port || travel.dialogue ||
           !canDepart() || !stage.ready(travel,orbit::state))return 0;
        if(stage.kind==STORY_STAGE_COLD && jobs::narrative::saltLot(stores.cargo)<0)return 0;
        const auto group=stage.meeting(travel);
        if(!encounter(group.seed,group.site,group.location,true,false,group.mask,true,nullptr,false,
                      approach::STANDARD,stage.mission))return 0;
        travel.port=false;
        return 1;
    }
    if (game.sequence == ~0u) return 0;
    if (cmd == ATTACK_SKILL)
        return mode == TACTICAL && !automatic() && c >= CONTACT && c < ACTION_COUNT && tacticalAction(ATTACK,a,b,c);
    if (c && cmd != LEARN_PERK &&
        !(cmd==COURSE && mode==COMPANY && worldActive && travel.ground.active())) return 0;
    if (cmd == REORDER || cmd == PREPARE || cmd == RAISE || cmd == LEARN_PERK ||
        cmd==PLACE_MEMBER || cmd==ARRANGE_ROLES) return prepare(cmd,a,b,c);
    if (worldActive && mode == COMPANY) {
        if(cmd==INTERCEPT)return !a && !b && interceptContact();
        if(cmd==OPEN_NAVAL)return !a && !b && canEngage() && naval31::begin(meetingAt(travel));
        const int changed=travel.command(cmd,a,b,c,squad,stores);
        // A signed hunt can move the meeting from a ship to a nearby base.
        if(changed && cmd==ADVANCE && travel.hull.defending && approach::meeting(travel).site!=DECK)
            travel.hull.defending=0;
        if(changed && cmd==ADVANCE && underAttack())return naval31::begin(meetingAt(travel));
        return changed;
    }
    if (cmd == RETURN_CREW) {
        if (a || b || mode != TACTICAL || !schedule.ended()) return 0;
        if(!campaign() && game.street.active())return startUrban(game.seed+1,game.street.kind,1);
        if (!campaign() && specialField()) return restartApproach(game.seed+1,board.site(),board.location());
        if (!campaign()) return board.wide() ? restartBattle(game.seed+1,board.site(),board.location())
                                             : restartEncounter(game.seed+1,board.site(),board.location());
        // Only orbital groups can fulfill a patrol assignment.
        const int group=worldActive && !travel.ground.active() ? travel.pending() : -1;
        const bool local=game.sortie() && convoy31::stage()!=STORY_STAGE_FILTERS;
        if (worldActive && !local && !travel.finish(outcome(),pirateSurvivors())) return 0;
        const bool market=worldActive && travel.cluster.enabled;
        if(market && travel.hull.defending){
            static_cast<hull::Damage&>(travel.hull)=travel.hull.after(schedule.round,outcome());
            travel.course=travel.preview={};
        }
        stores.cargo.collect(schedule,drops,squad.deployed(),market ? &travel.bank.next : nullptr);
        report.apply(squad,schedule);
        if(market){
            stores.medicine+=samples();
            travel.school.prune(squad);
            travel.ward.prune(squad);
            travel.bank.recharge(squad);
            if(game.mine.active())travel.mine.close(travel.ground.map.serial(),
                outcome()==VICTORY && schedule.objectiveWon && squad.count ? game.mine.wave(schedule.round) : 0);
            if(game.scrap.active())game.scrap.settle(travel.jobs,outcome());
            if(game.sortie())story_stage::Stage(travel).settle(travel,outcome(),squad.count>0 && travel.hull.integrity,convoy31::load(convoy31::stage()),schedule.round,stores.cargo);
            travel.jobs.resolve(travel,squad,group,outcome(),local);
        }
        mode = COMPANY;
        const U32 seed = worldActive ? orbit::state.seed : game.seed;
        game = {};
        game.seed = seed;
        clearPreviews();
        return 1;
    }
    if (cmd == REST_DAY) {
        if (a || b || !canRest()) return 0;
        stores.restDay(squad);
        ++game.sequence;
        return 1;
    }
    if (!game.count) return 0;
    if (mode == TACTICAL) {
        if (schedule.active() < 0) return 0;
        if (automatic()) {
            if (cmd != AUTO_STEP || a != schedule.active() || b) return 0;
            const auto next = choose();
            return tacticalAction(next.cmd,a,next.destination,next.skill,next.intent) || tacticalAction(END_TURN,a,0);
        }
    }
    if(mode==TACTICAL && cmd==MINE_ORDER && game.mine.active() && b==travel.mine.uid)
        return tacticalAction(cmd,schedule.active(),a);
    if(mode==TACTICAL && cmd==JOB_ORDER && (a==JOB_CONNECT || (a>=JOB_SPLIT && a<=JOB_DEPART) || (a>=JOB_PICKUP && a<=JOB_SHIFT_EXIT)) && b>0 && b==story_stage::token(travel))
        return tacticalAction(cmd,schedule.active(),a);
    if (mode == TACTICAL && (cmd == WAIT || cmd == END_TURN || cmd == MOVE || cmd == USE_PIPE || cmd == USE_PANEL || cmd == ATTACK || cmd == EQUIP || cmd == RETREAT || cmd == USE_PERK))
        return tacticalAction(cmd, a, b);
    if (b) return 0;
    if (mode == TACTICAL && cmd == SELECT_UNIT) {
        if (a < 0 || a >= field::crew) return 0;
        a = board.positions[a];
    } else if (cmd != SELECT) return 0;
    const int limit = mode == TACTICAL ? board.cells : pointCount;
    if (a < 0 || a >= limit || U32(a) == game.selected || (estateBattle() && !board.selectable(a))) return 0;
    if (mode == TACTICAL) {
        const int unit = board.tiles[a].occupant;
        if (unit >= 0 && unit < field::crew) board.focus = unit;
        clearPreviews();
    }
    game.selected = U32(a);
    ++game.sequence;
    record(SELECTED_CELL, mode == TACTICAL ? U32(board.focus) : roll(game, 100));
    return 1;
}

// Automated decisions always go through act(). Stalled battles roll back
// to the pre-command state. No synthetic results or changes to the crew.
static bool finishAuto() {
    for (int n = 0; n < 1024 && !schedule.ended(); ++n) {
        const int actor = schedule.active();
        objective::Order mission;
        if(game.secureConsole() && !automatic()){
            mission=game.street.orders(board,schedule);
            if(!street28::Battle::armed(board,schedule)){
                // An enemy visibly holding the console will never leave
                // voluntarily. Withdraw through the real exits, with all
                // normal reactions and losses, instead of passing forever.
                if(mission.priority>=field::crew && act(RETREAT,actor,0,0))continue;
                if(mission.goal>=0){
                    const int to=game.street.approach(board,schedule);
                    if(to>=0 && act(MOVE,actor,to,0))continue;
                }
            }
        }
        if(game.mine.active() && !automatic()){
            const int action=game.mine.action(board,schedule);
            if(action!=MINE_NONE){
                if(!act(MINE_ORDER,action,travel.mine.uid,0))break;
                continue;
            }
            if(schedule.round>16 && act(RETREAT,actor,0,0))continue;
            mission.goal=game.mine.destination(board,actor);
            mission.hold=mission.goal<0;
        }
        if(game.scrap.active() && !automatic()){
            const auto step=game.scrap.decision(board,schedule,travel);
            if(game.scrap.split(schedule))act(JOB_ORDER,JOB_SPLIT,travel.jobs.active.id,0);
            else if(!(step.cmd==JOB_ORDER ? act(JOB_ORDER,step.destination,travel.jobs.active.id,0) :
                    act(step.cmd,actor,step.destination,0)))act(END_TURN,actor,0,0);
            continue;
        }
        if(game.rescue.active() && !automatic()){
            const int action=game.rescue.action(board,schedule);
            if(action!=JOB_NONE){
                if(!act(JOB_ORDER,action,story_stage::token(travel),0))break;
                continue;
            }
            const int to=game.rescue.nextStep(board,schedule);
            if(to>=0 && !movement::controllers(board,actor,board.positions[actor],movement::dockControl)){
                if(!act(MOVE,actor,to,0) && !act(END_TURN,actor,0,0))break;
                continue;
            }
        }
        if(game.pickup.active() && !automatic()){
            int action=game.pickup.action(board,schedule);
            if(action!=JOB_NONE){
                if(!act(JOB_ORDER,action,story_stage::token(travel),0))break;
                continue;
            }
            mission=game.pickup.orders(board,schedule);
        }
        if(game.raid.active() && !automatic()){
            const int target=game.raid.terminal;
            const int owner=board.tiles[target].occupant;
            if(owner==actor && !game.raid.linked){
                if(!act(JOB_ORDER,JOB_CONNECT,story_stage::token(travel),0))break;
                continue;
            }
            if(owner==actor)mission.hold=true;
            // The console remains a known destination after sight of a
            // guard is lost. Reacquire it before choosing an attack.
            else if(owner<0 || !board.tiles[target].visible)mission.goal=target;
            else if(owner>=field::crew){
                mission.priority=owner;
                if(!street28::Battle::armed(board,schedule) && act(RETREAT,actor,0,0))continue;
            }
            else if(!game.raid.linked)mission.hold=true;
        }
        const auto next = automatic() ? pirates::Decision{AUTO_STEP,0} :
            pirates::choose(board,schedule,true,(worldActive && travel.bank.modern) || squad.formationDrill(),mission);
        if (!act(next.skill<0 ? next.cmd : ATTACK_SKILL,actor,next.destination,next.skill<0 ? 0 : next.skill) && !act(END_TURN,actor,0,0)) break;
    }
    return schedule.ended();
}
int voyageAuto() {
    if (chartPreview || mode != TACTICAL || !campaign() || schedule.ended()) return 0;
    const int size = saveSize();
    savePtr();
    if (finishAuto()) return 1;
    restore(size);
    return 0;
}

int exercise() {
    if (mode != TACTICAL || squad.origin != TRAINING || !canPrepare()) return 0;
    const int size = saveSize();
    savePtr();
    const U32 seed = game.seed;
    if(game.street.active()){
        const int kind=game.street.kind;
        if(startUrban(seed,kind,1) && finishAuto() && startUrban(seed+1,kind,1))return 1;
    }else if (board.wide()) {
        const int site = board.site(), location = board.location();
        const auto reset=specialField() ? restartApproach : restartBattle;
        if (reset(seed,site,location) && finishAuto() && reset(seed+1,site,location)) return 1;
    } else if (restartEncounter(seed,REEF,0) && finishAuto() && restartEncounter(seed+1,REEF,0)) return 1;
    restore(size);
    return 0;
}

int pick(double x, double z) {
    if (worldMap() && travel.ground.active())return __builtin_fabs(x)<=180 && __builtin_fabs(z)<=90 ?
        travel.ground.map.pick(globe::unit(x,z)) : -1;
    if (mode == ORBIT || worldMap()) return orbit::pick(x, z);
    if (mode == COMPANY) return -1;
    if (mode == TACTICAL) {
        int id=field::mapPick(board,x,z);
        if(board.tower() && id>=0)id+=cameraFloor*board.base();
        return board.selectable(id) ? id : -1;
    }
    double minimum = 1.0;
    int id = -1;
    for (int i = 0; i < pointCount; ++i) {
        const double dx = x - points[i].x, dz = z - points[i].z;
        const double d2 = dx*dx + dz*dz;
        if (d2 < minimum) {
            id = i;
            minimum = d2;
        }
    }
    return id;
}
double probe(double x, double z, int key) {
    if(worldMap() && travel.ground.active()){
        if(!(__builtin_fabs(x)<=180 && __builtin_fabs(z)<=90))return -1;
        switch(key){
            case MEDIUM:return SPACE;
            case SPEED_MULT:case SIGHT_MULT:case FOOD_MULT:case SURVEYED:return 1;
            case SCAN_RADIUS:return 120;
        }
        return -1;
    }
    return mode == ORBIT || worldMap() ? orbit::state.survey.probe(x, z, key) : -1;
}

int hexAt(int q, int r) {
    const int id=mode == TACTICAL ? board.index(q, r) : -1;
    return id>=0 && board.tower() ? id+cameraFloor*board.base() : id;
}
int neighbor(int cell, int direction) {
    if(mode!=TACTICAL)return -1;
    const int next=board.adjacent(cell,direction);
    if(direction==6 && (!board.selectable(cell) || !board.selectable(next)))return -1;
    return next;
}
int hexDistance(int from, int to) {
    return mode == TACTICAL ? board.distance(from, to) : -1;
}
int contact(int from, int to) {
    if (mode != TACTICAL || !board.validCell(from) || !board.validCell(to)) return -1;
    return board.inContact(from, to);
}
int sight(int from, int to) {
    return mode == TACTICAL ? board.line(from, to) : -1;
}
int previewPath(int actor, int destination) {
    preview = {};
    allyBlock=false;
    if (mode == TACTICAL && board.hidden(actor)) return 0;
    const bool ready=plan(preview, actor, destination);
    if (estateBattle() && automatic()) for (int i=1;i<=preview.steps;++i) {
        if (!board.tiles[preview.cells[i]].visible) {
            preview={};
            return 0;
        }
    }
    if (ready) arrival=projectArrival(actor);
    else if (mode==TACTICAL && actor>=0 && actor==schedule.active() && !automatic() &&
             board.validCell(destination) && board.tiles[destination].cover==OPEN &&
             (!preview.steps || board.distance(board.positions[actor],destination)*2<=schedule.people[actor].ap)) {
        // Explain an actual blockade only if removing friendly occupants
        // would open the route or put it within budget. Use surveyed cells
        // and visible enemies, exactly as for the original projection.
        auto known=board;
        known.conceal();
        if (known.vacant(destination)) {
            for (int id=0;id<field::crew;id++)
                if (id!=actor && known.positions[id]>=0) known.tiles[known.positions[id]].occupant=-1;
            movement::Path clear{};
            allyBlock=crewPath(clear,known,actor,destination) || (!preview.steps && clear.steps);
        }
    }
    return ready;
}
int routeInfo(int step, int key) {
    if (mode==TACTICAL && step==0 && key==PATH_ALLY_BLOCK) return allyBlock;
    if (mode==TACTICAL && step==0 && preview.affordable) {
        if (key==PATH_LEFT) return arrival.left;
        if (key==PATH_NEXT_COMMAND) return arrival.next.command;
        if (key==PATH_NEXT_ACTION) return arrival.next.action;
        if (key==PATH_REACTOR) return arrival.reactor;
    }
    if (mode==TACTICAL && key==PATH_EXPOSURE && step>=0 && step<=preview.steps)
        return step==0 ? exposureStep(preview) : int(game.watch.quiet(board) &&
            schedule.active()<field::crew && exposure[preview.cells[step]]);
    return mode == TACTICAL ? preview.info(step, key) : -1;
}
double reactionRisk() {
    if (mode != TACTICAL || !preview.affordable) return -1;
    if (!preview.costs[0].threats || exposureStep(preview)) return 0;
    // Follow the surviving (all misses) branch. Each missed contact can
    // reduce the remaining fatigue budget and preclude a later attempt.
    auto simulated = board;
    auto projected = schedule;
    const int actor = schedule.active();
    if (actor < field::crew && !automatic()) simulated.conceal();
    int room = schedule.availableFatigue();
    double clear = 1;
    for (int step = 1; step <= preview.steps; ++step) {
        room -= preview.costs[step].fatigue;
        if (room < 0) break;
        const int from = preview.cells[step-1];
        int ids[field::maxContacts];
        const int count = movement::controllers(simulated,actor,from,movement::dockControl,ids);
        for (int i = 0; i < count; ++i) {
            auto& target = projected.people[actor];
            target.fatigue = projected.statsFor(actor).capacity()-room;
            auto reaction = hit::contact(simulated,ids[i],from,projected.people[ids[i]].gear,actor);
            reaction.capture(simulated,projected);
            clear *= (100 - reaction.compute(simulated).probability()) / 100;
            if (projected.people[ids[i]].perks.has(PERK_TUNING)) ++projected.people[ids[i]].misses;
            room = room > 2 ? room-2 : 0;
        }
        if (simulated.vacant(preview.cells[step]))
            simulated.step(actor,preview.cells[step],simulated.positions[actor]==from ? -1 : from,false);
    }
    return 100 * (1 - clear);
}
int previewAttack(int actor, int target) {
    int skill=-1;
    if(mode==TACTICAL && automatic() && actor==schedule.active() && !board.hidden(actor) &&
       (board.profiles[actor].role || schedule.people[actor].gear.role()==ROLE_GUARD)){
        const auto next=choose();
        if(next.cmd==ATTACK && next.destination==target)skill=next.skill;
    }
    prediction = mode == TACTICAL && board.hidden(actor) ? hit::Preview{{},{},BAD_ACTOR} : predict(actor,target,skill);
    return prediction.reason == READY;
}
int previewSkill(int actor, int target, int type) {
    if (mode != TACTICAL || automatic()) prediction = {{},{},BAD_ACTOR};
    else if (type < CONTACT || type >= ACTION_COUNT) prediction = {{},{},BAD_SKILL};
    else prediction = predict(actor,target,type);
    return prediction.reason == READY;
}
int previewPerk(int actor, int id, int target) {
    if (mode != TACTICAL || automatic()) return BAD_ACTOR;
    return activationReason(actor,id,target);
}
void prepareZone(int actor, int cmd, int skill) {
    for (auto& cell : zone) cell = false;
    if (mode != TACTICAL || actor < 0 || actor != schedule.active() || automatic()) return;
    if (cmd == MOVE) {
        auto known = board;
        known.conceal();
        const movement::detail::Routes routes(known,actor);
        movement::Path path{};
        const int ap = schedule.people[actor].ap;
        for (int i = 0; i < board.cells; ++i) {
            if (!(known.district() ? known.tiles[i].explored : known.tiles[i].visible) || 2*known.distance(known.positions[actor],i)>ap ||
                !crewPath(path,known,actor,i,&routes)) continue;
            const int stop=exposureStep(path);
            zone[i]=!stop || stop==path.steps;
        }
    } else if (cmd == ATTACK_SKILL && skill >= CONTACT && skill < ACTION_COUNT) {
        for (int i = 0; i < board.cells; ++i)
            zone[i] = board.tiles[i].visible && predict(actor,i,skill,true).reason == READY;
    } else if (cmd == USE_PERK && skill == PERK_RALLY && activationReason(actor,skill,-1) == READY) {
        for (int id = 0; id < field::crew; ++id)
            if (moraleRolls().rallyChance(actor,id) >= 0) zone[board.positions[id]] = true;
    } else if (cmd == USE_PERK && (skill == PERK_PASSAGE || skill == PERK_EXCHANGE || skill == PERK_TAUNT)) {
        for (int i = 0; i < board.cells; ++i)
            zone[i] = board.tiles[i].visible && activationReason(actor,skill,i) == READY;
    }
}
double actionInfo(int key) {
    return mode == TACTICAL ? prediction.read(board,key) : -1;
}
int setCameraFloor(int level) {
    if(mode!=TACTICAL || (!board.gallery() && !board.tower()) || unsigned(level)>(board.tower()?2u:1u))return 0;
    cameraFloor=level;
    return 1;
}
int pickScreen(double px, double py, double width, double height, double cameraX,
               double cameraZ, double pixelsPerUnit, double angle) {
    const field::Camera camera{width, height, cameraX, cameraZ, pixelsPerUnit, angle};
    return mode == TACTICAL ? camera.pick(board, px, py, false,cameraFloor) : -1;
}
int pickObject(double px, double py, double width, double height, double cameraX,
               double cameraZ, double pixelsPerUnit, double angle) {
    const field::Camera camera{width, height, cameraX, cameraZ, pixelsPerUnit, angle};
    return mode == TACTICAL ? camera.pick(board, px, py, true,cameraFloor) : -1;
}
double projectHex(int cell, int axis, double width, double height, double cameraX,
                  double cameraZ, double pixelsPerUnit, double angle) {
    const field::Camera camera{width, height, cameraX, cameraZ, pixelsPerUnit, angle};
    return mode == TACTICAL ? camera.project(board, cell, axis) : -1;
}

static double inspect(const gear::Loadout& kit, const damage::Vitals& v, const gear::Drop& drop,
                   int slot, int key, bool lift) {
    const auto& item = kit.items[slot];
    switch (key) {
        case SERIAL: return item.serial==-1 ? -1. : double(unsigned(item.serial));
        case KIND: return item.kind;
        case CONDITION: return kit.condition(slot,v);
        case MAX_CONDITION: return gear::spec(item.kind).maximum;
        case BURDEN: return kit.burden(slot,lift);
        case ACTION_MASK: return item.condition ? gear::spec(item.kind).actions : 0;
        case COMBAT_ROLE: return item.condition ? gear::role(item.kind) : ROLE_NONE;
        case PROTECTION: case ALLY_PROTECTION: return item.condition ? gear::info(item.kind,key) : 0;
        case LOAD_AFTER: return kit.after(slot,lift);
        case DISPOSITION: return drop.disposition;
        case RECOVERED_CONDITION: return drop.condition;
        case DROP_ROLL: return drop.roll;
        case SALVAGE_ROLL: return drop.salvage;
        case GEAR_TIER: case GEAR_SLOT: case GEAR_VISION: case BASE_PRICE: return gear::info(item.kind,key,travel.bank.modern);
    }
    return -1;
}

double itemInfo(int actor, int slot, int key) {
    if (mode != TACTICAL || !field::validUnit(actor) || vacantSlot(actor) || !gear::validSlot(slot)) return -1;
    if (key == SWAP_REASON) return swapReason(actor,slot);
    const auto& p = schedule.people[actor];
    return inspect(p.gear,p.vitals,drops[actor][slot],slot,key,p.perks.has(PERK_LIFT));
}

double fitInfo(int source,int id,int member,int target,int key){
    if(!canPrepare() || !squad.slot(member) || !gear::validSlot(target))return -1;
    const auto& m=squad.at(member);
    auto kit=m.kit;
    if(source==PERSON){
        if(id==-1)kit.items[target]=gear::empty;
        else if(gear::bag(id) && target==id-1)kit.exchange(id);
        else return -1;
    }else{
        if(!worldActive || !travel.cluster.enabled || mode!=COMPANY)return -1;
        if(source==CARGO && travel.bank.workshop.locked(stores.cargo.read(id,SERIAL)))return -1;
        const int kind = source==MARKET && travel.port && id>=economy::supplies && travel.market().carries(id)
            ? id-economy::supplies : source==CARGO ? stores.cargo.read(id,KIND) : -1;
        if(!gear::fits(target,kind))return -1;
        const int amount=source==MARKET ? travel.market().condition(kind) : stores.cargo.read(id,CONDITION);
        kit.items[target]={0,kind,target>=HELMET ? 0 : amount};
    }
    const int load=kit.load(m.perks.has(PERK_LIFT));
    switch(key){
        case SIGHT_RANGE: {
            field::Profile profile{};
            profile.vision=kit.vision();
            return profile.sight(m.injuries);
        }
        case LOAD_AFTER:return load;
        case BURDEN:return kit.burden(target,m.perks.has(PERK_LIFT));
        case AVAILABLE_ACTIONS:return kit.actions();
        case COMBAT_ROLE:return kit.role();
        case CHARGES:return kit.charges();
        case CAPACITY_AFTER:return m.value(STAMINA)<load ? 0 : m.value(STAMINA)-load;
        case INITIATIVE:return m.value(SPEED)-load;
    }
    return -1;
}
int traitInfo(int trait,int key){
    if(unsigned(trait)>=TRAIT_COUNT)return -1;
    const auto& effect=character::traits[trait];
    return key==KIND ? effect.attr : key==TRAIT_BONUS ? effect.amount : -1;
}
double applicantItem(int id,int itemSlot,int key){
    if(!worldActive || !travel.cluster.enabled || !travel.port || unsigned(id)>=economy::applicants ||
       !gear::validSlot(itemSlot))return -1;
    const auto kit=travel.bank.candidate(travel.market(),id).outfit();
    const int kind=kit.items[itemSlot].kind;
    switch(key){
        case KIND:return kind;
        case CONDITION:case MAX_CONDITION:return gear::spec(kind).maximum;
        case BURDEN:return kit.burden(itemSlot);
        case COMBAT_ROLE:return gear::role(kind);
    }
    return -1;
}
double personItem(int slot, int itemSlot, int key) {
    if (!hasRoster() || !squad.slot(slot) || !gear::validSlot(itemSlot)) return -1;
    if (key == SWAP_REASON) return preparationReason(slot,itemSlot);
    if (mode == TACTICAL && slot < squad.deployed()) return itemInfo(slot,itemSlot,key);
    const auto& kit = squad.at(slot).kit;
    const auto& m = squad.at(slot);
    const damage::Vitals v{m.hp,m.body,m.head};
    return inspect(kit,v,{CARRIED,kit.condition(itemSlot,v),0,0},itemSlot,key,m.perks.has(PERK_LIFT));
}

static injury::Record currentHealth(int slot) {
    return mode == TACTICAL && slot < squad.deployed() ? report.health(schedule,slot) : squad.at(slot).injuries;
}

int injuryInfo(int slot, int index, int key) {
    if (!hasRoster() || !squad.slot(slot)) return -1;
    return currentHealth(slot).read(index,key,squad.at(slot).injuries.mask);
}

int attributeInfo(int slot, int attr, int key) {
    if (!hasRoster() || !squad.slot(slot)) return -1;
    auto m = squad.at(slot);
    m.injuries = currentHealth(slot);
    return m.read(attr,key);
}

int perkInfo(int slot, int id, int key) {
    if (!hasRoster() || !squad.slot(slot)) return -1;
    if (key == SKILL_FATIGUE)
        return itemskills::valid(id) ? hit::action(id,squad.at(slot).perks).fatigue : -1;
    if (perks::row(id) < 0) return -1;
    if (key == PERK_REASON) return mode == TACTICAL && !automatic() ? activationReason(slot,id,int(game.selected)) : BAD_ACTOR;
    const auto& m = squad.at(slot);
    if (key >= PERK_CONTACT_COST && key <= PERK_FOCUS_COST)
        return hit::action(key-PERK_CONTACT_COST,m.perks).fatigue;
    return m.perks.read(m.level,id,key);
}

static double personInfo(int slot, int key) {
    const auto& m = squad.at(slot);
    const bool live = mode == TACTICAL && slot < squad.deployed();
    const auto& kit = live ? schedule.people[slot].gear : m.kit;
    const int load=kit.load(m.perks.has(PERK_LIFT));
    const auto fate = live ? report.fate[slot] : injury::FateRoll{};
    switch (key) {
        case INJURY_COUNT: return perks::count(currentHealth(slot).mask);
        case FATE: return fate.fate;
        case SURVIVE_CHANCE: return fate.chance;
        case SURVIVE_ROLL: return fate.roll;
        case RETURN_HP: return live && campaign() ? report.hp(schedule,slot) : m.hp;
        case RETURN_MAX_HP: return currentHealth(slot).attribute(HEALTH,m.rawValue(HEALTH));
        case PERSON_ID: return m.id;
        case LANDING_SLOT: return slot<squad.deployed() ? squad.formation.seat(slot,reflectedRanks()) : -1;
        case PROFILE_ID: return m.profile();
        case BACKGROUND: return m.background;
        case TRAIT_MASK: return m.traits;
        case RANK: return m.level;
        case XP: return m.xp;
        case RANK_XP: return growth::threshold(m.level);
        case NEXT_XP: return growth::threshold(m.level+1);
        case UNSPENT_RANKS: return m.level-1-m.history.allocated();
        case PERK_POINTS: return m.perks.points(m.level);
        case BATTLES: return m.history.battles;
        case VICTORIES: return m.history.victories;
        case FINISHES: return m.history.finishes;
        case LAST_OUTCOME: return m.history.lastOutcome;
        case LAST_XP: return m.history.lastXP;
        case LAST_FINISHES: return m.history.lastFinishes;
        case BATTLE_XP:
            if (!live) return 0;
            if (schedule.ended()) return m.history.lastXP;
            return battleExperience(m,battleCredit(slot).raw,false);
        case BATTLE_FINISHES: return live ? battleCredit(slot).finishes : 0;
        case HP: return live ? schedule.people[slot].vitals.hp : m.hp;
        case BODY_ARMOR: return live ? schedule.people[slot].vitals.body : m.body;
        case HEAD_ARMOR: return live ? schedule.people[slot].vitals.head : m.head;
        case MAX_BODY_ARMOR: return kit.maximum(SUIT);
        case MAX_HEAD_ARMOR: return kit.maximum(HELMET);
        case SIGHT_RANGE: {
            field::Profile profile{};
            profile.vision=kit.vision();
            return profile.sight(currentHealth(slot));
        }
        case MAX_HP: return m.value(HEALTH);
        case MAX_FATIGUE: {
            const int stamina = currentHealth(slot).attribute(STAMINA,m.rawValue(STAMINA));
            return stamina < load ? 0 : stamina - load;
        }
        case LOAD: return load;
        case INITIATIVE: return m.value(SPEED)-load;
        case AVAILABLE_ACTIONS: return kit.actions();
        case CHARGES:return kit.charges();
        case COMBAT_ROLE:return kit.role();
    }
    return -1;
}

static double ore(int id,int key){
    if(!worldActive || !travel.cluster.enabled)return key==ORE_ACTIVE || key==ORE_TRACK ? 0 : -1;
    const auto& m=travel.mine;
    const auto& run=game.mine;
    const bool active=mode==TACTICAL && run.active();
    switch(key){
        case ORE_SITE:return m.uid;
        case ORE_PORT:return travel.dockUID();
        case ORE_ORBIT_X:case ORE_ORBIT_Z:return m.uid<0 ? -1 : jobs::waypointPosition(travel,m.uid,key==ORE_ORBIT_X ? JOB_X : JOB_Z);
        case ORE_OFFER:return mode==COMPANY && travel.port ? mine31::offer(travel) : -1;
        case ORE_TRACK:return m.uid>=0 && mine31::free(travel);
        case ORE_HERE:return mode==COMPANY && mine31::ready(travel,orbit::state);
        case ORE_FEE:return mine31::fee;
        case ORE_KITS:return mine31::kits;
        case ORE_PRICE:return mine31::price(travel.marketIndex());
        case ORE_QUOTE:return mine31::price(ground::index(m.uid>=0 ? m.uid : mine31::offer(travel)));
        case ORE_CARGO:return m.cargo();
        case ORE_RAISED:return m.raised;
        case ORE_SOLD:return m.sold;
        case ORE_REFINED:return m.refined;
        case ORE_RETURNS:return m.returns;
        case ORE_LOST:return m.lost;
        case ORE_ALLOWED:
            if(!squad.count || chartPreview)return 0;
            if(mode==COMPANY)return (id!=MINE_LAND || canDepart()) && mine31::allowed(travel,id,
                id==MINE_BUY ? mine31::offer(travel) : id==MINE_LAND ? m.uid : travel.dockUID());
            return active && !withdrawing && !automatic() && id!=MINE_NONE && id==run.action(board,schedule);
        case ORE_ACTIVE:return active;
        case ORE_X:case ORE_Y:case ORE_Z:case ORE_DISTANCE:case ORE_TICKS:case ORE_RISK:{
            const int uid=m.uid>=0 ? m.uid : travel.port ? mine31::offer(travel) : -1;
            if(uid<0)return -1;
            if(key==ORE_DISTANCE || key==ORE_TICKS || key==ORE_RISK)
                return jobs::dropzone::forecast(travel,uid,mine31::siteIndex,false,
                    key==ORE_DISTANCE ? JOB_PAD_DISTANCE : key==ORE_TICKS ? JOB_PAD_TICKS : JOB_PAD_RISK);
            const auto p=mine31::point(mine31::area(travel,uid));
            return key==ORE_X ? p.x : key==ORE_Y ? p.y : p.z;
        }
    }
    if(!active)return -1;
    const int wave=run.wave(schedule.round);
    switch(key){
        case ORE_DRILL:return run.drill;
        case ORE_PAD:return run.pad(board,id);
        case ORE_EXIT:return board.entry[0];
        case ORE_GATE:return unsigned(id)<3 ? run.tunnel[id] : -1;
        case ORE_WAVE:return wave;
        case ORE_NEXT:return wave+1;
        case ORE_WAITING:return run.waiting(schedule.round);
        case ORE_DEPLOYED:return run.deployed;
        case ORE_AMOUNT:return run.cargo(schedule.round);
        case ORE_MORE:return wave<3 ? 1 : 2;
        case ORE_PATH:return id<0 ? mineGoal : board.validCell(id) ? mineSteps[id] : -1;
        case ORE_MUSTER:return run.missing(board);
    }
    return -1;
}

double readGame(int section, int id, int key) {
    if(section==MINE)return ore(id,key);
    if(section==GAME && key==URBAN_AVAILABLE)return field::urban28::available(id);
    if (section==TILE && key==GATHER_CELL) return gatherCell(id);
    if (section == CATALOG) return gear::info(id,key,travel.bank.modern);
    if (section==PIPE) {
        if (!estateBattle() || chartPreview || unsigned(id)>1 || !board.explored(board.pipe[id])) return -1;
        if (key==PIPE_CELL) return board.pipe[id];
        const int actor=schedule.active();
        if (actor<0 || actor>=field::crew || automatic() || board.positions[actor]!=board.pipe[id]) return -1;
        const int dest=board.pipe[1-id];
        switch (key) {
            case PIPE_EXIT: return dest;
            case PIPE_BUSY: return !board.vacant(dest);
            case PIPE_AP: return pipeCost(actor);
            case PIPE_FATIGUE: return pipeFatigue;
            case PIPE_REASON: return pipeReason(actor,dest);
        }
        return -1;
    }
    if(section==BREACH && worldActive && travel.cluster.enabled){
        const auto& hull=travel.hull;
        if(key==OWN_SECTOR && unsigned(id)<NAV_GROUPS)return hull.breaches.side[id]/10000.;
        if(key==OWN_PART && unsigned(id)<PW_SLOTS)return hull.breaches.part[id]/1000.;
        if(!estateBattle() || board.deckKeel<0 || travel.pending()<0)return -1;
        const auto& hits=hull.defending && convoy31::stage()!=STORY_STAGE_FILTERS ? hull.breaches : game.rival;
        if(key==DECK_KEEL && !id)return board.deckKeel;
        if(key==DECK_SECTOR && unsigned(id)<NAV_GROUPS)return hits.side[id]/10000.;
        if(key==DECK_PART && unsigned(id)<PW_SLOTS)return hits.part[id]/1000.;
        return -1;
    }
    if (section==GAME && !id && key==DECK_MODEL) return estateBattle() ? board.deckModel : DECK_LEGACY;
    if (section==GAME && !id && key==DISTRICT_LAYOUT) return estateBattle() ? 19 : 0;
    if(section==GAME && !id && key==URBAN_KIND)return estateBattle() ? game.street.kind : -1;
    if(section==GAME && !id && key==URBAN_GOAL)return estateBattle() ? game.street.goal : -1;
    if (section==GAME && !id && key==CAMERA_FLOOR) return estateBattle() && (board.gallery() || board.tower()) ? cameraFloor : -1;
    if (section==GAME && !id && key==DISTRICT_WILD) return estateBattle() && board.wild;
    if (section==GAME && !id && (key==BEACON_CELL || key==BEACON_HOLDER)) {
        const int cell=game.watch.beacon;
        if(!specialField() || cell<0 || !board.tiles[cell].visible)return -1;
        return key==BEACON_CELL ? cell : game.watch.carrier(board);
    }
    if (section==GAME && !id && key==DEN_CELL) {
        const int home=estateBattle() && board.wild ? objective::nest(board,schedule) : -1;
        return home>=0 && board.tiles[home].visible ? home : -1;
    }
    if (section==GAME && !id && key==INFILTRATION) {
        if (mode==TACTICAL && board.infiltration) return game.watch.alarm ? 2 : 1;
        return mode==COMPANY && worldActive && travel.pending()>=0 &&
               approach::start(travel,approach::meeting(travel).site)==approach::QUIET;
    }
    if (section==GAME && !id && (key==REMAINING_COMMAND || key==REMAINING_ACTION)) {
        const auto option = remainingOption();
        return key==REMAINING_COMMAND ? option.command : option.action;
    }
    if (section==GAME && !id && mode==TACTICAL) {
        if (key==PLANNED_COMMAND) return game.order.command;
        if (key==PLANNED_ACTION) return game.order.command<0 ? -1 : game.order.action;
    }
    if (worldActive) {
        auto& cluster=travel.cluster;
        auto& fleet=cluster.fleet();
        if(cluster.enabled){
            const bool busy=mode!=COMPANY || travel.pending()>=0 || cluster.flying();
            const auto& layer=travel.ground;
            if(section==REPUTATION)return travel.jobs.readReputation(travel,squad,stores.cargo,id,key);
            if(section==FACTION){
                if(key==FACTION_FLEET)return !layer.active() && fleet.index(id) ? factions::fleet(id) : -1;
                if(key==FACTION_SYSTEM || key==FACTION_PRESENCE || key==FACTION_PORTS){
                    const int sys=key==FACTION_PORTS ? id/FCT_COUNT : id;
                    if(id<0 || !cluster.index(sys))return -1;
                    const auto& map=cluster.atlas[sys].map;
                    if(key==FACTION_PRESENCE)return factions::presence(map,cluster.local[sys].fleet);
                    if(key==FACTION_PORTS)return factions::Influence(map).ports[id%FCT_COUNT];
                    return factions::system(map);
                }
                int uid=id;
                if(key==FACTION_JOB){
                    const int order=int(travel.jobs.read(travel,squad,id,JOB_ID));
                    if(order<=0)return -1;
                    uid=ground::identity(jobs::source(order));
                    id=jobs::category(order);
                }else if(key==FACTION_STORY){
                    const auto& stories=travel.jobs.stories;
                    if(id==-1)id=stories.active();
                    if(unsigned(id)>=STORY_COUNT)return -1;
                    uid=stories.row[id].issuer;
                }
                if(uid<0 || !cluster.index(uid>>16))return -1;
                const auto& map=cluster.atlas[uid>>16].map;
                if(key==FACTION_JOB)return factions::client(map,uid,id);
                if(key==FACTION_STORY)return factions::story(map,uid,id);
                if(key==FACTION_PORT)return factions::port(map,uid);
                if(key==FACTION_ROLE)return factions::office(map,uid).role;
                return -1;
            }
            if(section==TRADE)return travel.tradeInfo(id,key);
            if(section==GAME && !id)switch(key){
                case TRADE_LOAD:return travel.bank.goodsBook.load;
                case TRADE_SLOTS:return commerce::capacity;
                case TRADE_OUTLAY:return travel.bank.goodsBook.spent;
                case TRADE_SALES:return travel.bank.goodsBook.earned;
            }
            if(section==FORECAST)return travel.forecast(id,key,squad);
            if(section==TILE && key>=WAR_STATE && key<=WAR_DISTRICTS && worldMap()){
                if(unsigned(id)>=chart::portCount)return -1;
                return war28::port(chart::active,chart::active.uid(TILE,id)).read(key);
            }
            if(section==TOWN)return layer.townInfo(cluster,id,key,world::docked(orbit::state));
            if(layer.active()){
                if(section==SHIP && id==0 && key!=PAUSED)return layer.ship.read(key);
                if(section==GAME && !id && key==GROUPS)return layer.packs.groups();
                if(section==FLEET)return layer.packs.read(id,key);
                if(section==GAME && !id && worldMap()){
                    if(key==SELECTED)return layer.ship.target;
                    if(key==LANES || key==SIGNALS)return 0;
                }
            }
            if(section==GAME && !id && key==TRYOUT_SPENT)return travel.bank.tryouts;
            if(section==GAME && !id && key==CAMPAIGN_ORIGIN)return travel.bank.origin;
            if(section==GAME && !id && key>=GROUND_PLANET){
                const int planet=layer.active() ? layer.map.planet : world::docked(orbit::state);
                if(key==GROUND_PLANET)return layer.map.planet;
                if(key==SAMPLE_YIELD)return samples();
                if(key==CAN_DESCEND)return canDepart() && travel.canDescend();
                if(!ground::body(planet))return key==TOWNS ? 0 : -1;
                const auto& area=layer.active() ? layer.map : ground::generate(chart::active,planet);
                if(key==GROUND_LIMIT)return area.radius;
                if(key==TOWNS)return area.size;
                if(key==GROUND_KIND)return area.kind;
                if(key==GROUND_SEED)return area.seed;
                return -1;
            }
            if(section==HULL)return travel.hull.read(id,key,squad,travel.bank,travel.port,busy,
                mode==TACTICAL ? schedule.round : 0,mode==TACTICAL ? outcome() : ONGOING);
            if(section==RIG)return travel.hull.readRig(id,key,travel.bank,travel.port,busy);
            if(section==ENCOUNTER && !id)return readEngagement(key);
            if(section==CLOAK && unsigned(id)<PW_SLOTS*RIG_CHOICES){
                const auto q=travel.hull.armory.quote(id,travel.bank,travel.port,travel.cluster.flying());
                return q.block==RIG_INCOMPATIBLE ? -1 : hull::Cloak(q.next).read(key);
            }
            if(section==YARD)return travel.hull.compare(id,key,squad,travel.bank,travel.port,busy);
            if(section==WARD && key==WARD_CLINIC)return ward::clinicBonus(squad,id,travel.jobs.stories.clinicBeds(travel));
            if(section==WARD)return travel.ward.read(id,key,squad,travel.hull.working(INFIRMARY),stores.medicine);
            if(section==STUDIES)return travel.school.read(id,key,squad);
            if(section==WORKSHOP)return travel.bank.workshop.read(id,key,travel.bank,stores,
                travel.school.craftBonus(squad),mode==COMPANY && travel.shipOrders(squad));
            if(section==STORY && key==STORY_SUPPLY_EXTRA)
                return estateBattle() && !game.pickup.packed && (id==-1 || id==travel.jobs.stories.active()) ?
                    game.pickup.spare : -1;
            if(section==STORY && key==STORY_SUPPLY_COUNT && estateBattle() && game.pickup.spare>=0 &&
               (id==-1 || id==travel.jobs.stories.active()))
                return jobs::narrative::relief::load(convoy31::stage(),game.pickup.packed,schedule.round);
            if(section==STORY && key==STORY_AIR_PERCENT && estateBattle() && game.raid.active() &&
               (id==-1 || id==STORY_ECHO) && travel.jobs.stories.stage(STORY_ECHO)==STORY_STAGE_AIR)
                return 100*game.raid.progress/jobs::narrative::echo::rounds;
            if(section==STORY && key==STORY_RESCUE_LOAD && estateBattle() &&
               (id==-1 || id==travel.jobs.stories.active()) && convoy31::dispatch::field(convoy31::stage()))
                return convoy31::load(convoy31::stage());
            if(section==STORY)return travel.jobs.stories.read(travel,stores.cargo,id,key);
            if(section==JOB){
                if(key==SALVAGE_RELATION)return travel.jobs.salvageTrust;
                if(key==SALVAGE_PRICE)return salvage::quote(travel,id);
                if((key>=SALVAGE_HOLD && key<=SALVAGE_EXPIRED) || (key>=SALVAGE_SWEEP && key<=SALVAGE_DROPPED)){
                    if(!estateBattle() || !game.scrap.active()){
                        if(key==SALVAGE_HOLD)return id==1 ? 0 : travel.jobs.salvageCargo;
                        if(key==SALVAGE_SWEEP || key==SALVAGE_DROPPED || key==SALVAGE_INTERCEPT)return 0;
                        return -1;
                    }
                    return game.scrap.read(board,schedule,id,key,withdrawing || automatic() || schedule.ended());
                }
                if(key>=SHIFT_LOWER && key<=SHIFT_ACTION){
                    if(id!=-1 || !estateBattle() || !game.rescue.active())return -1;
                    const auto& f=game.rescue;
                    switch(key){
                        case SHIFT_LOWER:return f.lower(board);
                        case SHIFT_UPPER:return board.base();
                        case SHIFT_EXIT:return f.exit(board);
                        case SHIFT_WORKERS:return f.workers(board);
                        case SHIFT_STAGE:return f.stage;
                        case SHIFT_ACTION:return withdrawing ? JOB_NONE : f.action(board,schedule);
                    }
                }
                if(key==JOB_DURATION && id==-1 && estateBattle() && game.pickup.active())return game.pickup.deadline;
                if(key>=SHUTTLE_CRATE && key<=SHUTTLE_EXPIRED){
                    if(!estateBattle() || !game.pickup.active())return -1;
                    const auto& f=game.pickup;
                    if(key==SHUTTLE_ZONE)return f.pad(board,id);
                    if(id!=-1)return -1;
                    switch(key){
                        case SHUTTLE_CRATE:return f.crate;
                        case SHUTTLE_CARRIER:return f.carrier;
                        case SHUTTLE_CALLED:return f.called;
                        case SHUTTLE_PAD:return board.entry[0];
                        case SHUTTLE_PRESENT:return f.manifest(board,false);
                        case SHUTTLE_INSIDE:return f.manifest(board,true);
                        case SHUTTLE_ACTION:return withdrawing ? JOB_NONE : f.action(board,schedule);
                        case SHUTTLE_READY:return f.arrived(schedule.round) && !f.expired(schedule.round);
                        case SHUTTLE_EXPIRED:return !withdrawing && f.expired(schedule.round);
                    }
                }
                if(id==-1 && estateBattle() && game.raid.active() && travel.jobs.active.id<0){
                    const auto terms=story_stage::terms(travel);
                    switch(key){
                        case JOB_DURATION:return terms.rounds;
                        case JOB_WAVES:return terms.waves;
                        case JOB_INTERVAL:return terms.interval;
                        case JOB_SIZE:return terms.count;
                        case JOB_SITE:return terms.site;
                    }
                }
                if(key>=DATA_CELL && key<=DATA_NEXT_GATE){
                    if(id!=-1 || !estateBattle() || !game.raid.active())return -1;
                    const auto& raid=game.raid;
                    const auto job=story_stage::terms(travel);
                    switch(key){
                        case DATA_CELL:return raid.terminal;
                        case DATA_GATE_A:case DATA_GATE_B:return raid.gate[key-DATA_GATE_A];
                        case DATA_HOLDER:return raid.holder(board,withdrawing);
                        case DATA_CONNECTED:return raid.linked;
                        case DATA_PROGRESS:return raid.progress;
                        case DATA_WAVE:return raid.wave(job.risk);
                        case DATA_ETA:return raid.due(job,schedule.round);
                        case DATA_ENTRANTS:return __builtin_popcount(raid.arrived);
                        case DATA_NEXT_GATE:return raid.due(job,schedule.round)<0 ? -1 : raid.gate[raid.next()%2];
                    }
                }
                if(id==-1 && travel.jobs.stories.active()>=0 &&
                   (key==JOB_GOAL || key==JOB_ACTION || key==JOB_X || key==JOB_Y || key==JOB_Z))
                    return travel.jobs.stories.waypoint(travel,stores.cargo,key);
                return travel.jobs.read(travel,squad,id,key);
            }
            if(section==GAME && !id && key>=CREDITS)return travel.statement(key,squad,stores);
            if(section==APPLICANT && key==AFTER_FOOD && unsigned(id)<economy::applicants && travel.port)
                return travel.demand(orbit::state,squad.count+1);
            if(section==MARKET && commerce::offer(id)){
                if(!travel.port)return -1;
                const auto p=travel.tradePort();
                const int kind=id-commerce::firstOffer;
                if(p.stock(kind)<0)return -1;
                if(key==CAN_BUY)return travel.bank.goodsBook.allowed(p,kind,travel.bank,stores.cargo);
                return p.read(kind,key);
            }
            if(section==MARKET || section==APPLICANT)
                return travel.port ? travel.bank.market(travel.market(),id,key,squad,stores,section==APPLICANT) : -1;
            if(section==CARGO && id>=0 && id<stores.cargo.count){
                if(debrief::Cargo::crate(stores.cargo.items[id].source)){
                    const auto& cargo=stores.cargo;
                    const int kind=cargo.read(id,TRADE_KIND);
                    if(key==BASE_PRICE)return commerce::base[kind];
                    if(key==SOURCE_PORT)return ground::identity(commerce::source(cargo.items[id]));
                    if(key==DEMAND)return travel.port ? travel.tradePort().demand(kind) : -1;
                    if(key==SELL_PRICE || key==CAN_SELL){
                        const auto& stories=travel.jobs.stories;
                        const int serial=cargo.items[id].source;
                        const int ask=travel.port ? travel.tradePort().resale(cargo,id,stories.saltLoad(serial)) : -1;
                        if(key==SELL_PRICE)return ask;
                        return travel.port && !stories.reserved(serial) && travel.bank.canDeposit(ask);
                    }
                }
                if(key==EQUIPMENT_RATE && travel.port && !debrief::Cargo::crate(stores.cargo.items[id].source))
                    return travel.market().equipmentRate(stores.cargo.read(id,KIND));
                if(key==SELL_PRICE)return travel.port ? travel.market().resale(stores.cargo,id) : -1;
                if(key==IN_REPAIR)return travel.bank.marked(id);
                if(key==IN_WORKSHOP)return travel.bank.workshop.locked(stores.cargo.read(id,SERIAL));
            }
            if(section==PERSON && squad.slot(id)){
                if(key==WAGE)return economy::wage(orbit::state.seed,squad.at(id));
                if(key==WAGE_FACTOR)return economy::factor(orbit::state.seed,squad.at(id).profile());
            }
        }
        if (section == SYSTEM) return cluster.read(id,key);
        if (section == FLEET) {
            if(id==-1 && key==FLEET_SPECIALIST && mode!=TACTICAL && fleet.pending()>=0 && !travel.irtContact()){
                const auto place=approach::meeting(travel);
                auto patrol=travel.patrol(place.seed,place.mask);
                patrol.assign(place.site,place.mask);
                return patrol.local;
            }
            if(key==FLEET_DETECTION && travel.orbitalPursuit(id,orbit::state)){
                const auto& g=travel.cluster.fleet().band[id];
                if(!g.visible || g.result)return -1;
                return g.detection(chart::active.routes[id],chart::terrain[chart::mediumAt(g.pos.x,g.pos.z)],
                                   true,hull::Cloak(travel.hull.armory.rig).signature);
            }
            if (id==-1 && (key==FLEET_SITE || key==FLEET_LOCATION) && approach::assigned(travel)) {
                if (mode==TACTICAL) return key==FLEET_SITE ? board.site() : board.location();
                const auto place=approach::meeting(travel);
                return key==FLEET_SITE ? place.site : place.location;
            }
            if (key==UID && fleet.index(id))return chart::active.uid(FLEET,id);
            if(fleet.index(id) && travel.bank.modern){
                const auto& route=chart::active.routes[id];
                const auto& group=fleet.band[id];
                const bool beacon=route.crew>roster::Company::allPirates && !group.result;
                if(beacon && key==FLEET_BEACON_X)return route.base.x;
                if(beacon && key==FLEET_BEACON_Z)return route.base.z;
                if(beacon || group.visible){
                    if(key==FLEET_STRENGTH)return __builtin_popcount(group.mask);
                    if(key==FLEET_REWARD)return travel.companyAt(id,group.mask).reward(group.mask);
                }
            }
            return fleet.read(id,key);
        }
        if (section==SHIP && id==0 && key==UNDERWAY && cluster.flying())return 1;
        if (section == GAME && !id) {
            switch (key) {
                case SYSTEMS: return cluster.enabled ? geography::stars : 0;
                case SYSTEM_ID: return cluster.enabled ? cluster.here : -1;
                case DESTINATION: return cluster.destination;
                case TRANSIT_TICKS: return cluster.elapsed;
                case TRANSIT_TOTAL: return cluster.total();
                case GALAXY_X: return cluster.enabled ? cluster.position().x : -1;
                case GALAXY_Z: return cluster.enabled ? cluster.position().z : -1;
                case GROUPS: return fleet.vessels();
                case WORLD_TICKS: return travel.ticks;
                case WORLD_DAY: return 1 + travel.ticks / world::day;
                case WORLD_HOUR: return world::minutes(travel.ticks) / 60;
                case WORLD_MINUTE: return world::minutes(travel.ticks) % 60;
                case WORLD_SEED: return orbit::state.seed;
                case DOCKED: return travel.dock(orbit::state);
                case PORT_OPEN: return travel.port;
                case INSPECTED: return __builtin_popcount(travel.inspected);
                case WORLD_STOPPED: return !canDepart() || travel.stopped(orbit::state);
            }
            if (worldMap() && (key <= RECORDS || key == LANES || key == SIGNALS || key == DISCOVERIES))
                return orbit::read(section,id,key);
        }
        if (section == SIGNAL && key == INVESTIGATED && id>=0 && id<chart::regionCount)
            return (travel.inspected>>id)&1u;
        if (section == SHIP || section == LANE || section == SIGNAL ||
            (worldMap() && (section == TILE || section == LOG))) return orbit::read(section,id,key);
    }
    if (id < 0) return -1;
    if (mode == ORBIT) return orbit::read(section, id, key);
    if (section == CARGO && campaign()){
        if(key==BASE_PRICE)return gear::info(stores.cargo.read(id,KIND),key,travel.bank.modern);
        const auto value=stores.cargo.read(id,key);
        return key==SERIAL && value!=-1 ? double(unsigned(value)) : double(value);
    }
    if (section == PERSON && hasRoster() && squad.slot(id)) return personInfo(id,key);
    if (mode == COMPANY && section != GAME && section != ABILITY) return -1;
    if (section == GAME && id == 0) {
        switch (key) {
            case SCENARIO: return mode;
            case SEED: return game.seed;
            case REVISION: return game.sequence;
            case SELECTED:
                if (mode == TACTICAL && board.hidden(schedule.active())) return -1;
                return mode == COMPANY ? -1 : double(game.selected);
            case TILES: return mode == TACTICAL ? board.cells : mode == COMPANY ? 0 : pointCount;
            case COLUMNS: return mode == TACTICAL ? board.columns : -1;
            case ROWS: return mode == TACTICAL ? board.rows : -1;
            case UNITS: return mode == TACTICAL ? board.extent : -1;
            case CREW_COUNT: return hasRoster() ? squad.deployed() : -1;
            case ROSTER_COUNT: return hasRoster() ? squad.count : -1;
            case ROSTER_LIMIT: return hasRoster() ? squad.capacity : -1;
            case BATTLE_LIMIT: return hasRoster() ? field::crew : -1;
            case TRAINING_XP: return mode == TACTICAL || campaign() ? growth::trainingReward : -1;
            case CAN_DEPART: return canDepart() && !engaged();
            case CAN_REST: return canRest();
            case MEDICINE: return campaign() ? stores.medicine : -1;
            case CARGO_COUNT: return campaign() ? stores.cargo.count : 0;
            case ROSTER_ORIGIN: return hasRoster() ? squad.origin : -1;
            case CAN_REORDER: return hasRoster() ? int(canPrepare()) : -1;
            case FOCUS: return mode == TACTICAL ? board.focus : -1;
            case RECORDS: return game.count;
            case ROUND: return mode == TACTICAL ? double(schedule.round) : -1;
            case ACTIVE: return mode == TACTICAL ? schedule.active() : -1;
            case QUEUE_SIZE: return mode == TACTICAL ? schedule.remaining() : -1;
            case CAN_WAIT: return mode == TACTICAL ? int(!automatic() && schedule.canWait()) : -1;
            case AUTOMATIC: return mode == TACTICAL ? int(automatic()) : -1;
            case AUTO_DESTINATION: {
                if (mode != TACTICAL || !automatic() || board.hidden(schedule.active())) return -1;
                const auto next = choose();
                if (board.wide() && (board.district() || schedule.active() >= field::crew) && next.cmd == MOVE && !board.tiles[next.destination].visible) return -1;
                return next.cmd == MOVE || next.cmd == ATTACK ? next.destination : -1;
            }
            case WITHDRAWING: return mode == TACTICAL ? int(withdrawing) : -1;
            case OUTCOME: return mode == TACTICAL ? outcome() : -1;
            case SITE: return mode == TACTICAL ? board.site() : -1;
            case LOCATION: return mode == TACTICAL ? board.location() : -1;
            case EQUIP_AP: return mode != TACTICAL ? -1 : schedule.active() < 0 ? gear::swapAP :
                schedule.people[schedule.active()].swapAP();
            case AUTO_EQUIP: {
                if (mode != TACTICAL || !automatic() || board.hidden(schedule.active())) return -1;
                const auto next = choose();
                return next.cmd == EQUIP ? next.destination : -1;
            }
            case TROPHIES: case RETURNED: case LOST_ITEMS: case USED_CHARGES:
                return mode == TACTICAL ? total(key) : -1;
            case CHECKS: return mode == TACTICAL ? checks.count : -1;
            case ATTEMPTS: return mode == TACTICAL ? journal.count : -1;
        }
    } else if (hasRoster() && section == ABILITY && id < ACTION_COUNT) {
        const auto cost = hit::action(id);
        switch (key) {
            case VALUE: return cost.ap;
            case EXTRA: return cost.fatigue;
            case MAX_RANGE: return cost.range;
            case MIN_RANGE: return itemskills::minimum(id);
            case SELF_TARGET: return itemskills::self(id);
            case CONTACT_PENALTY: return itemskills::penalty(id);
            case PROTECTION: case ALLY_PROTECTION:
                return id==GUARD_WALL || id==GUARD_TOUCH ? itemskills::protection(id==GUARD_WALL,key==ALLY_PROTECTION) : 0;
            case ACTION_BONUS: return cost.accuracy;
            case DISTANCE_BONUS: return cost.perCell;
            case CHARGE_COST: return itemskills::ranged(id);
            case EFFECT_MIN: return damage::effect(id).low;
            case EFFECT_MAX: return damage::effect(id).high;
            case EFFECT_DIRECT: return damage::effect(id).directPercent;
            case EFFECT_ARMOR: return damage::effect(id).armorPercent;
            case EFFECT_POWER: return damage::effect(id).power;
            case SECTOR_ANGLE: return itemskills::angle(id);
            case SECTOR_LOSS: return itemskills::falloff(id);
            case WEAR_COST: return itemskills::useWear(id);
            case STUN_CHANCE: return itemskills::stunChance(id);
            case ZONE_CHANCE: return damage::zoneChance(id);
            case TRAUMA_THRESHOLD: return itemskills::injuryThreshold(id);
            case TARGET_FATIGUE_BONUS: return itemskills::impactFatigue(id);
        }
    } else if (mode == TACTICAL && section == CHECK && id < checks.count) {
        const auto& c = checks.rows[id];
        if (key == SEQUENCE) return c.sequence;
        if (key == ACTION_ROUND) return c.round;
        return c.read(key,board.profiles[c.actor].will);
    } else if (mode == TACTICAL && section == ACTION && id < journal.count) {
        return journal.rows[id].read(board,key);
    } else if (mode == TACTICAL && section == DAMAGE && id < journal.count) {
        const auto& row = journal.rows[id];
        if (!row.hit()) return -1;
        const int maximum = board.profiles[row.attempt.victim].health;
        const auto& perks = board.profiles[row.attempt.actor].perks;
        if (key == INJURY_FACTOR) return perks.injuryFactor();
        if (key == INJURY_LIMIT) return voyage::limit(row,squad,board);
        if (key == INFLICTED_INJURY) return row.injury;
        return row.result.read(key,row.attempt.type,maximum,row.attempt.distance(board));
    } else if (mode == TACTICAL && section == UNIT && field::validUnit(id) && id<board.extent) {
        const auto& p=schedule.people[id];
        if(key==SPECIES)return p.gear.species;
        if(key==WILD_POLLEN && id<field::crew)return fauna::pollen(board,schedule,id) ? fauna::pollenFatigue : 0;
        if(p.gear.species){
            if(key==WILD_FORM)return p.gear.form;
            if(key==WILD_PHASE)return board.hidden(id) ? -1 : p.gear.phase;
            if(key==WILD_FOLLOW){
                const int ally=fauna::follow(board,schedule,id);
                return board.hidden(id) || board.hidden(ally) ? -1 : ally;
            }
            if(key==WILD_RADIUS || key==WILD_POLLEN){
                if(p.gear.species!=NEEDLEBLOOM || p.gear.form!=WILD_SPECIAL)return 0;
                return key==WILD_RADIUS ? fauna::pollenRadius : fauna::pollenFatigue;
            }
            if(key==MAX_BODY_ARMOR)return p.startingBody;
            if(key==MAX_HEAD_ARMOR)return p.startingHead;
        }
        if (vacantSlot(id)) return key == HP || key == CONTROLLABLE || key == AVAILABLE_ACTIONS ? 0 : -1;
        switch (key) {
            case FOE_ROLE:return board.hidden(id) || id<field::crew ? -1 : board.profiles[id].role;
            case COMBAT_ROLE:return board.hidden(id) ? -1 : p.gear.role();
            case PROTECTION: case GUARD_SOURCE: {
                if(board.hidden(id))return -1;
                const auto cover=hit::protection(board,schedule,id);
                return key==PROTECTION ? cover.bonus(id) : board.hidden(cover.source) ? -1 : cover.source;
            }
            case FOE_XP:return board.hidden(id) || id<field::crew ? -1 : foeExperience(id);
            case SIGHT_RANGE: return board.profiles[id].sight(p.injuries);
            case INJURY_COUNT: return perks::count(schedule.people[id].injuries.mask);
            case INJURY_MASK: return board.hidden(id) ? 0u : schedule.people[id].injuries.mask;
            case FIRST_NEXT: return !board.hidden(id) && schedule.people[id].first;
            case TAUNT_SOURCE: return board.hidden(id) ? -1 : schedule.people[id].tauntedBy;
            case RALLY_CHANCE: {
                const int actor = schedule.active();
                return actor >= 0 && !automatic() && schedule.people[actor].perks.has(PERK_RALLY)
                    ? moraleRolls().rallyChance(actor,id) : -1;
            }
            case GUARDING: case DEFLECTING: case STUN_TURNS: return board.hidden(id) ? 0 : schedule.read(id,key);
            case SUPPRESSION: return board.hidden(id) ? 0 : schedule.people[id].suppression;
            case ISOLATED: return !board.hidden(id) && board.isolated(id);
            case CONTROL_COUNT: return board.hidden(id) || board.positions[id] < 0 ? 0 :
                movement::controllers(board,id,board.positions[id],movement::dockControl);
            case ENTRY_CELL: return ((board.infiltration || board.district()) && board.hidden(id)) ||
                (board.district() && id>=field::crew && !board.explored(board.entry[id])) ? -1 :
                id<field::crew ? squad.formation.cell(board,id) : board.entry[id];
            case CELL: return board.hidden(id) ? -1 : board.positions[id];
            case SIDE: return id < field::crew ? CREW : PIRATES;
            case AVAILABLE_ACTIONS: return board.positions[id] >= 0 && !fleeing(id) && !p.stunned && !schedule.ended()
                ? p.gear.actions() | (board.hidden(id) ? 0 : p.gear.technique(board.profiles[id].role)) : 0;
            case CONTROLLABLE: return id < field::crew && board.positions[id] >= 0 && !fleeing(id) && !schedule.ended();
            case MORALE: return board.spirit[id];
            case MORALE_PERCENT: return field::percent(board.spirit[id]);
            case RESOLVE: return morale::resolve(board.spirit[id],board.will(id)+schedule.people[id].revivalBonus());
            case PERSON_ID: return id < field::crew ? squad.at(id).id : -1;
            default: return schedule.read(id, key);
        }
    } else if (mode == TACTICAL && section == QUEUE && key == ACTOR && id < schedule.remaining()) {
        return schedule.line[schedule.cursor + id];
    } else if (mode == TACTICAL && section == TILE && board.validCell(id)) {
        const auto &tile = board.tiles[id];
        switch (key) {
            case X: return board.x(id);
            case Z: return board.z(id);
            case Y: return tile.level * field::levelHeight;
            case RADIUS: return 1;
            case Q: return board.q(id);
            case R: return board.r(id);
            case LEVEL: return tile.level;
            case TERRAIN: return tile.terrain;
            case COVER: return tile.cover;
            case OCCUPANT: return board.hidden(tile.occupant) ? -1 : tile.occupant;
            case VISIBLE: return tile.visible;
            case EXPLORED: return board.explored(id);
            case PIPE_END: return board.explored(id) ? board.pipeEnd(id) : -1;
            case PROP_KIND:return board.explored(id) ? board.prop(id) : PROP_NONE;
            case PROP_LINK:{
                const int other=board.linked(id);
                return board.explored(id) && board.explored(other) ? other : -1;
            }
            case PROP_AXIS:{
                const int i=board.fixtureIndex(id);
                return board.explored(id) && board.explored(board.linked(id)) ? board.axis[i] : -1;
            }
            case PROP_SCORCH:return board.explored(id) && board.scorched(id);
            case PANEL_AP:return panelAP;
            case PANEL_REASON:return panelReason(schedule.active(),id);
            case DISTRICT_PART:
                if(board.changedProps && (board.prop(id)==DOOR_OPEN || board.prop(id)==BURNT_DRUM))return LOT_LANE;
                return board.district() ? int(tile.part) : -1;
            case DISTRICT_ZONE: return board.district() ? int(tile.zone) : -1;
            case STOREY: return board.storey(id);
            case STAIR_TO: case OTHER_FLOOR: {
                const int next=key==STAIR_TO ? board.stair(id) : board.upper(id) ?
                    (board.tower()?id-board.base():board.below(id)) : board.above(id);
                return board.selectable(id) && board.selectable(next) ? next : -1;
            }
            case DEPLOYMENT: return board.deployment(id);
            case ACTION_ZONE: return zone[id];
            case SECTOR_POWER: case SECTOR_PASS: case SECTOR_CHANCE: {
                const auto& a=prediction.attempt;
                if(prediction.reason!=READY || !itemskills::spread(a.type) || !tile.visible ||
                   board.hidden(a.actor) || a.actor!=schedule.active())return 0;
                hit::Attempt ray;
                if(!hit::sectorRay(board,schedule,a,id,ray))return 0;
                if(key==SECTOR_POWER)return damage::effect(a.type,ray.distance(board)).power;
                if(key==SECTOR_PASS)return ray.compute(board).pass;
                return ray.victim<0 ? 0 : ray.compute(board).probability();
            }
            case EXPOSURE: return board.infiltration && exposure[id];
        }
    } else if (section == TILE && id < pointCount) {
        if (key == X) return points[id].x;
        if (key == Z) return points[id].z;
    } else if (section == LOG && U32(id) < game.count) {
        const auto &row = game.history[(game.sequence - U32(id)) % historyLimit];
        switch (key) {
            case EVENT: return row.event;
            case ACTOR: return mode == TACTICAL ? row.actor() : -1;
            case AI_INTENT: return mode==TACTICAL && board.tiles[row.target].visible && !board.hidden(row.actor())
                ? row.intent() : INTENT_NONE;
            case TARGET:
                if (mode == TACTICAL && board.wide() && !board.tiles[row.target].visible &&
                    (row.actor() >= field::crew || row.event == TURN_ENDED || row.event == WAITED ||
                     row.event == WITHDREW || row.event == STARTED || row.event == REFORMED)) return -1;
                return row.target;
            case VALUE: return mode == TACTICAL ? row.ap() : row.value;
            case EXTRA: return mode == TACTICAL ? row.fatigue() : 0;
            case ITEM_SLOT: return row.slot();
            case VICTIM: return row.challenged();
            case SEQUENCE: return row.sequence;
        }
    }
    return -1;
}

int saveSize() {
    if (mode == ORBIT) return orbitBytes;
    const int extra=(hasRoster() && squad.formation.fixed ? formationBytes : 0)+(estateBattle() ? estateBytes+(board.changedProps ? propBytes : 0) : 0)+(mode==TACTICAL && game.raid.active() ? raidBytes : 0)
        +(mode==TACTICAL && game.pickup.active() ? shuttleBytes : 0)+(shiftFormat() ? shiftBytes : 0)
        +(mode==TACTICAL && game.street.active() ? urbanBytes : 0);
    if (campaign()) {
        const int base=extra+(mode==COMPANY ? voyageCompanyBytes : BattleLayout{board.extent}.size());
        if(!worldActive)return base;
        if(!travel.cluster.enabled)return base+worldExtra;
        return base+galaxyExtra+commerceExtra+shipExtra+(travel.hull.armory.recorded() ? rigBytes : 0)
            +(travel.mine.used() ? mineBytes : 0)+(breachFormat() ? breachBytes : 0)+(recent.result ? reportBytes : 0)+(engaged() ? navalBytes() : 0)+(salvage::used(travel,game.scrap) ? salvage::bytes : 0)
            +(travel.hull.recorded() ? damageBytes : 0)+(tradeFormat() ? tradeBytes : 0)+(game.order.command<0 ? 0 : orderBytes)
            +(storyFormat() ? storyBytes(travel.jobs.stories.expanded(),travel.jobs.stories.linked()) : 0)+(specialField() ? approachBytes : 0)
            +(travel.ground.explored() ? groundExtra : 0)
            +(travel.ground.packs.expanded ? outpostBytes(travel.ground.explored()) : 0)
            +(travel.jobs.reputation.used() ? reputationBytes : 0)
            +(travel.cluster.fleet().choir ? choirBytes : 0)
            +(hasRecruits() ? recruitExtra+4 : travel.bank.originHeader()==0 ? 0 : 4);
    }
    if (mode == COMPANY) return companyBytes+extra;
    return mode == TACTICAL ? fieldBytes+extra+(specialField() ? approachBytes : 0) : drillBytes;
}
int saveCapacity() { return capacity; }

static void saveTail(int& pos) {
    if (worldActive) {
        orbit::save(buffer + pos);
        pos += orbit::bytes;
        const auto write = [&](U32 value){ put(pos,value); };
        travel.fields(write);
        travel.cluster.fleet().fields(write);
        if(travel.cluster.enabled){
            if(hasRecruits()){
                write(travel.bank.recruitmentHeader());
                write(travel.bank.tryouts);
                for(const auto& m:squad.members)write(m.recruit);
            }
            travel.bank.fields(write);
            travel.jobs.fields(write);
            travel.bank.workshop.fields(write);
            travel.school.fields(write);
            travel.hull.fields(write);
            travel.ward.fields(write);
            squad.extension(write);
            if(travel.ground.explored()){
                travel.ground.fields(write);
                travel.bank.groundFields(write);
                travel.jobs.groundFields(write);
            }
            if(!hasRecruits() && travel.bank.originHeader()!=0)write(travel.bank.originHeader());
            travel.cluster.header(write);
            travel.cluster.fields(write,orbit::state);
            if(travel.ground.packs.expanded){
                travel.outposts(write,travel.ground.explored());
                write(campaignLayout());
            }
            if(travel.cluster.fleet().choir){
                travel.choirFields(write);
                write(outpostVersion);
            }
            if(travel.jobs.reputation.used()){
                write(travel.cluster.fleet().choir ? choirVersion :
                      travel.ground.packs.expanded ? outpostVersion : campaignLayout());
                travel.jobs.reputation.fields(write);
            }
            if (game.order.command>=0) {
                write(campaignVersion());
                write(game.order.command);
                write(game.order.action);
            }
            if(tradeFormat()){
                write(game.order.command>=0 ? orderVersion : campaignVersion());
                travel.bank.goodsBook.fields(write);
            }
            if(storyFormat()){
                write(tradeFormat() ? tradeVersion : game.order.command>=0 ? orderVersion : campaignVersion());
                if(travel.jobs.stories.linked())travel.jobs.stories.leads(write);
                travel.jobs.stories.fields(write,travel.jobs.stories.expanded());
                travel.school.trainingFields(write);
            }
        }
    }
    if (specialField()) {
        put(pos,worldActive ? wireVersion(game.order.command>=0 ? orderVersion : campaignVersion()) : battleVersion);
        put(pos,game.watch.alarm);
        // Distinguish the ordinary deck deployment from older quiet deck
        // saves, including those already past their first alarm.
        put(pos,game.watch.cursors | (game.watch.boarding ? boardingFlag : 0) | (U32(game.watch.beacon+1)<<8));
    }
    if(hasRoster() && squad.formation.fixed) {
        int header=4;
        put(pos,get(header));
        header=4;
        put(header,formationVersion);
        for(int seat:squad.formation.seats)put(pos,seat);
    }
    if(estateBattle()){
        int header=4;
        put(pos,get(header));
        header=4;
        put(header,board.lowScreens ? screenVersion : board.planned ? plannedVersion : board.gallery() ? galleryVersion : estateVersion);
        for(int start=0;start<board.cells;start+=32){
            U32 word=0;
            for(int bit=0;bit<32;++bit)if(board.explored(start+bit))word|=1u<<bit;
            put(pos,word);
        }
    }
    if(mode==TACTICAL && game.raid.active()){
        int header=4;
        put(pos,get(header));
        header=4;
        put(header,raidVersion);
        put(pos,game.raid.linked);
        put(pos,game.raid.progress);
        put(pos,game.raid.arrived);
    }
    if(worldActive && travel.cluster.enabled && travel.hull.recorded()){
        int header=4;
        put(pos,get(header));
        header=4;
        put(header,damageVersion);
        travel.hull.damageFields([&](U32 value){put(pos,value);});
    }
    if(estateBattle() && board.changedProps){
        int header=4;
        put(pos,get(header));
        header=4;
        put(header,propVersion);
        put(pos,board.changedProps);
    }
    if(estateBattle() && game.pickup.active()){
        int header=4;
        put(pos,get(header));
        header=4;
        put(header,shuttleVersion);
        put(pos,game.pickup.crate);
        put(pos,game.pickup.carrier);
        put(pos,game.pickup.called);
    }
    if(shiftFormat()){
        int header=4;
        put(pos,get(header));
        header=4;
        put(header,shiftVersion);
        put(pos,travel.jobs.rescued);
        put(pos,travel.jobs.master);
        put(pos,game.rescue.stage);
        put(pos,game.rescue.power);
        put(pos,game.rescue.lift);
        put(pos,game.rescue.walk);
    }
    if(worldActive && travel.cluster.enabled && salvage::used(travel,game.scrap)){
        int header=4;
        put(pos,get(header));
        header=4;
        put(header,salvageVersion);
        put(pos,travel.jobs.salvageTrust);
        put(pos,salvage::receipt(travel));
        game.scrap.fields([&](U32 value){put(pos,value);});
    }
    if(mode==TACTICAL && game.street.active()){
        int header=4;
        put(pos,get(header));
        header=4;
        put(header,urbanVersion);
        put(pos,game.street.kind);
    }
    if(worldActive && travel.cluster.enabled){
        auto wrap=[&](U32 version){
            int header=4;
            put(pos,get(header));
            header=4;
            put(header,version);
        };
        auto write=[&](U32 value){put(pos,value);};
        if(travel.hull.armory.recorded()){
            wrap(rigVersion);
            travel.hull.armory.fields(write);
        }
        if(recent.result){
            wrap(reportVersion);
            recent.fields(write);
        }
        if(engaged()){
            wrap(navalVersion);
            naval31::save(buffer+pos,meetingAt(travel));
            pos+=naval31::bytes();
        }
        if(breachFormat()){
            wrap(breachVersion);
            write(U32(travel.hull.trades.count()));
            write(game.rival.any() ? game.seed : 0);
            travel.hull.breaches.fields(write);
            auto first=engaged() ? naval31::impacts(0) : naval31::Breaches{};
            auto second=engaged() ? naval31::impacts(1) : game.rival;
            first.fields(write);
            second.fields(write);
        }
        if(travel.mine.used()){
            wrap(mineVersion);
            travel.mine.fields(write);
            auto run=game.mine;
            run.fields(write);
            for(const auto& row:journal.rows){
                const auto& a=row.attempt;
                auto earlier=[&](int id){return run.active() && field::validUnit(id) && schedule.people[id].arrival>row.round;};
                write(earlier(a.actor) ? a.actorState.mask : 0u);
                write(earlier(a.victim) ? a.victimState.mask : 0u);
                write(earlier(a.aimedAt) ? a.aimedState.mask : 0u);
            }
        }
    }
    put(pos,checksum(saveSize()));
}

unsigned char *savePtr() {
    int pos = 0;
    put(pos, signature);
    if (mode == ORBIT) {
        put(pos, orbitVersion);
        orbit::save(buffer + pos);
        pos += orbit::bytes;
        put(pos, checksum(orbitBytes));
        return buffer;
    }
    if (mode == COMPANY) {
        put(pos,worldActive ? wireVersion(campaignVersion()) : campaign() ? voyageCompanyVersion : companyVersion);
        put(pos,game.seed);
        put(pos,game.sequence);
        const auto write = [&](U32 value){ put(pos,value); };
        squad.fields(campaign() ? roster::ordinaryCapacity : 3,write);
        if (campaign()) {
            squad.health(write);
            stores.fields(write);
        }
        saveTail(pos);
        return buffer;
    }
    put(pos, specialField() ? approachVersion : worldActive ? wireVersion(game.order.command>=0 ? orderVersion : campaignVersion()) :
        campaign() ? voyageBattleVersion : mode == TACTICAL ? (board.wide() ? battleVersion : fieldVersion) : drillVersion);
    put(pos, game.seed);
    put(pos, game.rng);
    put(pos, game.sequence);
    put(pos, game.selected);
    put(pos, game.count);
    for (const auto &row : game.history) {
        put(pos, row.sequence);
        put(pos, row.event);
        put(pos, row.target);
        put(pos, row.value);
    }
    if (mode == TACTICAL) {
        put(pos, board.focus);
        for (int id=0;id<board.extent;++id) put(pos, board.positions[id]);
        put(pos, schedule.round);
        put(pos, schedule.cursor);
        for (int id=0;id<board.extent;++id) {
            const auto& p=schedule.people[id];
            put(pos, p.ap);
            put(pos, p.fatigue);
            put(pos, p.score);
            put(pos, p.waited);
        }
        for (int id=0;id<board.extent;++id) {
            const auto& p=schedule.people[id];
            put(pos,p.vitals.hp);
            put(pos,p.vitals.body);
            put(pos,p.vitals.head);
        }
        put(pos,journal.count);
        for (auto& row : journal.rows) row.fields([&](U32 value){ put(pos,value); });
        put(pos,withdrawing);
        for (int id = 0; id < board.extent; ++id) {
            const auto& p = schedule.people[id];
            put(pos,board.spirit[id]);
            put(pos,p.evacuated);
            put(pos,p.started);
            put(pos,p.fledRound);
            put(pos,p.pressure);
        }
        for (int i = 0; i < 2*board.extent; ++i) put(pos,i < schedule.length ? schedule.line[i] : 0);
        for (auto& row : journal.rows) {
            put(pos,row.attempt.attackerSpirit);
            put(pos,row.attempt.defenderSpirit);
        }
        put(pos,checks.count);
        for (auto& row : checks.rows) row.fields([&](U32 value){ put(pos,value); });
        put(pos,board.map);
        for (int id=0;id<board.extent;++id) schedule.people[id].gear.fields([&](U32 value){ put(pos,value); });
        for (auto& row : journal.rows) put(pos,row.archived ? ~0u : U32(row.wear));
        squad.fields(roster::ordinaryCapacity,[&](U32 value){ put(pos,value); });
        for (const auto& row : journal.rows) {
            put(pos,row.attempt.aimedAt);
            put(pos,row.attempt.aimedSpirit);
        }
        for (int id=field::crew;id<board.extent;++id) put(pos,awards.eligible[id-field::crew]);
        const auto write = [&](U32 value){ put(pos,value); };
        perks::writeBattle(schedule,journal,write);
        if (campaign()) {
            squad.health(write);
            stores.fields(write);
            voyage::battleFields(schedule,journal,write);
        }
    }
    saveTail(pos);
    return buffer;
}

static int restoreBase(int size, const world::Meeting* traffic,const world::Clock* clock,int extraRoster,int recruits,unsigned worldSeed,
                       U32 raw, PlannedOrder order,approach::Watch watch,bool hasWatch,const roster::Formation& formation,
                       int exploredOffset,U32 planVersion,download::Raid raid={},bool gallery=false,unsigned changes=0,shuttle::Sortie pickup={},shift::Rescue rescue={},salvage::Run scrap={},int district=-1,mine31::Run mine={},int archive=0) {
    const bool planned=planVersion!=0;
    const auto* bank=clock ? &clock->bank : nullptr;
    const bool infiltration=hasWatch && !watch.boarding;
    if(watch.boarding && (!clock || !traffic || traffic->site!=DECK || !exploredOffset ||
       watch.alarm || watch.cursors || watch.beacon<0))return 0;
    int pos = 8;
    const bool wide = raw == battleVersion || wideGalaxy(raw);
    const BattleLayout rows{traffic && wide && traffic->mask>roster::Company::allPirates ? field::slots : field::units};
    const U32 format = !traffic ? (wide ? fieldVersion : raw)
                                : size == rows.size() ? voyageBattleVersion : voyageCompanyVersion;
    if (format == orbitVersion || format == oldOrbitVersion) {
        const bool legacy = format == oldOrbitVersion;
        if (size != (legacy ? 12 + orbit::legacyBytes : orbitBytes) ||
            !orbit::restore(buffer + pos, legacy)) return 0;
        mode = ORBIT;
        return 1;
    }
    roster::Company company{};
    company.formation=formation;
    voyage::Stores inventory{};
    auto validateCrew=[&](int origin,bool old){
        if(extraRoster>=0)company.extension([&](auto& value){value=get(extraRoster);},
            yardFormat(raw) ? roster::storageCapacity : hullSeats);
        if(recruits>=0)for(auto& m:company.members)m.recruit=get(recruits);
        const int expected=clock ? clock->hull.capacity() : roster::ordinaryCapacity;
        return company.valid(origin,old,bank,expected) &&
            (!namedStart(raw) || (clock && departure::matches(company,clock->bank.origin))) &&
            (!bank || bank->validRecruits(worldSeed,clock->ticks/economy::dayTicks,company,hiringFormat(raw),clock->jobs.master)) &&
            (clock ? clock->onboard(company,inventory) &&
                jobs::narrative::relief::stock(*clock,inventory.cargo) &&
                (!pickup.cooling || jobs::narrative::saltLot(inventory.cargo)>=0) &&
                bank->goodsBook.validReceipts(*clock,inventory.cargo,worldSeed) : inventory.valid(company));
    };
    if (format == companyVersion || format == oldCompanyVersion || format == voyageCompanyVersion) {
        const bool persistent = format == voyageCompanyVersion;
        const bool legacy = format == oldCompanyVersion;
        if (size != (persistent ? voyageCompanyBytes : 20 + roster::Company::bytes(3,legacy))) return 0;
        const auto seed = get(pos), sequence = get(pos);
        const auto read = [&](auto& value){ value = get(pos); };
        company.fields(persistent ? roster::ordinaryCapacity : 3,read,legacy);
        if (persistent) {
            company.health(read);
            inventory.fields(read);
        }
        if (pos != size-4 || !validateCrew(persistent ? VOYAGE : FOUNDERS,legacy)) return 0;
        if (traffic && traffic->group>=0 && (!company.count || !inventory.cargo.canDepart())) return 0;
        stores = inventory;
        game = {};
        game.seed = seed;
        game.sequence = sequence;
        squad = company;
        mode = COMPANY;
        clearPreviews();
        return 1;
    }
    const bool legacy = format == oldFieldVersion;
    const bool persistent = format == voyageBattleVersion;
    const bool developed = persistent || format == fieldVersion;
    const bool staffed = developed || format == rosterVersion;
    const bool equipped = staffed || format == gearVersion;
    const bool morale = equipped || format == moraleVersion;
    const bool combat = morale || format == combatVersion;
    const bool tactical = combat || format == turnsVersion || legacy;
    if (tactical ? size != (legacy ? oldFieldBytes : format == turnsVersion ? turnsBytes :
                            format == combatVersion ? combatBytes : persistent ? rows.size() : developed ? fieldBytes : staffed ? rosterBytes :
                            equipped ? equippedBytes : moraleBytes)
                 : (size != drillBytes || format != drillVersion)) return 0;
    State next{};
    next.seed = get(pos);
    next.rng = get(pos);
    next.sequence = get(pos);
    next.selected = get(pos);
    next.count = get(pos);
    for (auto &row : next.history)
        row = {get(pos), get(pos), get(pos), get(pos)};
    field::Board restored;
    turns::Schedule queue{};
    combat::Journal attempts{};
    bool retreating = false;
    morale::Journal savedChecks{};
    growth::Ledger earned{};
    if (tactical) {
        int mapOffset = rows.mapOffset();
        const unsigned map = equipped ? get(mapOffset) : 0;
        const auto pirates = traffic ? traffic->mask : roster::Company::allPirates;
        if(district>=0){
            next.street.kind=district;
            if(!field::urban28::generate(restored,map,next.seed,rows.units,pirates,district,next.street.goal) ||
               restored.gallery()!=gallery || (!clock && restored.location()!=0))return 0;
        }else if(planned && (map&3)==DECK){
            const int job=scrap.active()?JOB_SALVAGE:raid.active()?JOB_DOWNLOAD:pickup.active()?(convoy31::dispatch::filters(*clock)?JOB_HUNT:JOB_SHUTTLE):-1;
            if(!vessels27::generate(restored,clock,map,next.seed,rows.units,infiltration,pirates,job,planVersion==screenVersion))return 0;
        }else if(clock && clock->irtContact()){
            if(!choirDeck::Plan{restored}.build(*clock,map))return 0;
        }else if (((infiltration || exploredOffset) && (map&3)==REEF) || !field::generate(restored,map,next.seed,wide,rows.units,
                infiltration,exploredOffset!=0,clock && clock->ground.active() && !pickup.active() && !rescue.active() && !raid.active(),pirates,planned)) return 0;
        if(planned!=restored.planned || (planVersion==screenVersion)!=restored.lowScreens)return 0;
        if(district<0 && (gallery || (planned && field::gallery24::site(restored)))){
            if(!field::gallery24::install(restored,next.seed,rescue.active()))return 0;
        }
        if(rescue.active() && !restored.gallery())return 0;
        next.rescue=rescue;
        // Reinforcement doors belong to the initial raid. A shortcut
        // opened by the player cannot move a wave on reload.
        if(mine.active()){
            if(!mine.layout(restored))return 0;
            next.mine=mine;
        }
        if(raid.active())raid.layout(restored,next.street.goal);
        if(pickup.active()){
            story_stage::layout(pickup,restored,*clock);
            next.pickup=pickup;
            bool taken=next.sequence>=historyLimit,called=taken;
            for(const auto& row:next.history){
                if(row.event==CRATE_TAKEN)taken=true;
                if(row.event==SHUTTLE_CALLED_IN)called=true;
            }
            if(pickup.called && !called)return 0;
            const auto& log=clock->jobs.stories;
            if(log.stage(STORY_CONVOY)==STORY_STAGE_CRASH){
                const bool open=convoy31::dispatch::loaded(log.lead[STORY_CONVOY].result);
                if((open && !taken) || (!open && ((taken && next.sequence<historyLimit) ||
                   pickup.called || pickup.carrier>=0 || pickup.crate!=shuttle::Sortie::locker(restored))))return 0;
            }
            if(pickup.spare>=0){
                int opened=0;
                for(const auto& row:next.history)if(row.event==LINKED_TERMINAL)++opened;
                if(opened>1 || (opened && !pickup.packed) ||
                   (pickup.packed && ((!pickup.cooling && !taken) || (!opened && next.sequence<historyLimit))))return 0;
            }
            if(pickup.index>=0){
                const bool found=log.lead[STORY_DEBT].result==jobs::narrative::echo31::indexed;
                bool searched=false;
                for(const auto& row:next.history)if(row.event==LINKED_TERMINAL)searched=true;
                if((searched && !found) || (next.sequence<historyLimit && found!=searched))return 0;
                if(!found || !taken){
                    if(pickup.carrier>=0 || pickup.called || pickup.crate!=(found ? pickup.volume : pickup.index))return 0;
                }
            }else if(!taken && (pickup.called || pickup.carrier>=0 || pickup.crate!=(district>=0 ? next.street.goal : shuttle::Sortie::locker(restored))))return 0;
        }
        if(scrap.active()){
            const salvage::Layout layout(restored,*clock,next.seed);
            scrap.hatch=layout.hatch;
            if(next.sequence<historyLimit){
                bool split=false;
                int taken=0,stowed=0;
                for(auto& row:next.history){
                    if(row.event==SALVAGE_AGREED)split=true;
                    if(row.event!=SALVAGE_TAKEN && row.event!=SALVAGE_STOWED)continue;
                    const int part=row.value>>8;
                    if(part>=salvage::parts)return 0;
                    if(row.event==SALVAGE_STOWED)stowed|=1<<part;
                    else taken|=1<<part;
                }
                if(split!=scrap.pact() || (stowed&~taken) || stowed!=(scrap.hold(true)|scrap.hold(false)))return 0;
                for(int i=0;i<salvage::parts;i++)
                    if(!(taken&(1<<i)) && (scrap.load[i].cell!=layout.cell[i] || scrap.load[i].carrier!=-1))return 0;
            }
            next.scrap=scrap;
            scrap.sync(restored);
        }
        if(!field::props::restore(restored,changes))return 0;
        U32 focus = get(pos);
        if (focus >= unsigned(morale ? rows.units : field::crew)) return 0;
        restored.focus = int(focus);
        for (int i=0;i<rows.units;++i) {
            int& id=restored.positions[i];
            U32 tile = get(pos);
            if (tile >= U32(restored.cells) && (!combat || tile != ~0u)) return 0;
            id = int(tile);
        }
        if (!restored.rebuild()) return 0;
        // Read the immutable starting roster before the mutable combat state.
        // Legacy encounters have the same twelve training profiles as v8.
        if (staffed) {
            int offset = rows.rosterOffset();
            company.fields(roster::ordinaryCapacity,[&](auto& value){ value = get(offset); },!developed);
            if (persistent) {
                offset = rows.healthOffset();
                const auto read = [&](auto& value){ value = get(offset); };
                company.health(read);
                inventory.fields(read);
            }
            if (!validateCrew(persistent ? VOYAGE : TRAINING,!developed) || !inventory.cargo.canDepart()) return 0;
            if (persistent)
                for (int i=company.deployed(); i<field::crew; ++i)
                    if (restored.positions[i] != -1) return 0;
        } else recruit(company,next.seed,TRAINING,false);
        auto patrol=clock ? clock->patrol(next.seed,pirates) : gear::Patrol{};
        if (traffic) {
            if (!persistent || restored.site()!=traffic->site || restored.location()!=traffic->location ||
                next.seed!=traffic->seed) return 0;
            for (int i=field::crew; i<rows.units; ++i)
                if (!(pirates & (1u<<(i-field::crew))) && restored.positions[i]!=-1) return 0;
        }
        if(raid.active()){
            next.raid=raid;
            patrol=raid.patrol(story_stage::terms(*clock),next.seed);
            for(int i=field::crew;i<rows.units;i++)
                if(!(raid.arrived&(1u<<(i-field::crew))) && restored.positions[i]!=-1)return 0;
        }
        if((district>=0 && clock && !raid.active()) || (pickup.active() && !convoy31::dispatch::filters(*clock)) || rescue.active() || scrap.active())patrol={next.seed,__builtin_popcount(pirates),true,true};
        if(pickup.active()){
            const auto& call=clock->jobs.stories.lead[STORY_CONVOY];
            if(convoy31::dispatch::loaded(call.result) &&
               call.result-convoy31::dispatch::opened>3*company.deployed())return 0;
        }
        if (!company.deploy(restored,queue,mine.active() ? mine.mask() : raid.active() ? raid.arrived : pirates,{},next.sortie())) return 0;
        if(mine.active())for(int i=0;i<mine31::hostiles;++i)if(mine.birth[i])mine.animal(restored,queue,i);
        if(clock && clock->ground.active() && !next.sortie())clock->ground.packs.deploy(restored,queue);
        if (!legacy) {
            queue.round = get(pos);
            queue.cursor = int(get(pos));
            for (int i=0;i<rows.units;++i) {
                auto& p=queue.people[i];
                p.ap = int(get(pos));
                p.fatigue = int(get(pos));
                p.score = int(get(pos));
                U32 waited = get(pos);
                if (waited > 1) return 0;
                p.waited = waited != 0;
            }
            if (combat) {
                for (int id = 0; id < rows.units; ++id) {
                    auto& vitals = queue.people[id].vitals;
                    vitals = {int(get(pos)),int(get(pos)),int(get(pos))};
                }
                attempts.count = int(get(pos));
                for (auto& row : attempts.rows) row.fields([&](auto& value){ value = get(pos); });
                // Older wrecks counted zero attackers on the opening melee
                // strike because talks suspended reactions. One attacker has
                // the same odds, and satisfies ordinary journal validation.
                if(scrap.active() && !clock->jobs.active.raiders && attempts.count>0 && attempts.count<=attempts.limit)
                    for(int i=attempts.count-1;i>=0;i--){
                        auto& row=attempts.rows[i];
                        if(row.stance())continue;
                        auto& a=row.attempt;
                        if(row.event==ATTACKED && !a.adjacent && a.actor<field::crew && a.victim>=field::crew &&
                           !itemskills::ranged(a.type) && restored.inContact(a.from,a.target))a.adjacent=1;
                        break;
                    }
            }
            if (morale) {
                const U32 flag = get(pos);
                if (flag > 1) return 0;
                retreating = flag;
                if(raid.active())queue.objectiveWon=raid.progress==story_stage::terms(*clock).rounds;
                for (int id = 0; id < rows.units; ++id) {
                    auto& p = queue.people[id];
                    restored.spirit[id] = int(get(pos));
                    const U32 evacuated = get(pos), started = get(pos);
                    if (evacuated > 1 || started > 1) return 0;
                    p.evacuated = evacuated;
                    p.started = started;
                    p.fledRound = get(pos);
                    p.pressure = int(get(pos));
                    if(p.pressure>restored.edges())return 0;
                    if (p.evacuated && !p.fledRound && (!retreating || id >= field::crew)) return 0;
                }
                if(scrap.active()){
                    const bool flew=next.history[next.sequence%historyLimit].event==SALVAGE_LEFT;
                    if(!scrap.valid(restored,queue,retreating,flew,clock->jobs.salvageTrust))return 0;
                    queue.objectiveWon=flew || (!retreating && scrap.expired(queue.round));
                }
                if(pickup.active()){
                    const bool flew=next.history[next.sequence%historyLimit].event==SHUTTLE_LAUNCHED;
                    if(!pickup.valid(restored,queue,retreating,flew))return 0;
                    queue.objectiveWon=flew || (!retreating && pickup.expired(queue.round));
                }
                if(rescue.active()){
                    queue.objectiveWon=next.history[next.sequence%historyLimit].event==SHIFT_SAVED;
                    if(!rescue.valid(restored,next,retreating,queue.objectiveWon))return 0;
                }
                if(mine.active()){
                    queue.objectiveWon=next.history[next.sequence%historyLimit].event==MINE_LIFTED;
                    if(!mine.valid(restored,queue,next.sequence,retreating,queue.objectiveWon))return 0;
                    if(mine.started && next.sequence-mine.sequence<historyLimit &&
                        next.history[mine.sequence%historyLimit].event!=DRILL_STARTED)return 0;
                    for(auto& row:attempts.rows){
                        auto& a=row.attempt;
                        a.actorState.mask=get(archive);
                        a.victimState.mask=get(archive);
                        a.aimedState.mask=get(archive);
                        if((a.actorState.mask|a.victimState.mask|a.aimedState.mask)&~injury::temporaryMask)return 0;
                    }
                }
                if(raid.active() && !raid.valid(restored,queue,story_stage::terms(*clock),retreating))return 0;
                queue.rebuild();
                // Keep SALVAGE_LEFT and the deadline distinct from taking
                // the whole ship. No manifest is trusted from the file.
                if(scrap.active() && !queue.objectiveWon && scrap.clear(queue,retreating)){
                    if(queue.cursor==queue.length)next.scrap.swept=queue.objectiveWon=true;
                    else if(clock->jobs.active.raiders)return 0; // only legacy crews can still be active
                }
                if(next.secureConsole() && queue.cursor==queue.length && queue.crewOnField){
                    if(retreating || queue.round<2 || !next.street.held(restored))return 0;
                    queue.objectiveWon=true;
                }
                for (int i=0;i<2*rows.units;++i) queue.line[i]=int(get(pos));
                for (auto& row : attempts.rows) {
                    row.attempt.attackerSpirit = int(get(pos));
                    row.attempt.defenderSpirit = int(get(pos));
                }
                savedChecks.count = int(get(pos));
                for (auto& row : savedChecks.rows) row.fields([&](auto& value){ value = get(pos); });
                if (!savedChecks.valid(next.sequence,restored,queue)) return 0;
                if (equipped) {
                    if (get(pos) != map) return 0;
                    for (int i=0;i<rows.units;++i) queue.people[i].gear.fields([&](int& value){ value = int(get(pos)); });
                    // Pre-catalogue patrols carry VISOR in every fixed helmet
                    // slot. Infer their grant once and validate the entire
                    // formation against that edition, including both hands.
                    if(patrol.count) {
                        if(restored.district())patrol.assign(restored.site(),pirates);
                        if(next.street.active() && clock && patrol.berth>=0)patrol.local=clock->jobs.active.specialist();
                        if(clock && !raid.active() && !rescue.active() && !scrap.active() &&
                           ((!pickup.active() && restored.site()==DECK) || (next.street.active() && clock->jobs.active.kind()==JOB_SHUTTLE))){
                            patrol.assignSweep(pirates);
                            if(patrol.sweep>=0)patrol.matchSweep(queue.people[patrol.sweep].gear);
                        }
                        if(!raid.active() && patrol.berth>=0)patrol.matchGrant(queue.people[patrol.berth].gear);
                        if(!patrol.specialists && queue.people[field::crew+__builtin_ctz(pirates)].gear.items[HELMET].kind==VISOR)
                            patrol={};
                        else for(int id=field::crew;id<rows.units;++id)
                            if(queue.people[id].startingHP)
                                queue.people[id].patrolGrant(patrol.grant(id),restored.profiles[id],patrol,id);
                    }
                    for (auto& row : attempts.rows) {
                        const auto cost = get(pos);
                        row.archived = cost == ~0u;
                        row.wear = row.archived ? 0 : int(cost);
                    }
                    if (staffed) {
                        pos += roster::Company::bytes(roster::ordinaryCapacity,!developed);
                        for (auto& row : attempts.rows) {
                            row.attempt.aimedAt = int(get(pos));
                            row.attempt.aimedSpirit = int(get(pos));
                        }
                        if (developed) {
                            for (int i=field::crew;i<rows.units;++i) earned.eligible[i-field::crew] = get(pos);
                            if (!earned.valid(queue) || !perks::readBattle(queue,attempts,[&](){ return get(pos); })) return 0;
                            if (persistent) {
                                for (const auto mask : earned.eligible)
                                    if (mask >> company.deployed()) return 0;
                                pos += voyageExtra;
                                voyage::battleFields(queue,attempts,[&](auto& value){ value = get(pos); });
                                if (!voyage::rebuild(company,queue,attempts,restored)) return 0;
                            }
                        }
                    }
                }
            } else {
                queue.rebuild();
                for (int i = 0; i < queue.length; ++i) queue.people[queue.line[i]].started = i <= queue.cursor || queue.people[queue.line[i]].waited;
                for (int id = 0; id < rows.units; ++id) queue.people[id].pressure = morale::neighbours(restored,id).enemies;
            }
            for (int id = 0; id < rows.units; ++id)
                if (queue.people[id].present() != (restored.positions[id] >= 0)) return 0;
            if (!equipped && attempts.count >= 0 && attempts.count <= combat::Journal::limit)
                for (int i = 0; i < attempts.count; ++i) attempts.rows[i].archived = true;
            if (!queue.valid(next.sequence,bank,patrol,company.formationDrill())) return 0;
            for (int id = 0; id < company.deployed(); ++id) {
                const auto& original = company.at(id).kit;
                const auto& person = queue.people[id];
                if (person.vitals.head > person.startingHead || person.vitals.body > person.startingBody) return 0;
                for (int i = MODULE; i < SLOT_COUNT; ++i) {
                    const auto& live = person.gear.items[i];
                    const int source = original.items[i].serial == live.serial ? i : (i^1);
                    if (live.serial!=original.items[source].serial || live.kind!=original.items[source].kind ||
                        (source!=i && (i>=HELMET || person.gear.items[source].serial!=original.items[i].serial)) ||
                        live.condition > original.items[source].condition) return 0;
                }
            }
            if (!attempts.valid(next.sequence,restored,queue)) return 0;
        }
    }
    if (pos != size - 4) return 0;
    if (exploredOffset) {
        if (!tactical || !restored.district()) return 0;
        restored.refreshVisibility(true);
        if(rescue.active())rescue.survey(restored);
        if(mine.active() || next.street.active())for(auto& t:restored.tiles)if(t.part!=LOT_VOID)t.explored=true;
        for (int start=0;start<restored.cells;start+=32) {
            const U32 word=get(exploredOffset);
            for (int bit=0;bit<32;++bit) {
                const int id=start+bit;
                const bool seen=word&(1u<<bit);
                if (!restored.validCell(id)) {
                    if (seen) return 0;
                } else {
                    if (restored.tiles[id].explored && !seen) return 0;
                    restored.tiles[id].explored=seen;
                }
            }
        }
    }
    next.watch=watch;
    if(changes){
        if(!tactical || !exploredOffset)return 0;
        for(int i=0;i<field::Board::props;++i)if(changes&(1u<<i)){
            if(!restored.explored(restored.fixtureCell[i]) ||
               (i<field::Board::doors && !restored.explored(restored.panel[i])))return 0;
        }
    }
    if(watch.beacon>=0 && (!clock || (!watch.alarm && !watch.boarding) || !restored.district() ||
       !restored.validCell(watch.beacon) || restored.tiles[watch.beacon].cover!=OPEN))return 0;
    if (!valid(next,tactical ? &restored : nullptr,queue,legacy,attempts.count > 0 || savedChecks.count > 0)) return 0;
    if (infiltration) {
        const int count=traffic ? __builtin_popcount(traffic->mask) : field::units-field::crew;
        if (watch.alarm>next.sequence || (watch.cursors>>(2*(count<3 ? count : 3)))) return 0;
        if (!watch.alarm && approach::spotted(restored)) return 0;
        for (int i=0;i<attempts.count;++i)
            if (!attempts.rows[i].stance() && (!watch.alarm || attempts.rows[i].sequence<watch.alarm)) return 0;
        for (U32 age=0;age<next.count;++age) {
            const auto& row=next.history[(next.sequence-age)%historyLimit];
            const bool challenge=row.event==ACTIVATED_PERK && row.slot()==PERK_TAUNT;
            if (challenge && (!watch.alarm || row.sequence<watch.alarm)) return 0;
            if (watch.alarm && row.sequence==watch.alarm && row.event!=ATTACKED && row.event!=MOVED &&
                row.event!=INTERRUPTED && row.event!=EVACUATION && row.event!=USED_PIPE && row.event!=DOOR_OPENED && !challenge &&
                !(row.event==ACTIVATED_PERK && (row.slot()==PERK_PASSAGE || row.slot()==PERK_EXCHANGE))) return 0;
        }
    }
    if (order.command>=0) {
        if (!order.valid(restored,queue,retreating)) return 0;
        next.order=order;
    }
    if (tactical) {
        board = restored;
        cameraFloor=rescue.stage==0 || next.street.active() ? 0 : 1;
        if(board.tower() && !board.hidden(queue.active()))cameraFloor=board.storey(next.selected);
        squad = company;
        stores = inventory;
        awards = earned;
        schedule = queue;
        journal = attempts;
        checks = savedChecks;
        withdrawing = retreating;
        clearPreviews();
    }
    mode = tactical ? TACTICAL : DRILL;
    game = next;
    if (tactical) {
        updateExposure();
        for (int id = 0; id < rows.units; ++id) schedule.people[id].control(board,id);
        manifest(clock);
    }
    return 1;
}

// Both decoders peel the same optional wrappers. Only a galaxy can
// carry them. No live object changes until every layer is validated.
struct ShipRecords {
    int rig=0,report=0,duel=0,breach=0,mine=0;
    bool oldRig=false;
    naval31::Layout duelLayout=naval31::Layout::Current;
    bool unpack(int& size,U32& version,bool galaxy){
        auto take=[&](U32 tag,int length,int& offset){
            if(version!=tag)return true;
            if(!galaxy || size<voyageCompanyBytes+length)return false;
            size-=length;
            offset=size-4;
            version=get(offset);
            return true;
        };
        if(!take(mineVersion,mineBytes,mine))return false;
        if(!take(breachVersion,breachBytes,breach))return false;
        if(version==oldNavalVersion){
            // The short v66 inner tag (a yard campaign or wrapper) is
            // 48 bytes into the longer record, at the reactor grade (1–3).
            int tag=size-4-navalBytes(naval31::Layout::Fixed66);
            if(tag<voyageCompanyBytes-4)return false;
            duelLayout=get(tag)>=yardVersion ? naval31::Layout::Fixed66 : naval31::Layout::Grid66;
        }
        if(!take(version==oldNavalVersion ? oldNavalVersion : navalVersion,navalBytes(duelLayout),duel) ||
           !take(reportVersion,reportBytes,report))return false;
        oldRig=version==oldRigVersion;
        return take(oldRig ? oldRigVersion : rigVersion,rigBytes-(oldRig ? 4 : 0),rig);
    }
};
int restore(int size) {
    if (size < 12 || size > capacity || size%4) return 0;
    int pos = size - 4;
    if (get(pos) != checksum(size)) return 0;
    pos = 0;
    if (get(pos) != signature) return 0;
    auto version=get(pos);
    ShipRecords records;
    if(!records.unpack(size,version,true))return 0;
    int district=-1;
    if(version==urbanVersion){
        if(size<fieldBytes+estateBytes+urbanBytes)return 0;
        size-=urbanBytes;
        pos=size-4;
        version=get(pos);
        district=int(get(pos));
        if(unsigned(district)>7)return 0;
    }
    salvage::Run scrap{};
    int trust=0;
    U32 receipt=0;
    const bool salvaged=version==salvageVersion;
    if(salvaged){
        if(size<voyageCompanyBytes+salvage::bytes)return 0;
        size-=salvage::bytes;
        pos=size-4;
        version=get(pos);
        trust=int(get(pos));
        receipt=get(pos);
        scrap.fields([&](int& value){value=int(get(pos));});
        if(trust< -1 || trust>1)return 0;
        if(!scrap.active()){
            if(!trust && !receipt)return 0;
            for(auto& item:scrap.load)if(item.cell!=-1 || item.carrier!=-1)return 0;
        }
    }
    shift::Rescue rescue{};
    int rescued=0,master=-1;
    if(version==shiftVersion){
        if(size<voyageCompanyBytes+shiftBytes)return 0;
        size-=shiftBytes;
        pos=size-4;
        version=get(pos);
        rescued=int(get(pos));
        master=int(get(pos));
        rescue.stage=int(get(pos));
        rescue.power=get(pos);
        rescue.lift=get(pos);
        rescue.walk=get(pos);
        // An active mine can coexist with the earlier workshop receipt
        // that opened it. Check the owner of the receipt after loading stories.
        if(!rescue.active() && (rescue.stage!=-1 || !rescued || rescue.power || rescue.lift || rescue.walk))return 0;
    }
    shuttle::Sortie pickup{};
    // The construction district has a walkable gallery above its yard.
    const auto sortieMap=[&](U32 v){return districtMap(v) || (district==5 && v==galleryVersion);};
    if(version==shuttleVersion){
        if(size<voyageBattleBytes+estateBytes+shuttleBytes)return 0;
        size-=shuttleBytes;
        pos=size-4;
        version=get(pos);
        if(!sortieMap(version) && version!=damageVersion && version!=propVersion)return 0;
        pickup.crate=int(get(pos));
        pickup.carrier=int(get(pos));
        pickup.called=get(pos);
        if(!pickup.active())return 0;
    }
    unsigned changes=0;
    if(version==propVersion){
        if(size<fieldBytes+estateBytes+propBytes)return 0;
        size-=propBytes;
        pos=size-4;
        version=get(pos);
        changes=get(pos);
        if(!changes || changes>>field::Board::props ||
           (!districtMap(version) && version!=raidVersion && version!=damageVersion))return 0;
    }
    hull::Damage damage{};
    const bool patched=version==damageVersion;
    if(patched){
        if(size<voyageCompanyBytes+damageBytes)return 0;
        size-=damageBytes;
        pos=size-4;
        version=get(pos);
        damage.damageFields([&](auto& value){value=get(pos);});
        if(!damage.recorded())return 0;
    }
    download::Raid raid{};
    if(version==raidVersion){
        if(size<voyageBattleBytes+estateBytes+raidBytes)return 0;
        size-=raidBytes;
        pos=size-4;
        version=get(pos);
        if(!sortieMap(version))return 0;
        raid.terminal=0; // replaced by the generated post in restoreBase
        raid.linked=get(pos);
        raid.progress=int(get(pos));
        raid.arrived=get(pos);
    }
    if((changes || pickup.active()) && !sortieMap(version))return 0;
    if(pickup.active() && raid.active())return 0;
    const bool gallery=version==galleryVersion;
    const U32 plannedMap=version==plannedVersion || version==screenVersion ? version : 0;
    if(rescue.active() && !gallery && !plannedMap)return 0;
    int exploredOffset=0;
    if (districtMap(version) || gallery) {
        if (size<fieldBytes+estateBytes) return 0;
        size-=estateBytes;
        exploredOffset=size-4;
        version=get(exploredOffset);
    }
    roster::Formation formation{};
    if(version==formationVersion) {
        if(size<companyBytes+formationBytes)return 0;
        size-=formationBytes;
        pos=size-4;
        version=get(pos);
        if(version!=companyVersion && version!=fieldVersion && version!=battleVersion &&
           version!=voyageBattleVersion && version!=voyageCompanyVersion && version!=worldVersion &&
           !fleetFormat(version) && !yardFormat(version) && !storyLayout(version) && (version<orderVersion || version>approachVersion))return 0;
        formation.fixed=true;
        for(int& seat:formation.seats)seat=int(get(pos));
        if(!formation.valid())return 0;
    }
    const bool hasWatch=version==approachVersion;
    approach::Watch watch{};
    if (hasWatch) {
        if (size<fieldBytes+approachBytes) return 0;
        size-=approachBytes;
        pos=size-4;
        version=get(pos);
        if (version!=battleVersion && !storyLayout(version) && version!=tradeVersion && version!=orderVersion && !fleetFormat(version) && !wideGalaxy(version)) return 0;
        watch.alarm=get(pos);
        const auto packed=get(pos);
        watch.beacon=int(packed>>8)-1;
        watch.boarding=(packed&boardingFlag)!=0;
        watch.cursors=packed&(255u^boardingFlag);
    }
    const bool extended=storyLayout(version),linked=version==followupVersion,fullStories=linked || version==expandedStoryVersion;
    int storyPos=0;
    if(extended){
        if(size<voyageCompanyBytes+storyBytes(fullStories,linked))return 0;
        size-=storyBytes(fullStories,linked);
        storyPos=size-4;
        version=get(storyPos);
        if(version!=tradeVersion && version!=orderVersion && !fleetFormat(version) && (!yardFormat(version) || districtFormat(version)))return 0;
    }
    const bool modern=version==tradeVersion;
    int tradePos=0;
    if(modern){
        if(size<voyageCompanyBytes+tradeBytes)return 0;
        size-=tradeBytes;
        tradePos=size-4;
        version=get(tradePos);
        if(version!=orderVersion && !fleetFormat(version) && (!yardFormat(version) || districtFormat(version)))return 0;
    }
    PlannedOrder order{};
    const bool planned=version==orderVersion;
    if (planned) {
        if (size<voyageBattleBytes+orderBytes) return 0;
        size-=orderBytes;
        pos=size-4;
        version=get(pos);
        if (!fleetFormat(version) && (!yardFormat(version) || districtFormat(version))) return 0;
        order={int(get(pos)),int(get(pos))};
        if(order.command<0)return 0;
    }
    int reputationPos=0;
    if(version==reputationVersion){
        if(size<voyageCompanyBytes+reputationBytes)return 0;
        size-=reputationBytes;
        reputationPos=size-4;
        version=get(reputationPos);
        if(version!=outpostVersion && version!=choirVersion &&
           (!yardFormat(version) || districtFormat(version)))return 0;
    }
    const bool choir=version==choirVersion;
    int choirPos=0;
    if(choir){
        if(size<voyageCompanyBytes+choirBytes)return 0;
        size-=choirBytes;
        choirPos=size-4;
        pos=choirPos+choirBytes-4;
        version=get(pos);
        if(version!=outpostVersion)return 0;
    }
    const bool expanded=version==outpostVersion;
    if(expanded){
        pos=size-8;
        version=get(pos);
        if(!namedStart(version) || size<voyageCompanyBytes+outpostBytes(groundFormat(version)))return 0;
        size-=outpostBytes(groundFormat(version));
    }
    // Geometry is shared by the picker, renderer and snapshot checks. Roll
    // it back just like all other state if any part of the import fails.
    if(district>=0 && (!exploredOffset || rescue.active() ||
                      scrap.active() || hasWatch || (version!=battleVersion && !wideGalaxy(version))))return 0;
    if(salvaged && !yardFormat(version))return 0;
    if(scrap.active() && (!exploredOffset || pickup.active() || raid.active() || rescue.active() || hasWatch || !wideGalaxy(version)))return 0;
    if((raid.active() || pickup.active() || rescue.active()) && (hasWatch || !wideGalaxy(version)))return 0;
    if ((hasWatch || exploredOffset) && version!=battleVersion && (!wideGalaxy(version) || districtFormat(version))) return 0;
    struct ChartGuard {
        chart::Chart previous=chart::active;
        bool commit=false;
        ~ChartGuard(){if(!commit)chart::active=previous;}
    } guard;
    chart::active=chart::classic();
    if((patched || rescued || rescue.active() || records.rig || records.report || records.duel || records.breach || records.mine) && !yardFormat(version))return 0;
    const bool shipboard=outfitted(version) || version==shipVersion || version==shipBattleVersion;
    const bool commerce=shipboard || version==commerceVersion || version==commerceBattleVersion;
    const int extension=(hiringFormat(version)?recruitExtra:0)+(namedStart(version)?4:0)+(districtFormat(version) ? districtExtra : groundFormat(version) ? groundExtra : 0)+(commerce ? commerceExtra : 0)+
        (yardFormat(version) ? shipExtra : outfitted(version) ? hullExtra : shipboard ? legacyShipExtra : 0);
    if (!commerce && version!=worldVersion && version!=galaxyVersion && version!=galaxyBattleVersion) {
        if (!restoreBase(size,nullptr,nullptr,-1,-1,0,version,{},watch,hasWatch,formation,exploredOffset,plannedMap,{},gallery,changes,{},{},{},district)) return 0;
        guard.commit=true;
        worldActive = chartPreview = false;
        return 1;
    }

    // Decode the entire world into temporaries first. A corrupt roster,
    // interrupted battle or mismatched location must leave the live world intact.
    const bool generated=commerce || version==galaxyVersion || version==galaxyBattleVersion;
    const int base = size - (generated ? galaxyExtra : worldExtra) - extension;
    const bool battle=base==voyageBattleBytes || (wideGalaxy(version) && base==largeBattleBytes);
    if (base != voyageCompanyBytes && !battle) return 0;
    if ((planned || wideGalaxy(version)) && !battle) return 0;
    if ((version==recruitVersion || version==recruitGroundVersion || version==startVersion || version==startGroundVersion || version==groundVersion || version==districtVersion) && base!=voyageCompanyBytes)return 0;
    pos = base - 4;
    orbit::Flight ship{};
    world::Clock next{};
    next.jobs.rescued=rescued;
    next.jobs.master=master;
    static_cast<hull::Damage&>(next.hull)=damage;
    if(choir)next.choirFields([&](auto& value){value=get(choirPos);});
    if(expanded){
        int extra=size-4;
        next.outposts([&](auto& value){value=get(extra);},groundFormat(version));
    }
    // Only an explicit origin flag opts into the new departure. Older
    // formats lack that field, and pre-ledger saves lack cash altogether.
    next.bank.modern=false;
    next.bank.credits=next.bank.initial().credits;
    auto& cluster=next.cluster;
    const auto read = [&](auto& value){ value=get(pos); };
    chart::Point origin{};
    if(generated){
        const auto seed=get(pos);
        pos=base-4+worldExtra+extension;
        cluster.header(read);
        cluster.enabled=true;
        if(!cluster.validHeader())return 0;
        cluster.generate(seed);
        origin=cluster.atlas[0].map.entry;
        pos=base-4;
    }
    if (!orbit::restore(buffer+pos,false,ship,origin)) return 0;
    pos += orbit::bytes;
    next.fields(read);
    if(reputationPos){
        auto& ledger=next.jobs.reputation;
        ledger.fields([&](int& value){value=int(get(reputationPos));});
        if(!ledger.used() || !ledger.valid(1+next.ticks/world::day))return 0;
    }
    auto& traffic=cluster.fleet();
    traffic.fields(read);
    int extraRoster=-1,recruits=-1;
    if(hiringFormat(version)){
        if(!next.bank.decodeRecruitment(get(pos)))return 0;
        read(next.bank.tryouts);
        recruits=pos;
        pos+=4*roster::storageCapacity;
    }
    if(commerce){
        next.bank.fields(read);
        next.jobs.fields(read);
    }
    if(shipboard){
        next.bank.workshop.fields(read);
        next.school.fields(read,yardFormat(version) ? studies::School::seats :
            outfitted(version) ? hullSeats : roster::ordinaryCapacity);
    }
    if(outfitted(version)){
        next.hull.fields(read,yardFormat(version));
        next.ward.fields(read);
        extraRoster=pos;
        pos+=4*(yardFormat(version) ? roster::Company::extraWords : roster::Roster<hullSeats>::extraWords);
    }
    if(unsigned(next.hull.kind)>=HULL_COUNT)return 0;
    next.hull.armory.reset(next.hull.kind);
    if(records.rig){
        next.hull.armory.fields([&](auto& value){value=get(records.rig);},records.oldRig);
        if(!next.hull.armory.recorded())return 0;
    }
    Engagement previous{};
    if(records.report){
        previous.fields([&](auto& value){value=get(records.report);});
        if(!previous.valid(next.ticks/world::day+1))return 0;
    }
    if(groundFormat(version)){
        if(districtFormat(version)){
            if(!next.ground.migrate(read,cluster))return 0;
            next.bank.groundFields(read,ground::legacyTowns);
            next.jobs.groundFields(read,ground::legacyTowns);
        }else{
            next.ground.fields(read);
            next.bank.groundFields(read);
            next.jobs.groundFields(read);
        }
        if(!next.ground.restore(cluster,ship) ||
           !next.ground.packs.valid(next.ground.map,next.ground.ship,next.ticks,ship.paused,cluster,next.ground.visits))return 0;
    }
    if(namedStart(version) && !hiringFormat(version)){
        if(!next.bank.decodeOrigin(get(pos)))return 0;
    }
    if(generated){
        if(expanded && !next.bank.pressure)return 0;
        if(next.bank.modern)cluster.strongholds(expanded,choir);
        cluster.header(read);
        cluster.fields(read,ship);
        if(!modern && cluster.flying()){
            // Preserve the fraction of a legacy jump, without billing the
            // crew for time that never elapsed or moving the calendar.
            if(cluster.elapsed>=cluster.total()/pace::stellar || cluster.elapsed>next.ticks)return 0;
            cluster.elapsed*=pace::stellar;
        }
    }
    if (pos!=size-4 || !next.valid(ship) ||
        !cluster.valid(ship,next.ticks,world::docked(ship),next.ground.active(),next.wave())) return 0;
    if(modern){
        next.bank.goodsBook.fields([&](auto& value){value=get(tradePos);});
        if((!next.bank.goodsBook.issued && !cluster.flying() && !next.jobs.active.risk) ||
           !next.bank.goodsBook.validMarkets(next,ship.seed,next.ticks/world::day))return 0;
    }
    if(!modern && !pace::historical && next.jobs.active.risk)return 0;
    if(extended){
        const auto readStories=[&](auto& value){value=get(storyPos);};
        if(linked)next.jobs.stories.leads(readStories);
        if(next.jobs.stories.linked()!=linked)return 0;
        next.jobs.stories.fields(readStories,fullStories);
        if(next.jobs.stories.expanded()!=fullStories)return 0;
        next.school.trainingFields(readStories);
        if(!next.jobs.stories.used() && !next.school.trained())return 0;
    }
    if(salvaged && !next.bank.pressure)return 0;
    next.jobs.salvageTrust=trust;
    if(!salvage::unpack(next,receipt))return 0;
    if(next.jobs.active.kind()==JOB_SALVAGE && next.jobs.active.returning && !next.jobs.salvageManifest)return 0;
    if(commerce && !next.jobs.valid(next,ship))return 0;
    if(next.hull.defending && (next.pending()<0 || approach::meeting(next).site!=DECK))return 0;
    // A long-range contact can only be an active attack or the deck
    // battle reached by physically docking during that same attack.
    if(!next.ground.active() && next.pending()>=0 && !next.irtContact() &&
       intercept::distance({ship.x,ship.z},traffic.band[next.pending()].pos)>intercept::contactRadius &&
       (!next.hull.defending || (!records.duel && !battle)))return 0;
    if(!next.hull.integrity && (battle || next.pending()>=0 || !ship.paused || next.ground.active() ||
        next.cluster.flying() || next.hull.faults!=next.hull.installed))return 0;
    if(next.irtContact() && (next.hull.defending!=next.irtDefending() ||
       (battle && (!traffic.boarding() || !exploredOffset || hasWatch || raid.active()))))return 0;
    if (hasWatch && !approach::assigned(next)) return 0;
    naval31::Breaches impacts[2]{};
    if(records.breach){
        if(records.duelLayout!=naval31::Layout::Current || records.oldRig || get(records.breach)!=U32(next.hull.trades.count()))return 0;
        const auto seed=get(records.breach);
        auto load=[&](unsigned& value){value=get(records.breach);};
        auto& own=next.hull.breaches;
        own.fields(load);
        for(auto& hit:impacts)hit.fields(load);
        // Earlier encounters may have damaged either the plating or
        // individual parts. Both are independently repairable in port.
        const int hp=next.hull.integrity;
        if((own.any() && !records.report) || !own.valid(hp<=1 ? 4 : (100-hp)*.01,&next.hull.armory.rig) ||
           (!own.any() && !impacts[0].any() && !impacts[1].any()))return 0;
        if(!records.duel && impacts[1].any()){
            if(!battle || !plannedMap || !orbitalContact(next,ship) || seed!=next.contact().seed ||
               previous.result!=NAV_BOARDED || previous.enemy!=next.opponentHull() ||
               previous.after!=hp || !impacts[1].valid(1) || !impacts[1].plausible())return 0;
        }else if(seed)return 0;
        if(!records.duel && impacts[0].any())return 0;
    }
    if(records.duel && (battle || !orbitalContact(next,ship) ||
       !naval31::stage(buffer+records.duel,meetingAt(next),records.duelLayout,records.breach ? impacts : nullptr)))return 0;
    pos = 8;
    const U32 seed = get(pos);
    mine31::Run mine;
    if(records.mine){
        auto load=[&](auto& value){value=get(records.mine);};
        next.mine.fields(load);
        mine.fields(load);
        if(!mine31::valid(next) || mine.drill < -1 || mine.drill>0)return 0;
        if(!mine.active() && (mine.started || mine.sequence || mine.mask() || mine.deployed))return 0;
    }
    const story_stage::Stage stage(next);
    const bool stageBattle=stage.kind && ((raid.active() && stage.mission==JOB_DOWNLOAD) ||
        (rescue.active() && stage.mission==JOB_SHIFT) || (pickup.active() && stage.mission==JOB_SHUTTLE));
    if(!pickup.active() && (jobs::narrative::relief::extra(next.jobs.stories.lead[STORY_SALT].result) ||
       jobs::narrative::relief::extra(next.jobs.stories.lead[STORY_WARDS].result)))return 0;
    if(next.jobs.stories.lead[STORY_DEBT].result==jobs::narrative::echo31::indexed && !pickup.active())return 0;
    if((rescue.active() && (pickup.active() || raid.active() || (!stageBattle && (rescued || master!=-1)))) ||
       (battle && convoy31::dispatch::filters(next) && !pickup.active()) ||
       (convoy31::dispatch::loaded(next.jobs.stories.lead[STORY_CONVOY].result) && !pickup.active()))return 0;
    if((district>=0 || pickup.active() || raid.active()) && district!=next.jobs.active.district())return 0;
    if(mine.active()){
        if(!battle || !exploredOffset || district>=0 || gallery || plannedMap || hasWatch || pickup.active() ||
           raid.active() || scrap.active() || rescue.active() || !mine31::ready(next,ship))return 0;
    }else if(district>=0 && !pickup.active() && !raid.active()){
        if(!battle || !street28::ready(next,ship))return 0;
    }else if(scrap.active()){
        if(!battle || !salvage::ready(next,ship))return 0;
    }else if(rescue.active()){
        if(!battle || !(stageBattle ? stage.ready(next,ship) : shift::ready(next,ship)))return 0;
    }else if(pickup.active()){
        if(!battle || !(stageBattle ? stage.ready(next,ship) : shuttle::ready(next,ship)))return 0;
    }else if(raid.active()){
        if(!battle || !(stageBattle ? stage.ready(next,ship) : download::ready(next,ship)) ||
           (raid.arrived>>story_stage::terms(next).count))return 0;
    }else if (battle ? next.pending()<0 : ship.seed!=seed) return 0;
    const auto contact=mine.active() ? mine31::meeting(next) : stageBattle ? stage.meeting(next) : district>=0 && !pickup.active() && !raid.active() ? street28::meeting(next) : scrap.active() ? salvage::meeting(next) : rescue.active() ? shift::meeting(next) : pickup.active() ? shuttle::meeting(next) : raid.active() ? download::meeting(next) : hasWatch ? approach::meeting(next) : next.contact();
    if (!restoreBase(base,&contact,commerce ? &next : nullptr,extraRoster,recruits,ship.seed,version,order,watch,hasWatch,formation,exploredOffset,plannedMap,raid,gallery,changes,pickup,rescue,scrap,district,mine,records.mine)) return 0;
    orbit::state = ship;
    travel = next;
    recent=previous;
    if(!records.duel)game.rival=impacts[1];
    if(records.duel)naval31::commit();
    else naval31::clear();
    if(generated && !hiringFormat(version) && squad.nextId>travel.bank.initial().count)
        travel.bank.legacyPeople=squad.nextId-travel.bank.initial().count;
    if(generated && !commerce){
        travel.jobs.init(travel,squad);
        for(int i=0;i<stores.cargo.count;++i){
            auto& serial=stores.cargo.items[i].source;
            if(debrief::Cargo::trophy(serial))
                serial=debrief::Cargo::make(travel.bank.next++,debrief::Cargo::kind(serial),true);
        }
    }
    guard.commit=true;
    worldActive = true;
    chartPreview = false;
    // Migrate an old incoming briefing once. An existing duel, naval
    // result, tactical deck or unresolved radio call remains untouched.
    if(!records.duel && underAttack())naval31::begin(meetingAt(travel));
    // A pre-upgrade save can still be waiting for a move after the last
    // loss. Validate the original turn first. Once stopped it follows the
    // ordinary completed-save path, without granting experience twice.
    if(game.scrap.active() && !schedule.ended() && game.scrap.clear(schedule,withdrawing)){
        game.scrap.swept=true;
        shuttle::Sortie::stop(schedule);
        const auto& last=game.history[game.sequence%historyLimit];
        board.focus=last.actor();
        game.selected=last.target;
        game.order={};
        settleGrowth(VICTORY);
        manifest();
    }
    return 1;
}

int restoreCampaign(int size,int scenario) {
    if (size<12 || size>capacity) return 0;
    int offset=4;
    const auto outer=get(offset);
    auto version=outer;
    int innerSize=size;
    ShipRecords records;
    if(!records.unpack(innerSize,version,scenario==GALAXY))return 0;
    if(version==urbanVersion){
        if(innerSize<voyageBattleBytes+estateBytes+urbanBytes || scenario!=GALAXY)return 0;
        innerSize-=urbanBytes;
        offset=innerSize-4;
        version=get(offset);
    }
    if(version==salvageVersion){
        if(innerSize<voyageCompanyBytes+salvage::bytes || scenario!=GALAXY)return 0;
        innerSize-=salvage::bytes;
        offset=innerSize-4;
        version=get(offset);
    }
    if(version==shiftVersion){
        if(innerSize<voyageCompanyBytes+shiftBytes || scenario!=GALAXY)return 0;
        innerSize-=shiftBytes;
        offset=innerSize-4;
        version=get(offset);
    }
    if(version==shuttleVersion){
        if(innerSize<voyageBattleBytes+estateBytes+shuttleBytes || scenario!=GALAXY)return 0;
        innerSize-=shuttleBytes;
        offset=innerSize-4;
        version=get(offset);
    }
    if(version==propVersion){
        if(innerSize<fieldBytes+estateBytes+propBytes)return 0;
        innerSize-=propBytes;
        offset=innerSize-4;
        version=get(offset);
    }
    if(version==damageVersion){
        if(innerSize<voyageCompanyBytes+damageBytes || scenario!=GALAXY)return 0;
        innerSize-=damageBytes;
        offset=innerSize-4;
        version=get(offset);
    }
    if(version==raidVersion){
        if(innerSize<voyageBattleBytes+estateBytes+raidBytes)return 0;
        innerSize-=raidBytes;
        offset=innerSize-4;
        version=get(offset);
    }
    if(districtMap(version) || version==galleryVersion) {
        if(innerSize<fieldBytes+estateBytes)return 0;
        innerSize-=estateBytes;
        offset=innerSize-4;
        version=get(offset);
    }
    if(version==formationVersion) {
        if(innerSize<companyBytes+formationBytes)return 0;
        innerSize-=formationBytes;
        offset=innerSize-4;
        version=get(offset);
    }
    // Both training and a voyage can use the district generator. Never
    // let the training slot replace a campaign, even under a valid checksum.
    if (version==approachVersion && innerSize==fieldBytes+approachBytes) return 0;
    const bool galaxy=version==galaxyVersion || storyLayout(version) || fleetFormat(version) || (version>=galaxyBattleVersion && version<=approachVersion);
    if (!(scenario==GALAXY && galaxy) && !(scenario==CAMPAIGN && version==worldVersion)) return 0;
    return restore(size) ? int(outer) : 0;
}
