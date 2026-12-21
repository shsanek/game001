// The v61 lead word distinguishes an unmodified old contract (0) from
// new dispatches. Positive receipts identify the actual cargo recovered.
namespace relief {
// On a reserve dispatch the tens above signedOrder remember how many
// cases were left with Ruta. The final receipt reads village * 10 + depot.
// Extra seals advance only the units digit. Lost loads retain Ruta's count.
constexpr int signedOrder=31, packed=32;
constexpr int depot(int left){return signedOrder+10*left;}
constexpr bool reserve(int r){return r==depot(1) || r==depot(2);}
constexpr bool delivered(int r){return r==11 || r==12 || r==21 || r==22;}
constexpr bool failed(int r){return r==-11 || r==-12;}
constexpr int label=100, stride=8;
constexpr bool handles(int id){return id==STORY_SALT || id==STORY_WARDS;}
constexpr bool field(int k){
    return k==STORY_STAGE_COLD || k==STORY_STAGE_BEDS || k==STORY_STAGE_RESERVE;
}
constexpr bool extra(int r){return r==packed || r==depot(1)+1 || r==depot(2)+1;}
constexpr int stage(int id,int p,int r){
    if(p==STORY_FORK && (r==signedOrder || r==packed))
        return id==STORY_SALT ? STORY_STAGE_COLD : STORY_STAGE_BEDS;
    if(id==STORY_WARDS && p==STORY_HOME_A && (reserve(r) || (extra(r) && r!=packed)))return STORY_STAGE_RESERVE;
    return STORY_NO_STAGE;
}
constexpr int village(int r){
    if(failed(r))return -10-r;
    if(reserve(r) || extra(r))return (r-signedOrder)/10;
    if(delivered(r))return r/10;
    return r==1 || r==2 ? r : 0;
}
constexpr int count(int id,int r){
    return id==STORY_SALT ? (r>=label ? (r-label)%stride : 0) :
        id==STORY_WARDS && r>0 && r<=22 ? r%10 : 0;
}
constexpr int serial(int r){
    return r>=label && r<label+debrief::Cargo::expandedLimit*stride ?
        debrief::Cargo::crateBase+16*((r-label)/stride) : -1;
}
static int slot(const Stories& stories,const debrief::Cargo& cargo){
    const int r=stories.lead[STORY_SALT].result;
    return r>=label ? cargo.find(serial(r)) : saltLot(cargo);
}
static bool stock(const Clock& clock,const debrief::Cargo& cargo){
    const auto& s=clock.jobs.stories;
    const int r=s.lead[STORY_SALT].result;
    if(r<label)return true;
    if((r-label)/stride>=clock.bank.goodsBook.issued)return false;
    const int i=cargo.find(serial(r));
    if(i<0)return !s.row[STORY_SALT].running();
    return !paid(s.row[STORY_SALT].phase) && cargo.read(i,TRADE_KIND)==CRYOSALT;
}
constexpr int load(int kind,bool bonus,int round){
    if(kind!=STORY_STAGE_COLD)return bonus ? 2 : 1;
    const int v=(bonus ? 4 : 2)-(round>6)-(round>8)-(round>10);
    return v>0 ? v : 1;
}
static void settle(Stories& s,int id,int kind,bool won,int round,const debrief::Cargo& cargo){
    auto& r=s.lead[id].result;
    const int n=load(kind,extra(r),round);
    if(kind==STORY_STAGE_COLD){
        const int lot=saltLot(cargo);
        // Keep the issue number, never a cargo array index. It survives
        // sorting, selling unrelated lots and cancelling the commission.
        r=label+stride*debrief::Cargo::number(cargo.items[lot].source)+(won ? n : 1);
    }else if(kind==STORY_STAGE_BEDS)r=won ? n : -1;
    else{
        r=won ? village(r)*10+n : -10-village(r);
        if(won)s.row[id].phase=STORY_HOME_B;
    }
}
static bool valid(int id,const Story& scene,const Lead& lead){
    const int p=scene.phase,r=lead.result;
    if(!r)return true;
    if(!lead.source || p==STORY_NEW)return false;
    const bool closed=p==STORY_LOST || p==STORY_CANCELLED;
    if(r==signedOrder)return p==STORY_FORK || closed;
    if(r==packed)return p==STORY_FORK;
    if(id==STORY_SALT){
        const int n=count(id,r);
        return serial(r)>=0 && n>0 && n<=4 && (closed || p==STORY_FORK ||
            p==STORY_LEFT || p==STORY_END_A || (n>=2 && (p==STORY_RIGHT || p==STORY_END_B)));
    }
    if(r==1 || r==2)return closed || p==STORY_FORK || p==STORY_LEFT || p==STORY_END_A ||
        (r==2 && (p==STORY_RIGHT || p==STORY_END_B));
    if(reserve(r))return closed || p==STORY_HOME_A;
    if(extra(r))return p==STORY_HOME_A;
    if(delivered(r))return closed || p==STORY_HOME_B || p==STORY_END_C;
    return p==STORY_LOST && (r==-1 || failed(r));
}
constexpr Clinic care(int ending,int r){
    const auto standard=clinic(ending);
    const int local=count(STORY_WARDS,r),remote=village(r);
    if(ending==STORY_END_A && local==1)return {2,0,-12};
    if(ending==STORY_END_C && remote)return {delivered(r) ? 2*local : 4,2*remote,8*remote};
    return standard;
}
static OutcomeTerms payment(int id,int p,int r){
    auto fee=convoy::payment(id,p,r);
    if(!handles(id) || !r || !fee.credits)return fee;
    const int n=count(id,r);
    if(!n)return fee;
    if((p==STORY_RIGHT || p==STORY_END_B) && n==1)return {};
    if(id==STORY_WARDS && (p==STORY_HOME_A || (p==STORY_END_C && !delivered(r))))return fee;
    const int full=id==STORY_SALT ? 4 : 2;
    return {fee.credits*n/full,fee.relation*n/full,fee.fame*n/full};
}
}
