// Inside jobs, after world::Clock. The clock provides the actual issuer
// and destination charts. Never derive a signed price from the player's
// current system, from a day's remaining stock or from live combat losses.
namespace dispatch {
inline war28::Condition condition(const Clock& clock,int uid){
    return war28::port(clock.cluster.atlas[systemOf(uid)].map,uid);
}
inline int state(const Clock& clock,const Order& o){
    const int kind=o.kind();
    if(kind==JOB_DELIVERY)return condition(clock,o.target).state;
    const int local=condition(clock,o.client()).state;
    if(kind!=JOB_ARCHIVE)return local;
    const int remote=condition(clock,o.target).state;
    return remote>local ? remote : local;
}
inline int supplement(const Clock& clock,const Order& o){
    // Relief consignments use the existing scarcity tariff in freight.
    return o.assessed && o.kind()!=JOB_DELIVERY ? 4*state(clock,o) : 0;
}
inline unsigned districts(const Clock& clock,int client){
    unsigned mask=condition(clock,client).districts;
    for(int i=0;i<8;i++)if(!field::urban28::available(i))mask&=~(1u<<i);
    return mask;
}
// One local client needs help inside town each day. The other uses a
// surface facility. Alternate clients and rotate each through every
// serviceable district. The port variant fixes both starting phases.
// Evacuated ports have only a recovery crew and no powered terminal.
inline int venue(const Clock& clock,int id){
    const int client=ground::identity(source(id)),body=localOf(client);
    const auto mask=districts(clock,client);
    if(!mask)return -1;
    const auto variant=clock.cluster.atlas[systemOf(client)].map.variant[body];
    const int day=date(id),count=__builtin_popcount(mask);
    const bool evacuated=condition(clock,client).state==WAR_DEVASTATED;
    const bool cargo=evacuated || ((day+(variant>>10))&1);
    if(category(id)!=(cargo ? JOB_SHUTTLE : JOB_DOWNLOAD))return -1;
    const int rotation=evacuated ? day : day/2+(cargo ? (count+1)/2 : 0);
    int index=((variant>>17)+rotation)%count;
    unsigned choices=mask;
    while(index--)choices&=choices-1;
    return __builtin_ctz(choices);
}
inline bool posted(const Clock& clock,int kind,int client){
    const int body=localOf(client);
    if(chart::station(body))return kind!=JOB_URBAN && kind!=JOB_SHIFT;
    const auto port=condition(clock,client);
    if(kind==JOB_URBAN)return districts(clock,client)!=0;
    // At a devastated landing site there are still claimants to wrecks,
    // but no working warehouse, shift or networked freight terminal.
    if(kind==JOB_SALVAGE){
        const auto& map=clock.cluster.atlas[systemOf(client)].map;
        const int makes=commerce::product(map,body,0);
        return port.state>=WAR_RAVAGED || !body || makes==TITANATE || makes==FOAMSTONE;
    }
    return port.state<WAR_DEVASTATED || (kind==JOB_SHUTTLE && districts(clock,client));
}
inline int difficulty(const chart::Chart& map,int id,bool assessed,int district=-1){
    if((category(id)==JOB_URBAN || district>=0) && !date(id) && !source(id))return 1;
    const auto key=mix(map.key^unsigned(id));
    const int rating=1+int(key%3);
    if(!assessed || rating==3)return rating;
    // Fewer patrols can seal off the site as damage rises. A neighbouring
    // band joins more often, but small groups can still be found anywhere.
    const auto port=war28::port(map,ground::identity(source(id)));
    return rating+(int((key/3)%100)<port.damage*3/4);
}
}
