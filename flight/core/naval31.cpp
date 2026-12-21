#include "naval_api.h"
#include "naval_state31.h"
#include "hull_api.h"
#include "ship_power31.h"
#include "globe.h"

// A drill owns its ships, clock and random stream. It never advances a
// voyage or a tactical turn. Coordinates are X,Z, +X bow, +Z starboard.
namespace naval31 {
using globe::pi;
using globe::degree;
using ship_power31::Plant;
static_assert(int(NAV_VESPER)==VESPER && int(NAV_SWIFT)==SWIFT && int(NAV_ARGOS)==ARGOS);
constexpr int stepMs=20, hz=1000/stepMs, limit=180*hz, escapeTicks=4*hz;
constexpr double dt=1./hz;
constexpr double clamp(double x,double low,double high){return x<low ? low : x>high ? high : x;}
constexpr double sq(double x){return x*x;}
constexpr double abs(double x){return x<0 ? -x : x;}
constexpr double towards(double x,double goal,double change){return x+clamp(goal-x,-change,change);}
inline double wrap(double x){
    // Called with bounded angles only, including user orders in ±2pi.
    while(x>pi)x-=2*pi;
    while(x<-pi)x+=2*pi;
    return x;
}
struct Vec {
    double x=0,z=0;
    Vec operator+(Vec v)const{return {x+v.x,z+v.z};}
    Vec operator-(Vec v)const{return {x-v.x,z-v.z};}
    Vec operator*(double k)const{return {x*k,z*k};}
    Vec right()const{return {-z,x};}
    double dot(Vec v)const{return x*v.x+z*v.z;}
    double length()const{return __builtin_sqrt(dot(*this));}
    Vec unit()const{double d=length();return d ? *this*(1/d) : Vec{1,0};}
    double angle()const{return globe::angle(z,x);}
};
inline Vec axis(double angle){
    auto h=globe::turn(wrap(angle));
    return {h.c,h.s};
}
inline int sector(double angle){
    int i=int(__builtin_floor((wrap(angle)+pi/4)/(pi/2)));
    return (i+4)%4;
}
constexpr bool broadside(int g){return g==NAV_RIGHT || g==NAV_LEFT;}
constexpr double arc(int g){return degree*(broadside(g) ? 58 : g==NAV_BOW ? 39 : 36);}
using ship_power31::Profile;
using ship_power31::profiles;
struct Battery {
    int shots=0,hits=0,launch=-1,impact=-1,side=-1;
    int target=0,struck=0; // the last impact may precede the current shot
    Vec from,to,at,velocity,hit;
    double duration=0,shield=0,hull=0;
    ship_power31::Shot payload{};
    bool flying=false;
};
struct Aim {
    Vec muzzle,lead;
    double range,velocity,flight,offset,spread,chance;
    int side;
    bool aligned,reachable;
};
struct Solution {
    int target;
    Aim aim;
};
struct Captain {
    int flank=NAV_LEFT,nextFire=0,nextTurn=0;
};
struct Ship {
    Captain captain;
    int kind=0,mode=NAV_HELM,group=NAV_BOW;
    Vec pos,velocity;
    double heading=0,yaw=0,rudder=0,throttle=0,course=0,thrust=0;
    Plant power{};
    Breaches breaches{};
    Battery battery[NAV_GROUPS];
    const Profile& model()const{return profiles[kind];}
    Vec forward()const{return axis(heading);}
    double center(int g)const{return wrap(heading+g*pi/2);}
    double targetSpeed()const{return model().speed*throttle;}
    double turnLimit()const{
        // At full ahead the same thrusters have less authority.
        return model().turn*(1-.28*clamp(velocity.length()/model().speed,0,1));
    }
    // Orthogonal half-width of the oriented ellipse projected on n.
    double support(Vec n,double angle)const{
        Vec f=axis(angle);
        return .5*__builtin_sqrt(sq(model().length*f.dot(n))+sq(model().width*f.right().dot(n)));
    }
    Aim aim(int g,const Ship& target)const{
        const double speed=power.velocity(g),range=power.range(g),bearing=center(g);
        Vec muzzle=pos+axis(bearing)*(.5*(broadside(g) ? model().width : model().length));
        // Constant-velocity intercept. The projectile is inertial after
        // launch, so a change of heading can still dodge a long shot.
        Vec d=target.pos-muzzle,v=target.velocity;
        double a=speed*speed-v.dot(v),b=d.dot(v);
        double t=a>0 ? (b+__builtin_sqrt(b*b+a*d.dot(d)))/a : 0;
        Vec lead=target.pos+v*t;
        double offset=wrap((lead-pos).angle()-bearing);
        Vec ray=(lead-muzzle).unit();
        double distance=(target.pos-pos).length();
        double drift=abs(yaw)/model().turn;
        double spread=2+distance*(.045+.032*drift+.014*abs(target.yaw)/target.model().turn);
        double future=target.heading+target.yaw*t;
        double size=target.support(ray.right(),future);
        int facing=sector((muzzle-lead).angle()-future);
        return {muzzle,lead,range,speed,t,offset,spread,100*clamp(size/spread,0,1),facing,
                abs(offset)<=arc(g),distance<=range};
    }
    bool manual()const{return mode==NAV_HELM || mode==NAV_DRIFT;}
    double turnDemand()const{
        if(manual())return rudder;
        double error=wrap(course-heading);
        // Start counter-steering before the bow crosses the intended course.
        double brake=__builtin_sqrt(2*model().spin*power.maneuverScale()*abs(error));
        double bound=clamp(brake,0,turnLimit());
        return clamp(error*2.6,-bound,bound)/turnLimit();
    }
    double demand()const{
        if(mode==NAV_DRIFT)return 0;
        return .68*abs(throttle)+
            .14*clamp((forward()*targetSpeed()-velocity).length()/model().speed,0,1);
    }
    double maneuverDemand(double order)const{
        // Keeping the helm over costs power. Straightening it also fires
        // the opposite pair until the angular momentum has been cancelled.
        const double scale=power.maneuverScale();
        if(!scale)return 0;
        const double error=abs(yaw-turnLimit()*order*scale);
        return clamp(error/(model().spin*scale*dt),abs(order),1);
    }
    void allocate(){power.allocate(dt,demand(),maneuverDemand(turnDemand()));}
    double jets()const{
        const double target=turnLimit()*turnDemand()*power.turnResponse();
        const double input=power.unit[PW_MANEUVER].input;
        return (target<yaw ? -1 : target>yaw ? 1 : yaw<0 ? -1 : 1)*input;
    }
    void move(double distance){
        const auto& p=model();
        const double order=turnDemand(),turn=maneuverDemand(order);
        // Sample torque before ticking down boosts. The last powered step
        // still receives the boosted impulse. At zero MW, yaw is conserved.
        const double response=power.tick(dt,demand(),distance,turn);
        const double goal=turnLimit()*order*response;
        const double moment=p.torque(response)*turn;
        const double drive=power.drive();
        yaw=towards(yaw,goal,moment*dt/p.inertia());
        heading=wrap(heading+yaw*dt);
        // A capped change in world velocity preserves the old track while
        // the bow swings. Reverse thrust has the same braking authority.
        // Current starvation limits acceleration. The pilot's
        // requested cruising speed must not become a braking order when
        // power is redirected to weapons. Keep boost, wear and refit limits.
        const double maximum=power.driveScale()*power.health(PW_DRIVE)*power.gain(PW_DRIVE);
        Vec error=forward()*(targetSpeed()*maximum)-velocity;
        double delta=error.length(),maxChange=mode==NAV_DRIFT ? 0 : p.acceleration*drive*dt;
        Vec impulse=delta>maxChange ? error*(maxChange/delta) : error;
        pos=pos+(velocity+impulse*.5)*dt;
        velocity=velocity+impulse;
        thrust=clamp(.32*abs(throttle)*drive+.68*impulse.length()/(p.acceleration*dt),0,1);
    }
};

double range(unsigned seed){return 222+((globe::hash(seed)>>1)%37);}
struct Duel {
    static constexpr int maxShips=4;
    Ship ships[maxShips];
    int opponents=1,selected=1;
    int orderedAt[NAV_GROUPS]={1,1,1,1};
    unsigned stream=0;
    int tick=0,remainder=0,result=NAV_IDLE,last=NAV_OK,escape=0;
    bool paused=false,autoFire=true;
    int heldGroups=0;
    int queued[NAV_GROUPS]{},count=0;

