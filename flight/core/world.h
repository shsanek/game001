#pragma once
#include "voyage.h"
#include "pace.h"
#include "landing.h"
#include "economy.h"
#include "factions31.h"
#include "jobs.h"
#include "studies.h"
#include "hull.h"
#include "mine_claim31.h"

namespace world {
// K1. The published estimate is 1 min 45 s per day at ordinary speed.
// Use a fixed integer tick count. Never round a fractional hour per frame.
constexpr unsigned day = economy::dayTicks;
static_assert(jobs::number(~0u/day,jobs::towns*jobs::kinds-1)<=jobs::localOffset);
static_assert(jobs::localOffset+(~0u/day+1)*ground::legacyTowns*jobs::kinds<=jobs::sphereOffset);
static_assert(jobs::number(~0u/day,jobs::allTowns*jobs::kinds-1)>jobs::sphereOffset);
constexpr unsigned minutes(unsigned ticks) { return ticks % day * (24*60) / day; }
constexpr int docked(const orbit::Flight& ship) {
    return ship.x == ship.gx && ship.z == ship.gz ? ship.target : -1;
}

// Both kinds of contact use the same tactical entry and save validator.
// The immutable battle seed and participant mask must match the pending
// contact in the candidate world, never the state being replaced.
struct Meeting {
    int group,site,location;
    unsigned seed,mask;
    template<class T> explicit Meeting(const T& source):
        group(source.pending()),site(source.site()),location(source.location()),
        seed(source.seed()),mask(source.mask()){}
};
struct Clock {
    galaxy::Cluster cluster;
    ground::Layer ground{};
    economy::Account bank{};
    jobs::Board jobs{};
    studies::School school{};
    hull::Vessel hull{};
    ward::Ward ward{};
    mine31::Claim mine{};
    bool onboard(const roster::Company& crew,const voyage::Stores& stores) const {
        return hull.valid(crew,bank) && bank.valid(crew,stores,jobs.producer()) && school.valid(crew)
            && ward.valid(crew,hull.working(INFIRMARY));
    }
    unsigned ticks, inspected;
    bool port, dialogue; // transient UI holds independent of the player's pause
    static constexpr int words = 2;
    template<class Visit> void fields(Visit v) { v(ticks); v(inspected); }
    // v45 appends new records after the legacy fleets. Existing slots keep
    // their previous offsets, identities and live position histories.
    static constexpr int extraWords(bool explored){
        return geography::stars*intercept::Fleet::extraWords+(explored ? fauna::Packs::extraWords : 0);
    }
    template<class Visit> void outposts(Visit v,bool explored){
        for(auto& local:cluster.local){
            local.fleet.expanded=true;
            local.fleet.outposts(v);
        }
        ground.packs.expanded=true;
        if(explored)ground.packs.outposts(v);
    }
    static constexpr int choirWords=geography::stars*intercept::Fleet::choirWords;
    template<class Visit> void choirFields(Visit v){
        for(auto& local:cluster.local){
            local.fleet.choir=true;
            local.fleet.choirFields(v);
        }
    }
    bool irtContact() const {
        return !ground.active() && cluster.local[cluster.here].fleet.alien(pending());
    }
    // A marked patrol can withdraw to its actual warehouse or mine.
    // Previewing a pursuit and moving a patrol use the same test.
    int shelter(int id) const {
        return shelter(id,cluster.local[cluster.here].fleet,jobs.active);
    }
    int shelter(int id,const intercept::Fleet& fleet,const jobs::Order& order) const {
        if(id<0 || !bank.pressure || !cluster.enabled || ground.active() || order.id<=0 ||
           order.returning || order.kind()!=JOB_HUNT)return -1;
        const auto& map=cluster.atlas[cluster.here].map;
        const auto& g=fleet.band[id];
        if(g.contract!=order.id || order.target!=map.uid(FLEET,id) ||
           intercept::distance(g.pos,map.routes[id].base)>chart::baseRadius)return -1;
        const int refuge=jobs::hideout(map,id);
        if(refuge>=0 && ((refuge>>8)&255)==TILE){
            const int port=jobs::localOf(refuge);
            if(intercept::distance(g.pos,geography::position(map.ports[port]))>chart::dockingRadius(map,port)+4.)return -1;
        }
        return refuge;
    }
    bool orbitalPursuit(int id,const orbit::Flight& ship) const {
        return orbitalPursuit(id,ship,cluster.local[cluster.here].fleet,jobs.active);
    }
    bool orbitalPursuit(int id,const orbit::Flight& ship,const intercept::Fleet& fleet,const jobs::Order& order) const {
        if(!cluster.enabled || pace::historical || id<0 || id>=fleet.groups())return false;
        // Already detected ships cannot disappear by ordering pursuit.
        // Keep the existing inbound trajectory until combat range.
        const auto& g=fleet.band[id];
        return g.state==PATROLLING && chart::mediumAt(ship.x,ship.z)!=ASTEROIDS &&
               chart::mediumAt(g.pos.x,g.pos.z)!=ASTEROIDS && shelter(id,fleet,order)<0;
    }
    // Stable across losses and reinforcements, shared by the exterior
    // and interior of the same vessel, even during a defence on our deck.
    int opponentHull() const {
        const int group=pending();
        if(group<0 || ground.active())return -1;
        if(irtContact())return intercept::irt::hull(group)==IRT_MANTLE ? NAV_MANTLE : NAV_NEEDLE;
        return group<3 ? NAV_SWIFT :
            group==4 || group==5 || group==6 || group==10 ? NAV_ARGOS : NAV_VESPER;
    }
    bool irtDefending() const {
        const auto& fleet=cluster.local[cluster.here].fleet;
        return irtContact() && fleet.boarding() && !fleet.links[pending()-intercept::irt::first].invited;
    }
    int wave() const {return bank.pressure ? intercept::wave(1+ticks/day) : 0;}

