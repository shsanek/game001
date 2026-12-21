#pragma once
#include "voyage.h"
#include "ground.h"
#include "workshop.h"
#include "ward.h"
#include "origins.h"
#include "recruits.h"
#include "trade.h"

namespace economy {
using Cargo=debrief::Cargo;
using Stores=voyage::Stores;
using Company=roster::Company;
using Member=roster::Member;
using Activity=injury::Activity;
constexpr int initialFunds=departure::manifest(START_FOUNDERS).credits;
constexpr int townCount=ground::ports;
constexpr int supplies=SUPPLY_COUNT, goods=supplies+ITEM_KIND_COUNT;
constexpr int legacyGoods=supplies+CASING+1, firstModel=supplies+MOD_TICK;
constexpr int bundle[supplies]={25,20,20,50};
constexpr int worth[supplies]={50,200,200,100};
constexpr int maxCash=2147483647;
constexpr int minimum(int a,int b){return a<b ? a : b;}
inline int wage(unsigned seed,const Member& person){
    return wage(seed,person.profile(),person.background,person.level);
}
inline int daily(unsigned seed,const Company& crew){
    int total=0;
    for(int i=0;i<crew.count;++i)total+=wage(seed,crew.members[i]);
    return total;
}
inline int& condition(Member& m,int slot){
    return slot==HELMET ? m.head : slot==SUIT ? m.body : m.kit.items[slot].condition;
}
inline int due(const Member& m,int slot){
    const auto& kit=m.kit;
    return gear::spec(kit.items[slot].kind).maximum-kit.condition(slot,{m.hp,m.body,m.head});
}

// Stock is local to each port and day. Stable applicant rolls, independent
// of fleet and battle RNG, are derived from the offer, not the hire order.
struct Port {
    int index;
    unsigned seed, generation;
    double relation;
    bool modern=!pace::historical, workshop=false;
    // Derived only for live ports. The validator uses the original daily
    // shipment as an upper bound, including orders from earlier saves.
    int product=-1, damage=0;
    unsigned key() const {return ground::marketKey(seed,index);}
    int size() const {return int(key()%3);}
    int facilities() const {return 3+int((key()>>8)%6);}
    int quote(int base,bool buy,int quantity=1,int maximum=1,int supplyRate=100) const {
        const int rate=marketRate(size(),facilities(),relation,buy);
        const auto amount=1LL*base*quantity*rate*(buy ? 100 : 15)*supplyRate/(40000000LL*maximum);
        return amount ? int(amount) : 1;
    }
    // A rotating subset from every product line, stable across inspection,
    // hires and save/load. There is one unit of each special model per day.
    // Service stock and the four supply lots retain the old daily limits.
    unsigned stockKey(int line) const {
        return mix(key()+generation*2654435761u+unsigned(line+1)*0xf58883a3u);
    }
    // Local tooling offsets freight. Recovered gear uses spare parts from
    // the damaged districts. Remote ports import new factory runs.
    bool localProduction(int kind) const {
        const auto item=gear::spec(kind);
        if((item.tier==1 && kind!=POWER_CELL) || kind==MOD_TIDE)
            return workshop || damage>=WAR_RAVAGED;
        if(item.slot==BATTERY || (item.slot==MODULE && gear::role(kind)>=ROLE_RANGED))
            return product==PHOTOFIBER || product==HELIOCLUSTER;
        if(item.slot==MODULE || (kind>=HELM_7 && kind<=HELM_10) || (kind>=SUIT_7 && kind<=SUIT_10))
            return product==TITANATE;
        return product==THERMOCLOTH || product==LUMINRESIN;
    }
    int equipmentRate(int kind) const {
        if(product<0 || !gear::known(kind))return 100;
        if(localProduction(kind))return 88;
        const int tier=gear::spec(kind).tier;
        if(tier==1)return 100;
        return 100+damage*(tier==3 ? 10 : 5);
    }
    bool carries(int offer) const {
        if(unsigned(offer)>=goods || offer==supplies+EMPTY_GEAR)return false;
        if(offer<firstModel)return true;
        const int kind=offer-supplies;
        if(kind==MOD_PIKE || kind==MOD_GUARD || kind==MOD_FAN)return true;
        const auto item=gear::spec(kind);
        // Shortages only remove imports from a shipment, never add a
        // second sale of an item already bought today. Basic kits, the
        // pike and shield remain available even on the former front.
        if(product>=0 && item.tier>1 && !localProduction(kind)){
            const int shortage=item.tier==3 ? (damage ? damage*30 : !size() ? 25 : 0) :
                damage>=WAR_RAVAGED ? (damage-1)*25 : 0;
            if(int(stockKey(200+kind)%100)<shortage)return false;
        }
        // Surplus D-1 is universal. The two newer patterns rotate
        // through shipments and share shortages with their tier.
        if(kind==MOD_SHEAR)return facilities()>=6 || stockKey(kind)%3==0;
        if(kind==MOD_BEAM)return size()==2 && facilities()>=5 && stockKey(kind)%2==0;
        int start=kind,end=kind+1;
        while(start>MOD_TICK && gear::spec(start-1).slot==item.slot &&
              gear::spec(start-1).tier==item.tier)--start;
        while(end<ITEM_KIND_COUNT && gear::spec(end).slot==item.slot &&
              gear::spec(end).tier==item.tier)++end;
        const int width=end-start;
        const int count=item.tier==3 ? 1+size()/2 : width-1+(size()==2);
        return (kind-start+int(stockKey(start)%width))%width<count;
    }
    int condition(int kind) const {
        const auto item=gear::spec(kind);
        if(kind<MOD_TICK || item.tier!=1)return item.maximum;
        // Second-hand stock uses the lower condition bound for salvage.
        const int low=item.maximum*35/100;
        // Keep the original day/port seed for previously issued goods.
        return low+int(stockKey(MOD_PIKE+kind)%(item.maximum-low));
    }
    int price(int offer) const {
        if(!carries(offer))return -1;
        if(offer==TOOL_PACK && workshop)return quote(worth[offer]*3/4,true);
        if(offer<supplies)return quote(worth[offer],true);
        const auto item=gear::spec(offer-supplies);
        return quote(gear::info(offer-supplies,BASE_PRICE,modern),true,condition(offer-supplies),item.maximum,equipmentRate(offer-supplies));
    }
    int resale(const Cargo& cargo,int i) const {
        const int kind=cargo.read(i,KIND);
        if(!gear::known(kind))return -1;
        const auto item=gear::spec(kind);
        return quote(gear::info(kind,BASE_PRICE,modern),false,cargo.read(i,CONDITION),item.maximum,equipmentRate(kind));
    }
    unsigned applicant(int i) const {return mix(key()+generation*2654435761u+unsigned(i)*0xd38c19e7u);}
    Candidate candidate(int i,int start) const {
        const auto roll=applicant(i);
        // No slot ever shares an identity with another port or day in a run.
        const unsigned board=unsigned(index)*generations+generation;
        const int profile=start+int(board*applicants+(unsigned(i)+seed%applicants)%applicants);
        // Large settlements also attract experienced applicants. Frequencies
        // and the local level cap belong to the prototype.
        const int cap=size()==2 ? (i<3?2:3) : (facilities()>5?2:1);
        // Every modern board has at least one entry-level applicant.
        const int level=modern && !i ? 1 : 1+int((roll>>6)%cap);
        return {seed,roll,profile,level,modern};
    }
};
struct Local {
    unsigned hired=0,bought[2]{};
    // Bits 0..6 indicate hires, 7..13 indicate examinations.
    bool signedUp(int i) const {return (hired>>i)&1u;}
    bool examined(int i) const {return (hired>>(applicants+i))&1u;}
    bool empty() const {return !hired && !bought[0] && !bought[1];}
    // Use the idle bits of the existing three-word daily register. Keep
    // all service quantities, signups and examinations at the old offsets.
    static constexpr int split=firstModel+64-4*legacyGoods;
    static constexpr int endBit=2*applicants+goods-split;
    static_assert(legacyGoods==11 && split<goods && endBit<32);
    int used(int i) const {
        if(i<firstModel)return (bought[i/8]>>(4*(i%8)))&15;
        if(i<split)return (bought[1]>>(32+i-split))&1u;
        return (hired>>(2*applicants+i-split))&1u;
    }
    int stock(int i,bool workshop=false) const {
        return (i==TOOL_PACK && workshop ? 9 : i<supplies ? 6 : i<firstModel ? 3 : 1)-used(i);
    }
    void buy(int i){
        if(i<firstModel)bought[i/8]+=1u<<(4*(i%8));
        else if(i<split)bought[1]|=1u<<(32+i-split);
        else hired|=1u<<(2*applicants+i-split);
    }
    bool valid(bool workshop=false) const {
        if(hired>>endBit)return false;
        for(int i=0;i<legacyGoods;++i)if(stock(i,workshop)<0)return false;
        return true;
    }
    template<class V> void fields(V v){v(hired);v(bought[0]);v(bought[1]);}
};
struct Account {
    commerce::Book goodsBook{}; // v40 extension
    workshop::Queue workshop{}; // serialized in the ship extension, after the v19 economy
    int origin=START_FOUNDERS; // stored in the campaign extension, outside the v19 ledger
    // Every new departure writes a named origin. Its high bit stays
    // reserved when the same header grows to include old employee IDs.
    static constexpr unsigned modernFlag=1u<<31;
    static constexpr unsigned pressureFlag=1u<<30;
    static_assert(roster::identityLimit*START_COUNT+START_COUNT-1 < pressureFlag);
    bool modern=!pace::historical;
    bool pressure=false;
    const departure::Manifest& initial() const {return departure::manifest(origin,modern);}
    unsigned originHeader() const {
        return unsigned(origin)|(modern ? modernFlag : 0u)|(pressure ? pressureFlag : 0u);
    }
    bool decodeOrigin(unsigned header){
        modern=header&modernFlag;
        pressure=header&pressureFlag;
        if(pressure && !modern)return false;
        origin=int(header&~(modernFlag|pressureFlag));
        return departure::known(origin) && (modern || origin!=START_FOUNDERS);
    }
    int tryouts=0; // included in hiring
    // Older hires wore their employee number as their face. Reserve that
    // whole range during migration even if one of them later leaves.
    int legacyPeople=0;
    int firstProfile() const {return initial().count+legacyPeople;}
    unsigned recruitmentHeader() const {return legacyPeople*START_COUNT+originHeader();}
    bool decodeRecruitment(unsigned header){
        modern=header&modernFlag;
        pressure=header&pressureFlag;
        if(pressure && !modern)return false;
        header&=~(modernFlag|pressureFlag);
        if(header/START_COUNT>roster::identityLimit || (modern && header>=START_COUNT))return false;
        legacyPeople=int(header/START_COUNT);
        origin=int(header%START_COUNT);
        return true;
    }
    int credits=initialFunds,rewards=0,sales=0,outlay=0,hiring=0,payroll=0,unpaid=0;
    int food=50,portion=0,kits=20*15,ammo=40;
    int foodUsed=0,repaired=0,medicineUsed=0,ammoUsed=0,hunger=0;
    int next=0,camp=0;
    Local local[townCount+ground::extraTowns]{};
    unsigned repairing[Cargo::limit/32]{};
    static constexpr int words=18+3*townCount+Cargo::limit/32;
    template<class V> void fields(V v){
        v(credits);v(rewards);v(sales);v(outlay);v(hiring);v(payroll);v(unpaid);
        v(food);v(portion);v(kits);v(ammo);
        v(foodUsed);v(repaired);v(medicineUsed);v(ammoUsed);v(hunger);
        v(next);v(camp);
        for(int i=0;i<townCount;i++)local[i].fields(v);
        for(auto& mask:repairing)v(mask);
    }
    static constexpr int groundWords=3*ground::extraTowns;
    template<class V> void groundFields(V v,int n=ground::extraTowns){
        for(int i=townCount;i<townCount+n;i++)local[i].fields(v);
    }
    bool marked(int i) const {return (repairing[i/32]>>(i%32))&1u;}
    void mark(int i,bool on){
        auto& word=repairing[i/32];
        const unsigned bit=1u<<(i%32);
        if(on)word|=bit;else word&=~bit;
    }
    bool valid(const Company& crew,const Stores& stores,int producer=-1) const {
        if(tryouts<0 || tryouts>hiring || credits<0 || rewards<0 || sales<0 || outlay<0 || hiring<0 || payroll<0 || unpaid<0 ||
           !departure::known(origin) || 1LL*rewards+sales>maxCash-initial().credits ||
           credits!=initial().credits+1LL*rewards+sales-outlay-hiring-payroll || (unpaid && credits) ||
           food<0 || food>maxCash-25 || portion<0 || portion>=dayTicks || kits<0 || kits>150*15 ||
           ammo<0 || ammo>300 || foodUsed<0 || hunger<0 || repaired<0 || medicineUsed<0 || ammoUsed<0 ||
           foodUsed>60000000 || hunger>60000000 || repaired>maxCash-150*15 ||
           medicineUsed>300000000 || ammoUsed>maxCash-300 ||
           next>Cargo::serialLimit-field::units*SLOT_COUNT ||
           camp<0 || camp>dayTicks || stores.medicine<0 || stores.medicine>100 ||
           !stores.cargo.validTraded(crew,next,goodsBook.issued) ||
           !goodsBook.valid(stores.cargo,outlay,sales) || !workshop.valid(*this,stores,crew))return false;
        for(int i=0;i<townCount+ground::extraTowns;++i)if(!local[i].valid(i==producer))return false;
        for(int i=0;i<Cargo::limit;++i)if(marked(i) &&
           (i>=stores.cargo.count || stores.cargo.read(i,KIND)==POWER_CELL ||
            stores.cargo.read(i,CONDITION)>=stores.cargo.read(i,MAX_CONDITION)))return false;
        return true;
    }
    void settle(){
        const int transfer=minimum(credits,unpaid);
        credits-=transfer;unpaid-=transfer;payroll+=transfer;
    }
    bool canDeposit(int amount) const {
        return amount>=0 && 1LL*initial().credits+rewards+sales+amount<=maxCash;
    }
    bool deposit(int amount,int& source){
        if(!canDeposit(amount))return false;
        credits+=amount;source+=amount;settle();
        return true;
    }
    bool reward(int amount){return deposit(amount,rewards);}
    void pay(int amount){
        unpaid+=minimum(maxCash-unpaid,amount);
        settle();
    }
    void consume(int demand){
        portion+=demand;
        if(portion>=dayTicks){
            portion-=dayTicks;
            if(food){--food;++foodUsed;}else ++hunger;
        }
    }
    void recharge(Company& crew){
        for(int i=0;i<crew.count && ammo;++i)
            for(int s=BATTERY;s<=SPARE;++s){
                auto& cell=crew.at(i).kit.items[s];
                const int amount=minimum(ammo,gear::spec(cell.kind).maximum-cell.condition);
                cell.condition+=amount;ammo-=amount;ammoUsed+=amount;
            }
    }
    int damaged(const Company& crew,const Cargo& cargo) const {
        int loss=0;
        for(int i=0;i<crew.count;++i)
            for(int s=0;s<SLOT_COUNT;++s)
                if(s!=BATTERY && s!=SPARE)loss+=due(crew.members[i],s);
        for(int i=0;i<cargo.count;++i)if(marked(i))loss+=cargo.read(i,MAX_CONDITION)-cargo.read(i,CONDITION);
        return loss;
    }
    static int treatment(const Company& crew){
        int count=0;
        for(int i=0;i<crew.count;++i)count+=__builtin_popcount(crew.members[i].injuries.mask&injury::temporaryMask);
        return count;
    }
    void hour(Company& crew,Stores& stores,Activity activity,bool newDay,const ward::Ward& ward={},int level=0,int repairRate=3,int clinicBeds=0){
        const int speed=activity==Activity::Travel ? repairRate : 2*repairRate;
        auto service=[&](int& current,int maximum){
            const int amount=minimum(minimum(maximum-current,speed),kits);
            kits-=amount;current+=amount;repaired+=amount;
        };
        for(int i=0;i<crew.count;++i){
            auto& m=crew.members[i];
            // The port clinic admits the first wounded in hire order.
            // Reassign free beds every hour. Ship beds and supplies stay intact.
            const int clinic=activity==Activity::Camp ? ward::admit(m,clinicBeds) : 0;
            m.healHours(1,activity,ward.bonus(m.id,level)+clinic);
            if(newDay){
                const int before=stores.medicine;
                m.injuries.treat(stores.medicine);
                medicineUsed+=before-stores.medicine;
            }
            for(int s=0;s<SLOT_COUNT && kits;++s)
                if(s!=BATTERY && s!=SPARE)service(condition(m,s),gear::spec(m.kit.items[s].kind).maximum);
            m.kit.roundLoad=m.kit.load();
        }
        auto& cargo=stores.cargo;
        for(int i=0;i<cargo.count && kits;++i)if(marked(i)){
            const int maximum=cargo.read(i,MAX_CONDITION);
            service(cargo.items[i].condition,maximum);
            if(cargo.items[i].condition==maximum)mark(i,false);
        }
        if(newDay)for(auto& shop:local)shop={};
    }
    Candidate candidate(const Port& p,int i) const {
        auto offer=p.candidate(i,firstProfile());
        offer.formations=pressure;
        return offer;
    }
    bool validRecruits(unsigned seed,unsigned day,const Company& crew,bool extended,int master=-1) const {
        // Validate independently of current presentation order. The ledger
        // is cumulative, while the port bits expire together at dawn.
        int today=0;
        int soldToday=0;
        for(int p=0;p<townCount+ground::extraTowns;++p)if(!local[p].empty()){
            const Port port{p,seed,day,50,modern};
            for(int i=0;i<applicants;++i)if(local[p].examined(i))
                today+=tryoutFee(candidate(port,i).price());
            for(int i=firstModel;i<goods;++i)if(local[p].used(i)){
                if(!port.carries(i) || ++soldToday>next)return false;
            }
        }
        if(today>tryouts || master>=crew.nextId)return false;
        const int base=firstProfile();
        if(extended && (base>crew.nextId || (base==crew.nextId && !tryouts)))return false;
        for(int slot=0;slot<roster::storageCapacity;++slot){
            const auto& m=crew.members[slot];
            if(slot<crew.count && m.id==master){
                auto offer=foreman(seed);
                if(!extended || m.recruit!=offer.profile || m.background!=offer.background() ||
                   m.traits!=offer.traits() || m.level<offer.level)return false;
                continue;
            }
            if(!m.recruit){
                if(extended && slot<crew.count && m.id>=base)return false;
                continue;
            }
            if(slot>=crew.count || m.id<base || m.recruit<base)return false;
            const unsigned serial=unsigned(m.recruit-base),board=serial/applicants;
            const int p=int(board/generations);
            const unsigned issued=board%generations;
            if(p>=townCount+ground::extraTowns || issued>day)return false;
            const int i=int((serial%applicants+applicants-seed%applicants)%applicants);
            if(issued==day && !local[p].signedUp(i))return false;
            const auto offer=candidate({p,seed,issued,50,modern},i);
            if(offer.background()!=m.background || offer.traits()!=m.traits || offer.level>m.level)return false;
            for(int j=0;j<slot;++j)if(crew.members[j].recruit==m.recruit)return false;
        }
        return true;
    }
    bool available(const Port& p,int i,const Company& crew) const {
        const auto offer=candidate(p,i);
        return !local[p.index].signedUp(i) && crew.count<crew.capacity &&
               credits>=offer.price() && offer.canIssue(next) && crew.nextId<roster::identityLimit &&
               next<=Cargo::serialLimit-field::units*SLOT_COUNT-SLOT_COUNT;
    }
    bool canTry(const Port& p,int i) const {
        const auto& board=local[p.index];
        return !board.signedUp(i) && !board.examined(i) && credits>=tryoutFee(candidate(p,i).price());
    }
    bool tryout(const Port& p,int i,int profile){
        if(unsigned(i)>=applicants || !canTry(p,i))return false;
        const auto applicant=candidate(p,i);
        if(profile && profile!=applicant.profile)return false;
        const int cost=tryoutFee(applicant.price());
        local[p.index].hired|=1u<<(applicants+i);
        credits-=cost;hiring+=cost;tryouts+=cost;
        return true;
    }
    bool hire(const Port& p,int i,Company& crew,int profile=0){
        if(unsigned(i)>=applicants || !available(p,i,crew))return false;
        const auto applicant=candidate(p,i);
        if(profile && profile!=applicant.profile)return false;
        if(!applicant.enlist(crew,next))return false;
        local[p.index].hired|=1u<<i;
        credits-=applicant.price();hiring+=applicant.price();
        return true;
    }
    int amount(int i,const Stores& stores) const {
        switch(i){
            case TOOL_PACK:return minimum(bundle[i],(150*15-kits-workshop.kitSpace())/15);
            case MEDICAL_PACK:return minimum(bundle[i],100-stores.medicine-workshop.pending(CRAFT_MEDICINE));
            case AMMO_PACK:return minimum(bundle[i],300-ammo-workshop.reserved(&workshop::RecipeData::ammo));
            case FOOD_PACK:return bundle[i];
        }
        return 1;
    }
    bool affordable(const Port& p,int i,const Stores& stores) const {
        if(!p.carries(i) || !local[p.index].stock(i,p.workshop) || credits<p.price(i))return false;
        if(i>=firstModel && next>=Cargo::issueLimit(i-supplies))return false;
        switch(i){
            case FOOD_PACK:return food<=maxCash-50-workshop.reserved(&workshop::RecipeData::food);
            case TOOL_PACK:case MEDICAL_PACK:case AMMO_PACK:return amount(i,stores)>0;
            default:return canStow(stores.cargo) &&
                           next<Cargo::serialLimit-field::units*SLOT_COUNT;
        }
    }
    bool buy(const Port& p,int i,Company& crew,Stores& stores){
        if(unsigned(i)>=goods || !affordable(p,i,stores))return false;
        const int amount=p.price(i);
        auto& cargo=stores.cargo;
        switch(i){
            case FOOD_PACK:food+=bundle[i];break;
            case TOOL_PACK:kits+=this->amount(i,stores)*15;break;
            case MEDICAL_PACK:stores.medicine+=this->amount(i,stores);break;
            case AMMO_PACK:ammo+=this->amount(i,stores);recharge(crew);break;
            default:{
                const int kind=i-supplies;
                cargo.items[cargo.count++]={Cargo::make(next++,kind,false),p.condition(kind)};
            }
        }
        local[p.index].buy(i);
        credits-=amount;outlay+=amount;
        return true;
    }
    bool sell(const Port& p,int i,int serial,Cargo& cargo){
        if(i<0 || i>=cargo.count || cargo.items[i].source!=serial || workshop.locked(serial) || !deposit(p.resale(cargo,i),sales))return false;
        remove(i,cargo);
        return true;
    }
    void remove(int i,Cargo& cargo){
        for(int j=i;j+1<cargo.count;++j)mark(j,marked(j+1));
        mark(cargo.count-1,false);
        cargo.remove(i);
    }
    bool canStow(const Cargo& cargo) const {
        return workshop.canStore(cargo);
    }
    bool stow(int slot,int target,int serial,Company& crew,Cargo& cargo){
        if(!crew.slot(slot) || !gear::validSlot(target) || !canStow(cargo))return false;
        auto& m=crew.at(slot);
        auto& item=m.kit.items[target];
        if(serial==-1 || serial!=item.serial)return false;
        cargo.items[cargo.count++]={serial,condition(m,target)};
        item=gear::empty;
        condition(m,target)=0;
        m.kit.roundLoad=m.kit.load();
        return true;
    }
    bool fit(int slot,int target,int serial,Company& crew,Cargo& cargo){
        if(!crew.slot(slot) || !gear::validSlot(target))return false;
        int i=cargo.find(serial);
        if(i<0 || workshop.locked(serial) || !gear::fits(target,cargo.read(i,KIND)))return false;
        auto& m=crew.at(slot);
        auto& item=m.kit.items[target];
        auto& box=cargo.items[i];
        const Cargo::Entry former{item.serial,condition(m,target)};
        item={box.source,int(cargo.read(i,KIND)),0};
        condition(m,target)=box.condition;
        m.kit.roundLoad=m.kit.load();
        if(former.source==-1)remove(i,cargo);
        else {box=former;mark(i,false);}
        return true;
    }
    bool toggle(int serial,Cargo& cargo){
        int i=cargo.find(serial);
        if(i<0 || cargo.read(i,KIND)==POWER_CELL || cargo.read(i,CONDITION)>=cargo.read(i,MAX_CONDITION))return false;
        mark(i,!marked(i));return true;
    }

