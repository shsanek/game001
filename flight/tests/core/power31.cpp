// Freestanding Wasm test of the internal fitting contract and damage path.
// No test-only exports are linked into game.wasm. Return a failing line.
#include "ship_power31.h"
using namespace ship_power31;
#define CHECK(test) do { if(!(test))return __LINE__; } while(false)

static bool close(double a,double b){return __builtin_fabs(a-b)<1e-8;}
static void run(Plant& p,int steps,double demand=0,double metres=200){
    for(int i=0;i<steps;++i)p.tick(.02,demand,metres);
}

extern "C" __attribute__((export_name("powerTests"))) int powerTests(){
    Plant ship{};
    for(int h=0;h<NAV_HULLS;++h){
        Rig stock=Rig::standard(h);
        CHECK(stock.valid());
        CHECK(ship.start(stock,.50));
        CHECK(close(ship.hull(),.50*ship.hullMax()));
        CHECK(!stock.replace(PW_DRIVE,stock.part[PW_SHIELD]));
        CHECK(!stock.replace(PW_GUN_BOW,{PW_BK1,3,100}));
        CHECK(!stock.replace(PW_GUN_LEFT,{irt(h) ? PW_KB2 : PW_IRT_ENERGY,2,100}));
        CHECK(!stock.replace(PW_REACTOR,{PW_ER1,1,101}));
        CHECK(!stock.replace(PW_REACTOR,{PW_ER1,1,-1}));
        CHECK(!ship.start(stock,0));
        CHECK(!ship.start(stock,1.1));
        for(int id=0;id<PW_SLOTS;++id){
            Fitting used=stock.part[id];
            used.condition=1;
            Rig damaged=stock;
            CHECK(damaged.replace(id,used));
            CHECK(ship.start(damaged));
            CHECK(ship.canBoost(id)==PW_WORN);
            ship.damage(id,5);
            CHECK(ship.read(id,PW_FAILED) && ship.canBoost(id)==PW_BROKEN);
            CHECK(ship.rig.valid());
            if(gun(id))CHECK(ship.ready(id-PW_GUN_BOW)==PW_BROKEN);
            if(id==PW_CAPACITOR)CHECK(ship.ready(NAV_LEFT)==PW_CAP_BROKEN);
            if(id==PW_CLOAK)CHECK(ship.cloakReason()==PW_BROKEN);
            CHECK(ship.rig.replace(id,stock.part[id]));
            CHECK(ship.start(ship.rig) && !ship.read(id,PW_FAILED));
            CHECK(ship.order(NAV_BOOST,id,0)==PW_OK);
            run(ship,int(boosts[id].time*50));
            CHECK(ship.canBoost(id)==PW_COOLING);
            run(ship,int(boosts[id].wait*50));
            CHECK(ship.canBoost(id)==PW_OK);
        }
    }

    ship.start(NAV_VESPER);
    ship.hit(NAV_BOW,{PW_KINETIC,60,30});
    CHECK(close(ship.rig.part[PW_MANEUVER].condition,95));
    ship.tick(.02,0,200,1);
    CHECK(ship.read(PW_MANEUVER,PW_TURN_LIMIT)<22*globe::degree);
    CHECK(close(ship.read(PW_MANEUVER,PW_INPUT),3.24*ship.health(PW_MANEUVER)));
    CHECK(!ship.read(PW_DRIVE,PW_INPUT));
    ship.damage(PW_DRIVE,100);
    ship.tick(.02,1,200,1);
    CHECK(!ship.drive() && ship.turnResponse()>0);
    CHECK(ship.order(NAV_BOOST,PW_MANEUVER,0)==PW_OK);
    ship.hit(NAV_STERN,{PW_ENERGY,1000,100});
    CHECK(ship.hull()>0 && !ship.health(PW_MANEUVER));
    ship.tick(.02,0,200,1);
    CHECK(!ship.turnResponse() && !ship.read(PW_MANEUVER,PW_INPUT));
    CHECK(!ship.read(PW_MANEUVER,PW_BOOST_LEFT) && ship.canBoost(PW_MANEUVER)==PW_BROKEN);

    auto r=Rig::standard(NAV_VESPER);
    CHECK(r.replace(PW_GUN_LEFT,{PW_KB2,3,100}));
    CHECK(ship.start(r));
    CHECK(ship.weapon(NAV_LEFT)==PW_ENERGY);
    CHECK(ship.shot(NAV_LEFT).shield>ship.shot(NAV_RIGHT).shield);
    r.part[PW_DRIVE].model=PW_BK1;
    CHECK(!ship.start(r) && ship.rig.valid() && ship.weapon(NAV_LEFT)==PW_ENERGY);

    // Check an exact split of a shot across the remaining shield and hull.
    ship.start(NAV_VESPER);
    auto energy=ship.shot(NAV_RIGHT);
    auto kinetic=ship.shot(NAV_LEFT);
    ship.hit(NAV_RIGHT,energy);
    CHECK(close(ship.shield(NAV_RIGHT),12));
    CHECK(close(ship.shield(NAV_LEFT),52));
    CHECK(close(ship.hull(),110));
    ship.hit(NAV_RIGHT,kinetic);
    CHECK(close(ship.shield(NAV_RIGHT),0));
    CHECK(close(ship.hull(),98));
    CHECK(ship.rig.part[PW_BATTERY].condition<100);
    CHECK(ship.shot(NAV_RIGHT).shield<energy.shield);
    CHECK(ship.capacity(PW_BATTERY)<126);
    ship.hit(NAV_RIGHT,kinetic);
    ship.hit(NAV_RIGHT,kinetic);
    ship.hit(NAV_RIGHT,kinetic);
    CHECK(ship.hull()>0 && ship.ready(NAV_RIGHT)==PW_BROKEN);
    CHECK(ship.read(PW_BATTERY,PW_FAILED) && !ship.battery);
    CHECK(ship.ready(NAV_LEFT)==PW_OK);
    ship.hit(NAV_RIGHT,kinetic);
    CHECK(!ship.hull() && ship.ready(NAV_LEFT)==PW_DESTROYED);

    ship.start(NAV_VESPER);
    for(int g=0;g<NAV_GROUPS;++g)ship.hit(g,energy);
    run(ship,50);
    for(int g=0;g<NAV_GROUPS;++g)CHECK(close(ship.shield(g),14));
    CHECK(ship.order(NAV_FOCUS,1,0)==PW_OK);
    run(ship,50);
    CHECK(close(ship.shield(NAV_RIGHT),20.8));
    CHECK(close(ship.shield(NAV_LEFT),14.4));
    ship.damage(PW_SHIELD,100);
    run(ship,50);
    CHECK(!ship.shield(NAV_RIGHT) && !ship.side[NAV_RIGHT].regen);
    CHECK(!ship.unit[PW_SHIELD].input);

    // Complete reactor outage. At reduced throttle the battery alone
    // maintains movement for fourteen seconds, then the drive cuts out.
    ship.start(NAV_VESPER);
    ship.damage(PW_REACTOR,100);
    run(ship,650,.5);
    CHECK(close(ship.battery,9) && close(ship.drive(),1));
    run(ship,51,.5);
    CHECK(close(ship.battery,0) && !ship.drive());
    CHECK(ship.ready(NAV_LEFT)==PW_OK);
    ship.fire(NAV_LEFT);
    ship.fire(NAV_BOW);
    CHECK(ship.ready(NAV_RIGHT)==PW_SPENT);
    run(ship,300);
    CHECK(close(ship.capacitor,24));
    CHECK(ship.ready(NAV_RIGHT)==PW_SPENT);
    ship.damage(PW_DRIVE,100);
    run(ship,10,1);
    CHECK(!ship.drive() && !ship.unit[PW_DRIVE].input);

    // The energy remains available for a second broadside but the pulse
    // bus is busy, even if a different group fires.
    ship.start(NAV_VESPER);
    ship.fire(NAV_RIGHT);
    CHECK(ship.ready(NAV_LEFT)==PW_PEAK);
    ship.fire(NAV_LEFT);
    CHECK(close(ship.capacitor,23) && !ship.side[NAV_LEFT].reload);
    run(ship,15);
    CHECK(ship.ready(NAV_LEFT)==PW_OK);
    ship.fire(NAV_LEFT);
    CHECK(close(ship.capacitor,7));
    run(ship,22);
    CHECK(close(ship.capacitor,7));
    run(ship,50);
    CHECK(close(ship.capacitor,18));
    run(ship,200);
    CHECK(close(ship.capacitor,48) && !ship.recovery);

    ship.start(NAV_VESPER);
    ship.observe(72);
    CHECK(ship.order(NAV_CLOAK,1,0)==PW_TOO_CLOSE);
    CHECK(ship.order(NAV_BOOST,PW_CLOAK,0)==PW_OK);
    CHECK(ship.order(NAV_CLOAK,1,0)==PW_OK);
    CHECK(ship.hidden() && ship.cloakLeft()>ship.cloakTime());
    CHECK(close(ship.cloakReserve(),8));
    CHECK(close(ship.heat,0));
    ship.observe(42);
    CHECK(!ship.hidden() && ship.revealed==PW_TOO_CLOSE);
    run(ship,400);
    CHECK(ship.order(NAV_CLOAK,1,0)==PW_OK);
    ship.hit(NAV_STERN,energy);
    CHECK(!ship.hidden() && ship.revealed==PW_EXPOSED_HIT);
    ship.start(NAV_VESPER);
    ship.observe(200);
    CHECK(ship.order(NAV_CLOAK,1,0)==PW_OK);
    run(ship,599);
    CHECK(ship.hidden() && close(ship.cloakLeft(),.02));
    run(ship,1);
    CHECK(!ship.hidden() && ship.revealed==PW_EXPIRED);

    ship.start(NAV_VESPER);
    run(ship,1,.5);
    ship.battery=1;
    CHECK(ship.order(NAV_CLOAK,1,0)==PW_OK);
    CHECK(close(ship.cloakReserve(),.14));
    CHECK(close(ship.battery,1));
    run(ship,7,.5);
    CHECK(ship.hidden());
    run(ship,1,.5);
    CHECK(!ship.hidden() && ship.revealed==PW_OVERLOAD);

    // At 26 MW with no battery and a 14 MW shield request, only one of
    // these consumers can run at full power in addition to the drive.
    ship.start(NAV_VESPER);
    ship.damage(PW_BATTERY,100);
    for(int g=0;g<NAV_GROUPS;++g)ship.hit(g,energy);
    ship.capacitor=0;
    CHECK(ship.order(NAV_PRIORITY,PW_SHIELD,0)==PW_OK);
    run(ship,1,1);
    CHECK(close(ship.unit[PW_SHIELD].input,14) && !ship.capacitor);
    CHECK(close(ship.unit[PW_DRIVE].input,12));
    CHECK(ship.order(NAV_PRIORITY,PW_CAPACITOR,0)==PW_OK);
    run(ship,1,1);
    CHECK(close(ship.unit[PW_CAPACITOR].input,11) && !ship.unit[PW_SHIELD].input);
    CHECK(close(ship.unit[PW_DRIVE].input,15));
    // A capacitor priority can displace an existing load, but cannot
    // manufacture charge when both sources fail or bypass a broken store.
    ship.start(NAV_VESPER);
    ship.balance();
    CHECK(ship.order(NAV_DISTRIBUTE,PW_CAPACITOR,0)==PW_OK);
    ship.fire(NAV_RIGHT);
    CHECK(ship.order(NAV_CHARGE,1,0)==PW_OK);
    ship.damage(PW_REACTOR,100);
    ship.battery=.3;
    run(ship,25);
    CHECK(close(ship.battery,0) && close(ship.capacitor,23.3));
    CHECK(ship.ready(NAV_LEFT)==PW_OK);
    CHECK(ship.readyTime(PW_CHARGE_TIME,0)<0);
    ship.damage(PW_CAPACITOR,50);
    CHECK(ship.charging && ship.limit(PW_CAPACITOR)<110);
    ship.damage(PW_CAPACITOR,50);
    CHECK(!ship.charging && !ship.capacitor && !ship.usablePeak());
    CHECK(ship.order(NAV_CHARGE,1,0)==PW_CAP_BROKEN);
    CHECK(ship.order(NAV_BOOST,PW_DRIVE,0)==PW_CAP_BROKEN);
    CHECK(ship.readyTime(PW_PEAK_TIME,0)<0);

    ship.start(NAV_VESPER);
    ship.damage(PW_BATTERY,100);
    ship.capacitor=0;
    for(int g=0;g<NAV_GROUPS;++g)ship.hit(g,energy);
    ship.balance();
    CHECK(ship.order(NAV_DISTRIBUTE,PW_CAPACITOR,0)==PW_OK);
    ship.allocate(.02,1);
    const double drive=ship.unit[PW_DRIVE].input,field=ship.unit[PW_SHIELD].input;
    CHECK(ship.order(NAV_CHARGE,1,0)==PW_OK);
    run(ship,1,1);
    CHECK(close(ship.draw(),26) && close(ship.capacitor,.22));
    CHECK(ship.unit[PW_DRIVE].input<drive && ship.unit[PW_SHIELD].input<field);
    CHECK(ship.order(NAV_CHARGE,0,0)==PW_OK);
    run(ship,1,1);
    CHECK(close(ship.unit[PW_DRIVE].input,drive) && close(ship.unit[PW_SHIELD].input,field));
    CHECK(close(ship.capacitor,.22));
    return 0;
}
