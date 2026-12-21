#pragma once
#include "ship_rig31.h"
#include "globe.h"

namespace ship_power31 {
constexpr double less(double a,double b){return a<b ? a : b;}
constexpr double more(double a,double b){return a>b ? a : b;}
constexpr double minus(double a,double b){return a>b+1e-9 ? a-b : 0;}
constexpr double pulseTime=.30, recoveryTime=.44;

struct Profile {
    double length,width,mass,speed,acceleration,turn,spin;
    // Uniform rectangular hull. Stock spin calibrates the rated pair's
    // torque for its lever arm on this hull.
    double inertia()const{return mass*(length*length+width*width)/12;}
    double torque(double response)const{return inertia()*spin*response;}
};
// Length, beam, tonnes, cruise m/s, m/s², maximum yaw and yaw acceleration.
// Frigates take several seconds to answer a helm reversal. A heavy hauler
// carries its momentum through a turn, exposing the stern if it overshoots.
constexpr Profile profiles[NAV_HULLS]={
    {46,20, 850,20,5.6,22*globe::degree,20*globe::degree},
    {31,13, 340,27,9.0,31*globe::degree,37*globe::degree},
    {64,29,1810,15,3.8,15*globe::degree,11*globe::degree},
    {35,14, 410,25,8.2,29*globe::degree,31*globe::degree},
    {57,30,1460,17,4.6,18*globe::degree,14*globe::degree}
};
struct Shot {int weapon; double shield,hull;};
struct Pulse {
    double left=0,power=0;
    void start(double cost){left=pulseTime;power=cost/pulseTime;}
    void step(double dt){left=minus(left,dt);if(!left)power=0;}
};
struct System {
    double boost=0,wait=0,request=0,input=0;
    Pulse trigger{};
    void step(double dt){
        if(boost)boost=minus(boost,dt);
        else wait=minus(wait,dt);
        trigger.step(dt);
    }
};
struct Sector {
    double field=0,share=.25,regen=0,required=0,reload=0;
    Pulse salvo{};
};

constexpr int feeds[]={PW_DRIVE,PW_CAPACITOR,PW_SHIELD};
struct Plant {
    Rig rig{};
    System unit[PW_SLOTS]{};
    Sector side[NAV_GROUPS]{};
    double integrity=0,battery=0,capacitor=0,discharge=0,recovery=0;
    double right=0,forward=0,response=1,distance=0,driveDemand=0,turnDemand=0;
    double heat=0,cloakWait=0;
    bool cloaked=false,charging=false,manualShields=false;
    int priority=PW_DRIVE,revealed=PW_OK;
    double split[3]{}; // Percent. All zero selects the fixed priority queue.

    bool divided()const{return split[0] || split[1] || split[2];}
    void balance(){split[0]=40;split[1]=30;split[2]=30;}
    // Keep proportional weights through drag events. Round cumulative
    // boundaries only at dispatch, so the three displayed whole percentages
    // sum to exactly 100 and a displayed zero stops that feed entirely.
    int share(int i)const{
        double left=0;
        for(int j=0;j<i;++j)left+=split[j];
        return int(left+split[i]+.500000001)-int(left+.500000001);
    }
    int distribute(int id,double value){
        if(id==PW_CLOAK){
            if(value!=0 && value!=1)return PW_INVALID;
            if(value && !health(id))return PW_BROKEN;
            priority=value ? PW_CLOAK : PW_DRIVE;
            return PW_OK;
        }
        if(!(value>=0 && value<=100) || int(value)!=value)return PW_INVALID;
        for(int i=0;i<3;++i)if(id==feeds[i]){
            if(!divided())balance();
            if(priority!=PW_CLOAK)priority=PW_DRIVE;
            const int j=(i+1)%3,k=(i+2)%3;
            const double rest=split[j]+split[k];
            split[i]=value;
            split[j]=(100-value)*(rest ? split[j]/rest : .5);
            split[k]=(100-value)-split[j];
            return PW_OK;
        }
        return PW_INVALID;
    }
    double supplyLimit(double dt)const{
        return limit(PW_REACTOR)+less(limit(PW_BATTERY),battery/dt);
    }
    double budget(int i,double dt)const{
        const double reserve=priority==PW_CLOAK ? unit[PW_CLOAK].input : 0;
        const double bus=more(0,supplyLimit(dt)-reserve);
        // Borrow only the excess over the weapons slider, preserving the
        // drive/shield ratio. With a full store or during recovery the
        // temporarily reserved amount is zero. Keep the pilot's settings.
        if(charging && share(1)<100){
            const double priorityMW=less(bus,unit[PW_CAPACITOR].request);
            if(priorityMW>bus*share(1)*.01)
                return i==1 ? priorityMW : (bus-priorityMW)*share(i)/(100-share(1));
        }
        return bus*share(i)*.01;
    }
    double batteryTime()const{
        if(discharge>1e-8)return battery/discharge;
        if(unit[PW_BATTERY].input>1e-8)return minus(capacity(PW_BATTERY),battery)/unit[PW_BATTERY].input;
        return 0;
    }

