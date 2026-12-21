#pragma once
#include "roster.h"

// Б6, 09Б. Only the return from a voyage transfers items into cargo. A
// training report reads the same manifest without owning anything here.
namespace debrief {
struct Cargo {
    // The shop keeps a reserve for loot. After a battle a full hold must
    // still be able to reach a port to sell goods.
    static constexpr int limit = 1024;
    static constexpr int words = 1 + 2*limit;
    static constexpr int trophyBase = 1 << 30;
    static_assert(roster::identityLimit+field::units <= trophyBase/SLOT_COUNT);
    int count;
    struct Entry { int source, condition; } items[limit];

    bool canDepart() const {
        return count >= 0 && count <= limit;
    }
    template<class Visit> void fields(Visit v) {
        v(count);
        for (auto& item : items) { v(item.source); v(item.condition); }
    }
    static bool trophy(int serial) {
        return serial >= field::crew*SLOT_COUNT && serial < field::units*SLOT_COUNT;
    }
    // Older snapshots use the original grant. New acquisitions use a
    // monotonic id plus a frozen kind and origin, independent of bag index.
    static constexpr int serialLimit=(1<<30)/16;
    // Low type 7 was reserved for empty slots, never an issued serial.
    // In this escape form the top five payload bits hold the catalogue row
    // and the bottom 21 hold the very same monotonically increasing index.
    static constexpr int expandedLimit=serialLimit/32;
    // Row 31 shares its last bit with trade receipts (even tag = crate).
    // An odd tag stores a shield, moving loot to the next bit. No previous
    // serial or shipment changes meaning.
    static_assert(MOD_GUARD-MOD_TICK==31 && MOD_FAN==MOD_GUARD+1);
    // Previous releases use every positive tag. Reserve a disjoint
    // high-bit range, retaining the same 21-bit counter and loot bit.
    // The wire stays 32 bits. The JS API exposes the unsigned serial,
    // preserving -1 as the unique empty slot.
    static constexpr unsigned seriesBase=0x80000000u;
    static constexpr unsigned span=2*expandedLimit;
    static constexpr bool series(int serial){
        return unsigned(serial)-seriesBase < (ITEM_KIND_COUNT-MOD_FAN)*span;
    }
    static constexpr bool issuedGear(int serial){
        return serial>=trophyBase || series(serial);
    }
    static constexpr int crateBase=trophyBase+31*expandedLimit*16+14;
    static constexpr bool crate(int serial){return serial>=crateBase && (serial&15)==14;}
    static constexpr bool guard(int serial){return serial>=crateBase && (serial&15)==15;}
    static constexpr int issueLimit(int type){
        return type==MOD_GUARD ? expandedLimit/2 : type>EMPTY_GEAR ? expandedLimit : serialLimit;
    }
    static constexpr bool expanded(int serial) {
        return serial>=trophyBase && ((serial>>1)&7)==EMPTY_GEAR;
    }
    static constexpr int number(int serial) {
        if(series(serial))return int((unsigned(serial)-seriesBase)%span)/2;
        const int payload=(serial-trophyBase)/16;
        return expanded(serial) ? (payload%expandedLimit)/(guard(serial)?2:1) : payload;
    }
    static constexpr int make(int index, int type, bool loot) {
        if(!gear::known(type) || unsigned(index)>=unsigned(issueLimit(type)))return -1;
        if(type>=MOD_FAN)return int(seriesBase+(type-MOD_FAN)*span+2*index+unsigned(loot));
        if(type==MOD_GUARD)return crateBase+1+index*32+int(loot)*16;
        if(type>EMPTY_GEAR){
            index+=(type-MOD_TICK)*expandedLimit;
            type=EMPTY_GEAR;
        }
        return trophyBase + index*16 + type*2 + int(loot);
    }
    static_assert(COMMODITY_COUNT==8);
    static constexpr Entry shipment(int number,int kind,int port,int paid){
        return {crateBase+16*number,(port*COMMODITY_COUNT+kind)*2048+paid};
    }
    static bool loot(int serial){return trophy(serial) || (issuedGear(serial) && (serial&(guard(serial)?16:1)));}
    int find(int serial) const {
        for(int i=0;i<count;++i) if(items[i].source==serial)return i;
        return -1;
    }
    void remove(int i){
        --count;
        for(;i<count;++i)items[i]=items[i+1];
        items[count]={};
    }
    static int kind(int serial) {
        if(series(serial))return MOD_FAN+int((unsigned(serial)-seriesBase)/span);
        if(serial<0 || crate(serial))return EMPTY_GEAR;
        if(expanded(serial))return MOD_TICK+(serial-trophyBase)/(expandedLimit*16);
        if(serial>=trophyBase)return (serial>>1)&7;
        return gear::fixture(serial/SLOT_COUNT).items[serial%SLOT_COUNT].kind;
    }
    long long read(int id,int key) const {
        if (id < 0 || id >= count) return -1;
        const int serial = items[id].source, type = kind(serial);
        if(crate(serial))switch(key){
            case SERIAL:return serial;
            case TRADE_KIND:return (items[id].condition/2048)%COMMODITY_COUNT;
            case PAID_PRICE:return items[id].condition%2048;
            default:return -1;
        }
        switch (key) {
            // Pirate serials belong to one battle. Assign persistent ids in
            // the append-only trophy range. Personal items keep their ids.
            case SERIAL: return trophy(serial) ? trophyBase+id : serial;
            case KIND: return type;
            case CONDITION: case RECOVERED_CONDITION: return items[id].condition;
            case MAX_CONDITION: return gear::spec(type).maximum;
            case DISPOSITION: return loot(serial) ? TROPHY : RECOVERED;
            default: return gear::info(type,key);
        }
    }

