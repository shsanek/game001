// Inside naval31. The pending voyage remains authoritative for both
// hulls, installed models, grades, serial, direction and initial condition.
static Duel drill,campaign,candidate;
static bool training=true;
static Duel& current(){return training ? drill : campaign;}
void clear(){campaign=Duel{};training=false;}
int result(){return campaign.result;}
void resume(){training=false;}
bool begin(const Contact& contact){
    if(result()!=NAV_IDLE || !contact.rig.valid() || unsigned(contact.enemy)>=NAV_HULLS)return false;
    Duel d{};
    d.start(contact.seed,contact.rig.kind,contact.enemy);
    if(!d.ships[0].power.start(contact.rig,contact.integrity*.01))return false;
    d.ships[0].power.observe(d.distance());
    d.ships[0].power.balance();
    d.ships[0].allocate();
    campaign=d;
    resume();
    return true;
}
static int percent(double fraction){
    if(fraction<=0)return 0;
    int points=int(fraction*100+1.e-9);
    return points>0 ? points : 1;
}
const Breaches& impacts(int ship){return campaign.ships[ship].breaches;}
int remaining(){
    const auto& p=campaign.ships[0].power;
    return percent(p.hull()/p.hullMax());
}
ship_power31::Rig fittings(){
    auto rig=campaign.ships[0].power.rig;
    // Match the yard's thousandths exactly, including a barely functional
    // slot. Repeated loading, estimation or refitting never heals a breach.
    for(auto& part:rig.part)if(part.condition>0)
        part.condition=clamp(__builtin_floor(part.condition*1000+1.e-8),1,100000)/1000.;
    return rig;
}