    double hullMax()const{
        constexpr double hp[]={110,82,150,86,138};
        return hp[rig.kind];
    }
    double hull()const{return integrity;}
    double drive()const{return response;}
    // Hull specifications describe the two stock installations.
    double driveScale()const{
        return scale(PW_DRIVE)/Rig::standard(rig.kind).part[PW_DRIVE].scale();
    }
    double maneuverScale()const{
        const int id=PW_MANEUVER;
        return scale(id)*health(id)*gain(id)/Rig::standard(rig.kind).part[id].scale();
    }
    double turnResponse()const{
        const auto& u=unit[PW_MANEUVER];
        return maneuverScale()*(u.request ? u.input/u.request : 1);
    }
    double availableTurn()const{
        if(turnDemand)return turnResponse();
        // An idle helm requests no power. Preview a full turn at the
        // present throttle so an empty feed cannot promise a turn.
        Plant copy=*this;
        copy.allocate(.02,driveDemand,1);
        return copy.turnResponse();
    }
    double shield(int g)const{return group(g) ? side[g].field : 0;}
    bool hidden()const{return cloaked;}
    double scale(int id)const{return rig.part[id].scale();}
    double health(int id)const{return rig.part[id].efficiency();}
    double gain(int id)const{return unit[id].boost ? boosts[id].gain : 1;}
    double ratedCapacity(int id)const{return (id==PW_BATTERY ? 126 : 48)*scale(id);}
    double capacity(int id)const{return ratedCapacity(id)*health(id);}
    double chargeRate(int id)const{
        return (id==PW_BATTERY ? 10 : 11*gain(id))*scale(id)*health(id);
    }
    double ratedField()const{return 52*scale(PW_SHIELD);}
    double fieldMax()const{return ratedField()*health(PW_SHIELD);}

    // Yard entry point. Copying a validated rig decouples the drill from
    // the campaign. The caller can keep rig.part and hull()/hullMax() at exit.
    bool start(const Rig& fitted,double fraction=1){
        if(!fitted.valid() || !(fraction>0 && fraction<=1))return false;
        Plant next{};
        next.rig=fitted;
        next.integrity=next.hullMax()*fraction;
        next.battery=next.capacity(PW_BATTERY);
        next.capacitor=next.capacity(PW_CAPACITOR);
        next.response=next.driveScale()*next.health(PW_DRIVE);
        for(auto& s:next.side)s.field=next.fieldMax();
        *this=next;
        return true;
    }
    void start(int kind){start(Rig::standard(kind));}