    int pending() const {
        return ground.active() ? ground.packs.pending() : cluster.local[cluster.here].fleet.pending();
    }
    gear::Patrol companyAt(int id,unsigned mask) const {
        const auto key=cluster.atlas[cluster.here].map.key;
        if(cluster.local[cluster.here].fleet.alien(id)){
            gear::Patrol host{key,__builtin_popcount(mask),true};
            host.choir=id;
            return host;
        }
        return {intercept::mix(key^intercept::mix(id+101)),__builtin_popcount(mask),true,bank.pressure};
    }
    gear::Patrol patrol(unsigned seed,unsigned mask) const {
        // The first local scout keeps its historical equipment. Surface
        // encounters are wildlife and never issue any cargo serials.
        if(irtContact())return companyAt(pending(),mask);
        if(!cluster.enabled || ground.active() || pending()<(bank.modern ? 0 : 1) ||
           bank.next>debrief::Cargo::expandedLimit-field::units*SLOT_COUNT)return {};
        return bank.modern ? companyAt(pending(),mask) : gear::Patrol{seed,__builtin_popcount(mask)};
    }
    Meeting contact() const {
        return ground.active() ? Meeting(ground.packs) : Meeting(cluster.local[cluster.here].fleet);
    }
    bool finish(int result,unsigned alive){
        return ground.active() ? ground.packs.finish(result,alive) : cluster.fleet().finish(result,alive);
    }
    int dock(const orbit::Flight& ship) const {
        return ground.active() ? ground.ship.docked() : docked(ship);
    }
    int dockUID() const {
        const int id=dock(orbit::state);
        if(id<0 || cluster.flying())return -1;
        return ground.active() ? ground.map.id(id) : cluster.atlas[cluster.here].map.uid(TILE,id);
    }
    int marketIndex() const {
        const int id=dockUID();
        return id<0 ? -1 : ground::index(id);
    }
    bool canAscend() const {
        return ground.active() && (pace::historical || ground.ship.docked()==0);
    }
    bool canDescend() const {
        return cluster.enabled && !cluster.flying() && !ground.active() && pending()<0 &&
               ground::body(docked(orbit::state));
    }
    bool valid(const orbit::Flight& ship) const {
        if ((inspected & ~ship.survey.found) || (bank.camp && dock(ship)<0)) return false;
        if (ship.target<0) return true;
        const auto p=chart::ports[ship.target];
        const double radius=orbit::length(p.x-ship.gx,p.z-ship.gz);
        return __builtin_fabs(radius-orbit::orbitRadius(ship.target))<1e-8;
    }
    bool held() const { return port || dialogue; }
    bool stopped(const orbit::Flight& ship) const { return held() || ship.paused || ticks == ~0u; }
    void study(const orbit::Flight& ship) {
        if (orbit::moving(ship) || ship.target >= 0) return;
        for (int id=0; id<chart::regionCount; ++id) {
            if (!ship.survey.known(id) || (inspected & (1u<<id))) continue;
            const auto p = chart::signal(ship.seed,id);
            if (orbit::milli(ship.x)==orbit::milli(p.x) && orbit::milli(ship.z)==orbit::milli(p.z))
                inspected |= 1u<<id;
        }
    }

