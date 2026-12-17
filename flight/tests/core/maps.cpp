#include "movement.h"
#include <cassert>
#include <cstdio>

static int read(int k) { return int(readGame(GAME,0,k)); }
static int tile(int id, int k) { return int(readGame(TILE,id,k)); }

static unsigned digest() {
    unsigned hash = 2166136261u;
    const auto *data = savePtr();
    for (int i = 0; i < saveSize(); ++i) hash = (hash ^ data[i])*16777619u;
    return hash;
}

static void validate(unsigned seed, int site, int location) {
    using namespace field;
    Board b{};
    assert(generate(b,mapKey(site,location),seed));
    assert(b.site() == site && b.location() == location);
    assert(b.deployment(-1) == -1 && b.deployment(cells) == -1);
    // Verify against the public movement API, not the generator's flood fill.
    for (int u = 0; u < units; ++u) {
        const int from = b.positions[u];
        assert(validCell(from) && !perimeter(from));
        assert(b.tiles[from].occupant == u && b.tiles[from].visible);
        assert(b.deployment(from) == (u < crew ? CREW : PIRATES));
        bool canMove = false;
        for (int d = 0; d < 6; ++d) {
            movement::Path p{};
            if (movement::preview(p,b,u,adjacent(from,d),9,60)) {
                canMove = true;
                break;
            }
        }
        assert(canMove);
    }
    if (site == REEF) return;
    int seen[cells]{},queue[cells]{};
    int head=0,tail=1,available=0;
    seen[0]=1;
    while (head<tail) {
        const int from=queue[head++];
        for (int d=0; d<6; ++d) {
            int target=adjacent(from,d);
            if(!b.vacant(target)||seen[target]||!b.inContact(from,target)) continue;
            seen[target]=1;
            queue[tail++]=target;
        }
    }
    int cover[3]{},terrain[3]{},zones[2]{};
    for (int i=0; i<cells; ++i) {
        if(b.vacant(i)) ++available;
        auto& t=b.tiles[i];
        ++cover[t.cover]; ++terrain[t.terrain];
        if (b.deployment(i)>=0) {
            ++zones[b.deployment(i)];
            assert(t.cover==OPEN && t.level==0 && t.terrain==PLAIN);
        }
        if (perimeter(i)) assert(seen[i]);
    }
    assert(tail==available && zones[0]>=crew && zones[1]>=units-crew);
    assert(cover[LOW_COVER] && cover[HIGH_COVER] && terrain[ROUGH] && terrain[DIFFICULT]);
}

int main() {
    start(42,ORBIT);
    const auto before=digest();
    for (int id=0; id<chart::regionCount; ++id) {
        const auto &r=chart::regions[id];
        const int region=int(probe(r.x,r.z,REGION));
        assert(region==id);
        if (probe(r.x,r.z,MEDIUM)==ASTEROIDS) {
            assert(field::mapKey(ASTEROID,region)!=~0u);
        } else assert(!startEncounter(42,ASTEROID,region));
    }
    assert(!startEncounter(42,ASTEROID,chart::regionCount));
    assert(!startEncounter(42,SURFACE,2));
    assert(!startEncounter(42,DECK,-1) && !startEncounter(42,REEF,1));
    assert(!startEncounter(42,-1,0) && !startEncounter(42,DECK,0x40000000));
    assert(digest()==before && read(SITE)==-1 && read(LOCATION)==-1);
    field::Board b{};
    assert(!field::generate(b,~0u,42));
    assert(!field::generate(b,3,42));
    assert(!field::generate(b,4,42));
    const unsigned seeds[]={42,0,1,100,0x80000000u,~0u};
    const int sites[][2]={{REEF,0},{SURFACE,0},{SURFACE,1},{SURFACE,3},{SURFACE,4},{SURFACE,5},{SURFACE,7},
                          {DECK,0},{DECK,1},{DECK,0x3fffffff},
                          {ASTEROID,4},{ASTEROID,5},{ASTEROID,6},{ASTEROID,7}};
    auto out=std::fopen("build/maps.txt","w");
    assert(out);
    for(auto &site:sites)for(unsigned seed:seeds){
        validate(seed,site[0],site[1]);
        assert(startEncounter(seed,site[0],site[1]));
        assert(read(SITE)==site[0] && read(LOCATION)==site[1] && read(ACTIVE)==0);
        unsigned hash=2166136261u;
        const int keys[]={LEVEL,TERRAIN,COVER,DEPLOYMENT,OCCUPANT,VISIBLE};
        for(int i=0; i<read(TILES); ++i)for(int k:keys)hash=(hash^unsigned(tile(i,k)))*16777619u;
        // A real movement and a round trip through another scene.
        const int dest=neighbor(read(SELECTED),0);
        assert(previewPath(0,dest) && act(MOVE,0,dest,0));
        const auto moved=digest();
        const int n=saveSize();
        start(seed,ORBIT);
        assert(restore(n) && digest()==moved && read(SELECTED)==dest);
        std::fprintf(out,"%u %d %d %u %u\n",seed,site[0],site[1],hash,moved);
    }
    assert(!std::fclose(out));
    for(unsigned i=0; i<512; ++i){
        validate(i,SURFACE,sites[1+i%6][1]);
        validate(i,DECK,int(i));
        validate(i,ASTEROID,4+int(i%4));
    }
}