    int weapon(int g)const{
        if(!group(g))return -1;
        const int model=rig.part[PW_GUN_BOW+g].model;
        return model==PW_BK1 || model==PW_IRT_KINETIC ? PW_KINETIC : PW_ENERGY;
    }
    double range(int g)const{return (weapon(g)==PW_ENERGY ? 350 : 375)-(beam(g) ? 0 : 35);}
    double velocity(int g)const{return weapon(g)==PW_ENERGY ? 580 : 320;}
    double cycle(int g)const{
        return (beam(g) ? 3.0 : 2.6)*(2-health(PW_GUN_BOW+g));
    }
    double cost(int g,bool normal=false)const{
        const int id=PW_GUN_BOW+g;
        return (weapon(g)==PW_ENERGY ? 25 : 16)*(beam(g) ? 1 : .5)*scale(id)*
            (!normal && unit[id].boost ? 1.16 : 1);
    }
    Shot shot(int g)const{
        if(!group(g))return {};
        const int id=PW_GUN_BOW+g;
        const double n=(beam(g) ? 1 : .5)*scale(id)*health(id)*gain(id);
        return weapon(g)==PW_ENERGY ? Shot{PW_ENERGY,40*n,14*n} : Shot{PW_KINETIC,20*n,30*n};
    }

    // Ratings of sources are output limits. Loads give required input.
    double rating(int id)const{
        constexpr double base[]={18,26,13,110,14,24};
        if(id==PW_MANEUVER)return 3.24*scale(id);
        if(gun(id))return cost(id-PW_GUN_BOW,true)/pulseTime;
        return base[id]*scale(id);
    }
    double limit(int id)const{
        if(!health(id))return 0;
        if(gun(id))return cost(id-PW_GUN_BOW)/pulseTime;
        const double nominal=rating(id);
        if(id==PW_DRIVE)return nominal*health(id)*(unit[id].boost ? 1.6 : 1);
        if(id==PW_CLOAK)return nominal*(unit[id].boost ? 1.1 : 1)/health(id);
        return nominal*health(id)*gain(id);
    }
    double draw()const{
        return unit[PW_DRIVE].input+unit[PW_BATTERY].input+unit[PW_CAPACITOR].input+
               unit[PW_SHIELD].input+unit[PW_CLOAK].input+unit[PW_MANEUVER].input;
    }
    double load()const{
        return unit[PW_DRIVE].request+unit[PW_CAPACITOR].request+unit[PW_SHIELD].request+
               unit[PW_CLOAK].request+unit[PW_MANEUVER].request;
    }
    // Reserve the entire pulse when the command is accepted. Reservations
    // overlap for 300 ms, so two simultaneous salvos have to fit in both
    // the energy store and the same peak discharge window.
    double peak()const{
        double power=0;
        for(auto& u:unit)power+=u.trigger.power;
        for(auto& s:side)power+=s.salvo.power;
        return power;
    }
    double availablePeak()const{return more(0,limit(PW_CAPACITOR)-peak());}
    double usablePeak()const{return less(availablePeak(),capacitor/pulseTime);}
    bool full()const{return !minus(capacity(PW_CAPACITOR),capacitor);}
    int canPulse(double amount)const{
        if(!health(PW_CAPACITOR))return PW_CAP_BROKEN;
        if(capacitor+1e-9<amount)return PW_SPENT;
        if(availablePeak()+1e-9<amount/pulseTime)return PW_PEAK;
        return PW_OK;
    }
    void pulse(Pulse& p,double amount){
        p.start(amount);
        capacitor=minus(capacitor,amount);
        recovery=recoveryTime;
    }
    int ready(int g)const{
        if(!group(g))return PW_INVALID;
        if(!integrity)return PW_DESTROYED;
        if(!health(PW_GUN_BOW+g))return PW_BROKEN;
        if(side[g].reload)return PW_LOADING;
        return canPulse(cost(g));
    }
    void fire(int g){
        if(ready(g))return;
        pulse(side[g].salvo,cost(g));
        side[g].reload=cycle(g);
        reveal(PW_EXPOSED_FIRE);
    }