    double market(const Port& p,int i,int key,const Company& crew,const Stores& stores,bool hiringDesk) const {
        if(hiringDesk){
            if(unsigned(i)>=applicants)return -1;
            const auto applicant=candidate(p,i);
            const auto& board=local[p.index];
            switch(key){
                case BACKGROUND:return applicant.background();
                case COMBAT_ROLE:return applicant.outfit().role();
                case CHARGES:return applicant.outfit().charges();
                case AVAILABLE_ACTIONS:return applicant.outfit().actions();
                case PROFILE_ID:return applicant.profile;
                case RANK:return applicant.level;
                case TRAIT_MASK:return board.examined(i)||board.signedUp(i) ? applicant.traits() : -1;
                case TRIED:return board.examined(i);
                case CAN_TRY:return canTry(p,i);
                case TRYOUT_PRICE:return tryoutFee(applicant.price());
                case BUY_PRICE:return applicant.price();
                case PROFESSION_COST:return fee[applicant.background()];
                case OUTFIT_COST:return applicant.outfitFee();
                case LEVEL_COST:return applicant.rankFee();
                case STOCK:return !board.signedUp(i);
                case CAN_BUY:return available(p,i,crew);
                case WAGE:return applicant.rate();
                case HIRED_SLOT:
                    if(board.signedUp(i))for(int j=0;j<crew.count;++j)
                        if(crew.at(j).recruit==applicant.profile)return j;
                    return -1;
            }
        }else if(p.carries(i)){
            switch(key){
                case BUY_PRICE:return p.price(i);
                case BASE_PRICE:return i<supplies ? worth[i] : gear::value(i-supplies,modern);
                case EQUIPMENT_RATE:return i<supplies ? -1 : p.equipmentRate(i-supplies);
                case LOT_SIZE:return amount(i,stores);
                case STOCK:return local[p.index].stock(i,p.workshop);
                case CAN_BUY:return affordable(p,i,stores);
                case OFFER_KIND:case KIND:return i<supplies ? -1 : i-supplies;
                case CONDITION:return i<supplies ? -1 : p.condition(i-supplies);
                default:return gear::info(i-supplies,key,modern);
            }
        }
        return -1;
    }
};
}
