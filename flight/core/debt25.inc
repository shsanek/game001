// Each leg can be flown on the ordinary chart. Keep the two offices and
// the seller on distinct bodies even for a claim opened in a satellite town.
namespace debt {
int nearest(const chart::Chart& map,int from,int skip){
    int port=-1;
    double best=1.e6;
    for(int i=0;i<chart::portCount;i++)if(i!=from && i!=skip){
        const auto d=distance(position(map.ports[from]),position(map.ports[i]));
        if(d<best){best=d;port=i;}
    }
    return map.uid(TILE,port);
}
int archive(const chart::Chart& map,int issuer){
    return nearest(map,ground::parent(issuer),-1);
}
int forger(const chart::Chart& map,int issuer){
    return nearest(map,localOf(archive(map,issuer)),ground::parent(issuer));
}

// Both endings include compensation for the disputed sale. Only the second
// adds a loan. The story receipt's last word holds its cumulative repayment.
constexpr int bonus=60,installment=80;
constexpr int principal=terms[STORY_DEBT][1].credits-terms[STORY_DEBT][0].credits;
static_assert(principal>0);
int balance(const Story& s){
    return s.phase==STORY_END_B ? principal-s.sale : 0;
}
int read(const Clock& clock,const Story& s,int issuer,int key){
    switch(key){
        case DEBT_BALANCE:return balance(s);
        case DEBT_PORT_BONUS:return bonus;
        case DEBT_INSTALLMENT:return installment;
        case DEBT_ARCHIVE:return archive(clock.cluster.atlas[systemOf(issuer)].map,issuer);
    }
    return -1;
}
bool valid(const Clock& clock,const Story& s){
    if(s.phase!=STORY_END_B)return s.sale==0;
    // At most half of each closing payment can go toward the loan.
    return unsigned(s.sale)<=principal && clock.bank.rewards>=terms[STORY_DEBT][1].credits+s.sale;
}

// The same signed adjustment appears on the offer, signed contract and
// claim. Advances and refunds do not touch this account. Bonuses follow
// the issuer's full UID, even if a delivery pays at a different port.
int adjustment(const Story& s,const Order& o,int due){
    if(s.phase==STORY_END_A && o.client()==s.issuer)return bonus;
    return -economy::minimum(balance(s),economy::minimum(installment,due/2));
}
}
