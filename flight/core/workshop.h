#pragma once
#include "voyage.h"

namespace workshop {
using Cargo=debrief::Cargo;
using Stores=voyage::Stores;
// SPACE.md, 12A. Test inputs only. No campaign or combat rates are changed.
// Durations are base flight ticks. A battery uses the existing B6 capacity.
struct RecipeData { int ticks, food, kits, ammo, cells, result; };
constexpr RecipeData recipes[RECIPE_COUNT]={
    {180,0,1,gear::spec(POWER_CELL).maximum,0,1},
    {120,2,1,0,0,1},
    {90,0,0,0,1,1}
};
constexpr int capacity=3;
constexpr int departureLimit=Cargo::limit-field::units*SLOT_COUNT;
constexpr int serialLimit=Cargo::serialLimit-field::units*SLOT_COUNT;

struct Order {
    int id=0, type=0, serial=-1, work=0;
    template<class V> void fields(V v){v(id);v(type);v(serial);v(work);}
};
struct Queue {
    int issued=0,count=0,completed[RECIPE_COUNT]{},lastCell=-1;
    Order orders[capacity]{};
    static constexpr int words=3+RECIPE_COUNT+capacity*4;
    template<class V> void fields(V v){
        v(issued);v(count);
        for(auto& n:completed)v(n);
        v(lastCell);
        for(auto& order:orders)order.fields(v);
    }