    double cloakRange()const{return unit[PW_CLOAK].boost ? 42 : 72;}
    double cloakTime()const{return 12*scale(PW_CLOAK)*health(PW_CLOAK);}
    double cloakLeft()const{
        double cold=minus(cloakTime(),heat);
        const double extended=less(unit[PW_CLOAK].boost,cold*gain(PW_CLOAK));
        return cold+extended*(1-1/gain(PW_CLOAK));
    }
    void reveal(int reason){
        if(!cloaked)return;
        cloaked=false;
        cloakWait=8;
        revealed=reason;
    }
    void observe(double metres){
        distance=metres;
        if(distance<=cloakRange())reveal(PW_TOO_CLOSE);
    }
    int cloakReason()const{
        if(!integrity)return PW_DESTROYED;
        if(!health(PW_CLOAK))return PW_BROKEN;
        if(cloaked)return PW_ACTIVE;
        if(cloakWait)return PW_COOLING;
        if(distance<=cloakRange())return PW_TOO_CLOSE;
        double supply=supplyLimit(.02);
        if(priority!=PW_CLOAK){
            if(divided()){
                for(int id:feeds)supply-=unit[id].input;
                supply-=unit[PW_MANEUVER].input;
            }else{
                supply-=unit[priority].request+unit[PW_MANEUVER].request;
                if(priority!=PW_DRIVE)supply-=unit[PW_DRIVE].request;
                if(charging && priority!=PW_CAPACITOR)supply-=unit[PW_CAPACITOR].request;
            }
        }
        return supply+1e-9<limit(PW_CLOAK) ? PW_OVERLOAD : PW_OK;
    }
    void damage(int id,double points){
        auto& f=rig.part[id];
        f.condition=minus(f.condition,points);
        if(!f.condition)unit[id].boost=0;
        if(id==PW_BATTERY)battery=less(battery,capacity(id));
        if(id==PW_CAPACITOR){
            capacitor=less(capacitor,capacity(id));
            if(full())charging=false;
        }
        if(id==PW_SHIELD)for(auto& s:side)s.field=less(s.field,fieldMax());
        if(id==PW_CLOAK && !f.condition)reveal(PW_BROKEN);
    }
    void hit(int g,Shot incoming){
        if(!group(g) || !integrity || !(incoming.shield>0 && incoming.hull>0))return;
        reveal(PW_EXPOSED_HIT);
        auto& s=side[g];
        double absorbed=less(s.field,incoming.shield);
        s.field=minus(s.field,absorbed);
        // Only the fraction that passed the local shield reaches armour.
        const double breach=less(integrity,incoming.hull*(1-absorbed/incoming.shield));
        if(!breach)return;
        integrity=minus(integrity,breach);
        // Breaches hit the local mount and a system behind it. Kinetic
        // penetrators hit machinery, energy burns the distribution lines.
        constexpr int machinery[]={PW_SHIELD,PW_BATTERY,PW_DRIVE,PW_REACTOR};
        constexpr int lines[]={PW_CLOAK,PW_CAPACITOR,PW_REACTOR,PW_SHIELD};
        damage(PW_GUN_BOW+g,1.35*breach);
        // Both opposed pairs have exposed nozzles at the ends of the hull.
        if(!beam(g))damage(PW_MANEUVER,1.25*breach);
        damage(incoming.weapon==PW_ENERGY ? lines[g] : machinery[g],1.2*breach);
    }

