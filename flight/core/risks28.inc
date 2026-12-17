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
    return port.state<WAR_DEVASTATED;
}
inline int difficulty(const chart::Chart& map,int id,bool assessed){
    if(category(id)==JOB_URBAN && !date(id) && !source(id))return 1;
    const auto key=mix(map.key^unsigned(id));
    const int rating=1+int(key%3);
    if(!assessed || rating==3)return rating;
    // Fewer patrols can seal off the site as damage rises. A neighbouring
    // band joins more often, but small groups can still be found anywhere.
    const auto port=war28::port(map,ground::identity(source(id)));
    return rating+(int((key/3)%100)<port.damage*3/4);
}
}
