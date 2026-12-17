// Included by maps.inc inside namespace field. District geometry is a pure
// function of the contract seed. Separate streams keep patrol placement
// independent of small changes in the number of decorative choices.
namespace urban28 {
constexpr int W=estateGrid.columns,H=estateGrid.rows,N=W*H;
constexpr int cell(int x,int y){return y*W+x;}
struct Plan {
    Board& b;
    unsigned seed;
    int kind;
    int x=3,y=14,goal=-1;
    battlelands::Stream stream{seed};
    int next(int n){return stream.next(n);}
    void put(int col,int row,DistrictPart part,int zone=0,int level=0,Ground terrain=PLAIN){
        if(unsigned(col)>=W || unsigned(row)>=H)return;
        Tile& t=b.tiles[cell(col,row)];
        t.part=part;
        t.zone=zone;
        t.level=level;
        t.terrain=terrain;
        t.cover=part==LOT_BENCH ? LOW_COVER : part<LOT_BENCH ? HIGH_COVER : OPEN;
    }
};
#include "centre28.inc"
#if __has_include("ruins28.inc")
#include "ruins28.inc"
#endif
#if __has_include("outskirts28.inc")
#include "outskirts28.inc"
#endif
#if __has_include("tower28.inc")
#include "tower28.inc"
#endif
inline bool available(int kind){
    if(!kind)return true;
#if __has_include("ruins28.inc")
    if(kind>=1 && kind<=3)return true;
#endif
#if __has_include("outskirts28.inc")
    if(kind>=4 && kind<=6)return true;
#endif
#if __has_include("tower28.inc")
    if(kind==7)return true;
#endif
    return false;
}
inline bool build(Plan& p){
    switch(p.kind){
        case 0:return centre28::build(p);
#if __has_include("ruins28.inc")
        case 1:case 2:case 3:return ruins28::build(p);
#endif
#if __has_include("outskirts28.inc")
        case 4:case 5:case 6:return outskirts28::build(p);
#endif
#if __has_include("tower28.inc")
        case 7:return tower28::build(p);
#endif
        default:return false;
    }
}
// Keep the access ring clear, including the back rank of a full company.
// Every walkable cell remains reachable even with both ranks in place.
inline bool deploy(Plan& p,unsigned mask){
    auto& b=p.b;
    if(!b.vacant(p.goal) || p.x<2 || p.x>=b.columns-1 || p.y<4 || p.y>=b.rows-3)return false;
    constexpr int shift[]={0,-1,1,-2,2,-3};
    for(int i=0;i<crew;++i){
        const int id=(p.y+shift[i/2])*b.columns+p.x-i%2;
        if(!b.vacant(id)||id==p.goal)return false;
        b.entry[i]=id;
        b.tiles[id].occupant=i;
    }
    int depth[capacity],queue[capacity];
    auto flood=[&](int origin){
        int head=0,tail=0,free=0;
        for(int i=0;i<b.cells;++i){depth[i]=-1;free+=b.vacant(i);}
        if(!b.vacant(origin))return false;
        depth[origin]=0;
        queue[tail++]=origin;
        while(head<tail){
            const int a=queue[head++];
            for(int d=0;d<b.edges();++d){
                const int v=b.adjacent(a,d);
                if(!b.vacant(v) || depth[v]>=0 || !b.inContact(a,v))continue;
                depth[v]=depth[a]+1;
                queue[tail++]=v;
            }
        }
        return tail==free;
    };
    auto degree=[&](int i){
        int count=0;
        for(int d=0;d<b.edges();++d){
            const int v=b.adjacent(i,d);
            count+=b.vacant(v) && b.inContact(i,v);
        }
        return count;
    };
    const int origin=b.entry[0]+1;
    if(!flood(origin) || depth[p.goal]<5)return false;
    int approach[capacity];
    for(int i=0;i<b.cells;++i)approach[i]=depth[i];
    if(!flood(p.goal))return false;
    int range[capacity];
    for(int i=0;i<b.cells;++i)range[i]=depth[i];
    battlelands::Stream rng{layout::mix(p.seed+71)};
    for(int i=crew;i<b.extent;++i){
        bool skip[capacity]{};
        // Advance guard covers the approach. At least one sentry covers
        // the control point itself. A larger band also covers side routes.
        const bool front=i==crew+1 && (mask&2);
        for(;;){
            int best=-1,score=-1000000;
            for(int id=0;id<b.cells;++id){
                if(skip[id] || !b.vacant(id) || b.perimeter(id) || id==p.goal ||
                   approach[id]<4 || b.distance(id,b.entry[0])<6 ||
                   b.tiles[id].part==LOT_DOCK || b.stair(id)>=0 || degree(id)<2)continue;
                if(b.tower() && b.storey(id)!=(front?1:2))continue;
                int value=rng.next(28)+2*degree(id);
                if(front)value-=8*absInt(approach[id]-6)+range[id];
                else value-=9*absInt(range[id]-(i==crew?2:i-crew+1));
                for(int j=crew;j<i;++j)
                    if(b.distance(b.entry[j],id)<3)value-=13;
                if(value>score){best=id;score=value;}
            }
            if(best<0)return false;
            b.entry[i]=best;
            b.tiles[best].occupant=i;
            bool free=true;
            for(int j=0;j<=i;++j)if(!degree(b.entry[j]))free=false;
            if(free && flood(origin))break;
            b.tiles[best].occupant=-1;
            skip[best]=true;
        }
    }
    for(int i=0;i<slots;++i)b.positions[i]=i<b.extent ? b.entry[i] : -1;
    return b.rebuild();
}
inline bool generate(Board& board,unsigned key,unsigned seed,int extent,unsigned mask,int kind,int& goal){
    if(key==~0u || (key&3)!=SURFACE || key!=mapKey(SURFACE,int(key>>2)) || unsigned(kind)>7)return false;
    Board b{};
    for(int attempt=0;attempt<8;++attempt){
        b={};
        static_cast<Grid&>(b)=estateGrid;
        b.map=key;
        b.extent=extent;
        for(auto& t:b.tiles){t.cover=HIGH_COVER;t.occupant=-1;}
        Plan p{b,attempt ? layout::mix(seed+unsigned(attempt)) : seed,kind};
        if(!build(p))return false;
        if(!deploy(p,mask))continue;
        board=b;
        goal=p.goal;
        return true;
    }
    return false;
}
}