    int canBoost(int id)const{
        if(!slot(id))return PW_INVALID;
        if(!integrity)return PW_DESTROYED;
        if(!health(id))return PW_BROKEN;
        if(unit[id].boost)return PW_ACTIVE;
        if(unit[id].wait)return PW_COOLING;
        if(rig.part[id].condition<=boosts[id].wear)return PW_WORN;
        return canPulse(boosts[id].cost);
    }
    double boostPreview(int id,int key)const{
        if(rig.part[id].condition<=boosts[id].wear)return 0;
        Plant copy=*this;
        copy.damage(id,boosts[id].wear);
        copy.unit[id].boost=boosts[id].time;
        return key==PW_BOOST_LIMIT ? copy.limit(id)
            : copy.rig.part[id].repair(id)-rig.part[id].repair(id);
    }
    // Retain full weights across slider events, like the three bus feeds.
    // Quantize only at dispatch so all displayed shares sum to 100 and a
    // displayed zero never takes power. Preserve legacy and AI precision.
    double sectorShare(int g)const{
        if(!manualShields)return side[g].share;
        double left=0;
        for(int i=0;i<g;++i)left+=side[i].share;
        auto rounded=[](double x){return int(x*100+.500000001);};
        return (rounded(left+side[g].share)-rounded(left))*.01;
    }
    int adjustShield(int g,double value){
        if(!group(g) || !(value>=0 && value<=100) || int(value)!=value)return PW_INVALID;
        double rest=0;
        for(int i=0;i<NAV_GROUPS;++i)if(i!=g)rest+=side[i].share;
        manualShields=true;
        right=forward=0;
        side[g].share=value*.01;
        for(int i=0;i<NAV_GROUPS;++i)if(i!=g)
            side[i].share=(100-value)*.01*(rest ? side[i].share/rest : 1./(NAV_GROUPS-1));
        return PW_OK;
    }
    void focus(double x,double y){
        manualShields=false;
        const double radius=__builtin_sqrt(x*x+y*y);
        const double r=less(1,radius);
        right=x/more(1,radius);
        forward=y/more(1,radius);
        const double weights[]={more(0,forward),more(0,right),more(0,-forward),more(0,-right)};
        const double sum=weights[0]+weights[1]+weights[2]+weights[3];
        for(int i=0;i<NAV_GROUPS;++i)
            side[i].share=.25*(1-.8*r)+(sum>0 ? .8*r*weights[i]/sum : 0);
    }
    int order(int command,double a,double b){
        if(!integrity)return PW_DESTROYED;
        if(command==NAV_EQUALIZE){
            if(a!=0 || b!=0)return PW_INVALID;
            focus(0,0);
            return PW_OK;
        }
        if(command==NAV_FOCUS){
            if(!(a>=-1 && a<=1 && b>=-1 && b<=1))return PW_INVALID;
            focus(a,b);
            return PW_OK;
        }
        if(!(a>=0 && a<PW_SLOTS) || int(a)!=a)return PW_INVALID;
        int id=int(a);
        if(command==NAV_CHARGE){
            if(id>1 || b!=0)return PW_INVALID;
            if(id && !health(PW_CAPACITOR))return PW_CAP_BROKEN;
            charging=id;
            return PW_OK;
        }
        if(command==NAV_SHIELD)return adjustShield(id,b);
        if(command==NAV_DISTRIBUTE)return distribute(id,b);
        if(command==NAV_PRIORITY){
            if(id!=PW_DRIVE && id!=PW_CAPACITOR && id!=PW_SHIELD && id!=PW_CLOAK)return PW_INVALID;
            if(!health(id))return PW_BROKEN;
            for(auto& share:split)share=0;
            priority=id;
            return PW_OK;
        }
        if(command==NAV_CLOAK){
            if(id>1)return PW_INVALID;
            if(!id){reveal(PW_OK);return PW_OK;}
            if(int why=cloakReason())return why;
            cloaked=true;
            heat=0;
            revealed=PW_OK;
            return PW_OK;
        }
        if(command!=NAV_BOOST)return PW_INVALID;
        if(int why=canBoost(id))return why;
        const Boost& bspec=boosts[id];
        pulse(unit[id].trigger,bspec.cost);
        damage(id,bspec.wear);
        unit[id].boost=bspec.time;
        unit[id].wait=bspec.wait;
        return PW_OK;
    }

