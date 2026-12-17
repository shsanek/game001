#pragma once
#include "roster.h"
#include "pace.h"
#include "studies_api.h"

namespace studies {
using Company=roster::Company;

// SHARE and CRAFT use the strongest member aboard, including the reserve.
// PERSONAL adds to the group rate. Frozen v16 replays use old rates.
enum Effect { PERSONAL, CRAFT, SHARE };
struct CourseData { int needs, ticks, bonus; Effect effect; };
constexpr int basic=pace::historical?10:50,advanced=pace::historical?20:100;
constexpr CourseData courses[]={
    {-1,             180,basic,PERSONAL},
    {STUDY_METHOD,   300,basic,CRAFT},
    {STUDY_METHOD,   300,basic,SHARE},
    {STUDY_ASSEMBLY, 480,advanced,CRAFT},
    {STUDY_MENTOR,   480,advanced,SHARE}
};
static_assert(sizeof(courses)/sizeof(*courses)==STUDY_COUNT);
static_assert(STUDY_WORK_4-STUDY_WORK_0+1==STUDY_COUNT && STUDY_LEFT_4-STUDY_LEFT_0+1==STUDY_COUNT);
constexpr int base=100; // store hundredths of a base tick, no rounding per frame
constexpr int goal(int course){return base*courses[course].ticks;}
constexpr bool courseId(int n){return unsigned(n)<STUDY_COUNT;}
inline bool aboard(const Company& crew,int id){
    for(int i=0;i<crew.count;++i)if(crew.members[i].id==id)return true;
    return false;
}
// Four, six or eight hours of actual flight at the starting rate.
// Award counts and bonuses are bound to this person's id, never a slot.
struct Program { int ticks,bonus,battles; };
constexpr Program programs[]={{1050,50,1},{1575,35,3},{2100,20,5}};
static_assert(sizeof(programs)/sizeof(*programs)==FLIGHT_PROGRAMS);
static_assert(FLIGHT_WORK_2-FLIGHT_WORK_0+1==FLIGHT_PROGRAMS && FLIGHT_LEFT_2-FLIGHT_LEFT_0+1==FLIGHT_PROGRAMS);
constexpr bool programId(int n){return unsigned(n)<FLIGHT_PROGRAMS;}
constexpr int target(int n){return base*programs[n].ticks;}
struct Training {
    int active=-1,ready=-1,left=0,lastBonus=0,work[FLIGHT_PROGRAMS]{};
    bool empty() const {
        for(int x:work)if(x)return false;
        return active==-1 && ready==-1 && !left && !lastBonus;
    }
    bool valid() const {
        if(active!=-1 && (!programId(active) || ready!=-1))return false;
        if(ready==-1 ? left!=0 : !programId(ready) || left<=0 || left>programs[ready].battles)return false;
        for(int i=0;i<FLIGHT_PROGRAMS;++i)
            if(work[i]<0 || work[i]>=target(i) || work[i]%basic || (ready==i && work[i]))return false;
        return lastBonus>=0;
    }
    void advance(int rate){
        if(active==-1)return;
        work[active]+=rate;
        if(work[active]<target(active))return;
        work[active]=0;
        ready=active;
        left=programs[ready].battles;
        active=-1;
    }
    void settle(int extra){
        lastBonus=extra;
        if(extra>0 && --left==0)ready=-1;
    }
};
struct Record {
    Training training{};
    int id=-1,active=-1,work[STUDY_COUNT]{};
    bool learned(int n) const {return work[n]==goal(n);}
    bool open(int n) const {
        const int parent=courses[n].needs;
        return !learned(n) && (parent==-1 || learned(parent));
    }
    int bonus(Effect effect) const {
        int best=0;
        for(int i=0;i<STUDY_COUNT;++i)if(courses[i].effect==effect && learned(i) && courses[i].bonus>best)
            best=courses[i].bonus;
        return best;
    }
    int rate(int share) const {return base+share+bonus(PERSONAL);}
    bool empty() const {
        for(int x:work)if(x)return false;
        return active==-1 && training.empty();
    }
    bool valid() const {
        if(id==-1)return empty();
        if(!training.valid() || (training.active!=-1 && active!=-1))return false;
        if(id<0 || empty() || (active!=-1 && (!courseId(active) || !open(active))))return false;
        for(int i=0;i<STUDY_COUNT;++i){
            if(work[i]<0 || work[i]>goal(i) || work[i]%10)return false;
            const int parent=courses[i].needs;
            if(work[i] && parent!=-1 && !learned(parent))return false;
        }
        return true;
    }
};

// Transfer the school together with the company. Its array is a sparse
// collection of permanent identities, independent of formation and hull.
struct School {
    static constexpr int seats=sizeof(Company::members)/sizeof(roster::Member);
    static constexpr int legacyWords=(2+STUDY_COUNT)*roster::ordinaryCapacity;
    static constexpr int words=(2+STUDY_COUNT)*seats;
    Record records[seats]{};
    static constexpr int trainingWords=(4+FLIGHT_PROGRAMS)*seats;
    bool trained() const {
        for(const auto& row:records)if(!row.training.empty())return true;
        return false;
    }
    template<class V> void trainingFields(V v){
        for(auto& row:records){
            auto& t=row.training;
            v(t.active);v(t.ready);v(t.left);v(t.lastBonus);
            for(auto& x:t.work)v(x);
        }
    }
    template<class V> void fields(V v,int count=seats){
        for(int i=0;i<count;++i){
            auto& row=records[i];
            v(row.id);v(row.active);
            for(auto& x:row.work)v(x);
        }
    }
    int find(int id) const {
        for(int i=0;i<seats;++i)if(records[i].id==id)return i;
        return -1;
    }
    bool valid(const Company& crew) const {
        for(int i=0;i<seats;++i){
            const auto& row=records[i];
            if(!row.valid())return false;
            if(row.id==-1)continue;
            if(find(row.id)!=i || !aboard(crew,row.id))return false;
            for(int j=0;j<crew.count;++j){
                const auto& m=crew.members[j];
                // Even at +50%, extra <= ceil(total / 3) after final rounding.
                if(m.id==row.id && row.training.lastBonus>(m.history.lastXP+2)/3)return false;
            }
        }
        return true;
    }
    void prune(const Company& crew){
        for(auto& row:records)if(row.id!=-1 && !aboard(crew,row.id))row={};
    }
    int teamBonus(const Company& crew,Effect effect) const {
        int best=0;
        for(const auto& row:records)if(row.id!=-1){
            const int bonus=row.bonus(effect);
            if(bonus>best && aboard(crew,row.id))best=bonus;
        }
        return best;
    }
    int craftBonus(const Company& crew) const {return teamBonus(crew,CRAFT);}
    void advance(const Company& crew){
        // Freeze the group rate before teaching anyone. A newly qualified
        // mentor or assembler first benefits the crew on the next tick.
        const int share=teamBonus(crew,SHARE);
        for(auto& row:records)if((row.active!=-1 || row.training.active!=-1) && aboard(crew,row.id)){
            if(row.training.active!=-1){
                row.training.advance(row.rate(share));
                continue;
            }
            int& done=row.work[row.active];
            done+=row.rate(share);
            if(done>=goal(row.active)){
                done=goal(row.active);
                row.active=-1;
            }
        }
    }
    // A single query feeds the live preview and the final award. The
    // untrained amount uses exactly the same caps and final rounding.
    int experience(const roster::Member& m,int count,growth::Wide raw,bool settle){
        auto factors=m.modifiers(count);
        const int standard=m.creditable(factors.apply(raw));
        const int n=find(m.id);
        if(n<0)return standard;
        auto& row=records[n];
        auto& t=row.training;
        if(t.ready!=-1)factors.training+=programs[t.ready].bonus;
        const int total=m.creditable(factors.apply(raw));
        if(settle){
            t.settle(total-standard);
            if(row.empty())row.id=-1;
        }
        return total;
    }
    int command(int id,int course,int c,const Company& crew,bool flight=false){
        if(c || !aboard(crew,id) || (course!=-1 && !(flight ? programId(course) : courseId(course))))return 0;
        int n=find(id);
        if(n<0)n=find(-1);
        if(n<0)return 0;
        auto& row=records[n];
        auto& t=row.training;
        if(flight){
            if(course==t.active || t.ready!=-1)return 0;
            t.active=course;
            row.active=-1;
        }else{
            if(course==row.active || (course!=-1 && !row.open(course)))return 0;
            row.active=course;
            t.active=-1;
        }
        row.id=row.empty() ? -1 : id;
        return 1;
    }
    double read(int id,int key,const Company& crew) const {
        if(courseId(id)){
            switch(key){
                case STUDY_NEEDS:return courses[id].needs;
                case STUDY_TICKS:return courses[id].ticks;
                case STUDY_BONUS:return courses[id].bonus;
            }
        }
        if(programId(id)){
            switch(key){
                case FLIGHT_TICKS:return programs[id].ticks;
                case FLIGHT_BONUS:return programs[id].bonus;
                case FLIGHT_BATTLES:return programs[id].battles;
            }
        }
        if(!aboard(crew,id))return -1;
        const int n=find(id);
        const Record empty{};
        const auto& row=n<0 ? empty : records[n];
        switch(key){
            case FLIGHT_ACTIVE:return row.training.active;
            case FLIGHT_READY:return row.training.ready;
            case FLIGHT_USES:return row.training.left;
            case FLIGHT_LAST_XP:return row.training.lastBonus;
            case STUDY_ACTIVE:return row.active;
            case STUDY_KNOWN:case STUDY_AVAILABLE:{
                int mask=0;
                for(int i=0;i<STUDY_COUNT;++i)
                    if(key==STUDY_KNOWN ? row.learned(i) : row.open(i))mask|=1<<i;
                return mask;
            }
            case STUDY_RATE:return row.rate(teamBonus(crew,SHARE));
            case STUDY_CRAFT:return craftBonus(crew);
            case STUDY_GROUP:return teamBonus(crew,SHARE);
        }
        if(key>=FLIGHT_WORK_0 && key<=FLIGHT_WORK_2)return double(row.training.work[key-FLIGHT_WORK_0])/base;
        if(key>=FLIGHT_LEFT_0 && key<=FLIGHT_LEFT_2){
            const int i=key-FLIGHT_LEFT_0,rate=row.rate(teamBonus(crew,SHARE));
            return (target(i)-row.training.work[i]+rate-1)/rate;
        }
        if(key>=STUDY_WORK_0 && key<=STUDY_WORK_4)return double(row.work[key-STUDY_WORK_0])/base;
        if(key>=STUDY_LEFT_0 && key<=STUDY_LEFT_4){
            const int i=key-STUDY_LEFT_0,rate=row.rate(teamBonus(crew,SHARE));
            return (goal(i)-row.work[i]+rate-1)/rate;
        }
        return -1;
    }
};
}
