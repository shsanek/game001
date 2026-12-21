// Included after world::Clock. The current chart is not necessarily the
// issuer's chart, even when the local number of a port happens to match.
namespace jobs {
using namespace geography;
using world::Clock;

#include "route_risk.inc"
#include "dropzone30.inc"
#include "local31.inc"

static_assert(number(~0u/world::day,allTowns*kinds-1)<downloadOffset);
static_assert(downloadOffset+(~0u/world::day+1)*towns<shuttleOffset);
static_assert(shuttleOffset+(~0u/world::day+1)*towns<shiftOffset);
static_assert(shiftOffset+(~0u/world::day+1)*towns<salvageOffset);
static_assert(salvageOffset+(~0u/world::day+1)*towns<urbanOffset);
static_assert(urbanOffset+(~0u/world::day+1)*towns<0x7fffffff);

static int today(const Clock& clock){return int(clock.ticks/world::day);}

static double waypointPosition(const Clock& clock,int goal,int key){
    const int system=systemOf(goal),n=localOf(goal);
    if(((goal>>8)&255)==SIGNAL){
        if(system!=clock.cluster.here || key==JOB_Y)return -1;
        const auto p=chart::signal(orbit::state.seed,n);
        return key==JOB_X ? p.x : p.z;
    }
    const auto& map=clock.cluster.atlas[system].map;
    bool fleet=((goal>>8)&255)==FLEET;
    auto p=fleet ? map.routes[n].base : position(map.ports[ground::parent(goal)]);
    if(!fleet && clock.ground.active() && system==clock.cluster.here &&
       ground::parent(goal)==clock.ground.map.planet){
        const auto point=clock.ground.map.towns[ground::town(goal)].pos;
        return key==JOB_X ? point.x : key==JOB_Y ? point.y : point.z;
    }
    if(key==JOB_Y)return -1;
    if(fleet && clock.cluster.local[system].fleet.band[n].visible)
        p=clock.cluster.local[system].fleet.band[n].pos;
    return key==JOB_X ? p.x : p.z;
}

#include "stories.inc"

// Stage 11 test postings, independent of K3/K4 and the generation of free
// patrols. Retrieve stolen property, carry a sealed parcel, recover an archive.
namespace fixture {
constexpr int combat=1,economy=1;
constexpr int costs[]={0,40,75,120,155,185,225,260,300,340,380,420,460};
constexpr int resources[]={80,40,120,125,110,130,200,125,160};
constexpr int price(int kind,double distance){
    return kind==JOB_HUNT ? 400 : kind==JOB_DELIVERY ? 100+int(distance*3) : 600;
}
static int destination(const Clock& clock,int client,int kind,unsigned key,bool old=false){
    int system=systemOf(client),port=localOf(client);
    if(ground::satellite(client)){
        // Two distinct local tasks. The capital is a shared port, so an
        // archive collected there can also be taken from orbit.
        const int from=ground::town(client);
        const int planet=ground::parent(client);
        if(kind==JOB_ARCHIVE)return ground::uid(system,planet,0);
        if(old)return ground::uid(system,planet,1+(from+int(key%2))%3);
        const auto& area=ground::generate(clock.cluster.atlas[system].map,planet);
        // Favour neighbours but include longer hauls and isolated ports.
        unsigned choices=area.towns[from].neighbors&~1u;
        if(!choices || key%4==0)choices=((1u<<area.size)-1)&~(1u|(1u<<from));
        int skip=int(mix(key)%__builtin_popcount(choices));
        while(skip-->0)choices&=choices-1;
        return area.id(__builtin_ctz(choices));
    }
    if(kind==JOB_ARCHIVE){
        int remote=(system+1+int(key%(stars-1)))%stars;
        return clock.cluster.atlas[remote].map.uid(TILE,int(mix(key)%chart::portCount));
    }
    const auto& map=clock.cluster.atlas[system].map;
    int stops[chart::portCount]{},n=0;
    for(int i=0;i<map.laneCount;i++){
        auto edge=map.lanes[i];
        if(edge.a==port || edge.b==port)stops[n++]=edge.a==port ? edge.b : edge.a;
    }
    const int served=clock.jobs.lastDrop[portAt(client)]-1;
    if(stops[key%n]!=served)return map.uid(TILE,stops[key%n]);
    if(n>1)return map.uid(TILE,stops[(key%n+1)%n]);
    // At a dead end the nearest other customer pays for a direct run.
    int next=-1;
    double best=1.e6;
    for(int i=0;i<chart::portCount;i++)if(i!=port && i!=served){
        const auto d=distance(position(map.ports[i]),position(map.ports[port]));
        if(d<best){next=i;best=d;}
    }
    return map.uid(TILE,next);
}
}

#include "risks28.inc"
#include "pressure.inc"
#include "reputation31.inc"

struct Terms {
    int rating=0,base=0,total=0,advance=0,attempts=0,last=0;
    double danger=0,rewardFactor=0,rate=0,bonus=0,resources=0;
    Terms(const Clock& clock,const Order& o){
        const int client=o.client(),kind=o.kind();
        const auto& map=clock.cluster.atlas[systemOf(client)].map;
        Stream rng{mix(map.key^mix(unsigned(o.id)))};
        // Training origin offers a single-sigil intercept on the first orbit.
        rating=kind==JOB_HUNT && !localOf(client) ? 1 : 1+int(rng.next()%3);
        if(kind==JOB_HUNT && o.raiders)rating=o.raiders<=2 ? 1 : o.raiders<=4 ? 2 : 3;
        if(o.risk)rating=o.risk<0 ? missionRisk(clock,o) : o.risk;
        constexpr double low[]={.70,.95,1.05},high[]={.85,1.05,1.35};
        double roll=rng.range(0,1);
        danger=low[rating-1]+roll*(high[rating-1]-low[rating-1]);
        const int mission=kind==JOB_HUNT ? freight::grades[o.grade].hunt : fixture::resources[kind];
        resources=budget(mission,danger,scale(o.score),fixture::combat);
        // K4's published third payment range starts at 1.20 after ^1.3.
        // Its raw lower bound differs from the K3 budget table.
        rewardFactor=power(rating==3 ? 1.15+.20*roll : danger,130);
        rate=rng.range(.9,1.1);
        // Delivery has a separate, unverified renown curve. The test tariff
        // uses distance alone instead of borrowing the ordinary curve.
        bonus=kind==JOB_DELIVERY ? 1 : famePay(o.fame);
        double distance=0;
        if(ground::satellite(client)){
            const auto& area=ground::generate(map,ground::parent(client));
            const int from=ground::town(client),to=ground::town(o.target);
            if(legacy(o.id)){
                auto copy=area;
                const ground::District old(copy,area.towns[0].variant);
                distance=intercept::distance(old.pos[from],old.pos[to]);
            }else distance=globe::distance(area.towns[from].pos,area.towns[to].pos,area.radius);
            // Prototype local rates. Archive requires the return trip.
            base=kind==JOB_ARCHIVE ? 140+int(distance*4) : fixture::price(kind,distance);
        }else{
            if(kind==JOB_DELIVERY)distance=intercept::distance(
                position(map.ports[localOf(client)]),position(map.ports[localOf(o.target)]));
            base=fixture::price(kind,distance);
        }
        if(kind==JOB_RAID)base=340+110*rating;
        else if(kind==JOB_URBAN)base=305+90*o.urbanCount();
        else if(kind==JOB_SHUTTLE)base=230+95*rating;
        else if(kind==JOB_SALVAGE)base=120+30*rating;
        else if(kind==JOB_SHIFT)base=240+95*rating;
        else if(kind==JOB_DOWNLOAD)base=250+100*rating;
        else if(clock.bank.pressure)base=freight::rate(clock,o,distance);
        // A recovery team crosses the district twice. Quote those legs
        // before applying the existing regional and danger multipliers.
        if(o.assigned && o.district()>=0)
            base+=(o.farDistrict() ? 75 : 45)*(kind==JOB_SHUTTLE ? 2 : 1);
        base+=base*dispatch::supplement(clock,o)/100;
        total=int(base*rate*rewardFactor*bonus*economicDifficulty[fixture::economy]+.5);
        advance=total/4;
        int sequence=o.talks;
        double annoyance=0;
        while(sequence>0){
            int request=sequence%3;
            sequence/=3;
            ++attempts;
            annoyance+=rng.range(3,6);
            if(!request || annoyance>=9){last=JOB_REVOKED;break;}
            if(rng.range(0,1)<annoyance*.1){last=JOB_COUNTERED;continue;}
            if(request==1){
                double raise=rng.range(1.04,1.11);
                advance=int(advance*raise+.5);
                total=int(total*raise+.5);
            }else advance+=(total-advance)/4;
            last=JOB_DEAL;
        }
        // Use the reputation on the signed order, even after subsequent
        // victories. The remaining payment always brings the sum to total.
        if(kind==JOB_RAID || (clock.bank.modern && o.fame<0))advance=0;
    }
    int refund(const Clock& clock) const {
        const auto& bank=clock.bank;
        if(!bank.modern)return -1;
        return economy::minimum(advance,economy::minimum(bank.credits,bank.rewards));
    }
};

// The repair yard pays a premium for one fitting. Like the hull plan,
// it belongs to this particular wreck, even if sold on a later day.
inline SalvageTerms::SalvageTerms(const Clock& clock,const Order& o){
    if(o.id<=0 || o.kind()!=JOB_SALVAGE || !o.raiders)return;
    const auto key=clock.cluster.atlas[systemOf(o.client())].map.key;
    priority=(geography::mix(key^unsigned(o.id))>>8)%3;
    race=6-o.risk;
}

#include "demand31.inc"
#include "raid31.inc"

Order Board::offer(const Clock& clock,const roster::Company& crew,int kind) const{
    const int client=clock.dockUID();
    if(client<0 || !clock.port)return {};
    if(kind==JOB_RAID)return base31::offer(clock,crew,client);
    if(unsigned(kind)>=JOB_URBAN || !reputation31::access(clock,client,kind))return {};
    if(clock.bank.pressure && kind!=JOB_HUNT && !(demand31::Notices(clock,crew,client).open&(1u<<kind)))return {};
    if(sortie(kind)){
        if(kind==JOB_URBAN || !clock.bank.pressure || clock.ground.active())return {};
        const int index=portAt(client);
        if(!dispatch::posted(clock,kind,client) || (kind==JOB_SHIFT && rescued))return {};
        const int talks=posted(kind,index);
        if(talks<0)return {};
        const int id=sortieOffset(kind)+today(clock)*towns+index+1;
        const auto& map=clock.cluster.atlas[systemOf(client)].map;
        const bool assigned=kind==JOB_DOWNLOAD || kind==JOB_SHUTTLE;
        const int district=assigned ? dispatch::venue(clock,id) : -1;
        const int target=district>=0 ? Order::pad(client,district) : client;
        return {id,target,strength(crew),renown,talks,0,dispatch::difficulty(map,id,true,district),0,kind==JOB_SALVAGE ? 2 : district+1,true,assigned,district>=0};
    }
    if(unsigned(kind)>=kinds)return {};
    if(ground::satellite(client) && kind==JOB_HUNT)return {};
    int slot=portAt(client)*kinds+kind;
    if(offers[slot]<0)return {};
    Order o{number(today(clock),slot),-1,strength(crew),renown,offers[slot],0};
    o.assessed=clock.bank.pressure;
    if(clock.bank.pressure && !ground::satellite(client))o.grade=freight::grade(clock,crew,o.score,renown);
    const int system=systemOf(client);
    const auto& map=clock.cluster.atlas[system].map;
    if(kind!=JOB_HUNT){
        o.target=fixture::destination(clock,client,kind,mix(map.key^unsigned(o.id)));
        if(!pace::historical)o.risk=-1;
        return o;
    }
    const Terms t(clock,o);
    const auto& fleet=clock.cluster.local[system].fleet;
    // Keep the first home posting for the local scout (or the pair for a
    // large company). Subsequent postings depend on the port and date.
    // Negotiation and repeated previews never reroll a target.
    const bool varied=fleet.expanded && (today(clock) || system || localOf(client));
    const auto posting=mix(map.key^mix(unsigned(o.id)));
    const int reinforcement=o.assessed ? 18*dispatch::state(clock,o) : 0;
    double best=1.e6;
    for(int i=0;i<fleet.groups();i++){
        const auto& g=fleet.band[i];
        if(g.contract!=-1 || g.result!=ONGOING)continue;
        // The budget ranks actual available crews. No ship changes its
        // composition or position when the player signs, trains or hires.
        const int size=__builtin_popcount(g.mask);
        double cost=fixture::costs[size];
        double resources=t.resources;
        if(clock.bank.pressure){
            constexpr int limit[]={3,6,10,12};
            if(size>limit[o.grade])continue;
            auto candidate=o;
            candidate.raiders=size;
            resources=Terms(clock,candidate).resources;
        }
        double preference=0;
        if(!pace::historical){
            auto candidate=o;
            candidate.target=map.uid(FLEET,i);
            const auto trip=interception(clock,candidate);
            if(trip.ticks<0)continue;
            preference=trip.path+double(trip.ticks)*20/world::day;
        }
        if(varied){
            // Up to half a slot either way. Give a modest premium to
            // tougher roles within a size class, using the same profile
            // that will be deployed. The signed tariff still uses the
            // exact headcount and the existing risk and pay tables.
            resources+=int(posting%37)-18+reinforcement;
            const int typical=size<=2 ? 155 : size<=8 ? 170 : size<11 ? 195 : 240;
            cost+=(clock.companyAt(i,g.mask).reward(g.mask)-size*typical)*.08;
            const double range=distance(position(map.ports[localOf(client)]),map.routes[i].base);
            preference+=range*.13+int(mix(posting^mix(i+1))%19);
        }
        const double delta=__builtin_fabs(resources-cost)+preference;
        if(delta<best){
            best=delta;
            o.target=map.uid(FLEET,i);
            if(clock.bank.pressure)o.raiders=size;
        }
    }
    return o.target<0 ? Order{} : o;
}

void Board::record(const Clock& clock,int event,int id,int money,int fame,int quarters){
    int change=0;
    if(id>0){
        auto& balance=goodwill[source(id)];
        change=int(clamp(balance+quarters,-200,200))-balance;
        balance+=change;
    }
    if(id>0 && id==active.id && (event==JOB_COMPLETED || event==JOB_CANCELED || event==JOB_DONATED || event==JOB_FAILED))
        jobEffects(clock,active,event).apply(reputation,today(clock)+1);
    renown+=fame;
    if(count<history)++count;
    for(int i=count-1;i>0;i--)log[i]=log[i-1];
    log[0]={event,id,today(clock)+1,money,fame,change};
}

void Board::release(Clock& clock){
    salvageCargo=salvageManifest=salvageSpent=0;
    if(active.kind()==JOB_HUNT)
        clock.cluster.local[systemOf(active.target)].fleet.unassign(localOf(active.target),active.id);
    active={};
}
void Board::advance(Clock& clock,const roster::Company&){
    stories.scan(clock);
    if(clock.ticks%world::day)return;
    for(int& terms:raids)terms=0;
    for(int& terms:shuttles)terms=0;
    for(int& terms:shifts)terms=0;
    for(int& terms:salvages)terms=0;
    for(int& terms:streets)terms=0;
    for(int& terms:assaults)terms=0;
    for(int& terms:offers)if(terms!=freight::supplied || today(clock)%commerce::resupply==0)terms=0;
    for(int& n:goodwill)n+=(n<0)-(n>0);
    if(renown>0)renown=renown<3 ? 0 : renown-3;
}

void Board::resolve(Clock& clock,const roster::Company& crew,int group,int outcome,bool localBattle){
    stories.resolve(clock,group,outcome,crew.count>0);
    // A ship destroyed together with its beacon still counts as a lost
    // raider, even though its client records a failed commission.
    if(!localBattle && !clock.ground.active() && factions::fleet(group)==FCT_RAIDERS &&
       clock.cluster.fleet().band[group].result==VICTORY)
        reputation.add(FCT_RAIDERS,REP_RAID,today(clock)+1);
    if(outcome==VICTORY)record(clock,JOB_WON,0,0,5);
    if(outcome==RETREATED)record(clock,JOB_WITHDREW,0,0,-15);
    if(active.id<0)return;
    const auto& map=clock.cluster.atlas[clock.cluster.here].map;
    bool matched=group>=0 && active.kind()==JOB_HUNT && active.target==map.uid(FLEET,group) &&
                 clock.cluster.fleet().band[group].contract==active.id;
    if(!crew.count || ((matched || localBattle) && outcome!=VICTORY)){
        record(clock,JOB_FAILED,active.id,0,-75,-80);
        release(clock);
    }else if(localBattle){
        active.returning=1;
        if(active.kind()==JOB_RAID){
            clock.cluster.fleet().band[localOf(active.target)].disable();
            reputation.add(FCT_RAIDERS,REP_RAID,today(clock)+1);
            record(clock,JOB_DISABLED,active.id);
            return;
        }
        record(clock,active.kind()==JOB_URBAN ? JOB_REOPENED : active.kind()==JOB_SALVAGE ? JOB_SALVAGED :
               active.kind()==JOB_SHIFT ? JOB_RESCUED : active.kind()==JOB_SHUTTLE ? JOB_EXTRACTED : JOB_COPIED,active.id);
    }else if(matched){
        active.returning=1;
        record(clock,JOB_SECURED,active.id);
    }
}

int Board::command(Clock& clock,roster::Company& crew,int cmd,int action,int id,int c){
    if(cmd!=JOB_ORDER || id<=0 || c || !clock.port || clock.dialogue || !crew.count || stories.active()>=0 ||
       clock.cluster.flying() || clock.pending()>=0)return 0;
    if(active.id>=0){
        if(id!=active.id)return 0;
        const int available=active.action(clock.dockUID(),clock.ground.active());
        const bool hire=action==JOB_SHIFT_HIRE && active.kind()==JOB_SHIFT;
        if(action==JOB_CANCEL){
            if(active.kind()==JOB_SHIFT && active.returning)rescued=id;
            // Reverse only the unspent part of the advance. Cancelling must
            // remain possible when the advance has already covered payroll.
            const int due=clock.bank.modern ? Terms(clock,active).refund(clock) : 0;
            clock.bank.credits-=due;
            clock.bank.rewards-=due;
            record(clock,JOB_CANCELED,id,due,-100,-40);
        }else if((action==JOB_CLAIM || hire) && available==JOB_CLAIM){
            if(salvageCargo)return 0;
            Terms t(clock,active);
            auto& debt=stories.row[STORY_DEBT];
            const int due=t.total-t.advance,delta=narrative::debt::adjustment(debt,active,due);
            if(!clock.bank.canDeposit(due+delta))return 0;
            if(hire){
                if(!read(clock,crew,-1,SHIFT_CAN_HIRE) ||
                   !economy::foreman(orbit::state.seed).enlist(crew,clock.bank.next))return 0;
                master=crew.nextId-1;
            }
            if(active.kind()==JOB_SHIFT)rescued=id;
            clock.bank.reward(due+delta);
            if(delta<0)debt.sale-=delta;
            if(clock.bank.pressure && !sortie(active.kind()))freight::complete(clock,active);
            record(clock,JOB_COMPLETED,id,due+delta,clock.bank.pressure ? freight::renown(active) : 25,40);
            stories.completed(clock);
        }else if(action==JOB_COLLECT && available==JOB_COLLECT){
            active.returning=1;
            record(clock,JOB_RECOVERED,id);
            return 1;
        }else if(action==JOB_DONATE && available==JOB_COLLECT){
            auto& host=goodwill[portAt(active.target)];
            host=int(clamp(host+60,-200,200));
            record(clock,JOB_DONATED,id,0,-200,-400);
        }else return 0;
        release(clock);
        return 1;
    }
    Order o=offer(clock,crew,category(id));
    if(o.id!=id)return 0;
    int& sequence=posting(id);
    if(action==JOB_DECLINE){
        record(clock,JOB_REFUSED,id);
    }else if(action==JOB_MORE || action==JOB_EARLY){
        if(action==JOB_EARLY && (o.kind()==JOB_RAID || (clock.bank.modern && o.fame<0)))return 0;
        Order next=o;
        next.talks+=(action==JOB_MORE ? 1 : 2)*(sequence==0 ? 1 : sequence<3 ? 3 : 9);
        const Terms t(clock,next);
        const bool revoked=t.last==JOB_REVOKED;
        record(clock,t.last,id,0,0,revoked ? -12 : -2);
        sequence=revoked ? -1 : next.talks;
        return 1;
    }else if(action==JOB_ACCEPT){
        const Terms t(clock,o);
        const bool hunt=o.kind()==JOB_HUNT;
        auto& fleet=clock.cluster.fleet();
        if(hunt && !fleet.assign(localOf(o.target),id))return 0;
        if(!clock.bank.reward(t.advance)){
            if(hunt)fleet.unassign(localOf(o.target),id);
            return 0;
        }
        active=o;
        if(o.risk<0)active.risk=t.rating;
        record(clock,JOB_SIGNED,id,t.advance);
    }else return 0;
    sequence=-1;
    return 1;
}

double Board::read(const Clock& clock,const roster::Company& crew,int id,int key) const{
    if(id==-1 && key==JOB_RAID_PORT)return base31::desk(clock,crew);
    if(id==-1 && (key==JOB_TIP_PORT || key==JOB_TIP_KIND)){
        const int uid=clock.dockUID();
        if(uid<0 || !clock.port || !clock.bank.pressure || active.id>=0 || stories.active()>=0)return -1;
        const demand31::Tip tip(clock,crew,uid);
        return key==JOB_TIP_PORT ? tip.uid : tip.kind;
    }
    if(id==-1 && key>=JOB_GRADE && key<=JOB_SUPPLY_DAY)return freight::info(clock,crew,renown,key);
    if(key==JOB_SUPPLIED){
        int index=clock.marketIndex();
        return index<0 || unsigned(id)>=kinds ? -1 : int(offers[index*kinds+id]==freight::supplied);
    }
    if(id==-1){
        switch(key){
            case JOB_RENOWN:return renown;
            case JOB_RELATIONS:return standing(clock.marketIndex());
            case JOB_STRENGTH:return strength(crew);
            case JOB_FACTOR:return scale(strength(crew));
            case JOB_EVENTS:return count;
            case SHIFT_TOWN:return rescued ? ground::identity(source(rescued)) : -1;
            case SHIFT_WORKSHOP:return workshop(clock.marketIndex());
            case SHIFT_MASTER:return master;
        }
    }
    if(key>=JOB_EVENT && id>=0 && id<count){
        const Entry& e=log[id];
        switch(key){
            case JOB_EVENT:return e.event;
            case JOB_EVENT_ID:return e.id;
            case JOB_EVENT_DAY:return e.day;
            case JOB_EVENT_CREDITS:return e.money;
            case JOB_EVENT_FAME:return e.fame;
            case JOB_EVENT_RELATION:return e.change*.25;
        }
    }
    Order o=id==-1 ? active : offer(clock,crew,id);
    if(o.id<0)return -1;
    if(key==JOB_NEED){
        if(id<0 || !clock.bank.pressure)return -1;
        if(id==JOB_RAID)return NEED_RAID;
        return id==JOB_HUNT ? NEED_BEACON : demand31::Notices(clock,crew,o.client()).reason[id];
    }
    if(key>=JOB_SCOUT && key<=JOB_SCOUT_Z)
        return id==JOB_HUNT ? base31::scan(clock,crew,o,key) : -1;
    if(key==JOB_HUNT_TICKS || key==JOB_HUNT_DISTANCE){
        const auto trip=interception(clock,o);
        return key==JOB_HUNT_TICKS ? trip.ticks : trip.path;
    }
    if(key>=JOB_PAD_DISTANCE && key<=JOB_PAD_RISK)return dropzone::forecast(clock,o,key);
    if(key>=JOB_PAD_X && key<=JOB_PAD_Z){
        if(!o.viaPad)return -1;
        const auto& map=ground::generate(clock.cluster.atlas[systemOf(o.client())].map,localOf(o.client()));
        const auto point=dropzone::site(map,o.district());
        return key==JOB_PAD_X ? point.x : key==JOB_PAD_Y ? point.y : point.z;
    }
    if(o.viaPad && !o.returning){
        if(key==JOB_ACTION)return id==-1 && dropzone::arrived(clock,o) ? JOB_LAND : JOB_NONE;
        if((key==JOB_X || key==JOB_Y || key==JOB_Z) && dropzone::local(clock,o)){
            const auto point=dropzone::site(clock.ground.map,o.district());
            return key==JOB_X ? point.x : key==JOB_Y ? point.y : point.z;
        }
    }
    if(key==JOB_DISTRICT)return o.district();
    if(key==JOB_DISTRICTS)return o.district()<0 ? 0 : 1u<<o.district();
    if(key==JOB_DISTRICT_ROLE)return o.district()<0 ? -1 : o.specialist();
    if(o.kind()==JOB_URBAN){
        switch(key){
            case JOB_SITE:return SURFACE;
            case JOB_SIZE:return o.urbanCount();
            case JOB_TARIFF:return 100;
            case JOB_ACTION:if(clock.ground.active() && !o.returning)return JOB_NONE;
        }
    }
    if(o.kind()==JOB_SHIFT){
        switch(key){
            case JOB_SITE:return ASTEROID;
            case SHIFT_CAN_HIRE:return crew.count<crew.capacity && crew.nextId<roster::identityLimit &&
                clock.bank.next<=debrief::Cargo::serialLimit-field::units*SLOT_COUNT-SLOT_COUNT &&
                economy::foreman(orbit::state.seed).canIssue(clock.bank.next);
            case SHIFT_WAGE:return economy::foreman(orbit::state.seed).rate();
            case JOB_SIZE:return o.risk;
            case JOB_TARIFF:return 100;
            case JOB_ACTION:if(clock.ground.active() && !o.returning)return JOB_NONE;
        }
    }
    if(o.kind()==JOB_SALVAGE){
        switch(key){
            case JOB_SITE:return DECK;
            case JOB_DURATION:return salvageRounds;
            case SALVAGE_PRIORITY:return SalvageTerms(clock,o).priority;
            case SALVAGE_RACE:return o.raiders ? int(SalvageTerms(clock,o).race) : -1;
            case JOB_SIZE:return 2;
            case JOB_TARIFF:return 100;
            case JOB_ACTION:if(clock.ground.active() && !o.returning)return JOB_NONE;
        }
    }
    if(o.kind()==JOB_SHUTTLE){
        const ShuttleTerms terms(o);
        switch(key){
            case JOB_SITE:return terms.site;
            case JOB_DURATION:return terms.rounds;
            case JOB_SIZE:return terms.count;
            case JOB_TARIFF:return 100;
            case JOB_ACTION:if(clock.ground.active() && !o.returning)return JOB_NONE;
        }
    }
    if(o.kind()==JOB_RAID && !o.returning){
        if(key==JOB_ACTION)return id==-1 && base31::ready(clock,orbit::state) ? JOB_LAND : JOB_NONE;
        if(key==JOB_X || key==JOB_Z){
            const auto p=clock.cluster.atlas[systemOf(o.target)].map.routes[localOf(o.target)].base;
            return key==JOB_X ? p.x : p.z;
        }
    }
    if(o.kind()==JOB_DOWNLOAD || o.kind()==JOB_RAID){
        const DownloadTerms terms(o);
        switch(key){
            case JOB_SITE:return terms.site;
            case JOB_DURATION:return terms.rounds;
            case JOB_WAVES:return terms.waves;
            case JOB_INTERVAL:return terms.interval;
            case JOB_SIZE:return terms.count;
            case JOB_TARIFF:return 100;
            case JOB_ACTION:if(clock.ground.active() && !o.returning)return JOB_NONE;
        }
    }
    switch(key){
        case JOB_WAR_STATE:return o.assessed ? dispatch::state(clock,o) : -1;
        case JOB_WAR_RATE:return dispatch::supplement(clock,o);
        case JOB_RELIEF:return freight::relief(clock,o);
        case JOB_ID:return o.id;
        case JOB_KIND:return o.kind();
        case JOB_HIDEOUT:return o.kind()==JOB_HUNT && clock.bank.pressure ?
            hideout(clock.cluster.atlas[systemOf(o.target)].map,localOf(o.target)) : -1;
        case JOB_CLIENT:return o.client();
        case JOB_TARGET:return o.target;
        case JOB_GOAL:return o.goal();
        case JOB_ACTION:return o.action(clock.dockUID(),clock.ground.active());
        case JOB_SIGNED_STRENGTH:return o.score;
        case JOB_RETURNING:return o.returning;
        case JOB_ROUTE_GRADED:return o.risk!=0;
        case JOB_OFFER_GRADE:return clock.bank.pressure ? o.grade : -1;
        case JOB_MAIL:return clock.bank.pressure && freight::mail(o);
        case JOB_PREMIUM:return clock.bank.pressure && freight::shortage(clock,o);
        case JOB_GAIN:return clock.bank.pressure ? freight::renown(o) : 25;
        case JOB_JUMP_TICKS:return o.kind()==JOB_ARCHIVE ? freight::jumpTicks(clock,o) : 0;
        case JOB_TARIFF:return o.kind()==JOB_HUNT || freight::mail(o) ? 100 : o.kind()==JOB_ARCHIVE ?
            freight::grades[o.grade].archive : freight::grades[o.grade].delivery;
        case JOB_PRODUCT:return o.kind()!=JOB_DELIVERY || !clock.bank.pressure ? -1 :
            commerce::District(clock.cluster.atlas[systemOf(o.client())].map,source(o.id)).makes;
        case JOB_NEAR:{
            if(o.kind()!=JOB_HUNT)return o.target;
            if(id>=0 && !pace::historical)return o.client();
            const auto& map=clock.cluster.atlas[systemOf(o.target)].map;
            auto base=map.routes[localOf(o.target)].base;
            double best=1.e6;
            int port=-1;
            for(int i=0;i<chart::portCount;i++){
                double d=intercept::distance(base,position(map.ports[i]));
                if(d<best){best=d;port=i;}
            }
            return map.uid(TILE,port);
        }
        case JOB_SIZE:{
            if(o.kind()!=JOB_HUNT)return 0;
            if(o.raiders)return o.raiders;
            return __builtin_popcount(clock.cluster.atlas[systemOf(o.target)].map.routes[localOf(o.target)].crew);
        }
        case JOB_X:case JOB_Y:case JOB_Z:return waypointPosition(clock,o.goal(),key);
    }
    const Terms t(clock,o);
    const int delta=narrative::debt::adjustment(stories.row[STORY_DEBT],o,t.total-t.advance);
    switch(key){
        case JOB_RATING:return t.rating;
        case JOB_DIFFICULTY:return t.danger;
        case JOB_BUDGET:return t.resources;
        case JOB_DANGER_PAY:return t.rewardFactor;
        case JOB_RATE:return t.rate;
        case JOB_FAME_PAY:return t.bonus;
        case JOB_BASE:return t.base;
        case JOB_SETTLEMENT:return delta;
        case JOB_TOTAL:return t.total+delta;
        case JOB_ADVANCE:return t.advance;
        case JOB_REFUND:return id==-1 ? t.refund(clock) : -1;
        case JOB_DUE:return t.total-t.advance+delta;
        case JOB_TALKS:return t.attempts;
    }
    return -1;
}

bool Board::valid(const Clock& clock,const orbit::Flight&) const{
    if(unsigned(count)>history || renown< -1000000000 || renown>1000000000)return false;
    for(int x:goodwill)if(x< -200 || x>200)return false;
    for(int i=0;i<towns;++i)if(lastDrop[i] && (!clock.bank.pressure ||
        unsigned(lastDrop[i]-1)>=chart::portCount || lastDrop[i]-1==i%chart::portCount ||
        !(clock.cluster.visited&(1u<<(i/chart::portCount)))))return false;
    for(int i=towns;i<allTowns;i++){
        if(clock.ground.visited(ground::identity(i)))continue;
        if(goodwill[i] || !clock.bank.local[i].empty())return false;
        for(int k=0;k<kinds;k++)if(offers[i*kinds+k])return false;
    }
    for(int kind=JOB_DOWNLOAD;kind<=JOB_RAID;++kind)for(int i=0;i<towns;i++){
        const int n=posted(kind,i);
        if(!n)continue;
        if(kind==JOB_URBAN && chart::station(i%chart::portCount))return false;
        if(kind==JOB_RAID && n>0 && n!=1 && n!=4)return false;
        if(!clock.bank.pressure || !(clock.cluster.visited&(1u<<(i/chart::portCount))) ||
           n< -1 || n>8 || n==3 || n==6)return false;
        int id=sortieOffset(kind)+today(clock)*towns+i+1;
        if(n>0 && Terms(clock,{id,ground::identity(i),0,0,n}).last==JOB_REVOKED)return false;
    }
    for(int i=0;i<allTowns*kinds;i++){
        int n=offers[i];
        if(n==freight::supplied && clock.bank.pressure && i>=towns*kinds && i%kinds!=JOB_HUNT)continue;
        if(n< -1 || n>8 || n==3 || n==6 || (i>=towns*kinds && i%kinds==JOB_HUNT && n))return false;
        if(n>0){
            Order o{number(today(clock),i),0,0,0,n,0};
            if(Terms(clock,o).last==JOB_REVOKED)return false;
        }
    }
    for(int i=0;i<count;i++){
        const Entry& e=log[i];
        if(unsigned(e.event)>JOB_DISABLED || e.day<1 || e.day>today(clock)+1 ||
           (i && e.day>log[i-1].day) || e.money<0 || e.money>100000 ||
           e.fame< -200 || e.fame>25 || e.change< -400 || e.change>60 ||
           e.id<0 || (e.id>0 && date(e.id)>=e.day))return false;
        if((e.event==JOB_DISABLED && category(e.id)!=JOB_RAID) ||
           (e.event==JOB_REOPENED && category(e.id)!=JOB_URBAN) ||
           (e.event==JOB_COPIED && category(e.id)!=JOB_DOWNLOAD) ||
           (e.event==JOB_EXTRACTED && category(e.id)!=JOB_SHUTTLE) ||
           (e.event==JOB_RESCUED && category(e.id)!=JOB_SHIFT) ||
           (e.event==JOB_SALVAGED && category(e.id)!=JOB_SALVAGE))return false;
        if(baseOrder(e.id) && (e.event==JOB_DISABLED || e.event==JOB_COMPLETED)){
            const int client=ground::identity(source(e.id)),i=base31::nearest(clock,client);
            if(i<0 || !clock.cluster.local[systemOf(client)].fleet.band[i].disabled())return false;
        }
        if(baseOrder(e.id) || e.id>downloadOffset){
            if(!clock.bank.pressure || !(clock.cluster.visited&(1u<<(source(e.id)/chart::portCount))))return false;
        }else if(e.id>localOffset &&
           (category(e.id)==JOB_HUNT || !clock.ground.visited(ground::identity(source(e.id)))))return false;
    }
    if(master< -1 || (master>=0 && (!rescued || master<clock.bank.firstProfile())))return false;
    if(rescued && (!clock.bank.pressure || category(rescued)!=JOB_SHIFT || date(rescued)>today(clock) ||
       chart::station(source(rescued)%chart::portCount) ||
       !(clock.cluster.visited&(1u<<(source(rescued)/chart::portCount)))))return false;
    const auto& a=active;
    if(a.viaPad && (!a.assigned || a.district()<0 || a.district()>7))return false;
    if(a.assigned && (!a.assessed || (a.kind()!=JOB_DOWNLOAD && a.kind()!=JOB_SHUTTLE)))return false;
    if(a.id==-1 && (a.risk || a.grade || a.raiders || a.assessed))return false;
    if(!clock.bank.pressure && (a.grade || a.raiders || a.assessed))return false;
    if(a.id!=-1){
        if(a.id<=0 || date(a.id)>today(clock) || unsigned(a.returning)>1 ||
           unsigned(a.risk)>3 || (a.risk && (a.kind()==JOB_HUNT || legacy(a.id))) ||
           a.talks<0 || a.talks>8 || a.talks==3 || a.talks==6 ||
           a.score<10 || a.score>field::crew*(10+2*(growth::maximum-1)) || (a.score&1) ||
           a.fame< -1000000000 || a.fame>1000000000 ||
           !(clock.cluster.visited&(1u<<systemOf(a.client()))) ||
           (date(a.id)==today(clock) && posted(a.kind(),source(a.id))!=-1))return false;
        if(ground::satellite(a.client()) &&
           (!clock.ground.visited(a.client()) || a.kind()==JOB_HUNT || a.grade))return false;
        if(clock.bank.pressure){
            const auto& g=freight::grades[a.grade];
            if(a.grade && (a.fame<g.fame || a.score<g.strength))return false;
            if(a.kind()==JOB_HUNT){
                if(!a.raiders || a.raiders>12)return false;
            }else{
                if(!a.risk)return false;
                if(a.assigned){
                    if(a.district()!=dispatch::venue(clock,a.id))return false;
                }else if(a.kind()==JOB_SALVAGE && a.assessed){
                    if(a.raiders && a.raiders!=2)return false;
                }else if(a.kind()==JOB_URBAN ? !field::urban28::available(a.raiders) : a.raiders!=0)return false;
            }
        }
        const int system=systemOf(a.client());
        const auto& map=clock.cluster.atlas[system].map;
        if(a.kind()==JOB_RAID){
            if(!base31::valid(clock,a))return false;
            int i=0;
            while(i<count && log[i].id!=a.id)++i;
            if(i<count && log[i].event!=(a.returning ? JOB_DISABLED : JOB_SIGNED))return false;
        }else if(sortie(a.kind())){
            if(a.kind()==JOB_URBAN && chart::station(localOf(a.client())))return false;
            if(a.viaPad){
                if(a.returning && !clock.ground.visited(a.client()))return false;
                // The latest record can age out during a long detour, but
                // while present it must agree with the signed stage.
                int i=0;
                while(i<count && log[i].id!=a.id)i++;
                if(i==count && count<history)return false;
                if(i<count && log[i].event!=(a.returning ? (a.kind()==JOB_SHUTTLE ? JOB_EXTRACTED : JOB_COPIED) : JOB_SIGNED))return false;
            }
            if(a.kind()==JOB_SHIFT && (rescued || chart::station(localOf(a.client()))))return false;
            if(!clock.bank.pressure || a.target!=(a.viaPad ? Order::pad(a.client(),a.district()) : a.client()) || a.grade ||
               a.risk!=dispatch::difficulty(map,a.id,a.assessed,a.district()))return false;
            if(a.assessed && (!dispatch::posted(clock,a.kind(),a.client()) ||
               (a.kind()==JOB_SHUTTLE && !chart::station(localOf(a.client())) &&
                dispatch::state(clock,a)==WAR_DEVASTATED && a.district()<0) ||
               (a.kind()==JOB_URBAN && !(dispatch::districts(clock,a.client())&(1u<<a.raiders)))))return false;
        }else if(a.kind()==JOB_HUNT){
            int n=localOf(a.target);
            if(!clock.cluster.local[system].fleet.index(n) || a.target!=map.uid(FLEET,n))return false;
            auto& g=clock.cluster.local[system].fleet.band[n];
            if(g.contract!=a.id || g.result!=(a.returning ? VICTORY : ONGOING))return false;
            if(a.raiders){
                if(!a.returning && a.raiders!=__builtin_popcount(g.mask))return false;
                const auto& route=map.routes[n];
                if(a.raiders<__builtin_popcount(route.crew) ||
                   a.raiders>__builtin_popcount(intercept::formation(route,n,intercept::wave(date(a.id)+1))))return false;
            }
        }else{
            int expected=fixture::destination(clock,a.client(),a.kind(),mix(map.key^unsigned(a.id)),legacy(a.id));
            if(a.target!=expected || (a.returning && (a.kind()!=JOB_ARCHIVE ||
               !(clock.cluster.visited&(1u<<systemOf(expected))))))return false;
        }
        if(Terms(clock,a).last==JOB_REVOKED)return false;
    }
    for(int s=0;s<stars;s++)for(int n=0;n<clock.cluster.local[s].fleet.groups();n++){
        const auto& group=clock.cluster.local[s].fleet.band[n];
        if(group.disabled() && !clock.bank.pressure)return false;
        if(group.contract==0){
            if(stories.band!=n || systemOf(stories.row[STORY_CONVOY].issuer)!=s)return false;
        }else if(group.contract!=-1 && (group.contract!=a.id || a.kind()!=JOB_HUNT ||
           clock.cluster.atlas[s].map.uid(FLEET,n)!=a.target))return false;
    }
    return stories.valid(clock);
}
}
