// Included inside jobs after world::Clock. The destinations below are stable
// functions of the issuer and chart. The only roaming target is held by its
// actual fleet on branch B of the convoy story. No game RNG is consumed.
namespace narrative {
struct OutcomeTerms {int credits,relation,fame;};
constexpr OutcomeTerms terms[STORY_COUNT][3]={
    {{540,16,24},{890,5,12}},
    {{310,14,18},{520,4,6}},
    {{620,12,24},{940,3,-8}},
    {{470,15,20},{330,4,-6}},
    {{820,16,6},{480,6,16},{640,12,24}},
    {{80,12,16},{320,2,4}}
};
struct Clinic {int hospital,village,trust;};
constexpr Clinic clinics[3]={{4,0,-12},{2,2,9},{4,4,16}};
constexpr Clinic clinic(int ending){
    return clinics[ending==STORY_END_C ? 2 : ending==STORY_END_B ? 1 : 0];
}
constexpr OutcomeTerms wrong={0,-4,-5};
constexpr bool paid(int p){return p==STORY_END_A || p==STORY_END_B || p==STORY_END_C;}
constexpr bool right(int p){return p==STORY_RIGHT || p==STORY_HOME_B || p==STORY_END_B;}
constexpr OutcomeTerms prize(int id,int p){
    if(id==STORY_WARDS && (p==STORY_HOME_A || p==STORY_HOME_B || p==STORY_END_C))return terms[id][2];
    return p==STORY_WRONG ? wrong :
        (p>=STORY_LEFT && p<=STORY_END_B ? terms[id][right(p)] : OutcomeTerms{});
}
int saltLot(const debrief::Cargo& cargo){
    for(int i=0;i<cargo.count;++i)if(cargo.read(i,TRADE_KIND)==CRYOSALT)return i;
    return -1;
}
bool scanned(const Clock& clock,int system){
    return (clock.cluster.here==system ? clock.inspected : clock.cluster.local[system].inspected)&1u;
}
#include "debt25.inc"
#include "storyflow29.inc"
#include "story_echo29.inc"
struct Route {
    const Clock& clock;
    int id,issuer,system;
    const chart::Chart& map;
    Route(const Clock& world,int story,int source):
        clock(world),id(story),issuer(source),system(systemOf(issuer)),map(clock.cluster.atlas[system].map){}
    int body() const {
        const int from=ground::parent(issuer);
        if((id==STORY_SHAFT || id==STORY_WARDS) && ground::body(from))return from;
        int closest=-1;
        double best=1.e6;
        for(int p:ground::bodies)if(p!=from){
            const auto d=distance(position(map.ports[from]),position(map.ports[p]));
            if(d<best){closest=p;best=d;}
        }
        return closest;
    }
    int fork() const {
        if(id==STORY_DEBT)return debt::forger(map,issuer);
        if(id==STORY_CONVOY)return map.uid(TILE,body());
        if(id==STORY_SALT)return map.uid(TILE,4);
        if(id==STORY_ECHO)return map.uid(TILE,6);
        return ground::uid(system,body(),ground::town(issuer)==1 ? 2 : 1);
    }
    int pirate() const {
        const auto& fleet=clock.cluster.local[system].fleet;
        // Prefer a small patrol. A disbanded group is not resurrected
        // just to make this option available.
        int best=-1,size=7;
        for(int i=0;i<fleet.groups();++i){
            const auto& g=fleet.band[i];
            if(g.contract!=-1 || g.result!=ONGOING)continue;
            const int n=__builtin_popcount(g.mask);
            if(n<size){best=i;size=n;}
        }
        return best;
    }
    int branch(bool second,int band) const {
        if(id==STORY_DEBT || id==STORY_WARDS)return issuer;
        if(id==STORY_CONVOY){
            if(!second)return ground::uid(system,body(),1);
            return band<0 ? -1 : map.uid(FLEET,band);
        }
        if(id==STORY_SALT)return map.uid(TILE,second ? 2 : 5);
        if(id==STORY_SHAFT)return ground::uid(system,body(),second ? 0 : 3);
        if(!second)return ground::uid(system,body(),1);
        int nearest=-1;
        double best=1.e6;
        for(int i=0;i<stars;i++)if(i!=system){
            const auto d=distance(clock.cluster.atlas[i].pos,clock.cluster.atlas[system].pos);
            if(d<best){nearest=i;best=d;}
        }
        return ground::uid(nearest,0,0);
    }
    int station() const {
        int closest=-1;
        double best=1.e6;
        const int from=body();
        for(int i=0;i<chart::portCount;i++)if(chart::station(i) && map.uid(TILE,i)!=issuer){
            const auto d=distance(position(map.ports[from]),position(map.ports[i]));
            if(d<best){closest=i;best=d;}
        }
        return map.uid(TILE,closest);
    }
    int destination(int phase,int band,const debrief::Cargo& cargo) const {
        if(id==STORY_DEBT && (phase==STORY_NEW || phase==STORY_SCAN))return debt::archive(map,issuer);
        if(id==STORY_WARDS && phase==STORY_HOME_A)return station();
        if(phase==STORY_SCAN || (id==STORY_ECHO && phase==STORY_NEW && !scanned(clock,system)))
            return map.uid(SIGNAL,0);
        if(phase==STORY_NEW || phase==STORY_FORK || phase==STORY_HOME_A)return fork();
        if(phase==STORY_HOME_B)return issuer;
        if(phase==STORY_LEFT || phase==STORY_RIGHT){
            if(id==STORY_SALT && saltLot(cargo)<0)return fork();
            return branch(right(phase),band);
        }
        if(!paid(phase) && phase!=STORY_WRONG)return -1;
        if(id==STORY_CONVOY)return right(phase) ? issuer : fork();
        return branch(right(phase),band);
    }
    int audio() const {return int(mix(map.key^unsigned(issuer))%3);}
    int risk(int goal) const {
        if(goal<0 || systemOf(goal)!=clock.cluster.here || clock.cluster.flying())return -1;
        if(((goal>>8)&255)==FLEET){
            const int n=__builtin_popcount(clock.cluster.local[system].fleet.band[localOf(goal)].mask);
            return n<3 ? 1 : n<5 ? 2 : 3;
        }
        if(((goal>>8)&255)==SIGNAL){
            if(clock.ground.active())return -1;
            return laneRisk(clock,system,{orbit::state.x,orbit::state.z},chart::signal(orbit::state.seed,0));
        }
        if(clock.ground.active() && ground::parent(goal)!=clock.ground.map.planet)return -1;
        const int next=clock.ground.active() ? goal : map.uid(TILE,ground::parent(goal));
        return routeRisk(clock,next);
    }
};
static void release(Clock& clock,Stories& stories){
    if(stories.band<0)return;
    const int system=systemOf(stories.row[STORY_CONVOY].issuer);
    clock.cluster.local[system].fleet.unassign(stories.band,0);
    stories.band=-1;
}
}