    bool alive(int id)const{return ships[id].power.hull()>0;}
    int targetOf(int id)const{return id ? 0 : selected;}
    double distanceTo(int id)const{return (ships[id].pos-ships[0].pos).length();}
    double distance()const{return distanceTo(selected);}
    int closest()const{
        int best=0;
        for(int i=1;i<=opponents;++i)
            if(alive(i) && (!best || distanceTo(i)<distanceTo(best)))best=i;
        return best;
    }
    double nearestRange()const{return distanceTo(closest());}
    static double closing(const Ship& a,const Ship& b){
        return (a.velocity-b.velocity).dot((b.pos-a.pos).unit());
    }
    static double clearance(const Ship& a,const Ship& b){
        Vec n=(b.pos-a.pos).unit();
        return a.support(n,a.heading)+b.support(n,b.heading);
    }
    double boardRange()const{return 18+clearance(ships[0],ships[selected]);}
    double escapeRange()const{return ships[0].power.hidden() ? 135 : 295;}
    static constexpr double dockSpeed=12; // m/s across both axes, including drift
    double relativeSpeed()const{return (ships[0].velocity-ships[selected].velocity).length();}
    bool canDock()const{
        return result==NAV_LIVE && ships[0].manual() && distance()<=boardRange() && relativeSpeed()<=dockSpeed;
    }
    bool canLeave()const{
        return result==NAV_LIVE && ships[0].manual() && escape==escapeTicks && nearestRange()>=escapeRange();
    }

