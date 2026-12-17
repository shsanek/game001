#pragma once
#include "ground.h"
#include "origins.h"

namespace economy {
constexpr int dayTicks=105*60, applicants=7;
constexpr unsigned generations=~0u/dayTicks+1;
constexpr int masterProfile=2147483600;
static_assert(roster::identityLimit+1LL*applicants*generations*(ground::ports+ground::extraTowns)<masterProfile);
constexpr unsigned mix(unsigned x){
    x=(x^(x>>16))*0x7feb352du;
    x=(x^(x>>15))*0x846ca68bu;
    return x^(x>>16);
}
constexpr int factor(unsigned seed,int profile){return 90+int(mix(seed^unsigned(profile+1)*0x128cceddu)%21);}
constexpr int wages[]={14,14,14,8,8,10,7,3};
// Prototype base fees. The level term, gear
// multiplier, wages and inspection formula are documented in progress-hire.
constexpr int fee[]={0,0,0,50,45,55,40,30};
constexpr double wageBeforeRounding(int origin,int level,int percent){
    double rate=wages[origin]*percent/100.;
    for(int i=2;i<=level;++i)rate*=i<=11 ? 1.10 : 1.03;
    return rate;
}
constexpr int wage(unsigned seed,int profile,int background,int level){
    return int(wageBeforeRounding(background,level,factor(seed,profile))+.5);
}
constexpr int tryoutFee(int price){return price-25<25+price/10 ? price-25 : 25+price/10;}

// A port and a day own the offer. Its permanent employee number and the
// serial numbers of items are assigned only when the contract is signed.
struct Candidate {
    unsigned seed, roll;
    int profile, level;
    bool modern=!pace::historical, formations=false;
    int background() const {return INTERN+int(roll%5);}
    int traits() const {
        // Independent selection from the company, travel and battle streams.
        const int group=(roll>>8)%10;
        if(!group)return 0;
        const int good=1<<((roll>>16)%(group>=5 ? RESISTANT+1 : CLUMSY));
        const int bad=1<<(CLUMSY+(roll>>24)%(TRAIT_COUNT-CLUMSY));
        if(group<=2)return bad;
        if(group<=5 && character::compatible(good|bad))return good|bad;
        return good;
    }
    departure::Outfit personalKit() const {
        // Use a separate deterministic draw for gear. Inspection reveals
        // traits, never a new outfit or a rerolled price.
        const unsigned choice=mix(roll^0xf312bc56u);
        const int role=background();
        const bool remote=role==RESCUER || ((role==INTERN || role==CONVOY) && (choice&1));
        const bool front=role==GROWER || (choice&2);
        const bool alternate=formations && (choice&8);
        const int near=front ? (alternate ? MOD_GUARD : MOD_TICK) : (alternate ? MOD_PIKE : MOD_COMB);
        constexpr int none=EMPTY_GEAR;
        if(level==1){
            if(role==REFUGEE)return {near,none,(choice&4)?SUIT_1:none};
            const int head=(choice&4) ? HELM_1 : role==CONVOY ? HELM_2 : none;
            const int body=role==CONVOY || role==RESCUER ? SUIT_2 : SUIT_1;
            return {remote ? MOD_GLINT : near,head,body};
        }
        if(level==2){
            const int head=role==REFUGEE ? HELM_1 : (choice&4) ? HELM_2 : HELM_3;
            const int body=role==CONVOY ? SUIT_4 : role==REFUGEE ? SUIT_2 : SUIT_3;
            if(remote)return {MOD_RIPPLE,head,body,near};
            return {role==CONVOY ? ARC : near,head,body};
        }
        const int head=(choice&4) ? HELM_4 : HELM_5;
        const int body=role==REFUGEE ? SUIT_3 : role==CONVOY ? SUIT_5 : SUIT_4;
        if(remote)return {role==RESCUER ? MOD_TIDE : MOD_PRISM,head,body,near,POWER_CELL};
        return {role==GROWER ? MOD_FORK : MOD_CORE,head,body,role==REFUGEE ? none : MOD_GLINT};
    }
    gear::Loadout outfit() const {
        if(modern)return personalKit().preview();
        return gear::fixture((roll>>24)%4==1 && background()==RESCUER ? field::crew-1 : profile%field::crew);
    }
    bool canIssue(int next) const {
        if(!modern)return true;
        if(next>debrief::Cargo::expandedLimit-SLOT_COUNT)return false;
        for(const auto item:outfit().items)
            if(item.kind==MOD_GUARD && next>debrief::Cargo::issueLimit(MOD_GUARD)-SLOT_COUNT)return false;
        return true;
    }
    int outfitFee() const {
        int total=0;
        const auto kit=outfit();
        for(const auto& item:kit.items)if(gear::known(item.kind))total+=gear::info(item.kind,BASE_PRICE,modern);
        return total*5/4;
    }
    int rankFee() const {
        const int extra=level-1;
        return int(500*extra*__builtin_sqrt(double(extra)));
    }
    int price() const {return fee[background()]+outfitFee()+rankFee();}
    int rate() const {return wage(seed,profile,background(),level);}
    bool enlist(roster::Company& crew,int& next) const {
        unsigned stream=roll;
        auto die=[&](int sides){return 1+int(mix(stream+=0x9e3779b9u)%unsigned(sides));};
        if(!canIssue(next) || !crew.enlist(background(),traits(),die))return false;
        auto& m=crew.at(crew.count-1);
        m.recruit=profile;
        m.earn(growth::threshold(level));
        departure::issue(m,outfit(),next);
        return true;
    }
};
// The rescued technician is unique across every daily hiring board.
// The same roll yields a level-two convoy technician with a personal kit.
inline Candidate foreman(unsigned seed){return {seed,0x010a00u,masterProfile,2,true,true};}
}