void Stories::completed(const Clock& clock){
    const int id=narrative::followup::candidate(clock);
    if(id<0)return;
    const auto& job=clock.jobs.active;
    row[id].issuer=job.goal();
    lead[id]={job.id,today(clock)+1};
}

int Stories::stage(int id) const {
    if(id==STORY_ECHO && narrative::echo::required(row[id],lead[id]))return STORY_STAGE_ECHO;
    return STORY_NO_STAGE;
}

int Stories::clinicBeds(const Clock& clock) const {
    // -1 outside the two affected ports. Zero is the closed dispensary.
    const auto& job=row[STORY_WARDS];
    if(!narrative::paid(job.phase))return -1;
    const auto clinic=narrative::clinic(job.phase);
    const int dock=clock.dockUID();
    if(dock==job.issuer)return clinic.hospital;
    if(dock<0 || systemOf(dock)!=systemOf(job.issuer))return -1;
    return dock==narrative::Route(clock,STORY_WARDS,job.issuer).fork() ? clinic.village : -1;
}

void Stories::scan(const Clock& clock){
    auto& echo=row[STORY_ECHO];
    if(echo.phase==STORY_SCAN && narrative::scanned(clock,systemOf(echo.issuer)))echo.phase=STORY_FORK;
}

void Stories::resolve(Clock& clock,int group,int outcome,bool survived){
    const int id=active();
    if(id<0)return;
    auto& scene=row[id];
    const bool target=id==STORY_CONVOY && scene.phase==STORY_RIGHT && group==band &&
        clock.cluster.here==systemOf(scene.issuer);
    if(!survived || (target && outcome!=VICTORY)){
        narrative::release(clock,*this);
        scene.phase=STORY_LOST;
        scene.finished=today(clock)+1;
    }else if(target)scene.phase=STORY_HOME_B;
}

