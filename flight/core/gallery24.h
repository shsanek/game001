// Included inside namespace field by maps.inc. Select a span over the
// existing mine without moving a single wall, landing berth or patrol.
namespace gallery24 {
inline bool site(const Board& b) {
    return b.district() && b.site()==ASTEROID && (b.location()==5 || b.location()==6);
}
// A landing consists of a stair and the clear slab under its first
// segment. Keep a second way out for a porter stepping off the stair.
inline bool landing(const Board& b,int p,int sign){
    if(!fixtures27::clear(b,p) || !fixtures27::clear(b,p+sign) ||
       !b.inContact(p,p+sign) || b.tiles[p].part==LOT_BRIDGE)return false;
    for(int d=0;d<6;++d){
        const int v=b.adjacent(p,d);
        if(v!=p+sign && b.vacant(v) && b.inContact(p,v))return true;
    }
    return false;
}
inline bool crossLane(const Board& b,int p){
    if(b.tiles[p].cover!=OPEN)return false;
    for(int d=1;d<=2;++d){
        const int a=b.adjacent(p,d),z=b.adjacent(p,d+3);
        if(b.tiles[a].cover==OPEN && b.tiles[z].cover==OPEN &&
            b.inContact(a,p) && b.inContact(z,p))return true;
    }
    return false;
}
inline bool crossing(Board& b,unsigned seed,bool workshop){
    int depth[capacity];
    fixtures27::distances(b,b.entry[0]+1,depth,fixtures27::Free);
    int start=-1,span=0,best=-100000;
    const int dock=b.entry[0];
    for(int a=0;a<b.base();++a){
        if(depth[a]<0 || a%b.columns<=dock%b.columns || !landing(b,a,1))continue;
        int open=1;
        bool lane=false,barrier=false;
        for(int n=2;n<=spanLimit;++n){
            const int p=a+n;
            if(b.perimeter(p) || b.perimeter(p+1) || fixtures27::occupied(b,p))break;
            if(b.tiles[p].cover==OPEN)++open;
            if(n>=3 && open>=3 && (barrier || lane) && landing(b,p+1,-1) && depth[p+1]>=0){
                const int approach=workshop ? absInt(depth[a+1]-3) : depth[a];
                const int score=6*n+(barrier?17:0)+(lane?9:0)-22*approach-
                    3*b.distance(a,dock)+int(layout::mix(seed^unsigned(p))%19);
                if(score>best){best=score;start=a;span=n;}
            }
            lane|=crossLane(b,p);
            barrier|=b.tiles[p].cover!=OPEN;
        }
    }
    if(start<0)return false;
    b.stairs[0]=start;
    b.stairs[1]=start+span+1;
    for(int i=0;i<span;++i){
        b.footprint[i]=start+1+i;
        b.tiles[b.cells++]={galleryLevel,PLAIN,OPEN,-1,false,false,LOT_BRIDGE,0};
    }
    return true;
}
inline bool install(Board& b,unsigned seed,bool workshop=false) {
    if(!site(b) || b.gallery())return false;
    if(b.planned)return crossing(b,seed,workshop);
    int start=-1, span=0, best=-100000;
    const int dock=b.entry[0];
    for(int a=0;a<b.base();++a){
        if(!b.vacant(a) || b.perimeter(a) || a%b.columns<=dock%b.columns)continue;
        // Both lift controls share the first footprint. A workshop
        // needs a traversable lower landing connected to this stair.
        if(workshop && (!b.vacant(a+1) || !b.inContact(a,a+1)))continue;
        int open=0;
        for(int n=1;n<=spanLimit;++n){
            const int p=a+n;
            if(b.perimeter(p) || b.perimeter(p+1))break;
            if(b.tiles[p].cover==OPEN)++open;
            // Keep at least three walkable cells under the bridge.
            if(open<3 || !b.vacant(p+1))continue;
            int value=8*n-21*b.distance(a,dock)+int(layout::mix(seed^unsigned(p))%19);
            if(b.tiles[a+1].cover==OPEN)value+=20;
            if(n!=open)value+=14; // a shortcut over a gap in the lower lane
            if(workshop)value=12*n-21*absInt(b.distance(a+1,dock)-4)
                +int(layout::mix(seed^unsigned(p))%19);
            if(value>best){best=value;start=a;span=n;}
        }
    }
    if(start<0)return false;
    b.stairs[0]=start;
    b.stairs[1]=start+span+1;
    for(int i=0;i<span;++i){
        b.footprint[i]=start+1+i;
        b.tiles[b.cells++]={galleryLevel,PLAIN,OPEN,-1,false,false,LOT_BRIDGE,0};
    }
    return true;
}
}