    void supply(int id,double& free,double ceiling=-1){
        System& u=unit[id];
        if(id==PW_CLOAK && free+1e-9<u.request)return;
        // Translation and steering share a single slider in proportion
        // to the requested MW. Neither motor depends on the other's health.
        auto& jets=unit[PW_MANEUVER];
        const double total=u.request+(id==PW_DRIVE ? jets.request : 0);
        const double paid=less(total,ceiling<0 ? free : less(free,ceiling));
        const double fraction=total ? paid/total : 0;
        u.input=fraction*u.request;
        if(id==PW_DRIVE)jets.input=fraction*jets.request;
        free-=paid;
    }
    // Instantaneous instruments and the simulation use the same dispatch.
    // Previewing on pause changes neither stores nor cloak exposure.
    void allocate(double dt,double demand,double turn=0){
        turnDemand=turn;
        driveDemand=demand;
        auto& motor=unit[PW_DRIVE];
        auto& cell=unit[PW_BATTERY];
        auto& cap=unit[PW_CAPACITOR];
        auto& field=unit[PW_SHIELD];
        for(auto& u:unit)u.input=u.request=0;
        motor.request=demand*limit(PW_DRIVE);
        unit[PW_MANEUVER].request=turn*limit(PW_MANEUVER);
        unit[PW_CLOAK].request=cloaked ? limit(PW_CLOAK) : 0;
        if(!recovery)cap.request=less(chargeRate(PW_CAPACITOR),minus(capacity(PW_CAPACITOR),capacitor)/dt);
        // Full sectors do not steal the share of a damaged sector. Unused
        // power stays on the bus for other loads or battery charging.
        constexpr double efficiency=8./14;
        for(int g=0;g<NAV_GROUPS;++g){
            auto& s=side[g];
            s.required=less(sectorShare(g)*limit(PW_SHIELD),minus(fieldMax(),s.field)/(efficiency*dt));
            field.request+=s.required;
        }
        const double generation=limit(PW_REACTOR);
        double free=supplyLimit(dt);
        if(divided()){
            // Hard ceilings, not mandatory consumption. Idle shares spare
            // the battery. Cloak may use the slack unless reserved first.
            if(priority==PW_CLOAK)supply(PW_CLOAK,free);
            for(int i=0;i<3;++i)supply(feeds[i],free,budget(i,dt));
            if(priority!=PW_CLOAK)supply(PW_CLOAK,free);
        }else{
            // Preserve a reserved cloak even in the legacy priority queue.
            if(!charging || priority==PW_CLOAK)supply(priority,free);
            if(charging){
                supply(PW_CAPACITOR,free);
                if(priority!=PW_CAPACITOR && priority!=PW_CLOAK)supply(priority,free);
            }
            constexpr int sequence[]={PW_DRIVE,PW_CLOAK,PW_CAPACITOR,PW_SHIELD};
            for(int i:sequence)if(i!=priority && !(charging && i==PW_CAPACITOR))supply(i,free);
        }
        response=driveScale()*health(PW_DRIVE)*gain(PW_DRIVE)*(motor.request ? motor.input/motor.request : 1);
        for(auto& s:side)s.regen=field.request ? efficiency*s.required*field.input/field.request : 0;
        // Only a net surplus recharges the sustained store.
        discharge=more(0,draw()-generation);
        if(!discharge){
            cell.request=less(chargeRate(PW_BATTERY),minus(capacity(PW_BATTERY),battery)/dt);
            cell.input=less(cell.request,more(0,generation-draw()));
        }
    }
    double tick(double dt,double demand,double metres,double turn=0){
        if(!integrity || !(dt>0 && dt<=1 && demand>=0 && demand<=1 && turn>=0 && turn<=1))return 0;
        cloakWait=minus(cloakWait,dt);
        observe(metres);
        allocate(dt,demand,turn);
        if(unit[PW_CLOAK].input+1e-9<unit[PW_CLOAK].request)reveal(PW_OVERLOAD);
        capacitor=less(capacity(PW_CAPACITOR),capacitor+unit[PW_CAPACITOR].input*dt);
        if(full())charging=false;
        for(auto& s:side){
            s.field=less(fieldMax(),s.field+s.regen*dt);
            s.reload=minus(s.reload,dt);
            s.salvo.step(dt);
        }
        battery=less(capacity(PW_BATTERY),more(0,battery+dt*(unit[PW_BATTERY].input-discharge)));
        if(cloaked){
            heat+=dt/gain(PW_CLOAK);
            if(!cloakLeft())reveal(PW_EXPIRED);
        }
        recovery=minus(recovery,dt);
        const double steering=turnResponse();
        for(auto& u:unit)u.step(dt);
        observe(metres);
        return steering;
    }