int Stories::command(Clock& clock,debrief::Cargo& cargo,int id,int phase,int action){
    using namespace narrative;
    if(unsigned(id)>=STORY_COUNT || row[id].phase!=phase || !clock.port || clock.dialogue ||
       clock.cluster.flying() || clock.pending()>=0 || clock.jobs.active.id>=0)return 0;
    const int dock=clock.dockUID(),date=today(clock)+1;
    if(dock<0)return 0;
    auto& scene=row[id];
    if(phase==STORY_NEW){
        if(!followup::offered(clock,id))return 0;
        if(action==STORY_GIVE_UP){
            scene={STORY_CANCELLED,dock,date,date};
            return 1;
        }
        if(action!=STORY_START)return 0;
        const bool search=id==STORY_DEBT || (id==STORY_ECHO && !scanned(clock,systemOf(dock)));
        scene={search ? STORY_SCAN : STORY_FORK,dock,date};
        return 1;
    }
    if(id!=active())return 0;
    if(action==STORY_GIVE_UP){
        release(clock,*this);
        scene.phase=STORY_CANCELLED;
        scene.finished=date;
        return 1;
    }
    const Route path(clock,id,scene.issuer);
    if(stage(id) || dock!=path.destination(phase,band,cargo))return 0;
    const int lot=id==STORY_SALT ? saltLot(cargo) : -1;
    if(id==STORY_SALT && lot<0)return 0;
    if(id==STORY_DEBT && phase==STORY_SCAN){
        if(action!=STORY_CONTINUE)return 0;
        scene.phase=STORY_FORK;
        return 1;
    }
    if(id==STORY_WARDS && phase==STORY_HOME_A){
        if(action!=STORY_CONTINUE)return 0;
        scene.phase=STORY_HOME_B;
        return 1;
    }
    if(phase==STORY_FORK){
        if(id==STORY_WARDS && action==STORY_CHOOSE_C){
            scene.phase=STORY_HOME_A;
            return 1;
        }
        if(action!=STORY_CHOOSE_A && action!=STORY_CHOOSE_B)return 0;
        if(action==STORY_CHOOSE_B && id==STORY_CONVOY){
            const int target=path.pirate();
            if(!clock.cluster.fleet().assign(target,0))return 0;
            band=target;
        }
        scene.phase=action==STORY_CHOOSE_A ? STORY_LEFT : STORY_RIGHT;
        return 1;
    }
    int ending=id==STORY_WARDS && phase==STORY_HOME_B ? STORY_END_C :
        right(phase) ? STORY_END_B : STORY_END_A;
    if(id==STORY_SHAFT && phase==STORY_LEFT){
        if(action<STORY_AUDIO_1 || action>STORY_AUDIO_3)return 0;
        if(action!=STORY_AUDIO_1+path.audio())ending=STORY_WRONG;
    }else if(action!=STORY_CONTINUE)return 0;
    if(id==STORY_CONVOY && phase==STORY_LEFT){
        scene.phase=STORY_HOME_A;
        return 1;
    }
    const auto fee=prize(id,ending);
    auto& bank=clock.bank;
    if(id==STORY_SALT){
        // A genuine sale consumes one sealed lot and one unit of demand.
        // Check the combined credit before committing either ledger entry.
        const auto market=clock.tradePort();
        const int quote=market.resale(cargo,lot);
        if(quote<=0 || !bank.canDeposit(fee.credits+quote) ||
           !bank.goodsBook.sell(market,lot,cargo.items[lot].source,bank,cargo))return 0;
        scene.sale=quote;
    }
    if(!bank.reward(fee.credits))return 0;
    const auto adjust=[&](int uid,int points){
        auto& balance=clock.jobs.goodwill[portAt(uid)];
        const int change=int(clamp(balance+points*4,-200,200))-balance;
        balance+=change;
        return change;
    };
    scene.change=adjust(dock,fee.relation);
    if(id==STORY_WARDS)villageChange=adjust(path.fork(),clinic(ending).trust);
    clock.jobs.renown+=fee.fame;
    release(clock,*this);
    scene.phase=ending;
    scene.finished=date;
    return 1;
}