    // One world tick for player, scanner, maintenance and all distant groups.
    int demand(const orbit::Flight& ship,int count) const {
        const auto terrain=cluster.flying() || ground.active() ? SPACE : chart::mediumAt(ship.x,ship.z);
        // Meals spoil in the damaged quarters. Retain all assigned berths.
        return int(2*count*chart::terrain[terrain].food)+(hull.broken(QUARTERS) ? count : 0);
    }
#include "forecast.inc"
    double tariff(int index) const {
        const int owner=reputation31::port(*this,ground::identity(index));
        return jobs.reputation.standing(owner,jobs.standing(index));
    }
    economy::Port market() const {
        const int index=marketIndex();
        economy::Port port{index,orbit::state.seed,ticks/day,tariff(index),bank.modern,jobs.workshop(index)};
        if(bank.pressure && index>=0){
            const int uid=ground::identity(index);
            const auto& map=cluster.atlas[uid>>16].map;
            port.product=commerce::District(map,index).makes;
            port.damage=war28::port(map,uid).state;
        }
        return port;
    }
    commerce::Market tradePort(int index,unsigned seed,unsigned date) const {
        const auto& map=cluster.atlas[ground::identity(index)>>16].map;
        return {map,economy::Port{index,seed,date,tariff(index)},bank.goodsBook.flow[index],bank.pressure};
    }
    commerce::Market tradePort() const {return tradePort(marketIndex(),orbit::state.seed,ticks/day);}
    int tradeInfo(int id,int key) const {
        const bool below=id>=256;
        if(below)id-=256;
        if(id<0 || id>=16*(1+COMMODITY_COUNT))return -1;
        const int port=id%16,kind=id/16-1;
        int uid;
        if(below){
            if(!canDescend())return -1;
            const auto& area=ground::generate(cluster.atlas[cluster.here].map,docked(orbit::state));
            if(port>=area.size)return -1;
            uid=area.id(port);
        }else{
            if(port>=(ground.active() ? ground.map.size : chart::portCount))return -1;
            uid=ground.active() ? ground.map.id(port) : cluster.atlas[cluster.here].map.uid(TILE,port);
        }
        return tradePort(ground::index(uid),orbit::state.seed,ticks/day).read(kind,key);
    }
    int trade(int cmd,int a,int b,int c,roster::Company& crew,voyage::Stores& stores){
        // The pre-contact crew screen still owns both inventories. As soon
        // as INTERCEPT starts, game.cpp stops routing commands here.
        if(cmd==STOW_ITEM)return bank.stow(a,b,c,crew,stores.cargo);
        if(cmd==FIT_CARGO)return bank.fit(a,b,c,crew,stores.cargo);
        if(cmd==BUY_CARGO && commerce::offer(a)){
            if(!port || dialogue || pending()>=0 || cluster.flying())return 0;
            return bank.goodsBook.buy(tradePort(),a-commerce::firstOffer,b,c,bank,stores.cargo);
        }
        if(c)return 0;
        if(cmd==REPAIR_CARGO)return !b && bank.toggle(a,stores.cargo);
        if(pending()>=0)return 0;
        if(!port || dialogue || cluster.flying())return 0;
        const auto shop=market();
        if(cmd==SELL_CARGO && debrief::Cargo::crate(b)){
            if(jobs.stories.reserved(b))return 0;
            const auto market=tradePort();
            const int owner=reputation31::port(*this,dockUID());
            const int reason=jobs.reputation.shipment(market,stores.cargo,a,owner);
            if(!bank.goodsBook.sell(market,a,b,bank,stores.cargo,jobs.stories.saltLoad(b)))return 0;
            jobs.reputation.add(owner,reason,1+ticks/day);
            return 1;
        }
        if(cmd==SELL_CARGO)return bank.sell(shop,a,b,stores.cargo);
        if(cmd==TRYOUT)return bank.tryout(shop,a,b);
        if(cmd==HIRE)return bank.hire(shop,a,crew,b);
        if(b)return 0;
        if(cmd==BUY_CARGO)return bank.buy(shop,a,crew,stores);
        return 0;
    }
    double statement(int key,const roster::Company& crew,const voyage::Stores& stores) const {
        const auto& ship=orbit::state;
        switch(key){
            case CREDITS:return bank.credits;
            case INITIAL_FUNDS:return bank.initial().credits;
            case REWARDS:return bank.rewards;
            case SALES:return bank.sales;
            case OUTLAY:return bank.outlay;
            case HIRING:return bank.hiring;
            case PAYROLL:return bank.payroll;
            case UNPAID:return bank.unpaid;
            case DAILY_PAY:return economy::daily(ship.seed,crew);
            case FOOD_RATE:return demand(ship,crew.count);
            case PROVISIONS:return bank.food;
            case FOOD_USED:return bank.foodUsed;
            case HUNGER:return bank.hunger;
            case REPAIR_KITS:return bank.kits/15.;
            case REPAIRED:return bank.repaired;
            case AMMUNITION:return bank.ammo;
            case MEDICINE_USED:return bank.medicineUsed;
            case AMMO_USED:return bank.ammoUsed;
            case REPAIR_DUE:return bank.damaged(crew,stores.cargo);
            case CARE_DUE:return bank.treatment(crew);
            case CAN_STOW:return bank.canStow(stores.cargo);
            case CAMP_TICKS:return bank.camp;
            case APPLICANTS:return port ? economy::applicants : 0;
            case SETTLEMENT:return port ? market().size()+1 : -1;
            case FACILITIES:return port ? market().facilities() : -1;
        }
        return -1;
    }
    bool shipOrders(const roster::Company& crew) const {
        return cluster.enabled && (!port || dialogue) && crew.count && pending()<0;
    }
    void advance(orbit::Flight& ship, roster::Company& crew, voyage::Stores& stores) {
        const unsigned before = minutes(ticks) / 60;
        const bool travelling = ground.active() ? ground.ship.moving() : orbit::moving(ship);
        // Both activities share the exact same flight interval. Check motion
        // before movement so arrival and contact include the final tick.
        if(cluster.enabled && (travelling || cluster.flying())){
            auto& queue=bank.workshop;
            if(queue.count)queue.advance(bank,stores,school.craftBonus(crew));
            school.advance(crew);
        }
        if(cluster.enabled){
            if(course.id==-1){
                const bool pursuing=ground.active() ? ground.packs.tracking>=0 : cluster.fleet().tracking>=0;
                if(pursuing || !course.duration)course={};
                else {
                    --course.duration;
                    course.portions-=demand(ship,1);
                }
            }
            bank.consume(demand(ship,crew.count));
        }
        if(ground.active()){
            ground.ship.tick();
            cluster.fleet().remoteTick(cluster.atlas[cluster.here].map,ticks+1,wave());
        }else if(!cluster.flying())orbit::tick(cluster.enabled ? pace::system : 1);
        cluster.advance(ship,inspected,ticks+1,wave());
        ++ticks;
        if(!ground.active() && travelling && !orbit::moving(ship)){
            study(ship);
            // Do not bill unused ticks from a high-speed ADVANCE after arrival.
            if(cluster.enabled && !pace::historical)ship.paused=1;
        }
        if (before != minutes(ticks) / 60) {
            if(cluster.enabled){
                const auto activity=bank.camp ? injury::Activity::Camp : injury::Activity::Travel;
                bank.hour(crew,stores,activity,ticks%day==0,ward,hull.working(INFIRMARY),hull.service(),
                          bank.camp ? jobs.stories.clinicBeds(*this) : 0);
                if(ticks%day==0)bank.goodsBook.dawn(ticks/day);
                ward.prune(crew);
                if(ticks%day==day/2)bank.pay(economy::daily(ship.seed,crew));
                if(!pace::historical && ticks%day==0)
                    for(int i=0;i<geography::stars;++i)
                        cluster.local[i].fleet.restock(cluster.atlas[i].map,
                            i==cluster.here && !cluster.flying() && !ground.active(),{ship.x,ship.z},wave());
            }else for (int i=0; i<crew.count; ++i) {
                auto& m = crew.members[i];
                m.healHours(1,injury::Activity::Travel);
                if (ticks % day == 0) m.injuries.treat(stores.medicine);
            }
        }
        if(bank.camp && !--bank.camp)ship.paused=1;
        if(cluster.enabled)jobs.advance(*this,crew);
        if(ground.active()){
            if(ground.packs.tick(ground.ship,ticks))ship.paused=1;
            if(travelling && !ground.ship.moving()){
                ground.visit();
                ship.paused=1;
            }
            return;
        }
        if(cluster.flying())return;
        auto& fleet=cluster.fleet();
        const double x=ship.gx, z=ship.gz;
        // tick clears tracking on contact. Compare the actual intercepted
        // vessel, since another group can cut across a pursuit.
        const int pursued=fleet.tracking;
        const double signature=orbitalPursuit(pursued,ship) ? hull::Cloak(hull.armory.rig).signature : -1;
        if (fleet.tick(ship,ticks,docked(ship),wave(),signature,jobs.reputation.pursuit(),jobs.reputation.passage())) {
            ship.paused=1;
            hull.defending=cluster.enabled && !pace::historical && fleet.site()==DECK && !fleet.alien(fleet.pending()) &&
                (pursued!=fleet.pending() || fleet.band[fleet.pending()].state==HUNTING);
        }
        // A tracking order is one course, even as the goal changes every tick.
        if (ship.gx != x || ship.gz != z) orbit::logEvent(COURSE_SET);
    }

