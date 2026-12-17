// City identity and lots are shared by the panorama, surface and orbit.
// Capital entrances share the same body key, including after a descent.
struct Place {
    int product,size,works,climate,stock,need;
    bool orbital,capital;
    unsigned seed;
    int state,damage;
    bool remote() const{return !orbital&&!capital&&size==1;}
    bool garden() const{return product==PHYTOGEL||product==LUMINRESIN;}
    bool industrial() const{return product==FOAMSTONE||product==TITANATE||product==HELIOCLUSTER;}
    bool patched() const{return state>=WAR_RAVAGED||size+works<8;}
    enum Layout { CANAL, VIADUCT, BASIN, SLOPE };
    Layout plan() const{return Layout((seed/31+product+works)%4);}
    int side() const{return seed&8?1:-1;}
};
static Place settlementInfo(int port){
    const int planet=int(readGame(GAME,0,GROUND_PLANET));
    const bool station=planet<0&&readGame(TILE,port,STATION)>0;
    const int body=planet<0?port:planet;
    const bool capital=!station&&(planet<0||!port);
    const unsigned variant=unsigned(static_cast<long long>(readGame(station||capital?TILE:TOWN,
        station||capital?body:port,VARIANT)));
    const int made=int(readGame(TRADE,port,PRODUCES));
    const int wanted=int(readGame(TRADE,port,NEEDS));
    const int section=planet<0?TILE:TOWN;
    return {made,int(readGame(TRADE,port,SETTLEMENT)),int(readGame(TRADE,port,FACILITIES)),
            station?-1:int(readGame(GAME,0,GROUND_KIND)),int(readGame(TRADE,port+16*(1+made),STOCK)),
            int(readGame(TRADE,port+16*(1+wanted),DEMAND)),
            station,capital,hash(variant+71*body+(capital?0:port)),
            int(readGame(section,port,WAR_STATE)),int(readGame(section,port,WAR_DAMAGE))};
}
enum Service { HALL, HIRE, MARKET_HALL, INN, BERTH, SERVICES };
struct Lot {
    float x,y,a,s;
    void enter() const{origin(x,y,0,a);modelScale=s;}
};
struct District {
    Lot lot[SERVICES];
    float centre,channel;
    District(const Place& p,float span,float scale){
        const int side=p.side(),innSide=(p.seed&4?side:-side);
        const bool narrow=span<15;
        const bool canal=p.plan()==Place::CANAL, bridge=p.plan()==Place::VIADUCT;
        const bool basin=p.plan()==Place::BASIN;
        centre=side*span*(narrow?.006f:canal?.046f:basin?-.034f:.015f);
        channel=side*span*(canal?-.037f:bridge?.03f:.0f);
        lot[HALL]={centre,basin?-.38f:-.91f,.18f*jitter(p.seed+18),.156f+.79f*scale};
        for(int i=HIRE;i<=MARKET_HALL;i++){
            int d=(i==HIRE?-side:side);
            bool high=(i==HIRE)==bridge;
            float u=narrow?.32f:high?.305f:.342f;
            float y=narrow?.88f:high?-.07f:basin?1.17f:1.14f;
            lot[i]={span*u*d,y,d*(.15f+.26f*(.5f+jitter(p.seed+i))),scale};
        }
        // Keep the open flight line opposite the inn. A basin sets the
        // night shift back under the market gallery, a canal divides them.
        lot[INN]={span*(basin?.207f:bridge?.237f:.26f)*innSide,
                  narrow?6.08f:basin?6.47f:6.67f,innSide*(canal?.46f:.19f),scale};
        lot[BERTH]={-span*(canal?.263f:bridge?.273f:.221f)*innSide,
                    narrow?6.35f:6.82f,.19f+jitter(p.seed+15)*.63f,scale};
    }
};
