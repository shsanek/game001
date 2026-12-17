// Astera freight schedules. K3 remains a level-only strength calculation.
// Readiness is an independent condition for taking a larger consignment.
// No changes to equipment, personnel or accounts are made by a quotation.
namespace freight {
struct Schedule {
    int fame,strength,escorts,armor,seats,delivery,archive,hunt;
};
constexpr Schedule grades[]={
    {  0,  0,0,  0, 0,100,100, 80},
    { 30, 30,2, 40, 0,155,220,140},
    { 75, 60,3, 90, 0,225,400,215},
    {150,130,4,180,24,275,550,300}
};
constexpr int highest=3, supplied=-2;
// Large freight is insured for the current patrol season. Light companies
// retain a paying mail run between the very same ports, even in debt.
constexpr int required(int wave){return wave<3 ? wave : wave-1;}
inline bool mail(const Order& o){
    return o.kind()==JOB_DELIVERY && !ground::satellite(o.client()) &&
        o.grade<required(intercept::wave(date(o.id)+1));
}
inline int ready(const roster::Company& crew,int armor){
    int n=0;
    for(int i=0;i<crew.deployed();++i){
        const auto& m=crew.at(i);
        if(m.head && m.body && m.head+m.body>=armor && m.kit.actions() &&
           m.hp*2>=m.value(HEALTH) && !(m.injuries.mask&injury::temporaryMask))++n;
    }
    return n;
}
inline int grade(const Clock& clock,const roster::Company& crew,int score,int fame){
    for(int i=highest;i>0;--i){
        const auto& g=grades[i];
        if(fame>=g.fame && score>=g.strength && clock.hull.capacity()>=g.seats &&
           (i<2 || clock.hull.has(INFIRMARY)) && ready(crew,g.armor)>=g.escorts)return i;
    }
    return 0;
}
inline int info(const Clock& clock,const roster::Company& crew,int fame,int key){
    if(!clock.bank.pressure)return -1;
    const int level=grade(clock,crew,strength(crew),fame);
    if(key==JOB_GRADE)return level;
    if(key==JOB_REQUIRED)return required(clock.wave());
    if(key==JOB_WAVE)return clock.wave();
    if(key==JOB_NEXT_WAVE)return clock.wave()<4 ? intercept::musterDays[clock.wave()] : -1;
    if(key==JOB_SUPPLY_DAY)return (today(clock)/commerce::resupply+1)*commerce::resupply+1;
    if(level==highest)return -1;
    const auto& next=grades[level+1];
    switch(key){
        case JOB_NEXT_FAME:return next.fame;
        case JOB_NEXT_STRENGTH:return next.strength;
        case JOB_NEXT_COUNT:return next.escorts;
        case JOB_NEXT_ARMOR:return next.armor;
        case JOB_READY_COUNT:return ready(crew,next.armor);
        case JOB_NEXT_SEATS:return next.seats;
        case JOB_NEXT_WARD:return level>=1 && !clock.hull.has(INFIRMARY);
        case JOB_NEXT_PAY:return next.delivery-100;
    }
    return -1;
}
inline int renown(const Order& o){return ground::satellite(o.client()) ? 12 : 25;}
inline int jumpTicks(const Clock& clock,const Order& o){
    const auto& stars=clock.cluster.atlas;
    return int(geography::duration(distance(stars[systemOf(o.client())].pos,stars[systemOf(o.target)].pos)));
}
inline bool relief(const Clock& clock,const Order& o){
    if(!o.assessed || o.kind()!=JOB_DELIVERY || mail(o))return false;
    const auto& map=clock.cluster.atlas[systemOf(o.client())].map;
    const int need=commerce::District(map,portAt(o.target)).relief(dispatch::state(clock,o));
    return need>=0 && need==commerce::District(map,source(o.id)).makes;
}
inline bool shortage(const Clock& clock,const Order& o){
    if(o.kind()!=JOB_DELIVERY || mail(o))return false;
    const auto& map=clock.cluster.atlas[systemOf(o.client())].map;
    return relief(clock,o) || commerce::District(map,source(o.id)).makes==commerce::District(map,portAt(o.target)).needs;
}
inline int rate(const Clock& clock,const Order& o,double span){
    if(o.kind()==JOB_HUNT){
        // Bounty follows the real strength of the marked party. The light
        // watch (7/8) pays less than an equally large veteran formation.
        constexpr int bounty[]={400,400,535,670,805,940,1075,1150,1230,1550,1720,1960,2150};
        return bounty[o.raiders];
    }
    const auto& grade=grades[o.grade];
    if(o.kind()==JOB_ARCHIVE){
        if(ground::satellite(o.client()))return 38+int(span*1.12);
        // The base fee covers both short transfers. A long jump adds a
        // time component for the full out-and-back voyage.
        const int time=130*jumpTicks(clock,o)/world::day;
        return (time>600 ? time : 600)*grade.archive/100;
    }
    if(mail(o))return 24+int(span*(1+economy::minimum(120,o.score)*.05));
    const int leg=ground::satellite(o.client()) ? 30+int(span*.65) : 72+int(span*7);
    return leg*grade.delivery*(shortage(clock,o) ? 120 : 100)/10000;
}
// An inter-port consignment funds both districts. It never refreshes
// negotiations, commodity batches, daily quotas or a rejected posting.
inline void replenish(Clock& clock,int uid){
    const int body=ground::parent(uid),system=systemOf(uid);
    const int n=ground::body(body) ? ground::count : 1;
    for(int i=0;i<n;++i){
        const int k=portAt(ground::uid(system,body,i));
        clock.bank.goodsBook.flow[k].supply();
        for(int kind=JOB_DELIVERY;kind<=JOB_ARCHIVE;++kind){
            auto& demand=clock.jobs.offers[k*kinds+kind];
            if(demand==supplied)demand=0;
        }
    }
}
inline void complete(Clock& clock,const Order& o){
    if(ground::satellite(o.client()))clock.jobs.offers[source(o.id)*kinds+o.kind()]=supplied;
    else if(o.kind()!=JOB_HUNT){
        if(o.kind()==JOB_DELIVERY)clock.jobs.lastDrop[source(o.id)]=localOf(o.target)+1;
        if(mail(o))return;
        replenish(clock,o.target);
        replenish(clock,o.client());
    }
}
}