    // Numeric inputs are removed from available stock on admission. Keep
    // enough room for both the products and a full refund at any time.
    int reserved(int RecipeData::*field) const {
        int n=0;
        for(int i=0;i<count;++i)n+=recipes[orders[i].type].*field;
        return n;
    }
    int pending(int type) const {
        int n=0;
        for(int i=0;i<count;++i)if(orders[i].type==type)n+=recipes[type].result;
        return n;
    }
    int kitSpace() const {return 15*(reserved(&RecipeData::kits)+pending(CRAFT_KIT));}
    bool locked(int serial) const {
        for(int i=0;i<count;++i)
            if(orders[i].type==CRAFT_KIT && orders[i].serial==serial)return true;
        return false;
    }
    bool canStore(const Cargo& cargo) const {return cargo.count+pending(CRAFT_CELL)<departureLimit;}
    bool source(const Cargo& cargo,int serial) const {
        return serial>=0 && !locked(serial) && cargo.read(cargo.find(serial),KIND)==POWER_CELL;
    }
    bool available(const Cargo& cargo) const {
        for(int i=0;i<cargo.count;++i)
            if(cargo.read(i,KIND)==POWER_CELL && !locked(cargo.items[i].source))return true;
        return false;
    }
    template<class Account>
    int block(int type,const Account& bank,const Stores& stores) const {
        if(count==capacity)return CRAFT_FULL;
        if(issued==2147483647)return CRAFT_LIMIT;
        const auto& r=recipes[type];
        if(bank.food<r.food)return CRAFT_LOW_FOOD;
        if(bank.kits<r.kits*15)return CRAFT_LOW_KITS;
        if(bank.ammo<r.ammo)return CRAFT_LOW_AMMO;
        if(type==CRAFT_CELL){
            if(bank.next>=serialLimit)return CRAFT_LIMIT;
            if(!canStore(stores.cargo))return CRAFT_STORAGE;
        }
        if(type==CRAFT_MEDICINE && stores.medicine+pending(type)+r.result>100)return CRAFT_STORAGE;
        if(type==CRAFT_KIT){
            if(!available(stores.cargo))return CRAFT_NEED_CELL;
            if(bank.kits+kitSpace()+15*r.result>150*15)return CRAFT_STORAGE;
        }
        return CRAFT_OK;
    }
    void remove(int i){
        --count;
        for(;i<count;++i)orders[i]=orders[i+1];
        orders[count]={};
    }
    template<class Account>
    bool command(int cmd,int a,int b,int c,Account& bank,const Stores& stores){
        if(c)return false;
        if(cmd==CANCEL_CRAFT && !b){
            for(int i=0;i<count;++i)if(orders[i].id==a){
                const auto& r=recipes[orders[i].type];
                bank.food+=r.food;bank.kits+=15*r.kits;bank.ammo+=r.ammo;
                remove(i);
                return true;
            }
        }
        if(cmd!=CRAFT || unsigned(a)>=RECIPE_COUNT || block(a,bank,stores)!=CRAFT_OK)return false;
        const auto& r=recipes[a];
        if(r.cells ? !source(stores.cargo,b) : b!=-1)return false;
        // A cancelled serial is retired. Later loot or a purchase cannot
        // alias a pending order, even after a save or a cargo row shift.
        const int serial=a==CRAFT_CELL ? Cargo::make(bank.next++,POWER_CELL,false) : b;
        bank.food-=r.food;bank.kits-=15*r.kits;bank.ammo-=r.ammo;
        orders[count++]={++issued,a,serial,0};
        return true;
    }
    bool blockedByLoot(const Cargo& cargo) const {
        return count && orders[0].type==CRAFT_CELL && cargo.count>=departureLimit;
    }
    template<class Account>
    void advance(Account& bank,Stores& stores,int bonus){
        if(!count || blockedByLoot(stores.cargo))return;
        auto& current=orders[0];
        const auto& r=recipes[current.type];
        current.work+=100+bonus;
        if(current.work<r.ticks*100)return;
        auto& cargo=stores.cargo;
        switch(current.type){
            case CRAFT_CELL:
                lastCell=current.serial;
                cargo.items[cargo.count++]={lastCell,gear::spec(POWER_CELL).maximum};
                break;
            case CRAFT_MEDICINE:stores.medicine+=r.result;break;
            case CRAFT_KIT:
                bank.remove(cargo.find(current.serial),cargo);
                bank.kits+=15*r.result;
                break;
        }
        ++completed[current.type];
        remove(0);
    }
    template<class Account>
    double read(int id,int key,const Account& bank,const Stores& stores,int bonus,bool editable) const {
        if(id==-1)switch(key){
            case CRAFT_COUNT:return count;
            case CRAFT_CAPACITY:return capacity;
            case CRAFT_SPEED:return bonus;
            case CRAFT_HELD_FOOD:return reserved(&RecipeData::food);
            case CRAFT_HELD_KITS:return reserved(&RecipeData::kits);
            case CRAFT_HELD_AMMO:return reserved(&RecipeData::ammo);
            case CRAFT_HELD_CELLS:return reserved(&RecipeData::cells);
            case CRAFT_LAST_CELL:return lastCell;
        }
        if(unsigned(id)<RECIPE_COUNT){
            const auto& r=recipes[id];
            switch(key){
                case CRAFT_TICKS:return r.ticks;
                case CRAFT_FOOD:return r.food;
                case CRAFT_KITS:return r.kits;
                case CRAFT_AMMO:return r.ammo;
                case CRAFT_CELLS:return r.cells;
                case CRAFT_RESULT:return r.result;
                case CRAFT_BLOCK:return editable ? block(id,bank,stores) : CRAFT_STOPPED;
                case CRAFT_COMPLETED:return completed[id];
            }
        }
        if(id>=0 && id<count){
            const auto& order=orders[id];
            const int total=recipes[order.type].ticks*100;
            switch(key){
                case CRAFT_ID:return order.id;
                case CRAFT_RECIPE:return order.type;
                case CRAFT_SERIAL:return order.serial;
                case CRAFT_PROGRESS:return order.work/100.;
                case CRAFT_REMAINING:return !id && blockedByLoot(stores.cargo) ? -1 :
                    (total-order.work+99+bonus)/(100+bonus);
            }
        }
        return -1;
    }
    // Called after the ordinary bank/cargo checks. Reject forged output ids
    // even if the existing instance has a different kind or trophy flag.
    template<class Account>
    bool valid(const Account& bank,const Stores& stores,const roster::Company& crew) const {
        if(count<0 || count>capacity || issued<count)return false;
        long long used=count;
        for(int n:completed){if(n<0)return false;used+=n;}
        if(used>issued)return false;
        auto constructed=[&](int serial){
            return serial>=Cargo::trophyBase && (serial&15)==POWER_CELL*2 &&
                   Cargo::number(serial)<bank.next;
        };
        if(completed[CRAFT_CELL] ? !constructed(lastCell) : lastCell!=-1)return false;
        int previous=0;
        for(int i=0;i<capacity;++i){
            const auto& o=orders[i];
            if(i>=count){
                if(o.id || o.type || o.serial!=-1 || o.work)return false;
                continue;
            }
            if(o.id<=previous || o.id>issued || unsigned(o.type)>=RECIPE_COUNT ||
               o.work<0 || o.work%10 || o.work>=100*recipes[o.type].ticks || (i && o.work))return false;
            previous=o.id;
            for(int j=0;j<i;++j)if(o.serial!=-1 && orders[j].serial==o.serial)return false;
            if(o.type==CRAFT_MEDICINE){if(o.serial!=-1)return false;continue;}
            if(o.type==CRAFT_KIT){
                if(stores.cargo.read(stores.cargo.find(o.serial),KIND)!=POWER_CELL)return false;
                continue;
            }
            if(!constructed(o.serial) || o.serial<=lastCell)return false;
            for(int j=0;j<i;++j)if(orders[j].type==CRAFT_CELL && orders[j].serial>=o.serial)return false;
            auto aliases=[&](int s){return s>=Cargo::trophyBase && !Cargo::crate(s) && Cargo::number(s)==Cargo::number(o.serial);};
            for(int j=0;j<stores.cargo.count;++j)if(aliases(stores.cargo.items[j].source))return false;
            for(int j=0;j<crew.count;++j)
                for(auto& item:crew.members[j].kit.items)if(aliases(item.serial))return false;
        }
        return bank.food<=2147483647-25-reserved(&RecipeData::food) &&
               bank.kits+kitSpace()<=150*15 && bank.ammo+reserved(&RecipeData::ammo)<=300 &&
               stores.medicine+pending(CRAFT_MEDICINE)<=100;
    }
};
}