// All scalars use little endian words, including the two 32-bit halves
// of binary64. No padding, bool bit patterns or pointers enter the file.
struct Codec {
    unsigned char* out;
    const unsigned char* in;
    int pos=0;
    bool ok=true;
    void operator()(unsigned& n){
        if(in)n=0;
        for(int i=0;i<32;i+=8){
            if(in)n|=unsigned(in[pos])<<i;
            else out[pos]=static_cast<unsigned char>(n>>i);
            ++pos;
        }
    }
    void operator()(int& value){unsigned n=unsigned(value);(*this)(n);value=int(n);}
    void operator()(bool& value){unsigned n=value;(*this)(n);if(n>1)ok=false;value=n!=0;}
    void operator()(double& value){
        unsigned long long bits;
        __builtin_memcpy(&bits,&value,8);
        unsigned low=unsigned(bits),high=unsigned(bits>>32);
        (*this)(low);(*this)(high);
        bits=low|(static_cast<unsigned long long>(high)<<32);
        __builtin_memcpy(&value,&bits,8);
        if(!(abs(value)<=20000))ok=false;
    }
};
template<class Visit> constexpr void fields(Visit v,Contact& c,Duel& d,Layout layout=Layout::Current){
    const bool legacy=layout!=Layout::Current;
    const int slots=legacy ? PW_MANEUVER : PW_SLOTS;
    v(c.seed);v(c.serial);v(c.enemy);v(c.defence);v(c.integrity);v(c.rig.kind);
    for(int i=0;i<slots;++i){auto& p=c.rig.part[i];v(p.model);v(p.grade);v(p.condition);}
    v(d.stream);v(d.tick);v(d.remainder);v(d.result);v(d.last);v(d.escape);v(d.paused);
    for(int& g:d.queued)v(g);
    auto& ai=d.ships[1].captain;
    v(d.count);v(ai.flank);v(ai.nextFire);v(ai.nextTurn);
    auto point=[&](Vec& a){v(a.x);v(a.z);};
    // Only the two campaign ships are serialized. Target ids are implicit.
    for(int id=0;id<2;++id){
        auto& s=d.ships[id];
        v(s.mode);v(s.group);point(s.pos);point(s.velocity);
        v(s.heading);v(s.yaw);v(s.rudder);v(s.throttle);v(s.course);v(s.thrust);
        auto& p=s.power;
        for(int i=0;i<slots;++i)v(p.rig.part[i].condition);
        for(int i=0;i<slots;++i){
            auto& u=p.unit[i];
            v(u.boost);v(u.wait);v(u.request);v(u.input);v(u.trigger.left);v(u.trigger.power);
        }
        for(auto& a:p.side){
            v(a.field);v(a.share);v(a.regen);v(a.required);v(a.reload);v(a.salvo.left);v(a.salvo.power);
        }
        v(p.integrity);v(p.battery);v(p.capacitor);v(p.discharge);v(p.recovery);
        v(p.right);v(p.forward);v(p.response);v(p.driveDemand);v(p.heat);v(p.cloakWait);
        if(!legacy)v(p.turnDemand);
        // Manual sector weights already fit in side[].share. Older records
        // carry the focus vector and leave the manual bit clear.
        // Hold bits belong only to the player. Their absence in older
        // encounters means every battery is armed. The word count and
        // validation of enemy and legacy priorities are unchanged.
        const int chargeFlag=layout==Layout::Fixed66 ? 0 : 1<<8;
        constexpr int sectorFlag=1<<10;
        const int holdFlag=id || legacy ? 0 : 1<<11;
        constexpr int groupShift=12;
        const int groupFlags=id || legacy ? 0 : ((1<<NAV_GROUPS)-1)<<groupShift;
        int priority=p.priority|(p.charging ? chargeFlag : 0)|(p.manualShields ? sectorFlag : 0)
                     |(d.autoFire ? 0 : holdFlag)|((d.heldGroups<<groupShift)&groupFlags);
        v(p.cloaked);v(priority);v(p.revealed);
        p.charging=priority&chargeFlag;
        p.manualShields=priority&sectorFlag;
        if(!id){
            d.autoFire=!(priority&holdFlag);
            d.heldGroups=(priority&groupFlags)>>groupShift;
        }
        p.priority=priority&~(chargeFlag|sectorFlag|holdFlag|groupFlags);
        if(layout==Layout::Fixed66){
            for(auto& share:p.split)share=0;
        }else for(auto& share:p.split)v(share);
        for(auto& b:s.battery){
            v(b.shots);v(b.hits);v(b.launch);v(b.impact);v(b.side);
            point(b.from);point(b.to);point(b.at);point(b.velocity);point(b.hit);
            v(b.duration);v(b.shield);v(b.hull);
            v(b.payload.weapon);v(b.payload.shield);v(b.payload.hull);v(b.flying);
        }
    }
}
constexpr int sizeOfRecord(Layout layout=Layout::Current){
    int n=0;
    Contact c{};Duel d{};
    fields([&](auto& x){n+=sizeof(x)==8 ? 8 : 4;},c,d,layout);
    return n;
}
static_assert(sizeOfRecord()<=maxBytes);
static_assert(sizeOfRecord(Layout::Grid66)-sizeOfRecord(Layout::Fixed66)==48);
int bytes(Layout layout){
    if(layout==Layout::Fixed66)return sizeOfRecord(Layout::Fixed66);
    return layout==Layout::Grid66 ? sizeOfRecord(Layout::Grid66) : sizeOfRecord();
}
void save(unsigned char* dest,const Contact& contact){
    auto c=contact;
    Codec write{dest,nullptr};
    fields([&](auto& value){write(value);},c,campaign);
}
static bool validShip(Ship& s,const ship_power31::Rig& start,int hp,int tick){
    using namespace ship_power31;
    const auto& p=s.power;
    auto in=[](double n,double high){return n>=0 && n<=high+1.e-8;};
    auto pulse=[&](Pulse x){return in(x.left,pulseTime) && in(x.power,200) && (!x.left==!x.power);};
    if(unsigned(s.mode)>NAV_DRIFT || (s.mode==NAV_DRIFT && s.throttle) ||
       !group(s.group) || abs(s.heading)>pi || abs(s.course)>pi ||
       abs(s.rudder)>1 || s.throttle<-.3 || s.throttle>1 || !in(s.thrust,1) || abs(s.yaw)>2 ||
       s.velocity.length()>80 || s.pos.length()>11000 || !p.rig.valid() ||
       !in(p.integrity,hp*.01*p.hullMax()) || !in(p.battery,p.capacity(PW_BATTERY)) ||
       !in(p.capacitor,p.capacity(PW_CAPACITOR)) || !in(p.discharge,40) || !in(p.recovery,recoveryTime) ||
       !in(sq(p.right)+sq(p.forward),1) || !in(p.response,1.35*1.18) || !in(p.driveDemand,1) || !in(p.turnDemand,1) ||
       !in(p.heat,16) || !in(p.cloakWait,8) || unsigned(p.revealed)>PW_DESTROYED ||
       (p.priority!=PW_DRIVE && p.priority!=PW_CLOAK && p.priority!=PW_CAPACITOR && p.priority!=PW_SHIELD) ||
       (p.cloaked && (!p.health(PW_CLOAK) || p.cloakWait || p.distance<=p.cloakRange() || !p.cloakLeft())))return false;
    for(int i=0;i<PW_SLOTS;++i){
        const auto& u=p.unit[i];
        if(p.rig.part[i].condition>start.part[i].condition || !in(u.boost,boosts[i].time) ||
           !in(u.wait,boosts[i].wait) || (u.boost && !p.health(i)) || !pulse(u.trigger) ||
           !in(u.request,100) || !in(u.input,u.request))return false;
    }
    if(p.divided()){
        if(p.priority!=PW_DRIVE && p.priority!=PW_CLOAK)return false;
        for(auto share:p.split)if(!in(share,100))return false;
        if(abs(p.split[0]+p.split[1]+p.split[2]-100)>1.e-8)return false;
    }
    Plant check=p;
    if(p.manualShields){
        if(p.right || p.forward)return false;
        double sum=0;
        for(const auto& a:p.side){
            if(a.share<0 || a.share>1)return false;
            sum+=a.share;
        }
        if(abs(sum-1)>1.e-10)return false;
    }else check.focus(p.right,p.forward);
    for(int i=0;i<NAV_GROUPS;++i){
        const auto& a=p.side[i];const auto& b=s.battery[i];
        if(!in(a.field,p.fieldMax()) || abs(check.side[i].share-a.share)>1.e-8 || !in(a.regen,20) ||
           !in(a.required,32) || !in(a.reload,6) || !pulse(a.salvo) ||
           unsigned(b.shots)>unsigned(tick+1) || unsigned(b.hits)>unsigned(b.shots) ||
           b.launch< -1 || b.launch>tick || b.impact< -1 || b.impact>tick ||
           (b.launch>=0)!=bool(b.shots) || (b.impact>=0)!=bool(b.hits) ||
           (b.hits ? !group(b.side) : b.side!=-1) || !in(b.duration,2) || !in(b.shield,100) || !in(b.hull,100) ||
           !in(b.payload.shield,80) || !in(b.payload.hull,80) || b.velocity.length()>600 ||
           (b.shots && b.payload.weapon!=p.weapon(i)) ||
           (b.flying && (!b.shots || b.hits==b.shots || !b.payload.hull || !b.payload.shield ||
              abs(b.velocity.length()-p.velocity(i))>1.e-6 || (tick-b.launch)*dt>=b.duration+1.e-8)))return false;
    }
    return true;
}
bool stage(const unsigned char* src,const Contact& contact,Layout layout,const Breaches* impacts){
    const bool legacy=layout!=Layout::Current;
    if(unsigned(contact.enemy)>=NAV_HULLS || !contact.rig.valid())return false;
    auto& d=candidate;
    d=Duel{};
    d.start(contact.seed,contact.rig.kind,contact.enemy);
    d.ships[0].power.rig=contact.rig;
    Contact c{};
    // Version 66 carries ten slots. Preserve both installed kits and
    // assign only the missing pair from each hull's factory equipment.
    c.rig=ship_power31::Rig::standard(contact.rig.kind);
    Codec read{nullptr,src};
    fields([&](auto& value){read(value);},c,d,layout);
    if(!read.ok || c.seed!=contact.seed || c.serial!=contact.serial || c.enemy!=contact.enemy ||
       c.defence!=contact.defence || c.integrity!=contact.integrity || c.rig.kind!=contact.rig.kind)return false;
    for(int i=0;i<PW_SLOTS;++i){
        auto a=c.rig.part[i],b=contact.rig.part[i];
        if(a.model!=b.model || a.grade!=b.grade || a.condition!=b.condition)return false;
    }
    const auto& ai=d.ships[1].captain;
    if(unsigned(d.tick)>limit || unsigned(d.remainder)>=stepMs || unsigned(d.escape)>escapeTicks || d.escape>d.tick ||
       unsigned(d.count)>NAV_GROUPS || unsigned(d.last)>NAV_POWER+PW_DESTROYED || !broadside(ai.flank) ||
       unsigned(ai.nextTurn)>unsigned(d.tick+950) || unsigned(ai.nextFire)>unsigned(d.tick+145) ||
       (d.count && !d.paused) || d.distance()<1 ||
       (d.escape && !d.ships[0].manual() && d.ships[0].mode!=NAV_FLEE))return false;
    unsigned stream=globe::hash(contact.seed);
    const auto opponent=ship_power31::Rig::standard(c.enemy);
    for(int i=0;i<2;++i){
        auto& s=d.ships[i];
        s.power.distance=d.distance();
        if(!validShip(s,i ? opponent : c.rig,i ? 100 : c.integrity,d.tick))return false;
        if(s.power.manualShields && (i || legacy))return false;
        if(legacy)s.allocate();
        if(s.power.charging && (i || !s.power.health(PW_CAPACITOR) || (!d.count && s.power.full())))return false;
        for(auto& b:s.battery)stream+=b.shots*0x9e3779b9u;
    }
    for(int id=0;id<2;++id){
        const auto& p=d.ships[id].power;
        int hits=0;
        for(auto& b:d.ships[1-id].battery)hits+=b.hits;
        const double initial=id ? 1 : c.integrity*.01;
        if(!hits && p.hull()!=initial*p.hullMax())return false;
        auto& marks=d.ships[id].breaches;
        if(impacts){
            marks=impacts[id];
            if(!marks.plausible() || !marks.valid(initial-p.hull()/p.hullMax(),&p.rig))return false;
            const auto& start=id ? opponent : c.rig;
            for(int i=0;i<PW_SLOTS;++i)if(marks.part[i] &&
                marks.part[i]>Breaches::loss(start.part[i].condition-p.rig.part[i].condition)+hits)return false;
            for(auto& b:d.ships[1-id].battery)
                if(b.hits && b.hull>0 && marks.side[b.side]+1<Breaches::loss(1000*b.hull/p.hullMax()))return false;
        }else{
            // v66 and v68 only knew the last contact of each battery.
            // Retain these confirmed holes. Earlier hit locations are unknown.
            for(auto& b:d.ships[1-id].battery)if(b.hits && b.hull>0)
                marks.hit(b.side,b.hull/p.hullMax(),p.rig,p.rig);
            if(!marks.valid(initial-p.hull()/p.hullMax()))return false;
        }
    }
    auto& own=d.ships[0];
    for(int i=0;i<d.count;++i){
        int g=d.queued[i];
        if(unsigned(g)>=NAV_GROUPS)return false;
        auto a=own.aim(g,d.ships[1]);
        if(!a.aligned || !a.reachable)return false;
    }
    auto p=own.power;
    if(d.stream!=stream || d.reserve(p))return false;
    const bool lost=!p.hull(),won=!d.ships[1].power.hull();
    if(lost || won)return d.result==(lost ? won ? NAV_DRAW : NAV_DEFEAT : NAV_VICTORY) && d.tick && !d.paused && !d.remainder;
    if(d.escape && own.manual() && d.distance()<d.escapeRange())return false;
    if(d.result==NAV_LIVE)return d.tick<limit && (own.manual() || d.escape<escapeTicks);
    if(!d.tick || d.paused || d.remainder)return false;
    if(d.result==NAV_BOARDED)return d.distance()<=d.boardRange() &&
        (own.mode==NAV_CLOSE || (own.manual() && d.relativeSpeed()<=d.dockSpeed));
    if(d.result==NAV_ESCAPED)return d.escape==escapeTicks;
    return d.result==NAV_DRAW && d.tick==limit;
}
void commit(){campaign=candidate;resume();}