double Stories::read(const Clock& clock,const debrief::Cargo& cargo,int id,int key) const {
    using namespace narrative;
    if(key==STORY_ACTIVE)return active();
    if(key==STORY_TRACE)return followup::candidate(clock);
    if(id==-1)id=active();
    if(unsigned(id)>=STORY_COUNT)return -1;
    const auto& scene=row[id];
    const int p=scene.phase;
    switch(key){
        case STORY_OFFERED:return followup::offered(clock,id);
        case STORY_STAGE:return stage(id);
        case STORY_RESULT:return lead[id].result;
        case STORY_SOURCE:return lead[id].source;
        case STORY_KIND:return lead[id].source ? category(lead[id].source) : -1;
        case STORY_DAY:return lead[id].day;
        case STORY_CLIENT:return lead[id].source ? ground::identity(source(lead[id].source)) : -1;
        case STORY_PHASE:return p;
        case STORY_STARTED:return scene.started;
        case STORY_FINISHED:return scene.finished;
        case STORY_PAY_A:return terms[id][0].credits;
        case STORY_PAY_B:return terms[id][1].credits;
        case STORY_PAY:return prize(id,p).credits;
        case STORY_RENOWN:return prize(id,p).fame;
        case STORY_CHANGE:return scene.change*.25;
        case STORY_CHANGE_A:return terms[id][0].relation;
        case STORY_CHANGE_B:return terms[id][1].relation;
        case STORY_RENOWN_A:return terms[id][0].fame;
        case STORY_RENOWN_B:return terms[id][1].fame;
        case STORY_WRONG_CHANGE:return wrong.relation;
        case STORY_WRONG_RENOWN:return wrong.fame;
        case STORY_SALT_LOT:return saltLot(cargo);
    }
    if(id==STORY_WARDS){
        switch(key){
            case STORY_PAY_C:return terms[id][2].credits;
            case STORY_CHANGE_C:return terms[id][2].relation;
            case STORY_RENOWN_C:return terms[id][2].fame;
            case CLINIC_BEDS:return clinicBeds(clock);
            case CLINIC_BONUS:return ward::clinicHP;
            case CLINIC_CHANGE:return villageChange*.25;
        }
        if(key>=CLINIC_LOCAL_A && key<=CLINIC_LOCAL_C)return clinics[key-CLINIC_LOCAL_A].hospital;
        if(key>=CLINIC_REMOTE_A && key<=CLINIC_REMOTE_C)return clinics[key-CLINIC_REMOTE_A].village;
        if(key>=CLINIC_TRUST_A && key<=CLINIC_TRUST_C)return clinics[key-CLINIC_TRUST_A].trust;
    }
    const int issuer=scene.issuer;
    if(issuer<0)return -1;
    if(id==STORY_DEBT && key>=DEBT_BALANCE)return debt::read(clock,scene,issuer,key);
    const Route path(clock,id,issuer);
    switch(key){
        case STORY_ISSUER:return issuer;
        case STORY_AUDIO:return path.audio();
        case STORY_FORK_SITE:return path.fork();
        case STORY_BRANCH_A:return path.branch(false,-1);
        case STORY_BRANCH_C:return id==STORY_WARDS ? path.station() : -1;
        case STORY_BRANCH_B:
        case STORY_BAND_SIZE:{
            const int target=id==STORY_CONVOY && p==STORY_FORK && clock.dockUID()==path.fork() ? path.pirate() : band;
            if(key==STORY_BRANCH_B)return path.branch(true,target);
            return id!=STORY_CONVOY || target<0 ? -1 :
                __builtin_popcount(clock.cluster.local[path.system].fleet.band[target].mask);
        }
        case STORY_RESALE:{
            if(id!=STORY_SALT)return 0;
            if(!scene.running())return scene.sale;
            int lot=saltLot(cargo);
            return lot>=0 && clock.port ? clock.tradePort().resale(cargo,lot) : -1;
        }
    }
    const int goal=path.destination(p,band,cargo);
    switch(key){
        case STORY_GOAL:return goal;
        case STORY_HERE:return goal>=0 && goal==clock.dockUID();
        case STORY_RISK:return path.risk(goal);
    }
    return -1;
}

