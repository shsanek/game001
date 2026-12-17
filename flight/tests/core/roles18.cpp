#include "economy.h"
#include "pirates.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

// The unit cases pin geometry and effect boundaries. The campaign below
// never changes internal state and is replayed by roles18.mjs in Wasm.
namespace {
constexpr int enemy=field::crew;
int low(int){return 1;}
int high(int n){return n;}
struct Scene {
    field::Board b{};
    turns::Schedule s{};
    combat::Journal log{};
    Scene(int source,int target,int distance=2,int ally=EMPTY_GEAR){
        for(int& pos:b.positions)pos=-1;
        b.positions[0]=58;b.positions[enemy]=58+distance;
        if(ally!=EMPTY_GEAR)b.positions[1]=59;
        assert(b.rebuild());
        s.reset([&](int id,turns::Participant& p){
            if(b.positions[id]<0){p.vitals={};return;}
            int kind=id==0 ? source : id==1 ? ally : target;
            auto& kit=p.gear;
            kit.items[MODULE]={id,kind,gear::spec(kind).maximum};
            kit.items[BACKUP]=gear::empty;
            if(gear::role(kind)!=ROLE_RANGED)kit.items[BATTERY]=kit.items[SPARE]=gear::empty;
            kit.roundLoad=kit.load();
            p.initial.load=kit.load();
            if(id==0)p.initial.initiative=130;
            p.control(b,id);
        });
    }
    hit::Preview aim(int type=-1,int id=0,int other=enemy) const {
        return hit::preview(b,id,b.positions[other],9,60,&s.people[id].gear,&s,type);
    }
    void apply(hit::Preview p,bool success=true){
        assert(p.reason==READY);
        combat::Resolution r{b,s,log,1,success ? low : high};
        r.apply(p.attempt,ATTACKED,&p.cover);
    }
};
void reach(){
    static_assert(gear::role(MOD_PIKE)==ROLE_REACH && gear::role(MOD_GUARD)==ROLE_GUARD);
    static_assert(!itemskills::ranged(PIKE_REACH) && itemskills::mastery(PIKE_REACH)==PERK_LINK);
    static_assert(!itemskills::useWear(PIKE_REACH) && damage::zoneChance(PIKE_REACH)==30);
    Scene t(MOD_PIKE,MOD_WHIP);
    auto& b=t.b;
    auto& s=t.s;
    assert(t.aim().reason==READY && t.aim().attempt.type==PIKE_REACH);
    assert(t.aim().read(b,PROBABILITY)==80 && !t.aim().read(b,ADJACENT));
    assert(!movement::controllers(b,enemy,60,movement::dockControl));
    assert(t.aim(PULSE).reason==BAD_SKILL);
    b.tiles[59].cover=HIGH_COVER;
    assert(t.aim().reason==OBSCURED && !t.aim().read(b,PROBABILITY));
    b.tiles[59].cover=LOW_COVER;
    assert(t.aim().reason==OBSCURED);
    b.tiles[59].cover=OPEN;
    b.tiles[59].level=2;
    assert(t.aim().reason==OBSCURED);
    b.tiles[59].level=1;
    b.tiles[60].level=2;
    assert(t.aim().reason==NO_CONTACT);
    b.tiles[59].level=b.tiles[60].level=0;
    b.positions[enemy+1]=59;
    assert(b.rebuild() && t.aim().reason==OBSCURED);
    b.positions[enemy+1]=-1;
    b.positions[enemy]=61;
    assert(b.rebuild() && t.aim().reason==TOO_FAR);
    // Exact edge: two shared cells. One usable route suffices.
    b.positions[enemy]=b.adjacent(59,1);
    const int via=b.adjacent(58,1);
    b.tiles[59].cover=HIGH_COVER;
    assert(b.rebuild() && t.aim().reason==READY && t.aim().attempt.via==via);
    b.tiles[via].cover=HIGH_COVER;
    assert(t.aim().reason==OBSCURED);
    b.tiles[59].cover=b.tiles[via].cover=OPEN;
    b.positions[enemy]=60;
    assert(b.rebuild());
    s.people[enemy].deflecting=true;
    t.apply(t.aim(),false);
    assert(t.log.count==1 && t.log.rows[0].wear==0 && t.log.rows[0].fatigue==2);
    t.apply(t.aim());
    assert(!t.log.rows[0].charges() && t.log.rows[0].wear==3 && !s.people[0].spent());
    assert(t.log.valid(1,b,s));
    t.log.rows[0].attempt.via=57;
    assert(!t.log.valid(1,b,s));
    Scene near(MOD_PIKE,MOD_WHIP,1);
    assert(near.aim().read(near.b,CONTACT_PENALTY)==-15 && near.aim().read(near.b,PROBABILITY)==65);
    assert(movement::controllers(near.b,enemy,59,movement::dockControl)==1);
    near.s.people[enemy].deflecting=true;
    near.apply(near.aim(),false);
    assert(near.log.count==2 && near.log.rows[0].attempt.type==WHIP_RETURN);
    Scene line(MOD_PIKE,MOD_TICK,2,MOD_GUARD);
    const auto shot=line.aim();
    assert(shot.reason==READY && shot.read(line.b,REACH_CELL)==59 && !shot.cover.count);
    assert(shot.read(line.b,ADJACENT)==1 && !shot.read(line.b,SURROUND));
    const auto ai=pirates::choose(line.b,line.s,true,true);
    assert(line.s.active()==0 && ai.cmd==ATTACK && ai.destination==60);
}
void shielding(){
    Scene t(MOD_GUARD,MOD_TICK,1);
    auto& b=t.b;
    auto& s=t.s;
    auto& guard=s.people[0];
    assert(t.aim(GUARD_WALL).reason==BAD_TARGET);
    assert(t.aim(GUARD_WALL,0,0).read(b,PROBABILITY)==100);
    auto enemyAttack=[&](){return t.aim(TICK_TOUCH,enemy,0).read(b,PROBABILITY);};
    assert(enemyAttack()==75);
    auto choice=pirates::choose(b,s,true,true);
    assert(s.active()==0 && choice.cmd==ATTACK && choice.skill==GUARD_WALL && choice.destination==58);
    t.apply(t.aim(GUARD_WALL,0,0));
    assert(guard.guarding && enemyAttack()==60 && !t.log.rows[0].hitRoll && !t.log.rows[0].charges());
    assert(t.aim(GUARD_WALL,0,0).reason==ACTIVE_STANCE);
    assert(t.log.valid(1,b,s));
    assert(s.advance(0,true) && s.advance(enemy,false) && guard.guarding);
    assert(s.advance(0,false));
    if(s.active()==enemy)assert(s.advance(enemy,false));
    assert(s.active()==0 && !guard.guarding);
    t.apply(t.aim(GUARD_WALL,0,0));
    t.apply(t.aim(TICK_PUSH,enemy,0));
    assert(!guard.guarding && b.positions[0]==57);
    Scene x(MOD_GUARD,MOD_CORE,1);
    x.apply(x.aim(GUARD_WALL,0,0));
    x.apply(x.aim(CORE_LOCK,enemy,0));
    assert(!x.s.people[0].guarding && x.s.people[0].stunned);
    assert(hit::protection(x.b,x.s,0).source==-1);
    Scene wall(MOD_TICK,MOD_TICK,2,MOD_GUARD);
    auto& front=wall.s.people[1];
    auto bonus=[&](){return hit::protection(wall.b,wall.s,0).bonus(0);};
    assert(bonus()==5);
    front.guarding=true;
    assert(bonus()==15);
    front.stunned=true;
    assert(!bonus());
    front.stunned=false;
    wall.b.spirit[1]=FLEEING;
    assert(!bonus());
    wall.b.spirit[1]=STEADY;
    wall.b.tiles[59].level=2;
    assert(!bonus());
    wall.b.tiles[59].level=0;
    assert(wall.b.step(1,wall.b.adjacent(59,1)) && !bonus());
    assert(wall.b.step(1,59) && bonus()==15);
    front.gear.items[MODULE].condition=1;
    wall.apply(wall.aim(GUARD_TOUCH,1,enemy));
    assert(!front.guarding && !front.gear.actions() && front.gear.role()==ROLE_NONE && !bonus());
    assert(!movement::controllers(wall.b,enemy,60,movement::dockControl));
}
void projectors(){
    Scene t(MOD_GLINT,MOD_TICK,1);
    auto& b=t.b;
    auto& s=t.s;
    assert(t.aim(GLINT_PULSE).reason==POINT_BLANK);
    b.positions[enemy]=61;
    b.positions[enemy+1]=59;
    assert(b.rebuild() && t.aim().reason==ENGAGED);
    b.positions[enemy+1]=-1;
    b.tiles[59].cover=HIGH_COVER;
    assert(b.rebuild() && t.aim().reason==OBSCURED);
    b.tiles[59].cover=OPEN;
    auto& kit=s.people[0].gear;
    kit.items[BATTERY].condition=0;
    assert(kit.role()==ROLE_RANGED && !kit.actions() && t.aim().reason==EMPTY_CELL);
    kit.items[BATTERY].condition=10;
    t.apply(t.aim(GLINT_PULSE));
    assert(kit.charges()==9 && t.log.rows[0].wear==2);
    // A redirection must retain two *different* guard sources on reload.
    Scene x(MOD_GLINT,MOD_GUARD,4,MOD_GUARD);
    x.s.people[enemy].guarding=true;
    assert(x.aim().read(x.b,PROTECTION)==30);
    x.apply(x.aim(),false);
    auto& row=x.log.rows[0];
    assert(row.attempt.victim==1 && row.attempt.aimedAt==enemy);
    assert(row.read(x.b,PROTECTION)==15 && row.read(x.b,AIM_CHANCE)==38);
    x.s.people[enemy].guarding=false;
    assert(x.log.valid(1,x.b,x.s));
    std::vector<unsigned> words;
    row.fields([&](unsigned value){words.push_back(value);});
    row.attempt.guard=row.attempt.intendedGuard={};
    unsigned at=0;
    row.fields([&](auto& value){value=words.at(at++);});
    assert(row.read(x.b,PROTECTION)==15 && row.read(x.b,AIM_CHANCE)==38 && x.log.valid(1,x.b,x.s));
    row.attempt.guard.source=enemy;
    assert(!x.log.valid(1,x.b,x.s));
}
}
namespace {
using Bytes=std::vector<unsigned char>;
FILE* trace;
int steps=0;
int game(int key){return int(readGame(GAME,0,key));}
int unit(int id,int key){return int(readGame(UNIT,id,key));}
int row(int key){return int(readGame(ACTION,0,key));}
int person(int id,int key){return int(readGame(PERSON,id,key));}
int shop(int id,int key){return int(readGame(MARKET,SUPPLY_COUNT+id,key));}
Bytes save(){const auto* p=savePtr();return {p,p+saveSize()};}
void step(int command,int x=0,int y=0,int z=0,int expected=1){
    const auto before=save();
    const int ok=command==-2 ? startCampaign(x,y) : command==-1 ? voyageAuto() : act(command,x,y,z);
    if(ok!=expected)std::fprintf(stderr,"roles18 step %d command %d %d %d %d\n",steps,command,x,y,z);
    assert(ok==expected);
    const auto after=save();
    if(!ok)assert(after==before);
    const bool port=game(PORT_OPEN);
    unsigned checksum;
    std::memcpy(&checksum,&after[after.size()-4],4);
    std::fprintf(trace,"%d %d %d %d %d %u\n",command,x,y,z,ok,checksum);
    start(17,DRILL);
    std::memcpy(savePtr(),after.data(),after.size());
    assert(restoreCampaign(int(after.size()),GALAXY)==after[4] && save()==after);
    if(port)assert(act(PORT,1,0,0));
    ++steps;
}
void fly(){
    if(readGame(SHIP,0,PAUSED))step(PAUSE_FLIGHT);
    step(ADVANCE,3600);
}
void first(){
    step(SELECT);
    for(int n=0;n<10 && readGame(SHIP,0,UNDERWAY);++n)fly();
    assert(game(DOCKED)==0);
}
void formation(){
    auto reopen=[](){
        const auto data=save();
        start(0,DRILL);
        std::memcpy(savePtr(),data.data(),data.size());
        assert(restore(int(data.size())) && save()==data && game(ROSTER_ORIGIN)==TRAINING);
    };
    assert(startFormation(42,SURFACE,0) && game(ACTIVE)==0);
    reopen();
    int roles=0;
    for(int id=0;id<game(ROSTER_COUNT);++id){
        const int role=person(id,COMBAT_ROLE);
        assert(role>ROLE_NONE && role<ROLE_HYBRID);
        roles|=1<<role;
    }
    assert(roles==30);
    const int cell=unit(0,CELL);
    assert(act(ATTACK_SKILL,0,cell,GUARD_WALL) && unit(1,PROTECTION)==15);
    reopen();
    assert(act(EQUIP,0,BACKUP,0) && !unit(0,GUARDING) && !unit(1,PROTECTION));
    reopen();
    assert(restartBattle(42,SURFACE,0) && unit(0,COMBAT_ROLE)==ROLE_GUARD);
    assert(act(REORDER,1,13,0) && act(PREPARE,0,BACKUP,0));
    reopen();
    assert(restartEncounter(43,REEF,0) && unit(0,COMBAT_ROLE)==ROLE_CLOSE);
    reopen();
    assert(restartBattle(44,DECK,0) && exercise());
    reopen();
    assert(person(0,BATTLES)==1 && person(0,COMBAT_ROLE)==ROLE_CLOSE);
    assert(startBattle(42,SURFACE,0) && unit(0,COMBAT_ROLE)==ROLE_HYBRID);
    reopen();
}
void shopping(){
    using Cargo=debrief::Cargo;
    const auto receipt=Cargo::shipment(Cargo::expandedLimit-1,2,1,350);
    assert(Cargo::crate(receipt.source) && Cargo::kind(receipt.source)==EMPTY_GEAR);
    for(int k:{MOD_PIKE,MOD_GUARD}){
        const int boundary=Cargo::issueLimit(k);
        for(int i:{0,1,boundary-1})for(bool trophy:{false,true}){
            const auto code=Cargo::make(i,k,trophy);
            assert(!Cargo::crate(code) && Cargo::kind(code)==k && Cargo::number(code)==i && Cargo::loot(code)==trophy);
        }
        assert(Cargo::make(boundary,k,false)==-1);
    }
    bool hires[ROLE_HYBRID+1]{};
    for(int seed=1;seed<=32;++seed)for(int origin=0;origin<START_COUNT;++origin){
        assert(startCampaign(seed,origin));
        for(int i=0;i<game(ROSTER_COUNT);++i){
            const auto role=person(i,COMBAT_ROLE);
            assert(role==personItem(i,MODULE,COMBAT_ROLE) && role>ROLE_NONE && role<ROLE_HYBRID);
            if(origin==START_SETTLERS)
                assert(i%2 ? role==ROLE_REACH || role==ROLE_RANGED : role==ROLE_GUARD || role==ROLE_CLOSE);
        }
        assert(act(SELECT,0,0,0) && act(ADVANCE,3600,0,0));
        if(readGame(SHIP,0,UNDERWAY))assert(act(ADVANCE,3600,0,0));
        assert(act(PORT,1,0,0) && shop(MOD_PIKE,STOCK)==1 && shop(MOD_GUARD,STOCK)==1);
        assert(shop(MOD_PIKE,BUY_PRICE)+shop(MOD_GUARD,BUY_PRICE)<game(CREDITS));
        for(int i=0;i<game(APPLICANTS);++i){
            const int role=int(readGame(APPLICANT,i,COMBAT_ROLE));
            assert(role==applicantItem(i,MODULE,COMBAT_ROLE) && role>ROLE_NONE && role<ROLE_HYBRID);
            hires[role]=true;
        }
    }
    assert(hires[ROLE_GUARD] && hires[ROLE_REACH] && hires[ROLE_RANGED] && hires[ROLE_CLOSE]);
    step(-2,3,START_COURIERS);
    first();step(PORT,1);
    for(int kind:{MOD_PIKE,MOD_GUARD}){
        const int offer=SUPPLY_COUNT+kind;
        const int role=gear::role(kind);
        assert(shop(kind,COMBAT_ROLE)==role && fitInfo(MARKET,offer,0,MODULE,COMBAT_ROLE)==role);
        const int index=game(CARGO_COUNT);
        step(BUY_CARGO,offer);
        step(BUY_CARGO,offer,0,0,0);
        const int serial=int(readGame(CARGO,index,SERIAL));
        assert(!shop(kind,STOCK) && readGame(CARGO,index,COMBAT_ROLE)==role);
        assert(fitInfo(CARGO,index,0,MODULE,COMBAT_ROLE)==role);
        step(FIT_CARGO,0,MODULE,serial);
        assert(person(0,COMBAT_ROLE)==role && personItem(0,MODULE,COMBAT_ROLE)==role);
        assert(!person(0,CHARGES) && person(0,AVAILABLE_ACTIONS)==itemskills::mask(kind));
    }
}
void groundRun(){
    step(-2,3,START_SETTLERS);
    first();step(DESCEND);step(PURSUE);
    for(int i=0;i<20 && readGame(FLEET,-1,FLEET_PENDING)<0;++i)fly();
    assert(readGame(FLEET,-1,FLEET_PENDING)==0);
    step(INTERCEPT);
    bool shield=false,reach=false,projector=false;
    for(int n=0;n<80 && !game(OUTCOME);++n){
        const int id=game(ACTIVE),at=unit(id,CELL),target=unit(enemy,CELL);
        if(game(AUTOMATIC)){step(AUTO_STEP,id);continue;}
        if(unit(id,COMBAT_ROLE)==ROLE_RANGED && previewAttack(id,target))
            projector=actionInfo(CHARGE_COST)==1 && actionInfo(DISTANCE)>=2;
        if(!id && game(ROUND)==2){
            assert(unit(0,PROTECTION)==15 && unit(1,PROTECTION)==5);
            assert(previewSkill(id,at,GUARD_WALL) && actionInfo(SELF_TARGET)==1);
            step(PLAN_ORDER,id,ATTACK_SKILL,GUARD_WALL);
            prepareZone(id,ATTACK_SKILL,GUARD_WALL);
            assert(readGame(TILE,at,ACTION_ZONE)==1 && !readGame(TILE,unit(1,CELL),ACTION_ZONE));
            step(ATTACK_SKILL,id,at,GUARD_WALL);
            assert(unit(id,GUARDING) && unit(0,PROTECTION)==30 && unit(1,PROTECTION)==15);
            assert(unit(1,GUARD_SOURCE)==id && row(ACTION_TYPE)==GUARD_WALL && !row(HIT_ROLL));
            assert(!previewSkill(id,at,GUARD_WALL) && actionInfo(REASON)==ACTIVE_STANCE);
            step(ATTACK_SKILL,id,at,GUARD_WALL,0);
            shield=true;
        }
        if(id==1 && game(ROUND)==3){
            assert(shield && unit(id,PROTECTION)==15 && previewSkill(id,target,PIKE_REACH));
            assert(actionInfo(DISTANCE)==2 && actionInfo(REACH_CELL)==unit(0,CELL));
            assert(!actionInfo(OBSTRUCTIONS) && !actionInfo(CHARGE_COST) && !actionInfo(CONTACT_PENALTY));
            const int chance=int(actionInfo(PROBABILITY));
            assert(chance==53);
            step(PLAN_ORDER,id,ATTACK_SKILL,PIKE_REACH);
            prepareZone(id,ATTACK_SKILL,PIKE_REACH);
            assert(readGame(TILE,target,ACTION_ZONE)==1);
            step(ATTACK_SKILL,id,target,PIKE_REACH);
            assert(row(REACH_CELL)==unit(0,CELL) && row(PROBABILITY)==chance && !row(CHARGE_COST));
            assert(row(HIT_ROLL)==1 && row(HIT) && !unit(id,CHARGES_USED));
            reach=true;
        }
        if(!game(OUTCOME))step(END_TURN,id);
    }
    assert(shield && reach && projector && game(OUTCOME)==VICTORY);
    step(RETURN_CREW);
}
void salvage(){
    step(-2,1,START_SETTLERS);
    const auto fleet=[](int key){return readGame(FLEET,7,key);};
    step(COURSE,std::lround(1000*fleet(FLEET_BEACON_X)),std::lround(1000*fleet(FLEET_BEACON_Z)));
    for(int n=0;n<40 && readGame(FLEET,-1,FLEET_PENDING)<0;++n){
        if(fleet(FLEET_VISIBLE)==1 && readGame(FLEET,-1,FLEET_TRACK)!=7)step(PURSUE,7);
        fly();
    }
    assert(readGame(FLEET,-1,FLEET_PENDING)==7);
    step(INTERCEPT);step(-1);
    assert(game(OUTCOME)==VICTORY);
    step(RETURN_CREW);
    bool recovered[ROLE_HYBRID+1]{};
    for(int i=0;i<game(CARGO_COUNT);++i){
        const int kind=int(readGame(CARGO,i,KIND));
        if(kind!=MOD_PIKE && kind!=MOD_GUARD)continue;
        assert(readGame(CARGO,i,DISPOSITION)==TROPHY);
        const int role=gear::role(kind);
        recovered[role]=true;
        step(FIT_CARGO,1,MODULE,int(readGame(CARGO,i,SERIAL)));
        assert(person(1,COMBAT_ROLE)==role);
    }
    assert(recovered[ROLE_REACH] && recovered[ROLE_GUARD]);
}
}
int main(){
    reach();shielding();projectors();formation();
    trace=std::fopen("build/roles18.trace","w");assert(trace);
    shopping();groundRun();salvage();
    std::fclose(trace);
    std::printf("Roles 18 C++: geometry, control, guards, charges, 96 openings, loot, %d round trips\n",steps);
}