    // HUD-only forecast. Keep the range and required thrust constant.
    // The same bus allocator handles running out of charge, cooldowns,
    // shield recovery and the change of detection radius after a boost.
    double cloakReserve()const{
        if(!cloaked || !integrity)return 0;
        Plant copy=*this;
        const double bound=cloakLeft();
        double seconds=0;
        while(copy.cloaked && seconds<bound){
            copy.tick(.02,driveDemand,distance,turnDemand);
            if(copy.cloaked || copy.revealed!=PW_OVERLOAD)seconds+=.02;
        }
        return less(seconds,bound);
    }

    // Forecast after any queued shots. Includes pulse overlap, recovery,
    // changing boost limits, finite battery, cloak and mechanical reload.
    double readyTime(int key,int id){
        if(!slot(id) || !integrity || !health(PW_CAPACITOR))return -1;
        if(key==PW_SALVO_TIME && (!group(id) || !health(PW_GUN_BOW+id)))return -1;
        for(int i=0;i<=9000;++i){
            // A boosted output stage can drain a whole store in less
            // than a pulse. Its attainable full-pulse peak is energy bound.
            const double maxPulse=less(limit(PW_CAPACITOR)*pulseTime,capacity(PW_CAPACITOR));
            const double needed=key==PW_SALVO_TIME ? cost(id,true) :
                key==PW_CHARGE_TIME ? capacity(PW_CAPACITOR) : maxPulse;
            if(key==PW_SALVO_TIME && needed>maxPulse+1e-9)return -1;
            const bool canCharge=(charging || !divided() || share(1)) && (battery || health(PW_REACTOR));
            // An expiring boost can still lower the attainable peak.
            if(!canCharge && needed>capacitor+1e-9 &&
               !(key==PW_PEAK_TIME && unit[PW_CAPACITOR].boost))return -1;
            if(key==PW_SALVO_TIME ? !ready(id) : key==PW_CHARGE_TIME ? full() : !canPulse(maxPulse))
                return .02*i;
            tick(.02,driveDemand,distance,turnDemand);
        }
        return -1;
    }