    // Keep a disposable plot outside the save record. A copied ship runs
    // the same 20 ms integration (including queued energy, wear and boosts).
    // No collision, incoming shot or future order can be known in advance.
    struct Point {Vec pos;double heading;};
    mutable Point plot[21]{};
    mutable bool plotted=false;
    void predict()const{
        if(plotted)return;
        Ship s=ships[0];
        reserve(s.power);
        const double range=nearestRange();
        for(int i=0;i<=20;i++){
            if(i)for(int j=0;j<hz/5;++j)s.move(range);
            plot[i]={s.pos,s.heading};
        }
        plotted=true;
    }
    void start(unsigned seed,int player,int enemy,int amount=1,int second=0,int third=0){
        stream=globe::hash(seed);
        paused=true;
        result=NAV_LIVE;
        // Approach from either quarter. The player's bow is initially
        // inside the firing arc. A seed fixes deployment and AI doctrine.
        const int hand=(stream&1) ? 1 : -1;
        opponents=amount;
        ships[1].captain={hand>0 ? NAV_LEFT : NAV_RIGHT,95+int(stream%50),650+int(stream%300)};
        double range=naval31::range(seed);
        ships[0].kind=player;
        ships[1].kind=enemy;
        ships[0].pos={-range*.5,0};
        ships[1].pos={ range*.5,0};
        ships[0].heading=-hand*(8+int((stream>>7)%18))*degree;
        ships[1].heading=wrap(pi+hand*(21+int((stream>>12)%31))*degree);
        // Flankers approach from different bearings.
        // Each has its own heading, preferred broadside and firing cadence.
        if(opponents>1)ships[0].heading=-hand*5*degree;
        for(int i=2;i<=opponents;++i){
            auto& s=ships[i];
            int side=i==2 ? -hand : hand;
            double bearing=ships[0].heading+side*(i==2 ? 52 : 56)*degree;
            s.kind=i==2 ? second : third;
            s.pos=ships[0].pos+axis(bearing)*(range+(i==2 ? -15 : 12));
            s.heading=wrap(bearing+pi+side*49*degree);
            s.captain={side>0 ? NAV_LEFT : NAV_RIGHT,55+25*i,460+125*i};
        }
        for(auto& b:ships[0].battery)b.target=b.struck=1;
        for(int i=0;i<=opponents;++i){
            auto& s=ships[i];
            s.throttle=.45;
            s.velocity=s.forward()*s.targetSpeed();
            s.course=s.heading;
            s.power.start(s.kind);
            if(i)s.power.observe(distanceTo(i));
        }
        ships[0].power.observe(nearestRange());
        ships[0].power.balance();
        for(int i=0;i<=opponents;++i)ships[i].allocate();
    }
    bool armed(int g)const{return !(heldGroups&(1<<g));}
    bool pending(int g)const{
        for(int i=0;i<count;++i)if(queued[i]==g)return true;
        return false;
    }
    bool cancel(int g){
        for(int i=0;i<count;++i)if(queued[i]==g){
            --count;
            for(;i<count;++i)queued[i]=queued[i+1];
            return true;
        }
        return false;
    }
    bool available(const Solution& shot)const{
        return shot.aim.aligned && shot.aim.reachable && alive(shot.target) &&
               !ships[shot.target].power.hidden();
    }
    Solution solution(int id,int g)const{
        // The helm follows the selected ship. Each mount solves its own
        // intercept, shared by the preview, explicit orders and auto fire.
        const auto& self=ships[id];
        const bool fixed=!id && pending(g);
        const int focus=fixed ? orderedAt[g] : targetOf(id);
        Solution best{focus,self.aim(g,ships[focus])};
        if(id || fixed || opponents==1 || available(best))return best;
        double nearest=0;
        for(int i=1;i<=opponents;++i){
            if(i==focus || !alive(i) || ships[i].power.hidden())continue;
            double distance=distanceTo(i);
            if(best.target!=focus && distance>=nearest)continue;
            auto aim=self.aim(g,ships[i]);
            if(!aim.aligned || !aim.reachable)continue;
            best={i,aim};
            nearest=distance;
        }
        return best;
    }
    static int fromPower(int reason){return reason ? NAV_POWER+reason : NAV_OK;}
    int reserve(Plant& copy)const{
        // Dry-run the exact firing sequence. Paused boosts cannot spend
        // energy already committed to a salvo. Cancelling is free.
        for(int i=0;i<count;++i){
            int g=queued[i],why=copy.ready(g);
            if(why)return fromPower(why);
            copy.fire(g);
        }
        return NAV_OK;
    }
    int reason(int id,int g,const Solution& shot)const{
        if(result!=NAV_LIVE)return NAV_INACTIVE;
        if(!id && pending(g))return NAV_QUEUED;
        if(!alive(id) || !alive(shot.target))return NAV_INACTIVE;
        if(ships[shot.target].power.hidden())return NAV_HIDDEN;
        if(!shot.aim.aligned)return NAV_ARC;
        if(!shot.aim.reachable)return NAV_FAR;
        auto& self=ships[id];
        if(!id && count){
            Plant copy=self.power;
            int blocked=reserve(copy);
            if(blocked)return blocked;
            return fromPower(copy.ready(g));
        }
        return fromPower(self.power.ready(g));
    }
    void launch(int id,int g,int targetId,const Aim& aim){
        auto& s=ships[id];
        auto& b=s.battery[g];
        b.payload=s.power.shot(g);
        s.power.fire(g);
        ++b.shots;
        b.launch=tick;
        b.target=targetId;
        b.flying=true;
        b.from=b.at=aim.muzzle;
        // One deterministic lateral dispersion sample per committed shot.
        // Reopening a preview or changing the camera never consumes a roll.
        stream+=0x9e3779b9u;
        Vec ray=(aim.lead-b.at).unit();
        Vec target=aim.lead+ray.right()*(globe::random(stream)*aim.spread);
        b.velocity=(target-b.at).unit()*aim.velocity;
        b.duration=aim.flight;
        b.to=b.from+b.velocity*b.duration;
    }
    void batteries(){
        // Auto fire is a simulation decision. No orders, rolls or reservations
        // are generated by the HUD or while paused. An explicit volley on
        // resume has already paid its cost, even if aimed at another ship.
        auto& own=ships[0];
        if(!autoFire || own.power.hidden())return;
        // Priority is for this tick only. A gun that cannot fire does not
        // reserve future power against an otherwise ready battery.
        Solution flank[NAV_GROUPS]{};
        for(int g=0;g<NAV_GROUPS;++g){
            if(!armed(g) || own.battery[g].flying || own.power.side[g].reload)continue;
            const auto shot=solution(0,g);
            if(shot.target!=selected)flank[g]=shot;
            else if(!reason(0,g,shot))launch(0,g,shot.target,shot.aim);
        }
        // Every remaining mount can still fire on this exact tick. Check
        // both energy and peak again after each shot in mounting order.
        for(int g=0;g<NAV_GROUPS;++g){
            const auto& shot=flank[g];
            if(shot.target && !reason(0,g,shot))launch(0,g,shot.target,shot.aim);
        }
    }
    void resolve(Battery& b,Ship& target,Vec oldPosition){
        // Sweep every shot in the moving target's frame. A point test
        // could skip a narrow bow between ticks of a fast energy burst.
        const Vec forward=target.forward(),right=forward.right();
        const auto& m=target.model();
        auto local=[&](Vec p){return Vec{2*p.dot(forward)/m.length,2*p.dot(right)/m.width};};
        const Vec from=local(b.at-oldPosition),end=b.at+b.velocity*dt;
        const Vec delta=local(end-target.pos)-from;
        const double a=delta.dot(delta),c=from.dot(from)-1,d=delta.dot(from);
        double h=d*d-a*c;
        double fraction=c<=0 ? 0 : h<0 || !a ? 2 : (-d-__builtin_sqrt(h))/a;
        double elapsed=(tick-b.launch)*dt;
        if(fraction>=0 && fraction<=1){
            b.impact=tick;
            b.struck=b.target;
            b.hit=b.to=b.at+b.velocity*(dt*fraction);
            b.duration=elapsed-dt+dt*fraction;
            // Sectors intercept incoming directions in hull space. The
            // actual lateral contact is independent of shield assignment.
            b.side=sector((b.velocity*(-1)).angle()-target.heading);
            auto& p=target.power;
            double shield=p.shield(b.side),hp=p.hull();
            const auto before=p.rig;
            p.hit(b.side,b.payload);
            b.shield=shield-p.shield(b.side);
            b.hull=hp-p.hull();
            if(b.hull>0)target.breaches.hit(b.side,b.hull/p.hullMax(),before,p.rig);
            ++b.hits;
            b.flying=false;
        }else{
            b.at=end;
            if(elapsed+1e-10>=b.duration)b.flying=false;
        }
    }
    static void separate(Ship& a,Ship& b){
        Vec n=(b.pos-a.pos).unit();
        double overlap=clearance(a,b)+1-(b.pos-a.pos).length();
        if(overlap<=0)return;
        // Apply the separation and an inelastic impulse in inverse mass
        // proportion. A glancing pass preserves both tangential velocities.
        double share=b.model().mass/(a.model().mass+b.model().mass);
        double impulse=clamp(closing(a,b),0,1e3)*1.12;
        a.pos=a.pos-n*(overlap*share);
        b.pos=b.pos+n*(overlap*(1-share));
        a.velocity=a.velocity-n*(impulse*share);
        b.velocity=b.velocity+n*(impulse*(1-share));
    }
    void steer(){
        auto& s=ships[0];auto& enemy=ships[selected];
        Vec d=enemy.pos-s.pos;
        if(s.mode==NAV_AIM){
            auto aim=s.aim(s.group,enemy);
            s.course=wrap((aim.lead-s.pos).angle()-s.group*pi/2);
        }else if(s.mode==NAV_FLEE){
            s.course=wrap(d.angle()+pi);
            // Do not accelerate bow-first into pursuit while turning away.
            double outward=s.forward().dot(d.unit()*(-1));
            s.throttle=clamp(.24+1.15*outward,-.3,1);
        }else if(s.mode==NAV_CLOSE){
            double look=clamp((d.length()-boardRange())/s.model().speed,0,5);
            s.course=(d+enemy.velocity*look).angle();
            s.throttle=1;
        }
    }
    static bool groupArg(double a){return a>=0 && a<NAV_GROUPS && a==int(a);}
    int command(int cmd,double a,double b){
        if(result!=NAV_LIVE)return NAV_INACTIVE;
        auto& s=ships[0];
        plotted=false;
        switch(cmd){
        case NAV_AUTOFIRE:
            if((a!=0 && a!=1) || b!=0)return NAV_INVALID;
            autoFire=a!=0;
            if(!autoFire)count=0;
            break;
        case NAV_ARM:
            if(!groupArg(a) || (b!=0 && b!=1))return NAV_INVALID;
            if(b)heldGroups&=~(1<<int(a));
            else {
                heldGroups|=1<<int(a);
                cancel(int(a));
            }
            break;
        case NAV_TARGET:
            if(!(a>=1 && a<=opponents && int(a)==a && alive(int(a))))return NAV_INVALID;
            if(ships[int(a)].power.hidden())return NAV_HIDDEN;
            selected=int(a);
            break;
        case NAV_DOCK:
        case NAV_LEAVE:
            if(cmd==NAV_DOCK ? !canDock() : !canLeave())return NAV_INVALID;
            // Acknowledging a contact on pause cancels unlaunched orders.
            count=remainder=0;
            if(s.power.full())s.power.charging=false;
            paused=false;
            result=cmd==NAV_DOCK ? NAV_BOARDED : NAV_ESCAPED;
            return NAV_OK;
        case NAV_COAST:
            s.mode=NAV_DRIFT;
            s.throttle=0;
            break;
        case NAV_PAUSE:
            if(a!=0 && a!=1)return NAV_INVALID;
            if(!a){
                for(int i=0;i<count;++i){
                    int g=queued[i];
                    int id=orderedAt[g];
                    launch(0,g,id,s.aim(g,ships[id]));
                }
                count=0;
            }
            paused=a!=0;
            break;
        case NAV_THROTTLE:
            if(!(a>=-.3 && a<=1))return NAV_INVALID;
            s.throttle=a;
            if(s.mode==NAV_CLOSE || s.mode==NAV_FLEE || s.mode==NAV_DRIFT)s.mode=NAV_HELM;
            break;
        case NAV_RUDDER:
            if(!(a>=-1 && a<=1))return NAV_INVALID;
            s.rudder=a;
            if(!s.manual())s.mode=NAV_HELM;
            break;
        case NAV_COURSE:
            if(!(a>=-2*pi && a<=2*pi))return NAV_INVALID;
            s.course=wrap(a);s.mode=NAV_STEER;
            break;
        case NAV_TRACK:
            if(!groupArg(a))return NAV_INVALID;
            s.group=int(a);s.mode=NAV_AIM;
            break;
        case NAV_FIRE:{
            if(!groupArg(a))return NAV_INVALID;
            int g=int(a);
            auto shot=solution(0,g);
            int why=reason(0,g,shot);
            if(why)return why;
            if(paused){
                queued[count++]=g;
                orderedAt[g]=shot.target;
            }else launch(0,g,shot.target,shot.aim);
            break;
        }
        case NAV_CANCEL:{
            if(!groupArg(a))return NAV_INVALID;
            if(!cancel(int(a)))return NAV_EMPTY;
            break;
        }
        case NAV_ESCAPE:
            if(opponents>1)return NAV_INVALID;
            if(s.mode!=NAV_FLEE)escape=0;
            s.mode=NAV_FLEE;
            break;
        case NAV_BOARD:
            if(opponents>1)return NAV_INVALID;
            s.mode=NAV_CLOSE;
            break;
        case NAV_MANUAL:s.mode=NAV_HELM;s.rudder=0;break;
        case NAV_SHIELD:case NAV_EQUALIZE:
        case NAV_FOCUS:case NAV_PRIORITY:case NAV_BOOST:case NAV_CLOAK:case NAV_DISTRIBUTE:case NAV_CHARGE:{
            Plant candidate=s.power;
            int why=fromPower(candidate.order(cmd,a,b));
            if(why)return why;
            Plant copy=candidate;
            if(int conflict=reserve(copy))return conflict;
            s.power=candidate;
            break;
        }
        default:return NAV_INVALID;
        }
        // A paused shot may request priority for its refill in advance.
        // Cancelling the last such shot releases a still-full capacitor.
        if(!count && s.power.full())s.power.charging=false;
        if(!s.manual())s.rudder=0;
        if((!s.manual() && s.mode!=NAV_FLEE) || nearestRange()<escapeRange())escape=0;
        steer();
        s.allocate();
        return NAV_OK;
    }
    void captain(int id){
        auto& self=ships[id];const auto& target=ships[0];
        auto& ai=self.captain;
        int& flank=ai.flank;
        auto& p=self.power;
        if(target.power.hidden()){
            // Keep the last course without following the invisible helm.
            self.throttle=.35;
            return;
        }
        Vec d=target.pos-self.pos;
        double range=d.length();
        double bearing=d.angle();
        int near=sector(bearing-self.heading);
        if(tick%15==0){
            Vec unit=d.unit(),f=self.forward();
            p.order(NAV_FOCUS,.45*f.right().dot(unit),.45*f.dot(unit));
            if(tick>=ai.nextTurn){
                int opposite=flank==NAV_RIGHT ? NAV_LEFT : NAV_RIGHT;
                // Bring up a fresh shield and change ammunition after a
                // pass. An undamaged ship holds a productive broadside.
                int facing=sector(bearing+pi-target.heading);
                bool breaking=target.power.shield(facing)<12;
                bool prefer=(p.read(flank,PW_WEAPON)==PW_ENERGY)==breaking;
                if(p.shield(flank)+8<p.shield(opposite) || prefer)flank=opposite;
                ai.nextTurn=tick+720;
            }
            if(tick && tick%150==0){
                bool exposed=p.shield(near)<10;
                p.order(NAV_PRIORITY,exposed ? PW_SHIELD : PW_CAPACITOR,0);
                if(exposed)p.order(NAV_BOOST,PW_SHIELD,0);
                else if(p.read(PW_CAPACITOR,PW_CHARGE)>35 && near==flank)
                    p.order(NAV_BOOST,PW_GUN_BOW+flank,0);
            }
            // Spiral in at long range, coast across the bow in close
            // quarters. Don't point the guns at where the target was.
            double preferred=self.kind==NAV_SWIFT || self.kind==NAV_NEEDLE ? 120 : 168;
            double lead=clamp(range/self.model().speed*.35,0,4);
            double off=clamp(90+(preferred-range)*.43,16,130)*degree;
            self.course=wrap((d+target.velocity*lead).angle()+(flank==NAV_RIGHT ? -off : off));
            self.mode=NAV_STEER;
            self.group=flank;
            self.throttle=.45+clamp((range-242)/400,0,.4)+clamp((108-range)/150,0,.2);
        }
        if(tick<ai.nextFire || tick%5)return;
        // Hold the capacitor for a broadside when nearly on target.
        int groups[]={flank,flank==NAV_RIGHT ? NAV_LEFT : NAV_RIGHT,NAV_BOW,NAV_STERN};
        for(int g:groups){
            auto aim=self.aim(g,target);
            if(reason(id,g,{0,aim}))continue;
            if(!broadside(g) && abs(self.aim(flank,target).offset)<arc(flank)+12*degree &&
                p.read(flank,PW_RELOAD)<.6)continue;
            launch(id,g,0,aim);
            // The leader keeps duel cadence. Wingmen take more time to
            // line up follow-up salvos, leaving room to shift shield power.
            ai.nextFire=tick+(id==1 ? hz : opponents==2 ? 4*hz : 53*hz/10);
            break;
        }
    }
    void advance(){
        plotted=false;
        steer();
        batteries();
        for(int i=1;i<=opponents;++i)if(alive(i))captain(i);
        Vec previous[maxShips];
        const double nearest=nearestRange();
        for(int i=0;i<=opponents;++i)previous[i]=ships[i].pos;
        for(int i=0;i<=opponents;++i)if(alive(i))
            ships[i].move(i ? (previous[i]-previous[0]).length() : nearest);
        for(int i=0;i<opponents;++i)if(alive(i))
            for(int j=i+1;j<=opponents;++j)if(alive(j))separate(ships[i],ships[j]);
        ++tick;
        auto& own=ships[0];
        own.power.observe(nearestRange());
        for(int i=1;i<=opponents;++i)if(alive(i))ships[i].power.observe(distanceTo(i));
        // A launched salvo survives its gunner. It cannot change target when
        // the pilot switches sights or automatically acquires a survivor.
        for(int i=0;i<=opponents;++i)for(auto& b:ships[i].battery)if(b.flying){
            if(alive(b.target))resolve(b,ships[b.target],previous[b.target]);
            else b.flying=false;
        }
        int survivor=closest();
        if(survivor && !alive(selected))selected=survivor;
        // The closest pursuer may have just died. Its detection radius
        // must no longer affect the cloak or the escape countdown.
        if(opponents>1 && survivor)own.power.observe(distanceTo(survivor));
        if((own.manual() || own.mode==NAV_FLEE) && distanceTo(survivor)>=escapeRange()){
            if(escape<escapeTicks)++escape;
        }else escape=0;
        bool lost=!alive(0),won=!survivor;
        if(lost || won)result=lost ? won ? NAV_DRAW : NAV_DEFEAT : NAV_VICTORY;
        else if(own.mode==NAV_CLOSE && distance()<=boardRange())result=NAV_BOARDED;
        else if(own.mode==NAV_FLEE && escape>=escapeTicks)result=NAV_ESCAPED;
        else if(tick>=limit)result=NAV_DRAW;
        if(result!=NAV_LIVE)remainder=0;
        else {
            steer();
            for(int i=0;i<=opponents;++i)if(alive(i))ships[i].allocate();
        }
    }
    int incoming(int g)const{
        int warning=0;
        for(int i=1;i<=opponents;++i)for(const auto& b:ships[i].battery){
            if(b.side==g && b.impact>=0 && tick-b.impact<hz)return 2;
            if(b.flying && sector((b.velocity*(-1)).angle()-ships[0].heading)==g)warning=1;
        }
        return warning;
    }
    double read(int id,int g,int key)const{
        if(key>=NAV_PLOT_X && key<=NAV_PLOT_HEADING){
            if(id || unsigned(g)>20 || result!=NAV_LIVE)return -1;
            predict();
            const auto& q=plot[g];
            return key==NAV_PLOT_X ? q.pos.x : key==NAV_PLOT_Z ? q.pos.z : q.heading;
        }
        if(unsigned(id)>unsigned(opponents) || unsigned(g)>=NAV_GROUPS)return -1;
        if(key==NAV_RESULT)return result;
        if(key==NAV_LAST)return last;
        if(result==NAV_IDLE)return -1;
        const auto& s=ships[id];const auto& focus=ships[targetOf(id)];
        const int contact=id ? id : selected;
        const auto& b=s.battery[g];const auto& p=s.model();
        switch(key){
        case NAV_AUTO_ENABLED:return id ? -1 : autoFire;
        case NAV_ARMED:return id ? -1 : armed(g);
        case NAV_ELAPSED_MS:return tick*stepMs+remainder;
        case NAV_PAUSED:return paused;
        case NAV_SECONDS:return tick*dt;
        case NAV_LIMIT:return limit*dt;
        case NAV_DISTANCE:return distanceTo(contact);
        case NAV_CLOSING:return closing(ships[0],ships[contact]);
        case NAV_OPPONENTS:return opponents;
        case NAV_SELECTED:return selected;
        case NAV_CLOSEST:return closest();
        case NAV_PURSUING:return alive(contact) && distanceTo(contact)<escapeRange();
        case NAV_QUEUED_TARGET:return !id && pending(g) ? orderedAt[g] : -1;
        case NAV_SHOT_TARGET:return b.shots ? b.target : -1;
        case NAV_HIT_TARGET:return b.hits ? b.struck : -1;
        case NAV_ESCAPE_RANGE:return escapeRange();
        case NAV_ESCAPE_TIME:return escape*dt;
        case NAV_ESCAPE_NEED:return escapeTicks*dt;
        case NAV_BOARD_RANGE:return boardRange();
        case NAV_BOARD_GAP:return distance()-boardRange();
        case NAV_RELATIVE_SPEED:return relativeSpeed();
        case NAV_DOCK_SPEED:return dockSpeed;
        case NAV_CAN_DOCK:return canDock();
        case NAV_CAN_LEAVE:return canLeave();
        case NAV_HULL:return s.kind;
        case NAV_LENGTH:return p.length;
        case NAV_WIDTH:return p.width;
        case NAV_MASS:return p.mass;
        case NAV_X:return s.pos.x;
        case NAV_Z:return s.pos.z;
        case NAV_VX:return s.velocity.x;
        case NAV_VZ:return s.velocity.z;
        case NAV_HEADING:return s.heading;
        case NAV_YAW:return s.yaw;
        case NAV_YAW_MAX:return s.turnLimit()*s.power.availableTurn();
        case NAV_JETS:return s.jets();
        case NAV_INCOMING:return id ? -1 : incoming(g);
        case NAV_ACCELERATION:return p.acceleration;
        case NAV_SPEED:return s.velocity.dot(s.forward());
        case NAV_PATH_SPEED:return s.velocity.length();
        case NAV_MAX_SPEED:return p.speed;
        case NAV_TARGET_SPEED:return s.targetSpeed();
        case NAV_THROTTLE_SET:return s.throttle;
        case NAV_RUDDER_SET:return s.rudder;
        case NAV_TURN_DEMAND:return s.turnDemand();
        case NAV_THRUST:return s.thrust;
        case NAV_MODE:return s.mode;
        case NAV_TARGET_HEADING:return s.manual() ? s.heading : s.course;
        case NAV_TRACK_GROUP:return id || s.mode==NAV_AIM ? s.group : -1;
        case NAV_BEARING:return (focus.pos-s.pos).angle();
        case NAV_RELATIVE:return wrap((focus.pos-s.pos).angle()-s.heading);
        case NAV_CENTER:return s.center(g);
        case NAV_HALF_ARC:return arc(g);
        case NAV_RANGE:return s.power.range(g);
        case NAV_SHOT_VELOCITY:return s.power.velocity(g);
        case NAV_PENDING:return !id && pending(g);
        case NAV_RESERVED:{
            double sum=0;
            if(!id)for(int i=0;i<count;++i)sum+=s.power.read(queued[i],PW_SHOT_COST);
            return sum;
        }
        case NAV_SHOTS:return b.shots;
        case NAV_HITS:return b.hits;
        case NAV_BREACH:return s.breaches.side[g]/10000.;
        case NAV_SHOT_AGE:return b.shots ? (tick-b.launch)*dt : -1;
        case NAV_FROM_X:return b.from.x;
        case NAV_FROM_Z:return b.from.z;
        case NAV_TO_X:return b.to.x;
        case NAV_TO_Z:return b.to.z;
        case NAV_DURATION:return b.duration;
        case NAV_SALVO_FLYING:return b.flying;
        case NAV_HIT_AGE:return b.hits ? (tick-b.impact)*dt : -1;
        case NAV_HIT_SECTOR:return b.side;
        case NAV_HIT_X:return b.hit.x;
        case NAV_HIT_Z:return b.hit.z;
        case NAV_HIT_SHIELD:return b.shield;
        case NAV_HIT_HULL:return b.hull;
        }
        const auto shot=solution(id,g);
        const auto& t=ships[shot.target];
        const auto& aim=shot.aim;
        switch(key){
        case NAV_AIM_TARGET:return result==NAV_LIVE && alive(id) && available(shot) ? shot.target : -1;
        case NAV_OFFSET:return aim.offset;
        case NAV_IN_ARC:return aim.aligned;
        case NAV_IN_RANGE:return aim.reachable;
        case NAV_LEAD_X:return aim.lead.x;
        case NAV_LEAD_Z:return aim.lead.z;
        case NAV_FLIGHT:return aim.flight;
        case NAV_SECTOR:return aim.side;
        case NAV_CHANCE:return available(shot) ? aim.chance : 0;
        case NAV_REASON:return reason(id,g,shot);
        case NAV_PROJECTION_SHIELD:
        case NAV_PROJECTION_HULL:{
            // Preview the current shield split using the same absorption,
            // armour and subsystem logic without committing any damage.
            Plant copy=t.power;
            copy.hit(aim.side,s.power.shot(g));
            return key==NAV_PROJECTION_SHIELD ? t.power.shield(aim.side)-copy.shield(aim.side)
                                              : t.power.hull()-copy.hull();
        }
        default:return -1;
        }
    }
};
#include "naval_state31.inc"
} // namespace naval31

