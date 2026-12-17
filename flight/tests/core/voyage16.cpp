// 16A. No state injection, save loading or voyageAuto. The second player
// replays just the public commands, including refusals, in the shipped Wasm.
#include "api.h"
#include "fauna.h"
#include "morale.h"
#include "roster.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <initializer_list>
#include <vector>

namespace {
FILE *trace, *frames;
int steps, rejected;
int game(int key) { return int(readGame(GAME,0,key)); }
int person(int slot,int key=PERSON_ID) { return int(readGame(PERSON,slot,key)); }
int unit(int id,int key) { return int(readGame(UNIT,id,key)); }
int job(int key,int i=-1) { return int(readGame(JOB,i,key)); }
int workshop(int key,int i=-1) { return int(readGame(WORKSHOP,i,key)); }
int yard(int model,int key) { return int(readGame(YARD,model,key)); }
double work(int course) { return readGame(STUDIES,0,STUDY_WORK_0+course); }

// Separate from the taped campaigns. A veteran, a level-one crew member,
// a pirate and planetary wildlife must not all weigh the same in B5.
void moraleExamples() {
    field::Board board{};
    field::fixture(board);
    turns::Schedule queue{};
    roster::Company crew{};
    const auto low=[](int){return 1;};
    crew.reset(VOYAGE,low,false);
    crew.at(1).earn(15000);
    assert(crew.deploy(board,queue));
    assert(board.profiles[0].moraleValue==100 && board.profiles[1].moraleValue==400);
    assert(board.profiles[12].moraleValue==150);
    assert(morale::pressureBonus(150)==35 && morale::pressureBonus(400)==10 && morale::pressureBonus(500)==10);
    fauna::Packs packs{};
    packs.area.system=packs.area.planet=packs.contact=0;
    packs.local[0][0].mask=7;
    packs.homes[0].kind[0]=SPARKPAW;
    packs.homes[0].kind[1]=SHELLBACK;
    packs.homes[0].kind[2]=NEEDLEBLOOM;
    packs.deploy(board,queue);
    assert(board.profiles[12].moraleValue==55 && board.profiles[13].moraleValue==95 &&
           board.profiles[14].moraleValue==80);
    // One witness with resolve 60, no neighbours. Loss one tile away.
    for (int i=1;i<field::units;++i) {
        queue.people[i].vitals.hp=0;
        board.positions[i]=-1;
    }
    board.profiles[0].will=60;
    assert(board.rebuild());
    morale::Journal history{};
    morale::Resolution resolve{board,queue,history,1,low};
    resolve.lost(1,55,12);
    assert(history.rows[0].chance==67); // 60 + 20 - 0.035*400 + 1
    resolve.lost(12,55,0);
    assert(history.rows[0].chance==46); // floor(60 - 30 + 0.04*55 - 1 + 15)
}

// Store the public journal separately from the serialized state. In particular
// chances, losses, queue order and UI holds are computed on read. New entries
// are written oldest first, including multiple checks in one AI command.
void row(const char* label,int section,int id,std::initializer_list<int> keys) {
    std::fprintf(trace,"%s %d",label,id);
    for (int k : keys) std::fprintf(trace," %.17g",readGame(section,id,k));
    std::fputc('\n',trace);
}
constexpr int begin=-1;
void send(int cmd,int a=0,int b=0,int c=0,int expected=1) {
    const bool reset=cmd==begin;
    const int oldJobs=reset ? 0 : job(JOB_EVENTS);
    const int before=reset ? -1 : game(REVISION);
    const int attempts=reset ? 0 : game(ATTEMPTS);
    const int checks=reset ? 0 : game(CHECKS);
    std::vector<unsigned char> original;
    if (!expected) {
        const auto* p=savePtr();
        original.assign(p,p+saveSize());
        ++rejected;
    }
    const int result=reset ? startCampaign(a,b) : act(cmd,a,b,c);
    if (result!=expected) std::fprintf(stderr,"16A step %d command %d %d %d %d at %d\n",steps,cmd,a,b,c,game(WORLD_TICKS));
    assert(result==expected);
    const auto* p=savePtr();
    const auto bytes=size_t(saveSize());
    assert(expected || (original.size()==bytes && !std::memcmp(original.data(),p,bytes)));
    assert(std::fwrite(p,1,bytes,frames)==bytes);
    std::fprintf(trace,"> %d %d %d %d %d %zu\n",cmd,a,b,c,result,bytes);
    ++steps;
    row("state",GAME,0,{SCENARIO,WORLD_TICKS,WORLD_STOPPED,PORT_OPEN,ROSTER_COUNT,CREW_COUNT,
        CREDITS,PROVISIONS,REPAIR_KITS,AMMUNITION,MEDICINE,CARGO_COUNT,ROUND,ACTIVE,QUEUE_SIZE,
        PLANNED_COMMAND,PLANNED_ACTION,OUTCOME,REVISION,RECORDS,ATTEMPTS,CHECKS});
    for (int i=job(JOB_EVENTS)-oldJobs-1;i>=0;--i)
        row("job",JOB,i,{JOB_EVENT,JOB_EVENT_ID,JOB_EVENT_DAY,JOB_EVENT_CREDITS,JOB_EVENT_FAME,JOB_EVENT_RELATION});
    const bool battle=game(SCENARIO)==TACTICAL;
    // A pursuit updates the coordinates on the current course entry. Read
    // that entry again even when its sequence number did not change.
    const int first=cmd==INTERCEPT ? -1 : cmd==RETURN_CREW ? game(REVISION) : before;
    for (int i=game(RECORDS)-1;i>=0;--i) {
        const int n=int(readGame(LOG,i,SEQUENCE));
        if (n>first || (!battle && !i))
            row("log",LOG,i,{SEQUENCE,EVENT,ACTOR,TARGET,VALUE,EXTRA,VICTIM,ITEM_SLOT});
    }
    if (!battle) return;
    std::fputs("queue",trace);
    for (int i=0;i<game(QUEUE_SIZE);++i) std::fprintf(trace," %d",int(readGame(QUEUE,i,ACTOR)));
    std::fputc('\n',trace);
    // Both scripted fights fit the 64-entry combat journals. Do not silently
    // compare truncated histories if a future fixture changes that assumption.
    assert(game(ATTEMPTS)<64 && game(CHECKS)<64);
    for (int i=game(ATTEMPTS)-(attempts<0 ? 0 : attempts)-1;i>=0;--i) {
        row("action",ACTION,i,{SEQUENCE,ACTION_ROUND,EVENT,ACTOR,ACTION_TYPE,FROM_CELL,AIM_CELL,
            TARGET,VICTIM,VALUE,EXTRA,DISTANCE,SKILL,DEFENSE,SURROUND,EFFECTIVE_DEFENSE,ACTION_BONUS,
            HEIGHT_BONUS,DISTANCE_BONUS,DIVERSION_PENALTY,PASS_CHANCE,CHANCE,PROBABILITY,COVER_ROLL,
            HIT_ROLL,HIT,CHARGE_COST,WEAR_COST});
        if (readGame(ACTION,i,HIT))
            row("damage",DAMAGE,i,{ZONE_ROLL,REGULAR_ROLL,ARMOR_ROLL,ARMOR_DAMAGE,DIRECT_PERCENT,
                ARMOR_BEFORE,ARMOR_LOST,ARMOR_AFTER,DIRECT_DAMAGE,OVERFLOW_DAMAGE,ZONE_PERCENT,
                HP_BEFORE,HP_LOST,HP_AFTER,INFLICTED_INJURY});
    }
    for (int i=game(CHECKS)-(checks<0 ? 0 : checks)-1;i>=0;--i)
        row("morale",CHECK,i,{SEQUENCE,ACTION_ROUND,ACTOR,SOURCE,CAUSE,BEFORE,AFTER,RESOLVE,
            ALLIES,ENEMIES,CHANCE,CHECK_ROLL});
}
void reject(int cmd,int a=0,int b=0,int c=0) { send(cmd,a,b,c,0); }
void fly(int ticks=3600) {
    if (readGame(SHIP,0,PAUSED)) send(PAUSE_FLIGHT);
    send(ADVANCE,ticks);
}
void hire(int id) {
    const int profile=int(readGame(APPLICANT,id,PROFILE_ID));
    const int cost=int(readGame(APPLICANT,id,BUY_PRICE));
    const int cash=game(CREDITS),slot=game(ROSTER_COUNT);
    send(HIRE,id,profile);
    assert(game(CREDITS)==cash-cost && person(slot,PROFILE_ID)==profile);
    reject(HIRE,id,profile);
}

void fight(bool reserve) {
    const int tick=game(WORLD_TICKS), progress=workshop(CRAFT_PROGRESS,0);
    const double lesson=work(STUDY_ASSEMBLY);
    assert(progress==(reserve ? 66 : 88) && lesson==(reserve ? 204.6 : 96.8));
    send(INTERCEPT);
    assert(game(SITE)==DECK && game(TILES)==609 && game(CREW_COUNT)==12);
    reject(ADVANCE,1);
    reject(RETURN_CREW);
    int turns=0,ai=0,attacks=0,manual=0;
    bool moved=false;
    while (game(OUTCOME)==ONGOING) {
        assert(++turns<=250 && game(WORLD_TICKS)==tick);
        assert(workshop(CRAFT_PROGRESS,0)==progress && work(STUDY_ASSEMBLY)==lesson);
        const int id=game(ACTIVE);
        assert(readGame(QUEUE,0,ACTOR)==id);
        if (game(AUTOMATIC)) {
            ++ai;
            send(AUTO_STEP,id);
            continue;
        }
        assert(id>=0 && id<12 && unit(id,CONTROLLABLE));
        manual|=1<<id;
        if (!moved) {
            moved=true;
            const int to=reserve ? 268 : 300;
            assert(id==(reserve ? 1 : 2) && unit(id,AP)==9 && game(CAN_WAIT));
            send(PLAN_ORDER,id,MOVE);
            assert(game(PLANNED_COMMAND)==MOVE && previewPath(id,to));
            const int cost=routeInfo(0,PATH_AP), fatigue=routeInfo(0,PATH_FATIGUE);
            send(MOVE,id,to);
            assert(unit(id,CELL)==to && unit(id,AP)==9-cost && unit(id,FATIGUE)==fatigue);
            send(WAIT,id);
            assert(unit(id,HAS_WAITED) && readGame(QUEUE,game(QUEUE_SIZE)-1,ACTOR)==id);
            reject(WAIT,id);
            continue;
        }
        // Only use visible cells and legal previews. The Wasm replay doesn't
        // run these decisions, so a change in AI or visibility can't resync it.
        bool attacked=false;
        for (int target=12;target<game(UNITS);++target) {
            const int cell=unit(target,CELL);
            if (cell<0 || !previewAttack(id,cell)) continue;
            const int skill=int(actionInfo(ACTION_TYPE));
            if (!attacks) {
                send(PLAN_ORDER,id,ATTACK_SKILL,skill);
                assert(game(PLANNED_ACTION)==skill);
                reject(ATTACK_SKILL,id,unit(id,CELL),skill);
            }
            assert(previewSkill(id,cell,skill));
            const double probability=actionInfo(PROBABILITY);
            send(ATTACK_SKILL,id,cell,skill);
            assert(game(PLANNED_COMMAND)==-1);
            const int primary=readGame(ACTION,0,EVENT)==SCATTERED ? 1 : 0;
            assert(readGame(ACTION,primary,ACTOR)==id && readGame(ACTION,primary,PROBABILITY)==probability);
            ++attacks;
            attacked=true;
            break;
        }
        if (!attacked) send(END_TURN,id);
    }
    assert(game(OUTCOME)==VICTORY && manual==4095 && game(WORLD_TICKS)==tick);
    assert(game(ROUND)==(reserve ? 5 : 6) && game(TROPHIES)==(reserve ? 5 : 2));
    assert(game(CHECKS)==(reserve ? 26 : 29) && ai==(reserve ? 14 : 13));
    assert(game(CARGO_COUNT)==1 && job(JOB_DUE)==279);
    const int trophies=game(TROPHIES), recovered=game(RETURNED);
    std::printf("16A C++: %d aboard, %d rounds, %d player attacks, %d AI commands, %d rolls, %d morale checks, %d trophies\n",
        game(ROSTER_COUNT),game(ROUND),attacks,ai,game(ATTEMPTS),game(CHECKS),trophies);
    send(RETURN_CREW);
    reject(RETURN_CREW);
    assert(game(CARGO_COUNT)==1+trophies+recovered && game(ROSTER_COUNT)==(reserve ? 20 : 11));
    assert(game(WORLD_TICKS)==tick && workshop(CRAFT_PROGRESS,0)==progress && work(STUDY_ASSEMBLY)==lesson);
    if (reserve) {
        assert(person(11)==19 && person(11,XP)==17 && person(19)==11);
        for (int i=12;i<20;++i) assert(!person(i,XP) && !person(i,BATTLES));
    } else assert(person(10)==11 && person(2,XP)==34);
}

void voyage(bool reserve) {
    send(begin,42,reserve ? START_SETTLERS : START_FOUNDERS);
    send(SELECT,0); fly(250); send(PORT,1);
    const int profile=int(readGame(APPLICANT,0,PROFILE_ID));
    if (!reserve) {
        assert(readGame(APPLICANT,0,TRAIT_MASK)==-1);
        send(TRYOUT,0,profile);
        reject(TRYOUT,0,profile);
        assert(game(CREDITS)==2363 && readGame(APPLICANT,0,TRAIT_MASK)>=0);
    }
    hire(0);
    if (!reserve) hire(1);
    const int wages=game(DAILY_PAY), food=game(PROVISIONS);
    send(PORT); send(CAMP); fly(); fly(2700); send(PORT,1);
    assert(game(WORLD_TICKS)==6550 && game(PAYROLL)==wages && wages==(reserve ? 104 : 62));
    assert(game(PROVISIONS)==food-2*game(ROSTER_COUNT));
    reject(HIRE,0,profile);
    for (int i=0;i<5;++i) hire(i);
    const int contract=job(JOB_ID,JOB_HUNT);
    assert(contract==190 && job(JOB_TOTAL,JOB_HUNT)==371);
    send(JOB_ORDER,JOB_ACCEPT,contract);
    reject(JOB_ORDER,JOB_ACCEPT,contract);
    reject(JOB_ORDER,JOB_CLAIM,contract);
    hire(5); hire(6);
    if (reserve) send(REORDER,11,19);
    assert(game(CREDITS)==(reserve ? 53 : 1343) && game(REWARDS)==92);
    assert(job(JOB_SIGNED_STRENGTH)==(reserve ? 120 : 100) && job(JOB_STRENGTH)==120);
    assert(game(FOOD_RATE)==(reserve ? 40 : 24));
    send(PORT); send(STUDY,0,STUDY_METHOD);
    send(CRAFT,CRAFT_CELL,-1); send(CRAFT,CRAFT_MEDICINE,-1);
    if (reserve) send(CRAFT,CRAFT_MEDICINE,-1);
    auto goal=[](int key){return int(std::round(1000*readGame(JOB,-1,key)));};
    send(COURSE,goal(JOB_X),goal(JOB_Z)); fly(90);
    send(PAUSE_FLIGHT,1); reject(ADVANCE,1);
    assert(workshop(CRAFT_PROGRESS,0)==90 && work(STUDY_METHOD)==90);
    fly(90);
    assert(workshop(CRAFT_COMPLETED,CRAFT_CELL)==1 && game(CARGO_COUNT)==1);
    assert(work(STUDY_METHOD)==180 && !person(0,PERK_POINTS) && !person(0,XP));
    send(STUDY,0,STUDY_ASSEMBLY); fly();
    const int patrol=reserve ? 1 : 0;
    assert(readGame(FLEET,patrol,UID)==job(JOB_TARGET) && readGame(FLEET,patrol,FLEET_VISIBLE));
    send(PURSUE,patrol); fly();
    assert(readGame(FLEET,-1,FLEET_PENDING)==patrol && game(WORLD_TICKS)==(reserve ? 6916 : 6818));
    fight(reserve);
    const int patient=reserve ? 2 : 6;
    assert(person(patient,INJURY_COUNT)==1 && person(patient,HP)==(reserve ? 30 : 22));
    send(BERTH,person(patient),0);
    send(SELECT,0); fly(500); send(PORT,1);
    assert(game(DOCKED)==0 && readGame(WARD,0,WARD_PATIENT)==person(patient));
    assert(person(patient,HP)==(reserve ? 32 : 24) && person(patient,INJURY_COUNT)==1);
    assert(workshop(CRAFT_COUNT)==0 && workshop(CRAFT_COMPLETED,CRAFT_MEDICINE)==(reserve ? 2 : 1));
    assert(readGame(STUDIES,0,STUDY_KNOWN)==3 && game(MEDICINE)==(reserve ? 12 : 21));
    send(JOB_ORDER,JOB_CLAIM,contract); reject(JOB_ORDER,JOB_CLAIM,contract);
    assert(game(REWARDS)==371 && job(JOB_RELATIONS)==60 && job(JOB_RENOWN)==30);
    assert(game(CREDITS)==(reserve ? 332 : 1622));
    if (reserve) {
        assert(yard(SWIFT,YARD_BLOCK)==YARD_SPACE && yard(VESPER,YARD_BALANCE)==-168);
        reject(BUY_HULL,SWIFT); reject(BUY_HULL,VESPER);
        // Fund the shortfall by completing a local delivery on the globe.
        send(PORT); send(DESCEND); send(SELECT,1); fly(); send(PORT,1);
        const int delivery=job(JOB_ID,JOB_DELIVERY);
        send(JOB_ORDER,JOB_ACCEPT,delivery);
        assert(job(JOB_TOTAL)==328 && job(JOB_TARGET)==readGame(TOWN,4,UID));
        send(PORT); send(SELECT,4); fly(); send(PORT,1);
        send(JOB_ORDER,JOB_CLAIM,delivery); reject(JOB_ORDER,JOB_CLAIM,delivery);
        assert(game(WORLD_TICKS)==7995 && game(CREDITS)==660);
    }
    const int model=reserve ? VESPER : SWIFT;
    send(DIALOGUE,1);
    send(STUDY,0,STUDY_PRECISION); send(CRAFT,CRAFT_MEDICINE,-1);
    const int serial=yard(model,YARD_SERIAL), order=workshop(CRAFT_ID,0);
    assert(yard(model,YARD_BLOCK)==YARD_READY);
    send(BUY_HULL,model,serial);
    reject(BUY_HULL,model,serial);
    assert(workshop(CRAFT_ID,0)==order && readGame(STUDIES,0,STUDY_ACTIVE)==STUDY_PRECISION);
    assert(readGame(WARD,0,WARD_PATIENT)==person(patient));
    assert(game(CREDITS)==(reserve ? 160 : 1822) && game(ROSTER_LIMIT)==(reserve ? 20 : 12));
    send(DIALOGUE);
}
} // namespace

int main() {
    moraleExamples();
    frames=std::fopen("build/voyage16.snapshots","wb");
    trace=std::fopen("build/voyage16.trace","w");
    assert(frames && trace);
    voyage(false);
    voyage(true);
    assert(!std::fclose(frames) && !std::fclose(trace));
    std::printf("16A C++: %d snapshots including %d rejected commands\n",steps,rejected);
}