    // Only the forecast copy advances through recovery. Compare both
    // dispatches at the same instant, including the cost to the battery.
    double chargeDelta(int id){
        if(!slot(id))return -1;
        if(full() || !integrity)return 0;
        while(recovery)tick(.02,driveDemand,distance,turnDemand);
        auto flow=[&](bool first){
            charging=first;
            allocate(.02,driveDemand,turnDemand);
            if(id==PW_REACTOR)return draw()-discharge;
            if(id==PW_BATTERY)return discharge-unit[id].input;
            return unit[id].input;
        };
        const double normal=flow(false);
        return flow(true)-normal;
    }
    double read(int id,int key)const{
        if(!slot(id))return -1;
        const System& u=unit[id];
        const Fitting& f=rig.part[id];
        const Boost& b=boosts[id];
        switch(key){
        case PW_HULL:return integrity;
        case PW_HULL_MAX:return hullMax();
        case PW_GENERATION:return limit(PW_REACTOR);
        case PW_DRAW:return draw();
        case PW_UNSERVED:return minus(load(),draw()-unit[PW_BATTERY].input);
        case PW_BATTERY_TIME:return batteryTime();
        case PW_DISTRIBUTION:
        case PW_BUDGET:
            if(divided())for(int i=0;i<3;++i)if(id==feeds[i])
                return key==PW_DISTRIBUTION ? share(i) : budget(i,.02);
            return -1;
        case PW_LOAD:return load();
        case PW_SPARE:return limit(PW_REACTOR)-draw();
        case PW_PRIORITY:return priority;
        case PW_RESPONSE:return response;
        case PW_TURN_LIMIT:return profiles[rig.kind].turn*availableTurn();
        case PW_TURN_ACCELERATION:return profiles[rig.kind].spin*availableTurn();
        case PW_TORQUE:return profiles[rig.kind].torque(availableTurn());
        case PW_INERTIA:return profiles[rig.kind].inertia();
        case PW_FOCUS_RIGHT:return right;
        case PW_FOCUS_FORWARD:return forward;
        case PW_HIDDEN:return hidden();
        case PW_CLOAK_RANGE:return cloakRange();
        case PW_CLOAK_LEFT:return cloaked ? cloakLeft() : 0;
        case PW_CLOAK_MARGIN:return distance-cloakRange();
        case PW_CLOAK_RESERVE:return cloakReserve();
        case PW_CLOAK_TIME:return cloakTime();
        case PW_CLOAK_WAIT:return cloakWait;
        case PW_CLOAK_REASON:return cloakReason();
        case PW_REVEALED:return revealed;
        case PW_CHARGING:return charging;
        case PW_PEAK_LEFT:return availablePeak();
        case PW_PULSE_TIME:return pulseTime;
        case PW_RECOVERY:return recovery;
        case PW_MODEL:return f.model;
        case PW_CLASS:return f.grade;
        case PW_PRICE:return f.price(id);
        case PW_REPAIR:return f.repair(id);
        case PW_CONDITION:return f.condition;
        case PW_FAILED:return !f.condition;
        case PW_INPUT:return u.input+(gun(id) ? side[id-PW_GUN_BOW].salvo.power : 0);
        case PW_OUTPUT:return id==PW_REACTOR ? draw()-discharge :
            id==PW_BATTERY ? discharge : id==PW_CAPACITOR ? peak() : 0;
        case PW_RATING:return rating(id);
        case PW_LIMIT:return limit(id);
        case PW_REQUEST:return gun(id) ? side[id-PW_GUN_BOW].salvo.power : u.request;
        case PW_BOOST_COST:return b.cost;
        case PW_BOOST_WEAR:return b.wear;
        case PW_BOOST_TIME:return b.time;
        case PW_BOOST_LEFT:return u.boost;
        case PW_BOOST_GAIN:return b.gain;
        case PW_BOOST_DRAW:return u.trigger.power;
        case PW_BOOST_LIMIT:
        case PW_BOOST_REPAIR:return boostPreview(id,key);
        case PW_BOOST_WAIT:return b.wait;
        case PW_COOLDOWN:return u.boost ? 0 : u.wait;
        case PW_BOOST_REASON:return canBoost(id);
        case PW_CHARGE:return id==PW_BATTERY ? battery : id==PW_CAPACITOR ? capacitor : -1;
        case PW_CAPACITY_RATING:return id==PW_BATTERY || id==PW_CAPACITOR ? ratedCapacity(id) : -1;
        case PW_CAPACITY:return id==PW_BATTERY || id==PW_CAPACITOR ? capacity(id) : -1;
        case PW_CHARGE_RATE:return id==PW_BATTERY || id==PW_CAPACITOR ? chargeRate(id) : -1;
        }
        if(!group(id))return -1;
        switch(key){
        case PW_FIELD:return shield(id);
        case PW_FIELD_RATING:return ratedField();
        case PW_FIELD_MAX:return fieldMax();
        case PW_SHARE:return sectorShare(id);
        case PW_REGEN:return side[id].regen;
        case PW_WEAPON:return weapon(id);
        case PW_BARRELS:return beam(id) ? 2 : 1;
        case PW_SHOT_COST:return cost(id);
        case PW_DAMAGE_SHIELD:return shot(id).shield;
        case PW_DAMAGE_HULL:return shot(id).hull;
        case PW_RELOAD:return side[id].reload;
        case PW_RELOAD_TIME:return cycle(id);
        case PW_FIRE_REASON:return ready(id);
        default:return -1;
        }
    }
};
} // namespace ship_power31