int startNaval(unsigned seed,int hull,int enemy){
    return startNavalGroup(seed,hull,1,enemy,0,0);
}
int startNavalGroup(unsigned seed,int hull,int count,int first,int second,int third){
    if(count<1 || count>=naval31::Duel::maxShips || unsigned(hull)>=NAV_HULLS ||
       unsigned(first)>=NAV_HULLS || (count>=2 && unsigned(second)>=NAV_HULLS) ||
       (count>=3 && unsigned(third)>=NAV_HULLS))return 0;
    naval31::training=true;
    naval31::drill=naval31::Duel{};
    naval31::drill.start(seed,hull,first,count,second,third);
    return 1;
}
int navalOrder(int order,double a,double b){
    auto& d=naval31::current();
    d.last=d.command(order,a,b);
    return d.last==NAV_OK;
}
int navalStep(int milliseconds){
    auto& d=naval31::current();
    if(d.result!=NAV_LIVE || unsigned(milliseconds)>1000)return 0;
    if(d.paused)return 1;
    d.remainder+=milliseconds;
    while(d.remainder>=naval31::stepMs){
        d.remainder-=naval31::stepMs;
        d.advance();
    }
    return 1;
}
double readNaval(int ship,int group,int key){
    return naval31::current().read(ship,group,key);
}
double readPower(int ship,int id,int key){
    const auto& d=naval31::current();
    if(unsigned(ship)>unsigned(d.opponents) || d.result==NAV_IDLE)return -1;
    const auto& p=d.ships[ship].power;
    if(key==PW_SALVO_TIME || key==PW_CHARGE_TIME || key==PW_PEAK_TIME ||
       key==PW_USABLE_PEAK || key==PW_CHARGE_DELTA){
        if(unsigned(id)>=PW_SLOTS)return -1;
        ship_power31::Plant copy=p;
        if(!ship && d.reserve(copy))return -1;
        if(key==PW_USABLE_PEAK)return copy.usablePeak();
        if(key==PW_CHARGE_DELTA)return copy.chargeDelta(id);
        return copy.readyTime(key,id);
    }
    if(!ship && d.count && key==PW_BOOST_REASON && unsigned(id)<PW_SLOTS){
        // A boost changes the peak available to a queued salvo, including
        // when boosting the very gun that is about to fire.
        ship_power31::Plant copy=p;
        if(int why=copy.order(NAV_BOOST,id,0))return why;
        int blocked=d.reserve(copy);
        return blocked ? blocked-NAV_POWER : PW_OK;
    }
    return p.read(id,key);
}
