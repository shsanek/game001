#include "roster.h"
#include "combat.h"
#include "morale.h"
#include "pirates.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using perks::Tree;
using perks::bit;
constexpr int gift = (1<<HEALTH)|(1<<SPEED)|(1<<CLOSE_DEFENSE);
void budget() {
    static_assert(PERK_RALLY==30 && PERK_TAUNT==31 && PERK_COUNT==36);
    Tree extended{};
    for (int id:{PERK_REBIRTH,PERK_FAULT,PERK_TAUNT,PERK_LIFT,PERK_PRESSURE,PERK_SURGE})
        assert(extended.learn(9,id,id==PERK_SURGE?gift:0));
    assert(extended.spent()==6 && extended.valid(9) && extended.points(9)==2);
    unsigned words[Tree::words]{};
    int cursor=0;
    extended.fields([&](unsigned x){words[cursor++]=x;});
    assert(words[0]==(bit(PERK_TAUNT)|bit(PERK_SURGE)) && words[1]==(gift|0xf00));
    Tree restored{};
    cursor=0;
    restored.fields([&](unsigned& x){x=words[cursor++];});
    assert(restored.valid(9) && restored.known==extended.known && restored.gift==gift);
    assert(!restored.has(-1) && !restored.has(64) && !restored.has(0));
    words[1]|=1u<<31;
    cursor=0;
    restored.fields([&](unsigned& x){x=words[cursor++];});
    assert(!restored.valid(9));
    Tree t{};
    assert(!t.learn(1,PERK_ARCHIVE));
    assert(!t.learn(11,PERK_SIGHT));
    assert(!t.learn(33,PERK_DREAD));
    assert(!t.learn(11,-1) && !t.learn(11,PERK_COUNT));
    assert(!t.learn(11,PERK_FRAME,gift));
    assert(t.points(11)==10 && t.points(33)==10);
    for (int n=0;n<7;n++) {
        for(int id=0;id<PERK_COUNT;id++)
            assert(t.ready(11,id)==(!t.has(id) && perks::row(id)<=n+1));
        assert(t.learn(n+2,n));
        assert(!t.learn(n+2,n));
        assert(t.valid(n+2));
    }
    assert(t.points(10)==2 && t.xpPercent(10)==120);
    assert(t.points(11)==4 && t.xpPercent(11)==100);
    assert(t.points(12)==4 && t.xpPercent(33)==100);
    assert(!t.learn(11,PERK_SURGE,3) && !t.learn(11,PERK_SURGE,15));
    assert(!t.learn(11,PERK_SURGE,259) && t.learn(11,PERK_SURGE,gift));
    assert(t.learn(11,PERK_WILL));
    assert(t.learn(11,PERK_RING));
    assert(t.learn(11,PERK_DREAD));
    assert(t.valid(33) && !t.valid(10) && !t.learn(33,PERK_FLARE));
    assert(t.spent()==11 && t.points(33)==0);
    // Impossible closed-row saves, malformed gifts, phantom refunds.
    assert(!Tree{bit(PERK_RING)}.valid(11));
    assert(!(Tree{bit(PERK_FRAME),gift}.valid(11)));
    assert(!(Tree{bit(PERK_ARCHIVE),0,11}.valid(10)));
    assert(!Tree{bit(PERK_COUNT)}.valid(11));
    Tree late{};
    assert(late.learn(11,PERK_ARCHIVE) && late.points(11)==10 && late.xpPercent(11)==100);
    assert(!late.learn(12,PERK_ARCHIVE));
    // Gifted boosts unstarred maxima, then HP / resolve multipliers.
    for (int attr=0;attr<8;++attr) {
        const int expected[]={4,4,4,5,3,4,3,4};
        assert(perks::maximum(attr)==expected[attr]);
    }
    assert(t.bonus(HEALTH,60)==20);
    assert(t.bonus(SPEED,100)==5 && t.bonus(CLOSE_DEFENSE,0)==3);
    assert(t.bonus(WILL,63)==15 && t.bonus(STAMINA,100)==0);
    assert(t.injuryLimit(9,40)==0 && t.injuryLimit(10,60)==25);
    assert(Tree{}.injuryLimit(10,60)==16 && t.injuryLimit(33,100)==50);
    assert(t.injuryLimit(32,100)<50);
}
void turnsAndTerrain() {
    field::Board b{}; field::fixture(b);
    b.profiles[0].perks.known = bit(PERK_PATH);
    b.tiles[0].level=0;
    for (int ground=PLAIN;ground<=DIFFICULT;++ground) {
        b.tiles[1].terrain=Ground(ground);
        for (int change=0;change<=1;++change) {
            b.tiles[1].level=change;
            const auto prior=movement::price(b,0,1,1);
            const auto price=movement::price(b,0,1,1,0);
            assert(price.ap==(ground==DIFFICULT?3:2) && prior.ap==2+ground+change);
            assert(price.fatigue==(ground==PLAIN?2:ground==ROUGH?3:7)+change*4);
            assert(price.threats==1);
        }
    }
    turns::Schedule queue{}; queue.reset();
    auto& p=queue.people[0];
    p.waited=true;
    assert(p.nextPriority()==240);
    p.perks.known=bit(PERK_TEMPO)|bit(PERK_FLICKER)|bit(PERK_SWITCH);
    assert(p.nextPriority()==320 && p.dodge()==12);
    p.fatigue=15;
    assert(p.initiative2()==145 && p.nextPriority()==290 && p.dodge()==10);
    assert(p.perks.dodge(-12)==0 && p.perks.dodge(160)==12);
    assert(p.swapAP()==0);
    p.switched=true;
    assert(p.swapAP()==4);
    p.started=true; queue.activate(); assert(p.switched);
    p.started=false; queue.activate(); assert(!p.switched);
    p.perks.known |= bit(PERK_IGNITION);
    p.first=true;
    queue.beginRound();
    assert(queue.active()==0 && !p.first && p.score==4320);
    p.perks.known |= bit(PERK_IMPETUS)|bit(PERK_FLARE);
    p.ap=1; p.kill(false); assert(p.ap==1 && p.flare==2);
    p.kill(true); assert(p.ap==5 && p.refunded);
    p.kill(true); assert(p.ap==5);
    p.refunded=false; p.ap=8; p.kill(true); assert(p.ap==9);
    assert(queue.advance(0,true) && p.flare==2);
    while(queue.active()!=0) assert(queue.advance(queue.active(),false));
    assert(queue.advance(0,false) && p.flare==1);
    p.kill(true); assert(p.flare==2);
    turns::Schedule deferred{};
    deferred.reset();
    auto& shaken=deferred.people[4];
    shaken.fatigue=deferred.statsFor(4).capacity();
    shaken.waited=true;
    shaken.fledRound=1;
    deferred.beginRound();
    deferred.activate();
    assert(deferred.valid(field::units));
    const int actives[]={PERK_REST,PERK_IGNITION,PERK_EXCHANGE,PERK_PASSAGE,PERK_AEGIS,PERK_RALLY,PERK_TAUNT};
    const int ap[]={9,1,3,3,5,5,4},fat[]={0,20,25,20,25,25,15};
    for (int i=0;i<7;++i){
        assert(perks::actionAP(actives[i])==ap[i]);
        assert(perks::actionFatigue(actives[i])==fat[i]);
    }
}
void accuracy() {
    for(int id=PERK_LINK;id<=PERK_PRISM;++id) {
        const Tree t{bit(id)};
        const int costs[]={8,12,15};
        for(int type=CONTACT;type<=FOCUSED;++type)
            assert(hit::action(type,t).fatigue==(id==PERK_LINK+type?costs[type]:hit::action(type).fatigue));
    }
    hit::Profile profile{70,0};
    for(int flank=0;flank<2;flank++)for(int ring=0;ring<2;ring++){
        profile.flank=flank; profile.ring=ring;
        auto calc=[&](int n,bool ranged=false){return hit::check(profile,{},ranged,true,n,0,1,CLEAR_LINE);};
        assert(calc(1).surround==0 && calc(2).surround==5*(1+flank-ring));
        assert(calc(4).surround==15*(1+flank-ring));
        assert(calc(4,true).surround==0);
    }
    const Tree eye{bit(PERK_ECHO)};
    assert(eye.anticipate(0,2)==10 && eye.anticipate(20,6)==18);
    field::Board b{}; field::fixture(b);
    hit::Attempt a{0,52,55,55,12,PULSE,0,1};
    assert(a.compute(b).pass==25);
    b.profiles[0].perks.known=bit(PERK_SIGHT);
    assert(a.compute(b).pass==50 && a.compute(b,true).pass==0);
    a.obstacles=0;
    assert(a.compute(b).pass==100);
    b.profiles[0].perks.known|=bit(PERK_SOLITUDE);
    b.profiles[0].will=60;
    for (int i=1;i<12;i++) b.positions[i]=-1;
    b.positions[0]=52; b.positions[1]=55;
    assert(!b.isolated(0) && b.will(0)==60);
    b.positions[1]=56;
    assert(b.isolated(0) && b.will(0)==69);
    turns::Schedule s{}; s.reset();
    a.capture(b,s);
    assert(a.stats(b).skill==92);
    b.profiles[12].perks.known=bit(PERK_ECHO)|bit(PERK_FLICKER);
    a.evade=12;
    assert(a.stats(b).defense==22);
    a.misses=2;
    assert(a.stats(b).skill==112);
}
int rollLow(int){return 1;}
int rollHigh(int sides){return sides;}
void impact() {
    damage::Result hit{1,40,40,0,60};
    const auto e=damage::effect(CONTACT);
    assert(hit.loss(e).hp==60);
    hit.mods.crown=true;
    assert(hit.critical() && hit.loss(e).hp==40);
    hit.mods.veil=true;
    assert(hit.loss(e).hp==15 && hit.armorDamage(e)==32);
    hit.mods.aegis=true;
    assert(hit.loss(e).hp==7 && hit.armorDamage(e)==16);
    hit.mods={};
    hit.mods.flare=true;
    hit.zoneRoll=100;
    assert(hit.loss(e).hp==50 && hit.armorDamage(e)==40);
    hit.mods.plating=200;
    assert(hit.armorDamage(e)==36);
    hit.mods.plating=100;
    assert(hit.armorDamage(e)==38);
    field::Board b{}; field::fixture(b);
    turns::Schedule s{}; s.reset();
    b.profiles[0].perks.known=bit(PERK_TUNING)|bit(PERK_MARK)|bit(PERK_DREAD);
    auto& p=s.people[0];
    p.perks=b.profiles[0].perks;
    combat::Journal journal{};
    combat::Resolution r{b,s,journal,1,rollHigh};
    hit::Attempt a{0,52,54,54,12,PULSE,0,0};
    assert(!r.apply(a,ATTACKED) && p.misses==1);
    assert(!r.apply(a,ATTACKED) && p.misses==2 && journal.rows[0].attempt.misses==1);
    r.die=rollLow;
    assert(r.apply(a,ATTACKED) && p.misses==0 && p.marked);
    r.die=rollHigh;
    assert(!r.apply(a,ATTACKED) && p.marked);
    r.die=rollLow;
    assert(r.apply(a,ATTACKED) && !p.marked && journal.rows[0].result.mods.locked);
    assert(p.perks.moralePenalty(60)==9 && p.perks.moralePenalty(160)==20);
    morale::Journal checks{};
    morale::Resolution m{b,s,checks,1,rollLow};
    m.damage(12,0,0);
    assert(!checks.count);
    m.damage(12,0,1);
    assert(checks.count==1 && checks.rows[0].cause==WOUNDED);
    b.profiles[0].perks={};
    m.damage(12,0,14); assert(checks.count==1);
    m.damage(12,0,15); assert(checks.count==2);
    assert(checks.rows[0].chance==checks.rows[1].chance+9);
    assert(perks::actionAP(PERK_RALLY)==5 && perks::actionFatigue(PERK_RALLY)==25);
    b={};
    for (int& cell:b.positions) cell=-1;
    b.positions[0]=53;
    b.positions[1]=57;
    b.positions[2]=56;
    b.positions[3]=58;
    b.profiles[0].perks.known=bit(PERK_RALLY);
    assert(!m.rally(0,false));
    b.spirit[1]=WAVERING; b.spirit[2]=FLEEING; b.spirit[3]=BREAKING;
    s.people[2].fledRound=1;
    assert(b.rebuild());
    assert(m.rally(0,false) && checks.count==2);
    assert(m.rallyChance(0,1)==38 && m.rallyChance(0,2)==66 && m.rallyChance(0,3)==-1);
    assert(m.rally(0,true) && checks.count==4);
    assert(checks.rows[0].chance==66 && checks.rows[0].cause==RALLIED && checks.rows[0].valid());
    assert(checks.rows[1].chance==38 && checks.rows[1].distance==4);
    assert(b.spirit[1]==STEADY && b.spirit[2]==WAVERING && !s.people[2].fledRound);
    assert(b.spirit[3]==BREAKING);
    assert(!m.rally(0,true) && checks.count==4);
    s.beginRound();
    assert(m.rally(0,true) && b.spirit[2]==STEADY);
    b.spirit[1]=BREAKING;
    m.die=rollHigh;
    assert(m.rally(0,true) && b.spirit[1]==BREAKING && !m.rally(0,false));
}
void challenge() {
    field::Board b{};
    turns::Schedule s{};
    s.reset();
    for (auto& pos : b.positions) pos=-1;
    const int pirate=field::crew;
    auto& p=s.people[pirate];
    s.line[0]=pirate;
    s.line[2]=0;
    b.positions[pirate]=58;
    b.positions[0]=57;
    b.positions[1]=59;
    s.people[0].vitals.hp=1;
    assert(b.rebuild());
    // Both targets adjacent. The lower HP normally wins. Taunt changes
    // only a legal target and survives the pirate's first of two attacks.
    assert(pirates::choose(b,s).destination==57);
    p.tauntedBy=1;
    assert(pirates::choose(b,s).destination==59);
    p.ap=4;
    assert(pirates::choose(b,s).destination==59);
    b.positions[1]=61;
    assert(b.rebuild());
    assert(pirates::choose(b,s).destination==57);
    // Able to use a ranged action after leaving contact with the other target.
    b.positions[0]=55;
    assert(b.rebuild());
    assert(pirates::choose(b,s).destination==61);
    b.tiles[59].cover=HIGH_COVER;
    assert(pirates::choose(b,s).destination==55);
    b.tiles[59].cover=OPEN;
    p.ap=9;
    p.gear.items[MODULE].kind=ARC;
    assert(pirates::choose(b,s).cmd==MOVE && pirates::choose(b,s).destination==60);
    assert(s.advance(pirate,false) && p.tauntedBy==-1);
}
void passives() {
    field::Board b{};
    field::fixture(b);
    turns::Schedule s{};
    s.reset();
    auto& p=s.people[0];
    p.perks.known=bit(PERK_LIFT)|bit(PERK_PRESSURE)|bit(PERK_FAULT)|bit(PERK_REBIRTH);
    b.profiles[0].perks=p.perks;
    assert(p.burden()==18 && p.gear.burden(HELMET,true)==2 && p.gear.burden(SUIT,true)==5);
    assert(p.initiative2()==164 && p.adjusted({}).capacity()==62);
    assert(p.gear.after(BACKUP,true)==p.gear.after(BACKUP)-2);
    hit::Attempt a{0,52,54,54,12,PULSE,0,0}, back{12,54,52,52,0,PULSE,0,0};
    combat::Journal journal{};
    combat::Resolution r{b,s,journal,1,rollHigh};
    auto& target=s.people[12];
    assert(!r.apply(a,ATTACKED) && target.suppression==1);
    r.die=rollLow;
    b.injuries[12].mask=injury::bit(MEMORY_LOSS);
    assert(r.apply(a,ATTACKED) && target.suppression==2 && !journal.rows[0].result.mods.fault);
    back.capture(b,s);
    assert(back.stats(b).skill==64);
    b.injuries[12].mask=injury::bit(LEG_BREAK);
    assert(r.apply(a,ATTACKED) && journal.rows[0].result.mods.power()==120);
    auto mods=journal.rows[0].result.mods;
    mods.flare=true;
    assert(mods.power()==150);
    while (s.active()!=12) assert(s.advance(s.active(),false));
    p.vitals={1,0,0};
    assert(r.apply(back,ATTACKED) && p.vitals.hp==11 && p.lifeSpent && p.revived);
    assert(journal.rows[0].result.hpAfter(damage::effect(PULSE))==11);
    assert(p.initiative2()==2*(100+15-18-5));
    back.capture(b,s);
    assert(back.stats(b).defense==15);
    assert(s.advance(12,false) && !target.suppression);
    r.apply(a,ATTACKED);
    assert(!target.suppression);
    while (s.active()!=0) assert(s.advance(s.active(),false));
    assert(!p.revived && p.lifeSpent);
    assert(r.apply(back,ATTACKED) && p.vitals.hp==0);
}
using Bytes = std::vector<unsigned char>;
Bytes save(){
    auto* p=savePtr();
    return {p,p+saveSize()};
}
bool load(Bytes b){
    unsigned hash=2166136261u;
    for(unsigned i=0;i<b.size()-4;++i) hash=(hash^b[i])*16777619u;
    for(int i=0;i<4;i++) b[b.size()-4+i]=hash>>(8*i);
    std::memcpy(savePtr(),b.data(),b.size());
    return restore(int(b.size()));
}
void expedition() {
    // Test-only founders at 11 in the real campaign. The game has no command
    // to grant levels. The JS replay uses the same pre-purchase snapshot.
    start(42,GALAXY);
    auto fixture=save();
    for (int i=0;i<3;i++) {
        const int at=16+4*(5+i*(1+roster::Member::oldWords)+1);
        fixture[at+12]=11;
        fixture[at+16]=15000%256;
        fixture[at+17]=15000/256;
    }
    assert(load(fixture));
    auto* out=std::fopen("build/tree.snapshots","wb");
    assert(out);
    auto checkpoint=[&](){
        auto data=save();
        assert(load(data) && save()==data);
        assert(std::fwrite(data.data(),1,data.size(),out)==data.size());
    };
    checkpoint();
    for (int slot=0;slot<3;slot++) {
        const int loadBefore=int(readGame(PERSON,slot,LOAD));
        const int helmet=personItem(slot,HELMET,BURDEN),suit=personItem(slot,SUIT,BURDEN);
        const int liftedHelmet=helmet*7/10,liftedSuit=(suit*7+9)/10;
        for (int id:{PERK_REBIRTH,PERK_FAULT,PERK_LIFT,PERK_TAUNT,PERK_PRESSURE,PERK_SURGE})
            assert(act(LEARN_PERK,slot,id,id==PERK_SURGE?gift:0));
        assert(readGame(PERSON,slot,LOAD)==loadBefore-helmet-suit+liftedHelmet+liftedSuit);
        assert(personItem(slot,HELMET,BURDEN)==liftedHelmet && personItem(slot,SUIT,BURDEN)==liftedSuit);
        assert(readGame(PERSON,slot,PERK_POINTS)==4);
    }
    checkpoint();
    assert(act(REORDER,0,2,0));
    const int serial=personItem(2,HELMET,SERIAL);
    const int after=fitInfo(PERSON,-1,2,HELMET,LOAD_AFTER);
    assert(act(STOW_ITEM,2,HELMET,serial) && readGame(PERSON,2,LOAD)==after);
    checkpoint();
    assert(act(FIT_CARGO,2,HELMET,serial));
    assert(act(SELECT,0,0,0) && act(ADVANCE,3600,0,0) && act(ADVANCE,3600,0,0) && act(PORT,1,0,0));
    assert(act(JOB_ORDER,JOB_ACCEPT,1,0) && act(PORT,0,0,0));
    const auto goal=[](int k){double x=readGame(JOB,-1,k)*1000;return int(x+(x<0?-.5:.5));};
    assert(act(COURSE,goal(JOB_X),goal(JOB_Z),0));
    const int patrol=int(readGame(JOB,-1,JOB_GOAL))&255;
    for(int guard=0;guard<12 && readGame(FLEET,-1,FLEET_PENDING)<0;++guard){
        if(readGame(FLEET,patrol,FLEET_VISIBLE) && readGame(FLEET,-1,FLEET_TRACK)<0)
            assert(act(PURSUE,patrol,0,0));
        if(readGame(SHIP,0,PAUSED))assert(act(PAUSE_FLIGHT,0,0,0));
        assert(act(ADVANCE,3600,0,0));
    }
    assert(readGame(FLEET,-1,FLEET_PENDING)==patrol);
    assert(act(INTERCEPT,0,0,0));
    checkpoint();
    assert(voyageAuto());
    checkpoint();
    assert(act(RETURN_CREW,0,0,0));
    checkpoint();
    std::fclose(out);
}
// Native-only rank fixture. No experience shortcut exists in the game.
// The Wasm replay begins with this same snapshot and uses only commands.
void exercisePerks() {
    assert(startCrew(42,TRAINING));
    auto fixture=save();
    const int roster=int(fixture.size())-4-perks::battleBytes-4*growth::enemies-
        8*combat::Journal::limit-roster::Company::bytes(roster::ordinaryCapacity);
    for (int i=0;i<field::crew;i++) {
        const int at=roster+4*(5+i*(1+roster::Member::oldWords)+1);
        fixture[at+12]=11;
        fixture[at+16]=15000%256;
        fixture[at+17]=15000/256;
    }
    assert(load(fixture));
    auto* out=std::fopen("build/perks.snapshots","wb");
    assert(out);
    auto step=[&](int cmd,int a,int b=0,int c=0){
        if(cmd>=0)assert(act(cmd,a,b,c));
        const int head[]={cmd,a,b,c};
        assert(std::fwrite(head,sizeof(int),4,out)==4);
        const auto data=save();
        assert(load(data) && save()==data);
        assert(std::fwrite(data.data(),1,data.size(),out)==data.size());
    };
    step(-1,0);
    assert(readGame(GAME,0,ACTIVE)==0 && readGame(PERSON,0,PERK_POINTS)==10);
    assert(!act(LEARN_PERK,0,PERK_IMPETUS,0));
    for(int id:{PERK_ARCHIVE,PERK_IGNITION,PERK_REST,PERK_SWITCH,PERK_SURGE,PERK_EXCHANGE,
                PERK_TEMPO,PERK_PASSAGE,PERK_AEGIS,PERK_HULL,PERK_FLICKER})
        step(LEARN_PERK,0,id,id==PERK_SURGE?gift:0);
    assert(readGame(PERSON,0,PERK_POINTS)==0);
    auto bad=save();
    bad[bad.size()-4-perks::battleBytes]=255;
    assert(!load(bad));
    step(REORDER,0,12);
    assert(perkInfo(12,PERK_HULL,PERK_KNOWN)==1);
    step(REORDER,0,12);
    step(EQUIP,0,BACKUP);
    assert(readGame(UNIT,0,AP)==9 && !readGame(GAME,0,CAN_REORDER));
    step(EQUIP,0,BACKUP);
    assert(readGame(UNIT,0,AP)==5);
    assert(!act(USE_PERK,0,PERK_REST,0));
    step(USE_PERK,0,PERK_IGNITION);
    assert(readGame(UNIT,0,AP)==4 && readGame(UNIT,0,FATIGUE)==20);
    assert(!act(USE_PERK,0,PERK_IGNITION,0));
    step(WAIT,0);
    auto untilLeader=[&](){
        for(int i=0;readGame(GAME,0,ACTIVE)!=0;++i){
            assert(i<200);
            step(readGame(GAME,0,AUTOMATIC)?AUTO_STEP:END_TURN,int(readGame(GAME,0,ACTIVE)));
        }
    };
    untilLeader();
    assert(readGame(GAME,0,EQUIP_AP)==4);
    step(END_TURN,0);
    untilLeader();
    assert(readGame(GAME,0,EQUIP_AP)==0);
    const int tired=int(readGame(UNIT,0,FATIGUE));
    assert(tired>0);
    step(USE_PERK,0,PERK_REST);
    assert(readGame(UNIT,0,FATIGUE)==tired/2);
    step(END_TURN,0);
    untilLeader();
    const int src=int(readGame(UNIT,0,CELL));
    int ally=-1,empty=-1;
    for(int d=0;d<6;d++){
        const int cell=neighbor(src,d);
        const int who=int(readGame(TILE,cell,OCCUPANT));
        if(contact(src,cell)!=1) continue;
        if(who>0 && who<12) ally=cell;
        if(who<0 && readGame(TILE,cell,COVER)==OPEN) empty=cell;
    }
    assert(ally>=0 && empty>=0);
    step(SELECT,ally);
    step(USE_PERK,0,PERK_EXCHANGE);
    assert(readGame(UNIT,0,CELL)==ally && readGame(UNIT,0,AP)==6);
    step(USE_PERK,0,PERK_AEGIS);
    assert(readGame(UNIT,0,ACTIVE_AEGIS)==1);
    step(END_TURN,0);
    untilLeader();
    assert(readGame(UNIT,0,ACTIVE_AEGIS)==0);
    for(int d=0;d<6;d++){
        const int dest=neighbor(ally,d);
        if(contact(ally,dest)!=1 || readGame(TILE,dest,OCCUPANT)>=0 || readGame(TILE,dest,COVER)!=OPEN) continue;
        step(SELECT,dest);
        step(USE_PERK,0,PERK_PASSAGE);
        assert(readGame(UNIT,0,CELL)==dest && readGame(UNIT,0,AP)==6);
        break;
    }
    assert(readGame(UNIT,0,AP)==6);
    std::fclose(out);
}
}
int main() {
    budget();
    turnsAndTerrain();
    accuracy();
    impact();
    exercisePerks();
    challenge();
    passives();
    expedition();
    std::puts("Perks C++: 7 rows, 36 perks, 7 active, eligibility, stacking, AI target, expiration and snapshots OK");
}
