// c++ -std=c++17 -O2 -Icore tests/core/district18.cpp -o build/district18-core
#include "movement.h"
#include <cassert>
#include <initializer_list>
#include <cstdio>

namespace {
using namespace field;
int splits,high,low,raised;
int checked;

// Remove any one point of each route and check that its far end is
// still reachable inside this corridor. The outside perimeter can't mask
// an impassable hall, nor can a route leave the room via its street door.
bool crossing(const Board& b,const estate::Plan& p,int left,int right,int y,int skip){
    bool seen[capacity]{};
    int q[capacity],head=0,tail=0;
    auto visit=[&](int id){
        if(!b.validCell(id)||id==skip||seen[id]||b.tiles[id].cover!=OPEN)return;
        if(id%arena.columns<left || id%arena.columns>right ||
           absInt(p.row(id/arena.columns)-y)>1)return;
        seen[id]=true;
        q[tail++]=id;
    };
    for(int i=-1;i<=1;i++)visit(p.cell(left,y+i));
    while(head<tail){
        int id=q[head++];
        if(id%arena.columns==right)return true;
        for(int d=0;d<6;d++){
            int next=b.adjacent(id,d);
            if(b.inContact(id,next))visit(next);
        }
    }
    return false;
}
void sample(unsigned key,unsigned seed){
    Board b{};
    assert(generate(b,key,seed,true,slots,true));
    assert(b.infiltration && b.cells==609 && layout::connected(b));
    estate::Plan p{};
    p.design(key,seed);
    ++checked;
    splits+=p.split;
    assert(p.count<=int(sizeof(p.items)/sizeof(p.items[0])));
    bool assigned[capacity]{};
    for(int i=0;i<p.count;++i){
        auto f=p.items[i];
        for(int x=f.lot.l;x<=f.lot.r;x++)for(int y=f.lot.t;y<=f.lot.b;y++){
            int id=p.cell(x,y);
            assert(b.validCell(id) && !assigned[id]);
            assert(b.tiles[id].cover==(f.tall()?HIGH_COVER:LOW_COVER));
            assert(!p.depot.lot.contains(x,y)||!p.depot.wall(x,y));
            assert(!p.office.lot.contains(x,y)||!p.office.wall(x,y));
            assigned[id]=true;
        }
    }
    for(int id=0;id<arena.cells;id++){
        const int x=id%arena.columns, y=p.row(id/arena.columns);
        const auto& t=b.tiles[id];
        assert(t.level==0 || t.level==1);
        raised+=t.level;
        high+=t.cover==HIGH_COVER;
        low+=t.cover==LOW_COVER;
        if(x<2||x>26||y<2||y>18)assert(t.cover==OPEN && t.terrain==PLAIN);
        const auto& h=p.depot.lot.contains(x,y)?p.depot:p.office;
        if(!assigned[id])assert(t.cover==(h.lot.contains(x,y)&&h.wall(x,y)?HIGH_COVER:OPEN));
    }
    for(int i=0;i<slots;i++){
        int id=b.entry[i];
        assert(b.tiles[id].occupant==i && b.tiles[id].terrain==PLAIN);
        bool exit=false;
        for(int d=0;d<6;d++){
            int next=b.adjacent(id,d);
            exit|=b.vacant(next)&&b.inContact(id,next);
        }
        assert(exit);
        if(i>=crew)assert(b.hidden(i));
    }
    for(int i=0;i<3;i++){
        for(int j=0;j<4;j++){
            const int point=b.patrol[i][j];
            assert(b.vacant(point)||b.tiles[point].occupant==crew+i);
            assert(b.tiles[point].terrain==PLAIN);
            for(int k=0;k<j;k++)assert(point!=b.patrol[i][k]);
        }
    }
    // Endpoints reserved for prospective gallery and utility access.
    for(int id:{p.cell(7,5),p.cell(23,5),p.cell(7,15),p.cell(22,14)}){
        assert(b.vacant(id) && b.tiles[id].terrain==PLAIN);
        for(const auto& patrol:b.patrol)for(int stop:patrol)assert(id!=stop);
    }
    if(seed%8==0){
        for(int y:{5,10,15})for(int x=7;x<=23;x++)for(int d=-1;d<=1;++d)
            assert(crossing(b,p,7,23,y,p.cell(x,y+d)));
        const auto& h=p.depot;
        assert(b.line(p.cell(h.lot.l-1,5),p.cell(h.lot.r+1,5))==CLEAR_LINE);
        assert(b.line(p.cell(h.lot.l-1,3),p.cell(h.lot.r+1,3))==BLOCKED_LINE);
        // Execute a complete circuit of each patrol with the other 23
        // participants still occupying their own starting points.
        for(int i=0;i<3;++i){
            auto live=b;
            for(int j=0;j<5;j++){
                const int target=b.patrol[i][j%4];
                movement::Path path{};
                assert(movement::detail::Routes(live,i+crew).trace(path,target));
                assert(path.steps>=1 && path.steps<=18);
                for(int k=1;k<=path.steps;++k)assert(live.step(i+crew,path.cells[k]));
            }
        }
        Board shortBoard{};
        assert(generate(shortBoard,key,seed,true,units,true));
        for(int i=0;i<units;i++)assert(shortBoard.entry[i]==b.entry[i]);
        for(int id=0;id<arena.cells;id++){
            const auto& t=shortBoard.tiles[id];
            assert(t.cover==b.tiles[id].cover && t.level==b.tiles[id].level && t.terrain==b.tiles[id].terrain);
        }
    }
}
}
int main(){
    const unsigned maps[]={mapKey(SURFACE,0),mapKey(SURFACE,5),mapKey(ASTEROID,4),
        mapKey(ASTEROID,7),mapKey(DECK,0),mapKey(DECK,101),mapKey(DECK,102),mapKey(REEF,0)};
    for(unsigned key:maps)for(unsigned i=0;i<512;i++)sample(key,0x9e3779b9u*i);
    sample(mapKey(DECK,101),45661756u);
    sample(mapKey(DECK,102),3236309964u);
    assert(splits>1000 && splits<2000);
    std::printf("Districts %d (%d split), mean high %.1f low %.1f raised %.1f\n",
        checked,splits,double(high)/checked,double(low)/checked,double(raised)/checked);
}
