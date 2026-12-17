#pragma once
#include "roster.h"
#include "ward_api.h"

namespace ward {
using Company=roster::Company;
using Member=roster::Member;
// Only the room layout and the optional hourly increment are prototype
// values. The existing К2 clock, cap and medicine pass live in Account.
constexpr int beds=2, extraHP=1;
constexpr int clinicHP=2; // per hour during camp in a supplied port
inline int admit(const Member& m,int& vacancies){
    if(vacancies<=0 || m.hp>=m.value(HEALTH))return 0;
    --vacancies;
    return clinicHP;
}
inline int clinicBonus(const Company& crew,int id,int vacancies){
    for(int i=0;i<crew.count;++i){
        const auto& m=crew.members[i];
        const int extra=admit(m,vacancies);
        if(m.id==id)return extra;
    }
    return -1;
}
inline int need(const Member& m){
    return __builtin_popcount(m.injuries.mask&injury::temporaryMask);
}
inline bool eligible(const Company& crew,int id){
    for(int i=0;i<crew.count;++i){
        const auto& m=crew.members[i];
        if(m.id==id)return m.hp<m.value(HEALTH) || need(m);
    }
    return false;
}
struct Ward {
    static constexpr int words=beds;
    int patients[beds]={-1,-1};
    template<class V> void fields(V v){for(int& id:patients)v(id);}
    int find(int id) const {
        if(id>=0)for(int i=0;i<beds;++i)if(patients[i]==id)return i;
        return -1;
    }
    bool valid(const Company& crew,int level) const {
        if(unsigned(level)>1)return false;
        for(int i=0;i<beds;++i){
            const int id=patients[i];
            if(id!=-1 && (find(id)!=i || !eligible(crew,id)))return false;
        }
        return true;
    }
    void prune(const Company& crew){
        for(int& id:patients)if(id!=-1 && !eligible(crew,id))id=-1;
    }
    int bonus(int id,int level) const {
        return level==1 && find(id)>=0 ? extraHP : 0;
    }
    int command(int id,int bed,int c,const Company& crew,int level){
        if(c || unsigned(level)>1 || !eligible(crew,id))return 0;
        const int from=find(id);
        if(from==bed || (bed!=-1 && (unsigned(bed)>=beds || patients[bed]!=-1)))return 0;
        if(from!=-1)patients[from]=-1;
        if(bed!=-1)patients[bed]=id;
        return 1;
    }
    int read(int id,int key,const Company& crew,int level,int medicine) const {
        if(id==-1)switch(key){
            case WARD_BEDS:return beds;
            case WARD_BONUS:return extraHP;
            case WARD_TRAVEL:return injury::hourlyHP(injury::Activity::Travel);
            case WARD_CAMP:return injury::hourlyHP(injury::Activity::Camp);
            case WARD_FIT_TRAVEL:return injury::hourlyHP(injury::Activity::Travel)+extraHP;
            case WARD_FIT_CAMP:return injury::hourlyHP(injury::Activity::Camp)+extraHP;
        }
        if(key==WARD_PATIENT)return unsigned(id)<beds ? patients[id] : -1;
        // Project one daily treatment at current stock, including all
        // earlier hires. Formation, beds and level never reorder this pass.
        for(int i=0;i<crew.count;++i){
            const auto& m=crew.members[i];
            if(m.id==id)switch(key){
                case WARD_BED:return find(id);
                case WARD_ELIGIBLE:return eligible(crew,id);
                case WARD_EXTRA:return bonus(id,level);
                case WARD_NEED:return need(m);
                case WARD_COVERED:return medicine<need(m) ? medicine : need(m);
                default:return -1;
            }
            if(key==WARD_COVERED)medicine=medicine>need(m) ? medicine-need(m) : 0;
        }
        return -1;
    }
};
}
