// Fabrication belongs to the design, wear belongs to this copy. A damaged
// orbital shell keeps its silhouette and never turns into a canvas hood.
struct GearPart {
    int kind=EMPTY_GEAR,amount=0,maximum=0;
    bool worn()const{return kind!=EMPTY_GEAR;}
    bool broken()const{return worn()&&!amount;}
    bool damaged()const{return amount<maximum;}
    int finish()const{return gear::spec(kind).tier;}
    bool battered()const{return worn()&&amount*2<maximum;}
    bool contact()const{return (gear::spec(kind).actions&itemskills::contactMask)!=0;}
};
struct Outfit {
    GearPart helmet,suit,module;
    bool charged=false;
    static Outfit read(int owner,bool battle,bool applicant=false){
        auto get=battle?itemInfo:applicant?applicantItem:personItem;
        auto slot=[&](int s){
            return GearPart{int(get(owner,s,KIND)),int(get(owner,s,CONDITION)),int(get(owner,s,MAX_CONDITION))};
        };
        return {slot(HELMET),slot(SUIT),slot(MODULE),get(owner,BATTERY,CONDITION)>0};
    }
};
constexpr Color rubber=hide|0x222836,slate=steel|0x455568,oil=hide|0x111823,
                tape=wool|0xa4865f,orange=steel|0xc46f36,porcelain=steel|0xdee7df;
struct Livery {
    int id;
    bool pirate,detail;
    Outfit kit;
    Color shell,cap,pad,stripe,cloth,rags,light;
    int post;
};
static Color finish(const GearPart &part,bool pirate) {
    constexpr Color suits[]={wool|0x776551,wool|0x91563b,wool|0x6a7053,
        hide|0x65677a,steel|0x53797a,hide|0x905d47,steel|0x707681,
        steel|0x394954,steel|0x544d58,steel|0x81949a};
    constexpr Color helmets[]={wool|0x88694d,wool|0x826354,hide|0x505c52,
        steel|0x678794,steel|0x476965,steel|0x886847,steel|0x756e80,
        steel|0x858d90,steel|0x645451,steel|0x404f5e};
    constexpr Color grade[]={oil,hide|0x7d6250,steel|0x77919a,steel|0x556877};
    Color paint=grade[part.finish()];
    if(part.kind>=HELM_1&&part.kind<=HELM_10)paint=helmets[part.kind-HELM_1];
    if(part.kind>=SUIT_1&&part.kind<=SUIT_10)paint=suits[part.kind-SUIT_1];
    // Lose the surface coating when badly worn. Exposed backing is dull.
    if(pirate)paint=(paint&0xff000000u)|0x8e3932;
    if(part.broken())return hide|0x463d38;
    if(part.battered())return (paint&0xff000000u)|((paint&0xfefefe)>>1)|0x302018;
    return paint;
}
static Livery livery(int id,bool pirate,bool detail,const Outfit &kit){
    constexpr Color burlap[]={0x927453,0x70714f,0x926857,0x655948,0x6a7376};
    constexpr Color accents[]={0x604e40,0x463532,0x3e4032,0x373c4a,0x283e45,
                               0x482f2a,0x36393d,0x1d2b37,0x332935,0x253441};
    constexpr Color trim[]={0xa28e76,0xbb9067,0x847450,0x8d959c,0x9ca99e,
                            0xda9b59,0xa46e3b,0x8b9b9f,0xbf8749,0xc0ad89};
    int model=kit.suit.kind-SUIT_1;
    bool custom=model>=0&&model<10;
    Color pad=custom?accents[model]:0x294455,band=custom?trim[model]:0xb56634;
    Color cloth=custom?(pad&0xfefefe)>>1:0x273b4a;
    // Distinct guard, flanker, scout, sentry, breaker, duelist, prism
    // and command colours. Red shoulder pads remain the common team mark.
    constexpr Color pennant[]={0xd2904b,0x68ece0,0xef9243,0xbec5ff,0xd7e89d,0xff784d,0xd4a0fa,0x51c4ff,0xffd57a,
                               0xffdf50,0xff7a56,0x76efff};
    constexpr Color enamel[]={0x8e3932,0x286365,0xad4f29,0x544e83,0x657040,0x983726,0x66356f,0x345f89,0x7d5428,
                             0xd38c19,0xd63826,0x2d4378};
    static_assert(sizeof(pennant)==sizeof(enamel) && sizeof(enamel)/sizeof(Color)==RAIDER_ELECTRICIAN+1);
    int role=pirate?int(readGame(UNIT,id,FOE_ROLE)):0;
    if(role<0 || role>RAIDER_ELECTRICIAN)role=0;
    auto cap=finish(kit.helmet,pirate);
    if(!pirate&&kit.suit.finish()==3)band=0xd6ae6e;
    if(role&&!kit.helmet.battered()&&!kit.helmet.broken())cap=(cap&0xff000000u)|enamel[role];
    return {id,pirate,detail,kit,finish(kit.suit,pirate),cap,
            (kit.suit.finish()<2?wool:steel)|(pirate?0x542a2a:pad),
            (kit.suit.finish()<2?wool:steel)|(pirate?pennant[role]:band),
            wool|(pirate?0x582527:cloth),wool|burlap[id%5],lamp|(role?pennant[role]:pirate?0xc65b27:0x63acb9),role};
}
static V emitter;
static bool studio;