    bool valid() const {
        if (count < 0 || count > limit) return false;
        for (int i = 0; i < count; ++i) {
            const int serial = items[i].source;
            const int value = items[i].condition;
            if (serial < 0 || serial >= trophyBase || value < 0) return false;
            const int type = kind(serial);
            if (value > gear::spec(type).maximum || (type < POWER_CELL && !value)) return false;
            if (trophy(serial)) {
                if (type < POWER_CELL && !gear::eligible(MODULE,value,gear::spec(type).maximum)) return false;
            } else {
                for (int j = 0; j < i; ++j) if (items[j].source == serial) return false;
            }
        }
        for (int i = count; i < limit; ++i) if (items[i].source || items[i].condition) return false;
        return true;
    }
    bool valid(const roster::Company& company) const {
        if (!valid() || company.nextId < 0 || company.nextId > roster::identityLimit) return false;
        for (int i = 0; i < count; ++i) {
            const int serial = items[i].source;
            if (trophy(serial)) continue;
            const int owner = serial/SLOT_COUNT;
            if (owner - (owner < field::crew ? 0 : field::units-field::crew) >= company.nextId) return false;
            for (int s = 0; s < company.count; ++s) if (company.at(s).owner() == owner) return false;
        }
        return true;
    }

    // The same item can have passed through several inventories. Every
    // identity must occur exactly once among current kits and cargo.
    bool validTraded(const roster::Company& crew,int next,int issued=0) const {
        if(count<0 || count>limit || next<0 || next>serialLimit)return false;
        constexpr int buckets=4096;
        int seen[buckets]{};
        auto unique=[&](int serial,int type){
            if(trophy(serial) || !gear::known(type) || kind(serial)!=type)return false;
            if(issuedGear(serial)){
                if(number(serial)>=next)return false;
                serial=trophyBase+number(serial);
            }else{
                int owner=serial/SLOT_COUNT;
                if(owner-(owner<field::crew ? 0 : field::units-field::crew)>=crew.nextId)return false;
            }
            unsigned k=(unsigned(serial)*2654435761u)>>20;
            while(seen[k]){
                if(seen[k]==serial+1)return false;
                k=(k+1)%buckets;
            }
            seen[k]=serial+1;
            return true;
        };
        for(int i=0;i<crew.count;++i)
            for(auto& item:crew.members[i].kit.items){
                if(item.kind==EMPTY_GEAR && item.serial==-1 && !item.condition)continue;
                if(!unique(item.serial,item.kind))return false;
            }
        for(int i=0;i<count;++i){
            auto x=items[i];
            if(x.source<0 && !series(x.source))return false;
            if(crate(x.source)){
                if(number(x.source)>=issued || x.condition<=0)return false;
                for(int j=0;j<i;++j)if(items[j].source==x.source)return false;
                continue;
            }
            const int type=kind(x.source);
            if(!unique(x.source,type) || x.condition<0 || x.condition>gear::spec(type).maximum)return false;
        }
        for(int i=count;i<limit;++i)if(items[i].source || items[i].condition)return false;
        return true;
    }

    // Walk the manifest in formation order. Crew gear precedes all loot.
    // Only accepted trophies consume a new identity in the trading ledger.
    struct Space {
        int free, next; // -1 outside the trading campaign
        bool take(int kind,bool trophy){
            if(free<=0)return false;
            if(trophy && next>=0){
                if(next>=serialLimit-field::units*SLOT_COUNT || make(next,kind,true)==-1)return false;
                ++next;
            }
            --free;
            return true;
        }
    };
    template<int N> void collect(const turns::Schedule& schedule,
                 const gear::Drop (&drops)[N][SLOT_COUNT],int deployed,int* next=nullptr) {
        if (!canDepart()) return;
        Space space{limit-count,next ? *next : -1};
        for (int id = 0; id < N && id < schedule.extent; ++id) {
            if (!schedule.people[id].startingHP) continue;
            for (int slot = 0; slot < SLOT_COUNT; ++slot) {
                const auto& drop = drops[id][slot];
                if (drop.disposition != (id < deployed ? RECOVERED : TROPHY)) continue;
                const auto& item = schedule.people[id].gear.items[slot];
                if(!space.take(item.kind,id>=deployed))continue;
                const int serial = next && id>=deployed ? make((*next)++,item.kind,true) : item.serial;
                items[count++] = {serial,drop.condition};
            }
        }
    }
};
} // namespace debrief
