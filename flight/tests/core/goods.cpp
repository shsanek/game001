#include "economy.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <set>
#include <vector>

namespace {
using namespace economy;
using Bytes=std::vector<unsigned char>;
FILE* trace;
int steps=0;
Bytes snapshot(){
    const auto* p=savePtr();
    return {p,p+saveSize()};
}
unsigned hash(const Bytes& data,int skip=0){
    unsigned h=2166136261u;
    for(int i=0;i<int(data.size())-skip;++i)h=(h^data[i])*16777619u;
    return h;
}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
int game(int key){return int(readGame(GAME,0,key));}
int offer(int kind,int key){return int(readGame(MARKET,SUPPLY_COUNT+kind,key));}
int box(int index,int key){return int(readGame(CARGO,index,key));}
void step(int command,int a=0,int b=0,int c=0,int expected=1){
    const auto before=snapshot();
    int ok=command==-2 ? startCampaign(a,b) : command==-1 ? voyageAuto() : act(command,a,b,c);
    if(ok!=expected)std::fprintf(stderr,"goods step %d: %d %d %d %d\n",steps,command,a,b,c);
    assert(ok==expected);
    const auto after=snapshot();
    if(!ok)assert(after==before);
    std::fprintf(trace,"%d %d %d %d %d %u\n",command,a,b,c,ok,hash(after));
    const bool docked=game(PORT_OPEN);
    start(7,DRILL);
    assert(load(after) && snapshot()==after);
    if(docked)assert(act(PORT,1,0,0));
    ++steps;
}
void refuse(int command,int a=0,int b=0,int c=0){step(command,a,b,c,0);}
void corrupt(int serial,int offset,int value){
    auto before=snapshot(),edited=before;
    unsigned matches=0;
    for(size_t i=0;i+8<edited.size();i+=4){
        int n;
        std::memcpy(&n,edited.data()+i,4);
        if(n==serial){std::memcpy(edited.data()+i+offset,&value,4);++matches;}
    }
    assert(matches==1);
    const auto crc=hash(edited,4);
    std::memcpy(edited.data()+edited.size()-4,&crc,4);
    assert(!load(edited) && snapshot()==before);
}
void catalogue(){
    static_assert(DUPLEX==0 && POWER_CELL==4 && VISOR==5 && CASING==6 && EMPTY_GEAR==7);
    int totals[SLOT_COUNT]{};
    for(int kind=0;kind<ITEM_KIND_COUNT;++kind){
        if(kind==EMPTY_GEAR)continue;
        const auto item=gear::spec(kind);
        assert(item.tier>=1 && item.tier<=3 && item.value>0 && item.maximum>0);
        assert(bool(item.actions)==(item.slot==MODULE));
        ++totals[item.slot];
        for(int slot=-1;slot<=SLOT_COUNT;++slot)
            assert(gear::fits(slot,kind)==(slot==item.slot || (gear::bag(slot) && slot==item.slot+1)));
        for(int key:{GEAR_SLOT,GEAR_TIER,BASE_PRICE,BURDEN,MAX_CONDITION,GEAR_VISION,ACTION_MASK})
            assert(readGame(CATALOG,kind,key)==gear::info(kind,key));
        const int boundary=Cargo::issueLimit(kind);
        assert(Cargo::make(boundary,kind,false)==-1);
        for(int i:{0,1,12345,boundary-1})for(bool trophy:{true,false}){
            int id=Cargo::make(i,kind,trophy);
            assert(kind>=MOD_FAN ? Cargo::series(id) && id< -1 : id>=Cargo::trophyBase);
            assert(Cargo::issuedGear(id) && Cargo::number(id)==i && Cargo::loot(id)==trophy && Cargo::kind(id)==kind);
            assert(!Cargo::crate(id));
            if(kind<EMPTY_GEAR)assert(id==Cargo::trophyBase+16*i+kind*2+trophy);
        }
    }
    for(int bad:{-1,int(EMPTY_GEAR),int(ITEM_KIND_COUNT),2147483647}){
        assert(readGame(CATALOG,bad,GEAR_SLOT)==-1 && Cargo::make(0,bad,false)<0);
        assert(!gear::fits(MODULE,bad) && !gear::fits(SUIT,bad));
    }
    assert(Cargo::make(Cargo::expandedLimit,MOD_TICK,false)==-1);
    assert(Cargo::make(Cargo::serialLimit-1,CASING,true)>0);
    assert(totals[HELMET]==11 && totals[SUIT]==11 && totals[MODULE]==19 && totals[BATTERY]==1);
    std::set<unsigned long long> stocks;
    int seen[ITEM_KIND_COUNT]{};
    for(unsigned day=0;day<8;++day)for(int index=0;index<townCount+ground::extraTowns;++index){
        Port port{index,42,day,50};
        unsigned long long basket=0;
        int local[SLOT_COUNT]{};
        for(int k=MOD_TICK;k<ITEM_KIND_COUNT;++k){
            const auto def=gear::spec(k);
            const int cost=port.price(supplies+k);
            if(cost<0)continue;
            ++seen[k];
            ++local[def.slot];
            basket|=1ull<<(k-MOD_TICK);
            const int condition=port.condition(k);
            assert(cost==port.quote(def.value,true,condition,def.maximum));
            assert(condition>0 && condition<=def.maximum && (condition<def.maximum)==(def.tier==1));
        }
        assert(local[MODULE]>=6 && local[SUIT]>=6 && local[HELMET]>=6);
        stocks.insert(basket);
    }
    for(int k=MOD_TICK;k<ITEM_KIND_COUNT;++k)assert(seen[k]);
    assert(stocks.size()>100);
    std::printf("Goods: %zu distinct assortments, 19 modules, 11 helmets, 11 suits, one cell\n",stocks.size());
}
void trade(){
    for(int kind=MOD_TICK;kind<ITEM_KIND_COUNT;++kind){
        Account account{};
        Stores stores{};
        Company crew{};
        crew.reset(FOUNDERS,[](int){return 1;},false);
        Port shop{0,99,0,50};
        const int row=supplies+kind;
        while(!shop.carries(row)){++shop.index;assert(shop.index<townCount);}
        assert(account.reward(10000));
        auto& cargo=stores.cargo;
        const int start=account.credits;
        assert(account.buy(shop,row,crew,stores) && !account.buy(shop,row,crew,stores));
        const int serial=cargo.read(0,SERIAL);
        const auto spec=gear::spec(kind);
        assert(cargo.count==1 && account.credits==start-shop.price(row));
        assert(cargo.read(0,KIND)==kind && cargo.read(0,CONDITION)==shop.condition(kind));
        assert(account.valid(crew,stores) && account.validRecruits(99,0,crew,false));
        assert(account.fit(0,spec.slot,serial,crew,cargo) && account.valid(crew,stores));
        assert(condition(crew.at(0),spec.slot)==shop.condition(kind));
        assert(crew.at(0).kit.maximum(spec.slot)==spec.maximum);
        assert(account.stow(0,spec.slot,serial,crew,cargo));
        assert(account.fit(1,spec.slot,serial,crew,cargo));
        auto& person=crew.at(1);
        auto& amount=condition(person,spec.slot);
        amount=spec.maximum-6;
        account.hour(crew,stores,Activity::Travel,false);
        assert(amount==spec.maximum-3 && account.repaired==3);
        assert(account.stow(1,spec.slot,serial,crew,cargo));
        assert(account.toggle(serial,cargo));
        account.hour(crew,stores,Activity::Camp,true);
        const int i=cargo.find(serial);
        assert(i>=0 && cargo.read(i,CONDITION)==spec.maximum && account.repaired==6);
        assert(account.local[shop.index].empty() && !account.marked(i));
        const int cash=account.credits;
        assert(account.sell(shop,i,serial,cargo) && !account.sell(shop,i,serial,cargo));
        assert(account.credits==cash+shop.quote(spec.value,false) && account.valid(crew,stores));
    }
    Company crew{};
    Stores stores{};
    Account account{};
    auto& cargo=stores.cargo;
    cargo.count=2;
    cargo.items[0]={Cargo::make(0,SUIT_10,false),320};
    cargo.items[1]={Cargo::make(0,VISOR,false),80};
    assert(!cargo.validTraded(crew,2));
    cargo.items[1]={Cargo::make(1,HELM_10,true),300};
    assert(cargo.validTraded(crew,2) && !cargo.validTraded(crew,1));
    cargo.items[0].condition=321;
    assert(!cargo.validTraded(crew,2));
    cargo.items[0].condition=320;
    account.next=0;
    assert(account.workshop.command(CRAFT,CRAFT_CELL,-1,0,account,stores));
    account.next=2;
    assert(!account.workshop.valid(account,stores,crew)); // reserved cell has the same number
    Local board{};
    board.hired=(1u<<(2*applicants))-1;
    for(int i=0;i<goods;++i)if(i!=supplies+EMPTY_GEAR)
        while(board.stock(i)>0)board.buy(i);
    for(int i=0;i<applicants;++i)assert(board.signedUp(i) && board.examined(i));
    assert(board.valid());
    for(int i=0;i<goods;++i)if(i!=supplies+EMPTY_GEAR)assert(!board.stock(i));
    board.hired|=1u<<31;
    assert(!board.valid());
}
void defense(){
    static_assert(gear::ceiling(HELMET)==300 && gear::ceiling(SUIT)==320);
    for(int load=0;load<=62;++load){
        const auto reduction=.4+std::pow(load<=15 ? 0 : load-15,1.23)/100;
        assert(std::abs(damage::veilScale(load)*1e-6-std::min(1.,reduction))<.00000051);
    }
    auto kit=gear::fixture(0);
    kit.items[SUIT].kind=SUIT_10;
    kit.items[HELMET].kind=HELM_10;
    assert(kit.protectionLoad()==62 && kit.load()==73 && kit.load(true)==55);
    field::Profile profile{};
    profile.vision=kit.vision();
    assert(profile.sight({})==4);
    damage::Vitals v{60,320,300};
    damage::Modifiers mods{};
    mods.plating=620;
    auto d=damage::apply(v,CONTACT,[](int n){return n;},60,mods);
    assert(d.armorBefore==320 && d.read(ARMOR_BEFORE,CONTACT)==320 && v.body==296 && v.head==300);
    d=damage::apply(v,CONTACT,[](int){return 1;},60,mods);
    assert(d.armorBefore==300 && d.critical() && v.head==278);
}
void armorPerks(){
    // The full armor load governs VEIL even with LIFT. Rebuild historical
    // mitigation from the fixed slots without changing the saved word count.
    field::Board board{};
    field::fixture(board);
    turns::Schedule queue{};
    queue.reset();
    auto& target=queue.people[12];
    target.gear.items[HELMET].kind=HELM_7;
    target.gear.items[SUIT].kind=SUIT_7;
    target.vitals.body=target.startingBody=150;
    target.vitals.head=target.startingHead=150;
    target.perks.known=perks::bit(PERK_VEIL)|perks::bit(PERK_LIFT)|perks::bit(PERK_HULL);
    board.profiles[12].perks=target.perks;
    combat::Journal journal{};
    combat::Resolution r{board,queue,journal,1,[](int){return 1;}};
    assert(r.apply({0,52,54,54,12,PULSE,0,0},ATTACKED));
    auto& hit=journal.rows[0].result;
    assert(hit.mods.armorLoad==27 && hit.mods.plating==300);
    assert(std::abs(hit.read(RECEIVED_PERCENT,PULSE)-61.2517)<1e-6);
    assert(hit.read(PLATING_PERCENT,PULSE)==85);
    std::vector<unsigned> words;
    perks::writeBattle(queue,journal,[&](unsigned x){words.push_back(x);});
    hit.mods={};
    unsigned at=0;
    assert(perks::readBattle(queue,journal,[&](){return words.at(at++);}));
    assert(at==words.size() && hit.mods.armorLoad==27 && hit.mods.plating==300);
    assert(std::abs(hit.read(RECEIVED_PERCENT,PULSE)-61.2517)<1e-6);
}
void patrols(){
    bool seen[ITEM_KIND_COUNT]{};
    for(int count=1;count<=field::units-field::crew;++count)for(unsigned seed=0;seed<256;++seed){
        const gear::Patrol patrol{seed,count};
        for(int id=field::crew;id<field::crew+count;++id){
            auto kit=patrol.grant(id);
            const auto original=kit;
            assert(kit.load()<=60 && kit.valid(id,false,id,false,&original));
            for(auto& item:kit.items)seen[item.kind]=true;
            for(int i=0;i<2;++i){
                auto& module=kit.items[MODULE];
                const int amount=(kit.actions()&itemskills::contactMask) ? 3 : 2;
                module.condition-=amount;
                assert(kit.valid(id,false,id,false,&original));
                ++module.condition;
                assert(!kit.valid(id,false,id,false,&original));
                --module.condition;
                kit.exchange(BACKUP);
            }
        }
    }
    for(int k=MOD_TICK;k<=MOD_NOVA;++k)assert(seen[k]);
}
void trip(){
    step(-2,42,START_FOUNDERS);
    step(SELECT);step(ADVANCE,250);step(PORT,1);
    for(int k:{int(EMPTY_GEAR),int(ITEM_KIND_COUNT),int(MOD_COMB)}){
        assert(offer(k,STOCK)<0 && fitInfo(MARKET,SUPPLY_COUNT+k,0,MODULE,LOAD_AFTER)<0);
        refuse(BUY_CARGO,SUPPLY_COUNT+k);
    }
    refuse(BUY_CARGO,SUPPLY_COUNT+MOD_NOVA);
    for(int kind:{MOD_TICK,HELM_5,SUIT_7}){
        const auto spec=gear::spec(kind);
        const int row=SUPPLY_COUNT+kind,index=game(CARGO_COUNT);
        const int load=fitInfo(MARKET,row,0,spec.slot,LOAD_AFTER);
        const int sight=fitInfo(MARKET,row,0,spec.slot,SIGHT_RANGE);
        const int cost=offer(kind,BUY_PRICE),amount=offer(kind,CONDITION),funds=game(CREDITS);
        assert(load>=0 && offer(kind,STOCK)==1);
        step(BUY_CARGO,row);
        assert(game(CREDITS)==funds-cost && !offer(kind,STOCK) && !offer(kind,CAN_BUY));
        refuse(BUY_CARGO,row);
        const int serial=box(index,SERIAL);
        assert(box(index,KIND)==kind && box(index,CONDITION)==amount);
        corrupt(serial,4,spec.maximum+1);
        refuse(FIT_CARGO,1,BATTERY,serial);
        step(FIT_CARGO,0,spec.slot,serial);
        assert(personItem(0,spec.slot,KIND)==kind && personItem(0,spec.slot,CONDITION)==amount);
        assert(readGame(PERSON,0,LOAD)==load && readGame(PERSON,0,SIGHT_RANGE)==sight);
    }
    const int serial=personItem(0,MODULE,SERIAL);
    step(STOW_ITEM,0,MODULE,serial);
    step(REPAIR_CARGO,serial);
    step(PORT);step(CAMP);step(ADVANCE,3600);step(ADVANCE,2700);
    assert(game(REPAIRED)==14 && box(3,CONDITION)==36 && !box(3,IN_REPAIR));
    step(PORT,1);step(TRYOUT,0);step(FIT_CARGO,1,BACKUP,serial);step(PREPARE,1,BACKUP);
    step(STOW_ITEM,1,MODULE,serial);
    const int cash=game(CREDITS),resale=box(4,SELL_PRICE);
    step(SELL_CARGO,4,serial);
    assert(game(CREDITS)==cash+resale);refuse(SELL_CARGO,4,serial);
    step(PORT);step(DESCEND);step(PORT,1);
    int local=-1;
    for(int k=SUIT_1;k<=SUIT_10;++k)if(offer(k,CAN_BUY)==1){local=k;break;}
    assert(local>=0);step(BUY_CARGO,SUPPLY_COUNT+local);
    step(PORT);step(ASCEND);step(DESCEND);step(PORT,1);
    assert(!offer(local,STOCK));
}
void armoredBattle(){
    step(-2,42,START_FOUNDERS);
    step(SELECT);step(ADVANCE,250);step(PORT,1);
    // Keep the team in the encounter long enough to take a direct hit
    // above the previous 100-point limit. Use only campaign commands.
    for(int id:{1,2})for(int slot:{MODULE,BACKUP})step(STOW_ITEM,id,slot,personItem(id,slot,SERIAL));
    for(int kind:{HELM_5,SUIT_7,MOD_TICK}){
        step(BUY_CARGO,SUPPLY_COUNT+kind);
        step(FIT_CARGO,0,gear::spec(kind).slot,box(game(CARGO_COUNT)-1,SERIAL));
    }
    const int serial=personItem(0,SUIT,SERIAL);
    step(PORT);step(DESCEND);step(PURSUE);step(PAUSE_FLIGHT);step(ADVANCE,3600);step(INTERCEPT);
    assert(readGame(UNIT,0,HEAD_ARMOR)==110 && readGame(UNIT,0,MAX_HEAD_ARMOR)==110);
    assert(readGame(UNIT,0,BODY_ARMOR)==150 && readGame(UNIT,0,MAX_BODY_ARMOR)==150);
    step(-1);
    assert(game(OUTCOME)==VICTORY && readGame(UNIT,0,BODY_ARMOR)==116);
    bool impact=false;
    for(int i=0;i<game(ATTEMPTS);++i)
        if(readGame(ACTION,i,VICTIM)==0 && readGame(DAMAGE,i,ARMOR_BEFORE)==150)impact=true;
    assert(impact);
    step(RETURN_CREW);
    assert(personItem(0,SUIT,SERIAL)==serial && personItem(0,SUIT,CONDITION)==116);
    assert(readGame(PERSON,0,MAX_BODY_ARMOR)==150);
}
void patrol(){
    step(-2,42,START_SETTLERS);
    step(SELECT,3);
    for(int i=0;i<45 && readGame(FLEET,-1,FLEET_PENDING)<0;++i){
        if(readGame(SHIP,0,PAUSED))step(PAUSE_FLIGHT);
        step(ADVANCE,120);
    }
    assert(readGame(FLEET,-1,FLEET_PENDING)==1);
    step(INTERCEPT);
    assert(itemInfo(12,MODULE,KIND)==MOD_COMB && itemInfo(12,SUIT,KIND)==SUIT_6);
    step(-1);
    assert(game(OUTCOME)==VICTORY && game(TROPHIES)>0);
    step(RETURN_CREW);
    int moved=0;
    for(int i=0;i<game(CARGO_COUNT);++i){
        const int kind=box(i,KIND),serial=box(i,SERIAL);
        assert(box(i,DISPOSITION)==TROPHY && Cargo::loot(serial) && Cargo::kind(serial)==kind);
        if(kind<MOD_TICK)continue;
        step(FIT_CARGO,0,gear::spec(kind).slot,serial);
        ++moved;
    }
    assert(moved>1);
}
}
int main(){
    catalogue();trade();defense();armorPerks();patrols();
    trace=std::fopen("build/goods.txt","w");assert(trace);
    trip();armoredBattle();patrol();
    std::fclose(trace);
    std::printf("Goods C++: %d restores, local offers, wear, repair, resale, patrol and salvage OK\n",steps);
}
