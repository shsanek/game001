// Included in namespace field, after the v44 fittings. This pass only
// classifies existing walkable/solid cells. It cannot close a route.
// A new plan calls install after reserving berths and rebuilding LOS.
namespace fixtures27 {
using estate19::min;
using estate19::max;
inline bool industry(int zone){
    return zone==BAY_DRIVE || zone==BAY_FREIGHT || zone==BAY_BATTERY ||
           zone==BAY_CORE || zone==BAY_HANGAR || zone==BAY_KEEL;
}
inline bool adjacentPart(const Board& b,int p,int part){
    for(int d=0;d<6;++d){
        const int v=b.adjacent(p,d);
        if(v>=0 && b.tiles[v].part==part)return true;
    }
    return false;
}
inline bool wall(const Board& b,int p){
    return p>=0 && !b.perimeter(p) && b.tiles[p].part==LOT_WALL &&
        b.tiles[p].cover==HIGH_COVER && b.fixtureIndex(p)<0;
}
inline bool occupied(const Board& b,int p){
    for(int i=0;i<slots;++i)if(b.entry[i]==p)return true;
    return false;
}
inline bool clear(const Board& b,int p){
    return b.vacant(p) && !b.perimeter(p) && !occupied(b,p);
}
// Walking distance respects the closed doors. A duct below the floor can
// cross a bulkhead but must stay inside the hull / built street footprint.
enum Route { Walk, Duct, Free };
inline void distances(const Board& b,int from,int* steps,Route kind){
    int q[capacity],tail=1;
    for(int i=0;i<b.base();++i)steps[i]=-1;
    q[0]=from;
    steps[from]=0;
    for(int i=0;i<tail;++i){
        const int p=q[i];
        for(int d=0;d<6;++d){
            const int v=b.adjacent(p,d);
            if(v<0 || steps[v]>=0)continue;
            const auto& t=b.tiles[v];
            if(kind==Duct){
                if(b.perimeter(v) || t.part==LOT_VOID || t.part==LOT_ROCK)continue;
            }else if(t.cover!=OPEN || !b.inContact(p,v) || (kind==Free && !b.vacant(v)))continue;
            steps[v]=steps[p]+1;
            q[tail++]=v;
        }
    }
}
inline void shutters(Board& b,const int* approach){
    const int dock=b.entry[0];
    for(int i=0;i<Board::doors;++i){
        int best=-100000,door=-1,axis=-1;
        for(int p=0;p<b.base();++p){
            if(!wall(b,p) || (i && b.distance(p,b.fixtureCell[0])<5))continue;
            for(int d=0;d<6;++d){
                // A straight run of masonry, with a threshold on either
                // face of the control jamb. Never cut into cargo or plant.
                const int panel=b.adjacent(p,d),post=b.adjacent(p,(d+3)%6);
                if(!wall(b,panel) || !wall(b,post))continue;
                const int a=b.adjacent(p,(d+5)%6),z=b.adjacent(p,(d+1)%6);
                if(!clear(b,a) || !clear(b,z) || approach[a]<0 || approach[z]<0 ||
                   !b.inContact(a,p) || !b.inContact(a,panel) ||
                   !b.inContact(z,p) || !b.inContact(z,panel))continue;
                const int walk=props::detour(b,a,z);
                if(walk<3)continue;
                const bool gate=b.tiles[a].zone!=b.tiles[z].zone || b.tiles[a].part!=b.tiles[z].part;
                const int near=min(approach[a],approach[z]);
                const bool known=b.tiles[p].visible && b.tiles[panel].visible;
                const int side=b.distance(post,dock)-b.distance(panel,dock);
                const int score=(gate?18:0)+walk*3+side*7+
                    (i?-3*b.distance(p,b.entry[crew]):(known?70:0)-near*9-b.distance(panel,dock)*4);
                if(score<=best)continue;
                best=score;
                door=p;
                axis=d;
            }
        }
        if(door<0)break;
        const int p=b.fixtureCell[i]=door,d=b.axis[i]=axis;
        b.panel[i]=b.adjacent(p,d);
        const int a=b.adjacent(p,(d+5)%6),z=b.adjacent(p,(d+1)%6);
        const int level=b.tiles[approach[a]<=approach[z]?a:z].level;
        b.tiles[p].level=b.tiles[b.panel[i]].level=level;
    }
}
inline int socket(const Board& b,int p){
    if(!clear(b,p) || b.tiles[p].terrain!=PLAIN)return 0;
    int score=0,space=0;
    for(int d=0;d<6;++d){
        const int v=b.adjacent(p,d);
        if(b.fixtureIndex(v)>=0)continue;
        const auto& t=b.tiles[v];
        if(t.cover==OPEN && b.inContact(p,v))++space;
        if(t.part==LOT_MACHINE)score=5;
        if(t.part==LOT_WALL)score=max(score,4);
        if(t.part==LOT_CRATE)score=max(score,3);
    }
    return space>=2 ? score : 0;
}
inline void hatches(Board& b,const int* approach){
    int collars[capacity]{},walking[capacity],duct[capacity],best=-100000;
    const int dock=b.entry[0];
    for(int p=0;p<b.base();++p){
        if(approach[p]<0)continue;
        if(b.tiles[p].part==LOT_GATE || b.tiles[p].part==LOT_BRIDGE)continue;
        if(b.tiles[b.entry[crew]].part==LOT_GATE && b.distance(p,b.entry[crew])==1)continue;
        collars[p]=socket(b,p);
    }
    for(int a=0;a<b.base();++a){
        if(!collars[a] || b.tiles[a].part!=LOT_DOCK || b.distance(a,dock)>4 ||
           a%b.columns<=dock%b.columns || !b.tiles[a].visible)continue;
        distances(b,a,walking,Walk);
        distances(b,a,duct,Duct);
        for(int z=0;z<b.base();++z){
            if(!collars[z] || walking[z]<7 || duct[z]<0 || duct[z]>11 ||
               b.tiles[z].part==LOT_DOCK || z%b.columns<=a%b.columns)continue;
            const auto& t=b.tiles[z];
            const bool works=b.site()==DECK ? industry(t.zone) : t.part==LOT_HALL || adjacentPart(b,z,LOT_CRATE);
            if(!works && t.part!=LOT_LANE)continue;
            const int span=b.distance(a,z),gain=walking[z]-duct[z];
            if(span<3 || span>10 || gain<1 || b.line(a,z)!=BLOCKED_LINE)continue;
            int value=(works?35:0)+collars[a]+collars[z]*2+min(gain,6)*4-
                approach[a]*5-absInt(duct[z]-6)*3;
            if(value<=best)continue;
            best=value;
            b.pipe[0]=a;
            b.pipe[1]=z;
        }
    }
}
inline void drums(Board& b){
    for(int i=Board::doors;i<Board::props;++i){
        int best=-100000;
        for(int p=0;p<b.base();++p){
            const auto& t=b.tiles[p];
            if(t.part!=LOT_CRATE || b.perimeter(p) || t.cover!=HIGH_COVER ||
               (b.site()==DECK && !industry(t.zone)))continue;
            if(b.distance(p,b.pipe[0])==1 || b.distance(p,b.pipe[1])==1)continue;
            bool spaced=true;
            for(int j=0;j<i;++j)if(b.fixtureCell[j]>=0 && b.distance(p,b.fixtureCell[j])<(j<Board::doors?3:5))spaced=false;
            if(!spaced)continue;
            int free=0,crewSide=0,plant=0;
            for(int d=0;d<6;++d){
                const int v=b.adjacent(p,d);
                const auto& other=b.tiles[v];
                if(other.level!=t.level)continue;
                if(other.part==LOT_CRATE || other.part==LOT_MACHINE || other.part==LOT_WALL)++plant;
                if(other.cover==OPEN && other.occupant<crew){
                    ++free;
                    if(other.occupant>=0)++crewSide;
                }
            }
            if(free<2 || !plant || crewSide)continue;
            int score=5*free+2*plant;
            if(i==Board::doors)score+=(t.visible?65:0)-absInt(b.distance(p,b.entry[0])-5)*6;
            else if(i==Board::doors+1)score-=4*b.distance(p,b.entry[crew]);
            else score-=b.distance(p,b.base()/2);
            if(score>best){best=score;b.fixtureCell[i]=p;}
        }
    }
}
// A terminal or a loading pad can be located inside a workshop, or
// outside by an accessible service connection. Keep the blast ring clear.
inline int service(const Board& b,int p){
    const auto& t=b.tiles[p];
    if(b.perimeter(p) || b.pipeEnd(p)>=0 || t.part==LOT_DOCK ||
       t.part==LOT_GATE || t.cover!=OPEN || b.deployment(p)==CREW)return -1;
    bool building=t.part==LOT_HALL;
    for(int d=0;d<6;++d){
        const int v=b.adjacent(p,d);
        if(b.prop(v)==PULSE_DRUM)return -1;
        const int part=b.tiles[v].part;
        if(part==LOT_WALL || part==LOT_MACHINE || part==LOT_CRATE)building=true;
    }
    return building ? 1 : 0;
}
inline int terminal(const Board& b){
    int depth[capacity],best=-100000,post=b.entry[crew];
    distances(b,b.entry[0]+1,depth,Free);
    for(int p=0;p<b.base();++p){
        if(p!=b.entry[crew] && depth[p]<0)continue;
        const int serviceable=service(b,p);
        if(serviceable<0)continue;
        int score=70*serviceable-15*b.distance(p,b.entry[crew]);
        if(p!=b.entry[crew])score-=absInt(depth[p]-6);
        if(score>best){best=score;post=p;}
    }
    return post;
}
inline void install(Board& b,const int* screens=nullptr,int count=0){
    if(b.wild)return;
    if(b.site()==ASTEROID){
        // Paint suspended steel only where a gallery will be built.
        for(int p=0;p<b.base();++p)if(b.tiles[p].part==LOT_BRIDGE)b.tiles[p].part=LOT_LANE;
        return;
    }
    if(b.site()!=DECK && b.site()!=SURFACE)return;
    if(b.site()==SURFACE){
        // Empty pallets cannot prop up a shutter. Loose roadside cover
        // belongs to the utility network. Keep the same solid footprint.
        for(int p=0;p<b.base();++p){
            auto& t=b.tiles[p];
            if(t.part==LOT_CRATE && !adjacentPart(b,p,LOT_WALL) && !adjacentPart(b,p,LOT_CRATE))
                t.part=LOT_MACHINE;
        }
    }
    int approach[capacity];
    distances(b,b.entry[0]+1,approach,Free);
    shutters(b,approach);
    // Keep the solid door and its panel. A screen changes sight only,
    // before picking an outlet hidden from the other end of the duct.
    for(int i=0;i<count;++i)if(wall(b,screens[i]))b.tiles[screens[i]].cover=LOW_COVER;
    hatches(b,approach);
    drums(b);
}
}
