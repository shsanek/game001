// Dispatch is a projection of the current port. Only unsigned offers pass
// through it. Receipts, signed orders and story leads keep their own rules.
namespace demand31 {
struct Notices {
    int reason[JOB_URBAN]{},rank[JOB_URBAN]{};
    unsigned open=0;
    Notices(const Clock& clock,const roster::Company& crew,int uid){
        const auto& board=clock.jobs;
        const int system=systemOf(uid),index=portAt(uid),day=today(clock);
        const auto& map=clock.cluster.atlas[system].map;
        const auto& fleet=clock.cluster.local[system].fleet;
        const auto site=dispatch::condition(clock,uid);
        const int body=ground::parent(uid);
        const bool local=ground::satellite(uid);
        const auto shop=clock.tradePort(index,map.worldSeed,day);
        const auto role=factions::office(map,uid).role;
        const bool industrial=role==FCT_FOUNDRY || role==FCT_SHIPYARD || role==FCT_REFIT;
        const bool clinic=role==FCT_CLINIC;
        const bool large=shop.size==2;
        const bool home=!index && !day;
        // A report of raiders requires a live pirate patrol in the district.
        // Choir nursery patrols are outside groups(). A hunt has the much
        // stricter immediate interception test in Board::offer.
        bool threat=false;
        for(int i=0;i<fleet.groups();++i){
            const auto& g=fleet.band[i];
            if(g.result==ONGOING && g.contract<0 &&
               distance(position(map.ports[body]),g.pos)<=chart::dockingRadius(map,body)+14){
                threat=true;
                break;
            }
        }

        // The same daily dispatch cannot refill on refusal. A previously
        // negotiated offer gets first claim as long as it is still needed.
        int places=home ? 1 : local || large || industrial || site.state ? 2 : 1;
        const int last=local ? JOB_ARCHIVE : JOB_SALVAGE;
        for(int k=JOB_DELIVERY;k<=last;k++)if(board.posted(k,index)==-1)--places;
        if(places<=0)return;
        auto request=[&](int kind,int why,int priority){
            const int talks=board.posted(kind,index);
            if(talks<0 || !reputation31::access(clock,uid,kind))return;
            if(sortie(kind) && !dispatch::posted(clock,kind,uid))return;
            if(kind==JOB_SHIFT && board.rescued)return;
            // Deliveries already rotate recipients and have independent
            // supply counters. A new customer can order immediately.
            if(kind!=JOB_DELIVERY)for(int j=0;j<board.count;j++){
                const auto& row=board.log[j];
                if(row.event!=JOB_COMPLETED || source(row.id)!=index || category(row.id)!=kind)continue;
                if(day+1-row.day<(kind==JOB_SALVAGE ? commerce::resupply : commerce::period))return;
                break;
            }
            const int trust=reputation31::score(clock,uid,kind);
            reason[kind]=why;
            rank[kind]=priority+trust/5+(kind==JOB_DELIVERY ? 0 : board.goodwill[index]/10)+(talks ? 200 : 0);
        };

        // Local and inter-port freight draw on the posted producer's real
        // batch and the buyer's remaining daily quota. Insured mail travels
        // independently of the commodity market.
        const int id=number(day,index*kinds+JOB_DELIVERY);
        const auto target=fixture::destination(clock,uid,JOB_DELIVERY,mix(map.key^unsigned(id)));
        const auto buyer=clock.tradePort(portAt(target),map.worldSeed,day);
        const bool mail=!local && freight::grade(clock,crew,strength(crew),board.renown)<freight::required(clock.wave());
        if(mail)request(JOB_DELIVERY,NEED_MAIL,145);
        else if(shop.stock(shop.makes)>0 && buyer.demand(shop.makes)>0 && buyer.makes!=shop.makes){
            if(buyer.emergency==shop.makes)request(JOB_DELIVERY,NEED_RELIEF,140);
            else {
                // A proven carrier can fill regular replenishment runs as
                // well as priority orders. No cargo when the buyer is full.
                const bool regular=!local && (board.lastDrop[index] || board.renown>=freight::grades[1].fame ||
                    reputation31::score(clock,uid,JOB_DELIVERY)>=10);
                if(buyer.needs==shop.makes)request(JOB_DELIVERY,NEED_MATERIAL,regular ? 135 : 78);
                else if(local || home || industrial || clinic || large || shop.batch()>=3 || board.renown<0 || regular)
                    request(JOB_DELIVERY,NEED_STOCK,regular ? 130 : 49);
            }
        }

        // Repair, clinic and relay requests follow their district's work
        // cycle. A market schedule alone cannot open a closed facility or
        // create a hostile landing in a secure district.
        const unsigned report=shop.daily;
        const bool relay=site.has(6);
        // Settlement registers travel on the capital's direct routes.
        // Remote outposts keep their own reporting schedule. A delivered
        // register remains closed until the district is supplied again.
        const bool registerDue=local && (site.state || relay || large || report%3==0 ||
            (ground::generate(map,body).towns[ground::town(uid)].neighbors&1u));
        if(registerDue || ((site.state || threat || relay) && report%5==0))
            request(JOB_ARCHIVE,relay ? NEED_RELAY : site.state ? NEED_RECORDS : local ? NEED_REGISTER : NEED_MISSING,73);
        if(!local && !clock.ground.active()){
            const bool wrecks=site.state>=WAR_RAVAGED;
            if((industrial || wrecks || chart::station(body) || shop.facilities>=6) &&
               (shop.cycle%4==0 || (!shop.size && shop.facilities==8)))
                request(JOB_SALVAGE,wrecks ? NEED_WRECK : NEED_PARTS,82);
            if(threat){
                if((industrial || shop.facilities>=6) && (report>>4)%5==0)
                    request(JOB_SHIFT,NEED_LIFT,91);
                if((report>>8)%4==0 || (relay && report&1))
                    request(JOB_DOWNLOAD,NEED_SIGNAL,86);
                if((report>>12)%4==0 || (clinic && report%3==1))
                    request(JOB_SHUTTLE,clinic ? NEED_WARD : NEED_FILTERS,85);
            }
        }
        while(places-->0){
            int best=-1;
            for(int k=JOB_DELIVERY;k<=last;k++)
                if(reason[k] && !(open&(1u<<k)) && (best<0 || rank[k]>rank[best]))best=k;
            if(best<0)break;
            open|=1u<<best;
        }
    }
};

// A lead names a real, accessible desk on a direct link as of today.
// No reservation, remote hunt prediction or disclosure of hidden ships.
struct Tip {
    int uid=-1,kind=-1;
    Tip(const Clock& clock,const roster::Company& crew,int client){
        const int s=systemOf(client),body=ground::parent(client);
        const auto& map=clock.cluster.atlas[s].map;
        const auto here=Notices(clock,crew,client).open;
        const auto key=mix(map.key^unsigned(client)^unsigned(today(clock)));
        if(here && key%5)return;
        double best=1.e6;
        auto check=[&](int other,double span){
            if(span>=best)return;
            unsigned works=Notices(clock,crew,other).open&~here;
            if(!works)return;
            uid=other;
            kind=__builtin_ctz(works);
            best=span;
        };
        if(clock.ground.active()){
            const auto& area=clock.ground.map;
            const auto& base=area.towns[ground::town(client)];
            for(int i=1;i<area.size;i++)if(base.neighbors&(1u<<i))
                check(area.id(i),globe::distance(base.pos,area.towns[i].pos,area.radius));
        }else for(int i=0;i<map.laneCount;i++){
            const auto lane=map.lanes[i];
            if(lane.a!=body && lane.b!=body)continue;
            const int next=lane.a==body ? lane.b : lane.a;
            check(map.uid(TILE,next),distance(position(map.ports[body]),position(map.ports[next])));
        }
    }
};
}
