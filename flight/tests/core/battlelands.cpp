#include "movement.h"
#include <algorithm>
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
int game(int key) { return int(readGame(GAME,0,key)); }
int unit(int id,int key) { return int(readGame(UNIT,id,key)); }
int tile(int id,int key) { return int(readGame(TILE,id,key)); }
FILE* out;
int restores;
unsigned hash(unsigned h, unsigned n) { return (h^n)*16777619u; }
unsigned digest(const unsigned char* bytes,int size) {
    unsigned code = 2166136261u;
    for (int i=0; i<size; ++i) code=hash(code,bytes[i]);
    return code;
}
void checkpoint() {
    const auto* p = savePtr();
    const int size = saveSize();
    assert(size<=saveCapacity() && p[4]==17);
    const std::vector<unsigned char> data(p,p+size);
    start(7,TACTICAL);
    assert(game(TILES)==117 && restore(size)==1 && saveSize()==size);
    assert(!std::memcmp(savePtr(),data.data(),size));
    std::fprintf(out,"%u\n",digest(data.data(),size));
    ++restores;
}
void send(int command, int arg, int destination=0) {
    assert(act(command,arg,destination,0));
    checkpoint();
}
void discovery() {
    field::Board b{};
    static_cast<field::Grid&>(b)=field::arena;
    for (int& cell:b.positions) cell=-1;
    const int from=b.index(0,0), enemy=from+2;
    b.positions[0]=from;
    b.positions[12]=enemy;
    b.tiles[from+1].cover=HIGH_COVER;
    assert(b.rebuild() && b.hidden(12));
    auto known=b;
    known.conceal();
    movement::Path path{};
    assert(movement::preview(path,known,0,enemy,9,60));
    assert(path.steps==3 && !path.costs[0].threats);
    const auto real=movement::execute(path,b,0,nullptr);
    assert(real.interrupted && real.ap==4 && !b.hidden(12));
    assert(b.positions[12]==enemy && b.distance(b.positions[0],enemy)==1);
}
void rejectMalformed() {
    assert(startBattle(42,SURFACE,0));
    const auto* data=savePtr();
    const int size=saveSize();
    const std::vector<unsigned char> good(data,data+size);
    for (int offset:{4,20,4*(7+4*64+1)}) {
        // Try the previous geometry, an invalid selection and a bad unit
        // position, all with valid checksums. No partial import may stick.
        auto* p=savePtr();
        if (offset==4) p[offset]=11;
        else p[offset+2]=1;
        const auto checksum=digest(p,size-4);
        for (int k=0; k<4; ++k) p[size-4+k]=static_cast<unsigned char>(checksum>>(8*k));
        assert(!restore(size) && game(TILES)==609 && !std::memcmp(savePtr(),good.data(),size));
    }
}
void samples() {
    using namespace field;
    constexpr int planets[] = {0,1,3,4,5,7};
    int total=0, cover=0, grouped=0, flat=0;
    for (int site=0; site<=3; ++site) for (int seed=0; seed<1024; ++seed) {
        Board b{};
        const int location = site==REEF ? 0 : site==SURFACE ? planets[seed%6] : site==DECK ? seed : 4+seed%4;
        assert(generate(b,mapKey(site,location),unsigned(seed),true));
        assert(b.cells==609 && b.columns==29 && b.rows==21);
        const movement::detail::Routes fromLead(b,0);
        int obstacles=0, distance=100;
        for (int i=0; i<units; ++i) {
            const int pos = b.positions[i], col = pos%b.columns, row = pos/b.columns;
            assert(pos==b.entry[i] && b.tiles[pos].occupant==i);
            assert(b.deployment(pos)==(i<crew ? CREW : PIRATES));
            assert(col>=5 && col<=b.columns-6 && row>=5 && row<=b.rows-6);
            assert(b.tiles[pos].visible==(i<crew));
            int exits=0;
            for (int d=0; d<6; ++d) exits+=b.vacant(b.adjacent(pos,d));
            assert(exits>0);
            if (i<crew) for (int j=crew; j<units; ++j)
                distance=std::min(distance,b.distance(pos,b.positions[j]));
        }
        assert(distance>=8 && distance<=13);
        for (int i=0; i<b.cells; ++i) {
            const auto& t=b.tiles[i];
            if (b.vacant(i)) assert(fromLead.nodes[i].parent>=0);
            if (b.perimeter(i)) assert(b.vacant(i));
            if (b.deployment(i)>=0) assert(t.level==0 && t.cover==OPEN && t.terrain==PLAIN);
            assert(t.level>=0 && t.level<=2);
            if (t.terrain==PLAIN && t.cover==OPEN && t.level==0) ++flat;
            bool adjacentCover=false;
            for (int d=0; d<6; ++d) {
                const int next=b.adjacent(i,d);
                if (next<0) continue;
                assert(b.inContact(i,next));
                if (b.tiles[next].cover!=OPEN) adjacentCover=true;
            }
            if (t.cover!=OPEN) {
                ++obstacles;
                if (adjacentCover) ++grouped;
            }
        }
        assert(obstacles>0 && obstacles<=52);
        cover+=obstacles;
        total+=b.cells;
    }
    assert(grouped*10>cover*9 && flat*2>total);
    std::printf("C++ battlelands: 4096 layouts, %.2f%% cover, %.2f%% grouped, %.2f%% plain at level 0\n",
                100.*cover/total,100.*grouped/cover,100.*flat/total);
}
void grid(unsigned seed,int site,int id) {
    assert(startBattle(seed,site,id));
    assert(game(ACTIVE)==0 && game(CREW_COUNT)==12 && game(BATTLE_LIMIT)==12);
    assert(game(COLUMNS)==29 && game(ROWS)==21 && game(TILES)==609);
    assert(game(SITE)==site && game(LOCATION)==id && game(SELECTED)==unit(0,CELL));
    unsigned h=2166136261u;
    constexpr int keys[] = {LEVEL,TERRAIN,COVER,DEPLOYMENT,OCCUPANT,VISIBLE};
    for (int i=0; i<game(TILES); ++i) {
        for (int k:keys) h=hash(h,unsigned(tile(i,k)));
        assert(hexAt(tile(i,Q),tile(i,R))==i);
        assert(pick(readGame(TILE,i,X),readGame(TILE,i,Z))==i);
        for (double yaw:{0.,.75,2.,4.5}) {
            const auto x=projectHex(i,X,1440,1080,0,0,20,yaw);
            const auto y=projectHex(i,Y,1440,1080,0,0,20,yaw);
            assert(pickScreen(x,y,1440,1080,0,0,20,yaw)==i);
            assert(pickObject(x,y,1440,1080,0,0,20,yaw)==i);
        }
    }
    for (int i=12; i<18; ++i) {
        const int pos=unit(i,ENTRY_CELL);
        assert(pos>=0 && unit(i,CELL)==-1 && tile(pos,OCCUPANT)==-1 && !tile(pos,VISIBLE));
        assert(!previewAttack(0,pos) && actionInfo(REASON)==BAD_TARGET);
        assert(!previewPath(0,pos) && routeInfo(0,PATH_STEPS)>0);
    }
    std::fprintf(out,"%u\n",h);
    checkpoint();
    assert(!startBattle(seed,SURFACE,2) && !restartBattle(seed,DECK,-1));
    assert(!act(SELECT,609,0,0) && !act(MOVE,0,609,0));
    assert(neighbor(609,0)==-1 && hexDistance(0,608)==38 && !previewPath(0,608));
    const int steps=routeInfo(0,PATH_STEPS);
    assert(steps>10 && routeInfo(steps,PATH_CELL)==608);
    for (int i=1; i<=steps; ++i) assert(hexDistance(routeInfo(i-1,PATH_CELL),routeInfo(i,PATH_CELL))==1);
    send(SELECT,608);
    assert(game(SELECTED)==608 && readGame(LOG,0,TARGET)==608);
    const int dest=neighbor(unit(0,CELL),0);
    assert(previewPath(0,dest) && routeInfo(0,PATH_AP)==2);
    send(MOVE,0,dest);
    assert(unit(0,CELL)==dest && unit(0,AP)==7);
    assert(restartBattle(seed,site,id) && exercise() && game(TILES)==609 && game(SITE)==site);
    checkpoint();
}
void encounterTest(int site,int id) {
    assert(startBattle(42,site,id));
    int hidden=0,seen=0;
    for (int steps=0; !game(OUTCOME) && steps<1024; ++steps) {
        const int who=game(ACTIVE);
        if (who>=12 && unit(who,CELL)<0) {
            ++hidden;
            assert(game(SELECTED)<0 && game(AUTO_DESTINATION)<0);
            assert(!previewPath(who,0) && !previewAttack(who,unit(0,CELL)));
        }
        for (int i=12; i<18; ++i) if (unit(i,CELL)>=0) ++seen;
        send(game(AUTOMATIC) ? AUTO_STEP : game(ATTEMPTS) ? RETREAT : END_TURN,who);
    }
    assert(game(OUTCOME)==RETREATED && seen && hidden && game(ATTEMPTS)>0);
    for (int i=0; i<game(ATTEMPTS); ++i)
        assert(hexDistance(int(readGame(ACTION,i,FROM_CELL)),int(readGame(ACTION,i,TARGET)))==
               readGame(ACTION,i,DISTANCE));
    send(RETURN_CREW,0);
    assert(game(TILES)==609 && game(CAN_REORDER));
}
}
int main() {
    discovery();
    rejectMalformed();
    samples();
    out=std::fopen("build/battlelands.txt","w");
    assert(out);
    constexpr int sites[][2]={{REEF,0},{SURFACE,0},{DECK,101},{ASTEROID,4}};
    for (const auto& place:sites) {
        for (unsigned seed:{0u,42u,~0u}) grid(seed,place[0],place[1]);
        encounterTest(place[0],place[1]);
    }
    assert(!std::fclose(out));
    std::printf("C++ battlelands: %d restores, training, fog, path, pick, spotting, actions and retreat OK\n",restores);
}