double Stories::waypoint(const Clock& clock,const debrief::Cargo& cargo,int key) const {
    const int goal=int(read(clock,cargo,-1,STORY_GOAL));
    if(goal<0)return -1;
    if(key==JOB_GOAL)return goal;
    if(key==JOB_ACTION)return clock.dockUID()==goal ? JOB_STORY : JOB_NONE;
    return waypointPosition(clock,goal,key);
}

bool Stories::valid(const Clock& clock) const {
    using namespace narrative;
    const auto& convoy=row[STORY_CONVOY];
    const bool held=convoy.phase==STORY_RIGHT || convoy.phase==STORY_HOME_B;
    if(!held && band!=-1)return false;
    const auto within=[](int change,int points){
        return points<0 ? change>=4*points && change<=0 : change>=0 && change<=4*points;
    };
    const int outcome=row[STORY_WARDS].phase;
    if(!within(villageChange,paid(outcome) ? clinic(outcome).trust : 0))return false;
    int running=0,fees=0;
    const auto reached=[&](int uid){
        return uid>=0 && systemOf(uid)<stars &&
            (clock.cluster.visited&(1u<<systemOf(uid))) &&
            (ground::satellite(uid) ? clock.ground.visited(uid) :
                localOf(uid)<chart::portCount && uid==ground::uid(systemOf(uid),localOf(uid),0));
    };
    for(int i=0;i<STORY_COUNT;i++){
        const auto& s=row[i];
        const int p=s.phase;
        if(!followup::valid(clock,i) || (i==STORY_ECHO ? !echo::valid(s,lead[i]) : lead[i].result!=0))return false;
        if(p==STORY_NEW){
            if((lead[i].source ? !reached(s.issuer) : s.issuer!=-1) || s.started || s.finished || s.change || s.sale)return false;
            continue;
        }
        if((unsigned(p)>STORY_CANCELLED && !(i==STORY_WARDS && p==STORY_END_C)) || !reached(s.issuer) || s.started<1 || s.started>today(clock)+1 ||
           (p==STORY_SCAN && i!=STORY_ECHO && i!=STORY_DEBT) ||
           ((p==STORY_HOME_A || p==STORY_HOME_B) && i!=STORY_CONVOY && i!=STORY_WARDS) ||
           (p==STORY_WRONG && i!=STORY_SHAFT))return false;
        if(s.running()){
            if(s.finished || ++running>1 || clock.jobs.active.id>=0)return false;
        }else if(s.finished<s.started || s.finished>today(clock)+1)return false;
        const Route path(clock,i,s.issuer);
        if(i==STORY_ECHO && p<STORY_LOST && p!=STORY_SCAN && !scanned(clock,path.system))return false;
        if(((p>=STORY_LEFT && p<STORY_LOST) || p==STORY_END_C) && !reached(path.fork()))return false;
        if((p==STORY_HOME_A || paid(p) || p==STORY_WRONG) &&
           !(i==STORY_CONVOY && right(p)) && !reached(path.branch(right(p),-1)))return false;
        if(i==STORY_SALT && paid(p)){
            if(s.sale<11 || s.sale>940 || s.sale>clock.bank.goodsBook.earned)return false;
        }else if(i==STORY_DEBT){
            if(!debt::valid(clock,s))return false;
        }else if(s.sale)return false;
        const auto fee=paid(p) || p==STORY_WRONG ? prize(i,p) : OutcomeTerms{};
        fees+=fee.credits;
        if(!within(s.change,fee.relation))return false;
    }
    if(held){
        const auto& fleet=clock.cluster.local[systemOf(convoy.issuer)].fleet;
        if(!fleet.index(band))return false;
        const auto& target=fleet.band[band];
        if(target.contract!=0 || target.result!=(convoy.phase==STORY_RIGHT ? ONGOING : VICTORY))return false;
    }
    return fees<=clock.bank.rewards;
}
