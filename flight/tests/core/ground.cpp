#include "ground.h"
#include <cassert>
#include <cstdio>
#include <cmath>
#include <cstring>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* out;
int steps=0;
double game(int key){return readGame(GAME,0,key);}
double ship(int key){return readGame(SHIP,0,key);}
double town(int id,int key){return readGame(TOWN,id,key);}
double job(int key,int i=-1){return readGame(JOB,i,key);}
int pending(){return int(readGame(FLEET,-1,FLEET_PENDING));}
Bytes save(){
    auto p=savePtr();
    return {p,p+saveSize()};
}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
unsigned digest(const Bytes& data,size_t n){
    unsigned hash=2166136261u;
    for(size_t i=0;i<n;++i)hash=(hash^data[i])*16777619u;
    return hash;
}
void step(int command,int a=0,int b=0,int expected=1,int c=0){
    const auto before=save();
    int ok=1;
    if(command==-2)start(unsigned(a),GALAXY);
    else if(command==-1)ok=voyageAuto();
    else ok=act(command,a,b,c);
    if(ok!=expected)std::fprintf(stderr,"step %d: %d %d %d paused %.0f at %.0f pending %d\n",
                                steps,command,a,b,ship(PAUSED),game(WORLD_TICKS),pending());
    assert(ok==expected);
    const auto after=save();
    if(!ok)assert(after==before);
    std::fprintf(out,"%d %d %d %d %d %u\n",command,a,b,c,ok,digest(after,after.size()));
    const bool port=game(PORT_OPEN);
    start(7,DRILL);
    bool restored=load(after);
    if(!restored)std::fprintf(stderr,"restore failed at step %d command %d %d %d\n",steps,command,a,b);
    assert(restored && save()==after);
    if(port)assert(act(PORT,1,0,0));
    ++steps;
}
void reject(int cmd,int a=0,int b=0){step(cmd,a,b,0);}
void travel(){
    for(int count=0;count<64;++count){
        if(pending()>=0){
            assert(game(GROUND_PLANET)>=0);
            step(AVOID);
        }
        if(!ship(UNDERWAY))return;
        if(ship(PAUSED))step(PAUSE_FLIGHT);
        step(ADVANCE,3600);
    }
    assert(false);
}
void flyTo(int id){
    step(SELECT,id);travel();
    assert(game(DOCKED)==id);
}
globe::Vec current(){return {ship(SHIP_X),ship(SHIP_Y),ship(SHIP_Z)};}
void gotoPoint(double lon,double lat){
    const auto p=globe::unit(lon,lat);
    auto fixed=[](double n){return int(std::round(n*1e6));};
    step(COURSE,fixed(p.x),fixed(p.y),1,fixed(p.z));
}
double arcTrip(double lon,double lat,bool half=false){
    const double r=game(GROUND_LIMIT);
    const auto start=current();
    gotoPoint(lon,lat);
    const globe::Vec end{ship(GOAL_X),ship(GOAL_Y),ship(GOAL_Z)};
    const double length=distance(start,end,r),before=game(WORLD_TICKS);
    if(half){
        if(ship(PAUSED))step(PAUSE_FLIGHT);
        step(ADVANCE,int(.5*length*60/ground::Flight::cruise));
        assert(ship(UNDERWAY));
        assert(std::fabs(length-distance(start,current(),r)-distance(current(),end,r))<1e-8);
        const globe::Vec heading{ship(HEADING_X),ship(HEADING_Y),ship(HEADING_Z)};
        assert(std::fabs(dot(heading,current()))<1e-10);
    }
    travel();
    const double ticks=game(WORLD_TICKS)-before;
    assert(current()==end && distance(end,globe::unit(lon,lat),r)<.0001);
    assert(ticks>=length*60/ground::Flight::cruise && ticks<length*60/ground::Flight::cruise+80);
    return length;
}
void globeRoute(){
    step(-2,42);step(SELECT,0);step(ADVANCE,250);step(DESCEND);
    const double r=game(GROUND_LIMIT);
    assert(r>69 && r<91);
    reject(COURSE,0,0);
    reject(COURSE,1000000,1000000);
    arcTrip(0,0);
    const auto start=current();
    double length=arcTrip(90,0,true);
    length+=arcTrip(170,0);
    const double seam=arcTrip(-170,0,true);
    length+=seam+arcTrip(-90,0);
    length+=arcTrip(0,0,true);
    assert(current()==start && std::fabs(length-2*globe::pi*r)<1e-8);
    assert(std::fabs(seam-20*globe::degree*r)<.0002);
    arcTrip(0,80);
    const double north=arcTrip(180,80,true);
    arcTrip(180,-80,true);
    const double south=arcTrip(0,-80,true);
    assert(std::fabs(north-seam)<1e-8 && std::fabs(south-seam)<1e-8);
    arcTrip(0,-90);
    arcTrip(0,90,true); // exact antipodes have infinitely many shortest arcs
    arcTrip(0,0);
    assert(current()==start);
    flyTo(0);step(PORT,1);step(PORT);step(ASCEND);
    std::printf("Globe: equator %.6f, +/-180 seam %.6f, north %.6f, south %.6f, antipodes OK\n",
                length,seam,north,south);
}
void weather(const ground::Map& map){
    const auto kind=map.kind;
    for(int i=-90;i<=90;i+=5){
        const auto west=globe::unit(-180,i),east=globe::unit(180,i);
        assert(map.height(west)==map.height(east));
        assert(globe::moisture(map.seed,kind,west)==globe::moisture(map.seed,kind,east));
        const auto pole=globe::unit(i,i>=0 ? 90 : -90);
        const auto other=globe::unit(i+90,i>=0 ? 90 : -90);
        assert(map.height(pole)==map.height(other));
    }
}
void simpleDelivery(){
    step(-2,42);step(SELECT,0);step(ADVANCE,250);step(DESCEND);
    flyTo(1);step(PORT,1);
    assert(game(WORLD_TICKS)==488 && game(CREDITS)==2400);
    const int id=int(job(JOB_ID,JOB_DELIVERY));
    step(JOB_ORDER,JOB_ACCEPT,id);
    assert(game(CREDITS)==2488 && job(JOB_TOTAL)==354 && job(JOB_DUE)==266);
    assert(job(JOB_TARGET)==town(4,UID) && int(town(1,NEIGHBORS))&(1<<4));
    step(PORT);flyTo(4);step(PORT,1);
    assert(game(WORLD_TICKS)==829);
    step(JOB_ORDER,JOB_CLAIM,id);
    assert(game(CREDITS)==2754);
    step(PORT);flyTo(1);step(PORT,1);
    assert(game(WORLD_TICKS)==1204 && job(JOB_RELATIONS)==60);
    step(PORT);
}
int settlements=0;
void checkMaps(){
    static_assert(ground::planets==42);
    unsigned types=0;
    for(int seed=0;seed<64;seed++){
        geography::Star cluster[geography::stars]{};
        geography::generate(cluster,seed);
        for(auto& star:cluster){
            for(int p=0;p<chart::portCount;p++){
                if(chart::station(p)){assert(!ground::body(p));continue;}
                const auto map=ground::generate(star.map,p);
                assert(map.kind>=0 && map.kind<=5);
                weather(map);
                types|=1u<<map.kind;
                assert(map.moon()==(map.kind==1 || map.kind==4));
                unsigned names=0;
                assert(map.size>=(map.moon()?4:6) && map.size<=(map.moon()?5:9));
                unsigned connected=1;
                for(int pass=0;pass<map.size;++pass)for(int j=0;j<map.size;++j)
                    if(connected&(1u<<j))connected|=map.towns[j].neighbors;
                assert(connected==(1u<<map.size)-1);
                settlements+=map.size;
                for(int i=0;i<map.size;i++){
                    const auto& town=map.towns[i];
                    assert(map.pick(town.pos)==i && ground::validUID(map.id(i)));
                    assert(ground::identity(ground::index(map.id(i)))==map.id(i));
                    assert(map.id(i)==ground::uid(star.map.system,p,i));
                    assert(globe::canonical(town.pos) && map.height(town.pos)>.23);
                    for(int j=0;j<map.size;++j){
                        if(town.neighbors&(1u<<j))assert(i!=j && (map.towns[j].neighbors&(1u<<i)));
                    }
                    if(!i){assert(map.id(i)==star.map.uid(TILE,p));continue;}
                    assert(!(names&(1u<<(town.variant%32))));
                    names|=1u<<(town.variant%32);
                    for(int j=0;j<i;j++)assert(distance(town.pos,map.towns[j].pos,map.radius)>19);
                }
            }
        }
    }
    assert(types==63);
}
void invalidSave(size_t originalSize){
    auto snapshot=save();
    // The ground extension precedes the v16 cluster. Corrupt the parent
    // id, course and visit flags independently and repair the outer hash.
    constexpr int cluster=4+32+6*(intercept::Fleet::words+chart::Survey::words+2);
    size_t start=originalSize-4*(1+cluster);
    for(auto offset:{0,2,8,14,20,21,22}){
        auto bad=snapshot;
        for(int i=0;i<4;i++)bad[start+4*offset+i]=255;
        if(offset==21)bad[start+4*offset]=127;
        auto hash=digest(bad,bad.size()-4);
        for(int i=0;i<4;i++)bad[bad.size()-4+i]=static_cast<unsigned char>(hash>>(8*i));
        assert(!load(bad) && save()==snapshot);
    }
}
void local(){
    step(-2,42);
    reject(DESCEND);reject(ASCEND);reject(AVOID);
    assert(game(GROUND_PLANET)<0 && !game(CAN_DESCEND) && !game(TOWNS));
    step(SELECT,0);step(ADVANCE,250);
    assert(game(CAN_DESCEND) && game(TOWNS)==6);
    step(PORT,1);step(BUY_CARGO,FOOD_PACK);step(HIRE,0);
    const int rootJob=int(job(JOB_ID,JOB_DELIVERY));
    reject(DESCEND);
    step(PORT);
    const auto size=save().size();
    const auto x=ship(SHIP_X),z=ship(SHIP_Z);
    assert(save()[4]==35);
    step(DESCEND);
    assert(save()[4]==37 && game(GROUND_PLANET)==0 && game(GROUND_KIND)==0 &&
           game(DOCKED)==0 && ship(PAUSED) && game(WORLD_TICKS)==250);
    invalidSave(size);
    for(int i=0;i<4;i++){
        const globe::Vec p{town(i,X),town(i,Y),town(i,Z)};
        assert(pick(longitude(p),latitude(p))==i && town(i,VISITED)==!i);
        assert(town(int(town(i,UID)),VARIANT)==town(i,VARIANT));
    }
    reject(TRANSFER,1);reject(SELECT,6);reject(SELECT,-1);reject(COURSE,42001);reject(DESCEND);
    step(PORT,1);
    assert(readGame(MARKET,0,STOCK)==5 && !readGame(APPLICANT,0,STOCK));
    assert(job(JOB_ID,JOB_DELIVERY)==rootJob);
    step(PORT);
    step(STUDY,0);step(CRAFT,CRAFT_CELL,-1);
    step(COURSE,-800000,0,1,600000);step(PAUSE_FLIGHT);step(ADVANCE,30);
    assert(ship(UNDERWAY) && ship(GOAL_ID)==-1 && game(DOCKED)==-1);
    assert(game(WORLD_TICKS)==280 && readGame(STUDIES,0,STUDY_WORK_0)==30 &&
           readGame(WORKSHOP,0,CRAFT_PROGRESS)==30);
    step(PAUSE_FLIGHT,1);reject(ADVANCE,30);reject(PORT,1);
    flyTo(1);
    assert(town(1,VISITED) && !town(2,VISITED) && !town(3,VISITED));
    assert(readGame(STUDIES,0,STUDY_KNOWN)==1 && readGame(WORKSHOP,CRAFT_CELL,CRAFT_COMPLETED)==1);
    step(PORT,1);
    assert(readGame(MARKET,0,STOCK)==6 && readGame(APPLICANT,0,STOCK)==1);
    step(BUY_CARGO,FOOD_PACK);step(HIRE,0);reject(HIRE,0);
    const int id=int(job(JOB_ID,JOB_DELIVERY)),target=int(job(JOB_TARGET,JOB_DELIVERY));
    const auto total=job(JOB_TOTAL,JOB_DELIVERY),cash=game(CREDITS);
    assert(id!=rootJob && ground::satellite(target) && ground::town(target)==4);
    step(JOB_ORDER,JOB_ACCEPT,id);
    reject(JOB_ORDER,JOB_CLAIM,id);
    assert(job(JOB_CLIENT)==town(1,UID) && job(JOB_X)==town(4,X) && job(JOB_Y)==town(4,Y));
    step(PORT);step(ASCEND);
    assert(game(GROUND_PLANET)==-1 && game(DOCKED)==0 && ship(SHIP_X)==x && ship(SHIP_Z)==z);
    assert(job(JOB_GOAL)==target && job(JOB_X)==readGame(TILE,0,X));
    assert(town(target,UID)==target);
    step(PORT,1);reject(JOB_ORDER,JOB_CLAIM,id);step(PORT);
    step(DESCEND);flyTo(4);step(PORT,1);
    assert(job(JOB_ACTION)==JOB_CLAIM && readGame(MARKET,0,STOCK)==6 && readGame(APPLICANT,0,STOCK)==1);
    step(JOB_ORDER,JOB_CLAIM,id);reject(JOB_ORDER,JOB_CLAIM,id);
    assert(game(CREDITS)==cash+total && job(JOB_RELATIONS)==50);
    step(PORT);flyTo(1);step(PORT,1);
    assert(job(JOB_RELATIONS)==60 && job(JOB_ID,JOB_DELIVERY)==-1 &&
           readGame(MARKET,0,STOCK)==5 && readGame(APPLICANT,0,STOCK)==0);
    const int archive=int(job(JOB_ID,JOB_ARCHIVE));
    assert(archive>0 && job(JOB_TARGET,JOB_ARCHIVE)==town(0,UID));
    step(JOB_ORDER,JOB_ACCEPT,archive);step(PORT);
    flyTo(0);step(PORT,1);step(JOB_ORDER,JOB_COLLECT,archive);
    assert(job(JOB_RETURNING) && job(JOB_GOAL)==town(1,UID));
    step(PORT);flyTo(1);step(PORT,1);step(JOB_ORDER,JOB_CLAIM,archive);step(PORT);
    const auto day=game(WORLD_TICKS),salary=game(DAILY_PAY),paid=game(PAYROLL),
               food=game(PROVISIONS),rate=game(FOOD_RATE);
    step(CAMP);step(ADVANCE,3600);step(ADVANCE,2700);
    assert(game(WORLD_TICKS)==day+6300 && game(PROVISIONS)==food-rate &&
           game(PAYROLL)==paid+salary && !game(CAMP_TICKS));
    step(PORT,1);
    assert(job(JOB_ID,JOB_DELIVERY)!=id && job(JOB_RELATIONS)==69.75 &&
           readGame(MARKET,0,STOCK)==6 && readGame(APPLICANT,0,STOCK)==1);
    step(PORT);flyTo(2);flyTo(3);flyTo(5);step(ASCEND);
    step(TRANSFER,1);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    step(TRANSFER,0);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    flyTo(0);step(DESCEND);
    for(int i=0;i<game(TOWNS);i++)assert(town(i,VISITED));
    step(ASCEND);
}
// Patrol 0 and pack 0 are unrelated. Neither an orbital bounty nor a
// surface victory may be applied twice across the scene transition.
void hunt(){
    step(-2,42);step(SELECT,0);step(ADVANCE,250);step(PORT,1);
    step(JOB_ORDER,JOB_ACCEPT,1);
    for(int i=0;i<3;i++)step(HIRE,i);
    step(PORT);step(DESCEND);
    assert(job(JOB_TARGET)!=readGame(FLEET,0,UID));
    step(PURSUE,0);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    assert(pending()==0);
    const auto ticks=game(WORLD_TICKS),meds=game(MEDICINE);
    reject(ASCEND);reject(TRANSFER,1);reject(PORT,1);
    step(INTERCEPT);
    assert(save()[4]==38 && readGame(UNIT,12,SPECIES)==SPARKPAW);
    step(WORLD_VIEW,1); // The next restore returns to the real tactical scene.
    assert(game(SCENARIO)==TACTICAL && game(GROUND_PLANET)==0);
    step(-1);
    assert(game(OUTCOME)==VICTORY && game(SAMPLE_YIELD)==1 && game(WORLD_TICKS)==ticks);
    step(RETURN_CREW);reject(RETURN_CREW);
    assert(!job(JOB_RETURNING) && game(MEDICINE)==meds+1 && game(WORLD_TICKS)==ticks);
    assert(readGame(FLEET,0,FLEET_RESULT)==VICTORY);
    step(ASCEND);
    step(COURSE,int(std::round(1000*job(JOB_X))),int(std::round(1000*job(JOB_Z))));
    step(PAUSE_FLIGHT);step(ADVANCE,3600);
    assert(readGame(FLEET,0,FLEET_VISIBLE)==1);
    step(PURSUE,0);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    step(INTERCEPT);
    assert(save()[4]==38 && readGame(UNIT,12,SPECIES)==NO_SPECIES);
    step(-1);assert(game(OUTCOME)==VICTORY && !game(SAMPLE_YIELD));
    step(RETURN_CREW);assert(job(JOB_RETURNING)==1);
    step(SELECT,0);step(PAUSE_FLIGHT);step(ADVANCE,600);
    step(DESCEND);assert(readGame(FLEET,0,FLEET_RESULT)==VICTORY);
    step(PORT,1);step(JOB_ORDER,JOB_CLAIM,1);reject(JOB_ORDER,JOB_CLAIM,1);
    assert(game(CREDITS)==2486);
}
void station(){
    step(-2,42);flyTo(2);
    assert(!game(CAN_DESCEND) && !game(TOWNS) && town(0,UID)<0);
    reject(DESCEND);step(PORT,1);step(PORT);
}
void moon(){
    step(-2,42);step(TRANSFER,1);step(ADVANCE,3600);
    step(SELECT,1);
    for(int n=0;n<5 && pending()<0;n++){
        if(ship(PAUSED))step(PAUSE_FLIGHT);
        step(ADVANCE,3600);
    }
    assert(pending()>=0);reject(DESCEND);step(INTERCEPT);
    assert(save()[4]==26);
    step(-1);step(RETURN_CREW);
    assert(game(CAN_DESCEND) && game(GROUND_KIND)==1);
    step(DESCEND);assert(game(GROUND_PLANET)==1 && game(DOCKED)==0);
    flyTo(2);step(PORT,1);step(PORT);step(ASCEND);
    assert(game(DOCKED)==1);
}
}
int main(){
    checkMaps();
    out=std::fopen("build/ground.txt","w");assert(out);
    local();station();moon();hunt();globeRoute();simpleDelivery();
    std::fclose(out);
    std::printf("Ground: %d native reloads, 2,688 planets, %d port identities, delivery, archive, camp, moon, hunt and v26,35,37,38 OK\n",steps,settlements);
}