    int command(int cmd,int a,int b,int c,roster::Company& crew,voyage::Stores& stores) {
        preview={};
        if(cmd!=ADVANCE)course={};
        auto& fleet=cluster.fleet();
        auto& ship=orbit::state;
        if (c && !(cmd==COURSE && ground.active())) return 0;
        if (cmd==PORT || cmd==DIALOGUE) {
            if (b || (a!=0 && a!=1) || (cmd==PORT && (dock(ship)<0 || pending()>=0))) return 0;
            auto& flag=cmd==PORT ? port : dialogue;
            if (flag==bool(a)) return 0;
            flag=bool(a);
            return 1;
        }
        if (held() || !crew.count || !stores.cargo.canDepart()) return 0;
        if(cmd==IRT_CLASH){
            if(a || b || !irtContact() || !fleet.clash())return 0;
            hull.defending=irtDefending();
            jobs.reputation.add(FCT_CHOIR,REP_ATTACK,1+ticks/day);
            return 1;
        }
        if(cmd==IRT_REPLY){
            if(b || (a!=0 && a!=1) || !irtContact())return 0;
            const bool first=a && !fleet.links[pending()-intercept::irt::first].accepted;
            if(!fleet.reply(a,ship.survey))return 0;
            if(first)jobs.reputation.add(FCT_CHOIR,REP_PARLEY,1+ticks/day);
            return 1;
        }
        if(cmd==AVOID)return !a && !b && ground.active() && ground.packs.avoid();
        if (pending()>=0)return 0;
        if (cmd==ADVANCE) {
            if (b || a<=0 || a>3600 || stopped(ship)) return 0;
            while (a-- && !stopped(ship)) advance(ship,crew,stores);
            return 1;
        }
        if(cluster.flying() && cmd!=PAUSE_FLIGHT)return 0;
        if(cmd==CAMP){
            if(!cluster.enabled || a || b || bank.camp || dock(ship)<0)return 0;
            bank.camp=day;ship.paused=0;
            return 1;
        }
        if(cmd==DESCEND || cmd==ASCEND){
            if(a || b)return 0;
            if(cmd==DESCEND){
                if(!canDescend())return 0;
                fleet.depart();
                ground.enter(cluster.atlas[cluster.here].map,ship.target);
            }else{
                if(!canAscend())return 0;
                ground.leave();
                fleet.reveal({ship.x,ship.z});
            }
            ship.paused=1;
            bank.camp=0;
            return 1;
        }
        if(ground.active() && cmd!=PAUSE_FLIGHT){
            if(cmd==PURSUE){
                if(b || !ground.packs.pursue(a,ground.ship))return 0;
            }else{
                if(!ground.ship.plot(ground.map,cmd,a,b,c))return 0;
                ground.packs.cancel();
                ground.visit();
            }
            bank.camp=0;
            return 1;
        }
        if(cmd==TRANSFER){
            if(b || !cluster.depart(ship,a))return 0;
            bank.camp=0;
            return 1;
        }
        if (cmd==PURSUE) {
            if (b || ship.revision>=0xfffffffeu || !fleet.pursue(a,ship)) return 0;
            bank.camp=0;
            orbit::act(COURSE,orbit::milli(fleet.read(a,FLEET_X)),orbit::milli(fleet.read(a,FLEET_Z)),0);
            return 1;
        }
        if (cmd==INVESTIGATE) {
            if (b || a<0 || a>=chart::regionCount || !ship.survey.known(a)) return 0;
            auto p=chart::signal(ship.seed,a);
            cmd=COURSE; a=orbit::milli(p.x); b=orbit::milli(p.z);
        }
        const int changed=orbit::act(cmd,a,b,c);
        if (changed && (cmd==SELECT || cmd==COURSE)) {
            bank.camp=0;
            fleet.cancel();
            study(ship);
        }
        return changed;
    }
};
}

#include "jobs.inc"
