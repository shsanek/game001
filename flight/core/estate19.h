// Included inside namespace field by maps.inc. The local stream is immutable
// with respect to the campaign and action rolls, including on restore.
namespace estate19 {
constexpr int W=estateGrid.columns,H=estateGrid.rows,N=estateGrid.cells;
constexpr int cell(int x,int y){return y*W+x;}
constexpr int min(int a,int b){return a<b?a:b;}
constexpr int max(int a,int b){return a>b?a:b;}
constexpr int clamp(int x,int low,int high){return min(max(x,low),high);}
constexpr unsigned pattern(unsigned key,unsigned seed){return layout::mix(layout::mix(key+0xa31f7u)^seed);}
constexpr bool reflected(unsigned key,unsigned seed){return (pattern(key,seed)&1)!=0;}

struct Node {
    int x,y,level;
    DistrictPart floor;
    unsigned links;
    int id()const{return cell(x,y);}
};
struct Edge {int a,b,weight;};

// Rows are bands for spacing only. Each site builds a weighted graph of
// nearby centres, then a tree and extra links around its bottlenecks.
// The street bends, widths, building wings and furniture come later.
struct Plan {
    Board& b;
    battlelands::Stream s;
    bool deck,mine,wild;
    int across=0,down=0,count=0,landing=0,engine=0;
    Node nodes[20]{};
    Edge edges[48]{};
    int edgeCount=0;
    bool spine[N]{};
    int depth[N]{},queue[N]{};
    int at(int col,int row)const{return row*across+col;}
    int next(int n){return s.next(n);}
    void link(int a,int c){
        nodes[a].links|=1u<<c;
        nodes[c].links|=1u<<a;
    }
    void candidate(int a,int c,bool diagonal=false){
        const int d=b.distance(nodes[a].id(),nodes[c].id());
        const int cost=d+next(10)+(diagonal ? (deck?6:mine?-3:0) : 0);
        edges[edgeCount++]={a,c,cost};
    }
    unsigned component(int from,int skipA=-1,int skipB=-1)const{
        unsigned seen=0,todo=1u<<from;
        while(todo){
            const int a=__builtin_ctz(todo);
            seen|=1u<<a;
            unsigned links=nodes[a].links;
            if(a==skipA)links&=~(1u<<skipB);
            if(a==skipB)links&=~(1u<<skipA);
            todo=(todo|links)&~seen;
        }
        return seen;
    }
    void network(){
        across=4+next(2);
        down=3+int(next(4)<(mine?1:2));
        count=across*down;
        landing=at(0,next(down));
        const int machineColumn=1+next(across-2);
        engine=at(machineColumn,next(down));
        for(int i=0;i<count;++i){
            const int c=i%across,r=i/across;
            const int x=clamp(5+29*c/(across-1)+next(5)-2,4,W-5);
            const int y=clamp(4+20*r/(down-1)+next(5)-2,3,H-4);
            const bool inside=deck || (!mine && !wild && (i==engine || next(5)<3));
            nodes[i]={x,y,inside ? int(next(5)!=0) : next(2),inside ? LOT_HALL : LOT_COURT,0};
        }
        auto& dock=nodes[landing];
        dock.y=clamp(dock.y,5,H-6);
        dock.level=0;
        dock.floor=LOT_DOCK;
        for(int i=0;i<count;++i){
            const int c=i%across,r=i/across;
            if(c)candidate(i,i-1);
            if(r)candidate(i,i-across);
            if(c && r){
                if(next(2))candidate(i,i-across-1,true);
                else candidate(i-1,i-across,true);
            }
        }
        for(int j=1;j<edgeCount;++j){
            const Edge e=edges[j];
            int i=j;
            while(i && edges[i-1].weight>e.weight){edges[i]=edges[i-1];--i;}
            edges[i]=e;
        }
        for(int j=0;j<edgeCount;++j){
            const auto e=edges[j];
            if(!(component(e.a)&(1u<<e.b)))link(e.a,e.b);
        }
        // Reconnect each bridge across its cut. Different chords of the
        // tree enclose different wings, service courts and stretches of pit.
        for(int j=0;j<edgeCount;++j){
            const auto e=edges[j];
            if(!(nodes[e.a].links&(1u<<e.b)))continue;
            const unsigned side=component(e.a,e.a,e.b);
            if(side&(1u<<e.b))continue;
            for(int k=0;k<edgeCount;++k){
                const auto f=edges[k];
                if(k!=j && (((side>>f.a)^(side>>f.b))&1u)){link(f.a,f.b);break;}
            }
        }
        // The machinery hall also has a short maintenance bypass.
        for(int j=0;j<edgeCount;++j){
            const auto e=edges[j];
            if((deck && (e.a==engine || e.b==engine) && next(3)==0) || next(20)==0)
                link(e.a,e.b);
        }
    }

    void open(int id,DistrictPart part,int level,int zone=0){
        auto& t=b.tiles[id];
        t.cover=OPEN;
        t.part=part;
        t.zone=zone;
        t.level=level;
    }
    // Trace an arbitrary polyline with a two- or three-hex brush. Linear
    // interpolation in the staggered drawing plane can miss a hex at a
    // diagonal corner. Taking a lattice neighbour at each step avoids it.
    void stroke(int a,int c,int width,int side,DistrictPart part,int level){
        const int n=b.distance(a,c);
        const int da=b.q(c)-b.q(a),dr=b.r(c)-b.r(a);
        int p=a;
        for(int i=0;i<=n;++i){
            open(p,part,level);
            spine[p]=true;
            for(int d=0;d<6;++d){
                const int v=b.adjacent(p,d);
                if(v<0 || b.perimeter(v))continue;
                const int cross=da*(b.r(v)-b.r(p))-dr*(b.q(v)-b.q(p));
                if(width==3 || (side*cross>0 && width==2))open(v,part,level);
            }
            if(i==n)break;
            int best=1000000,dest=p;
            for(int d=0;d<6;++d){
                const int v=b.adjacent(p,d);
                if(v<0 || b.perimeter(v) || b.distance(v,c)!=n-i-1)continue;
                const int err=absInt(da*(b.r(v)-b.r(a))-dr*(b.q(v)-b.q(a)));
                if(err<best){best=err;dest=v;}
            }
            p=dest;
        }
    }
    void road(Node a,Node c){
        const bool horizontal=absInt(a.x-c.x)>=absInt(a.y-c.y);
        const int bias=s.sign();
        const int bend=bias*(2+next(3));
        const int mx=clamp((a.x+c.x)/2+(horizontal?0:bend),2,W-3);
        const int my=clamp((a.y+c.y)/2+(horizontal?bend:0),2,H-3);
        const int width=next(4)<(mine || deck?1:2) ? 3 : 2;
        const int height=mine ? min(a.level,c.level) : 0;
        const DistrictPart floor=mine && next(3)==0 ? LOT_BRIDGE : LOT_LANE;
        auto leg=[&](int from,int to){if(from!=to)stroke(from,to,width,bias,floor,height);};
        if(!mine && !wild && next(4)<(deck?3:2)){
            const int k=next(2)?1:-1;
            const int x=clamp(mx+k,2,W-3),y=clamp(my+k,2,H-3);
            const int first=horizontal?cell(x,a.y):cell(a.x,y);
            const int last=horizontal?cell(x,c.y-bias):cell(c.x-bias,y);
            leg(a.id(),first);
            leg(first,last);
            leg(last,c.id());
        } else {
            const int elbow=cell(mx,my);
            leg(a.id(),elbow);
            leg(elbow,c.id());
        }
    }
    void room(int index){
        const auto n=nodes[index];
        const bool natural=mine || wild;
        const bool main=index==engine && deck;
        const int rx=main ? 4 : 2+next(3),ry=main ? 3 : 2+next(2);
        const int u=s.sign(),v=s.sign(),shape=next(5);
        const int core=2+next(2),spur=next(6);
        const int branch=b.adjacent(b.adjacent(n.id(),spur),spur);
        for(int y=max(1,n.y-ry-1);y<=min(H-2,n.y+ry+1);++y){
            for(int x=max(1,n.x-rx-1);x<=min(W-2,n.x+rx+1);++x){
                const int id=cell(x,y),dx=u*(x-n.x),dy=v*(y-n.y);
                if(natural){
                    const int dist=b.distance(id,n.id());
                    if(dist>core && b.distance(id,branch)>2)continue;
                    if(dist==core && next(4)==0)continue;
                } else {
                    if(absInt(dx)>rx || absInt(dy)>ry)continue;
                    // Cut away a corner or a courtyard, or stagger two
                    // attached workshops on either side of the centre.
                    if(!main && absInt(dx)+absInt(dy)>1){
                        if(shape==0 && dx>0 && dy>=0)continue;
                        if(shape==1 && dy>0 && absInt(dx)<=rx-2)continue;
                        if(shape==2 && (dx>0 ? dy==ry : dy==-ry))continue;
                        if(shape==3 && (dx+dy>rx || dy-dx>ry))continue;
                        if(shape==4 && absInt(dx)==rx && absInt(dy)==ry)continue;
                    }
                }
                open(id,n.floor,n.level,index+1);
            }
        }
    }
    void docks(bool mirror){
        const auto start=nodes[landing];
        // Non-mirrored ranks occupy [y-3,y+2]. Pin the spare ring too so
        // even a full front rank leaves a free neighbour for each reserve.
        const int y=start.y+(mirror?-1:0);
        constexpr int shift[]={0,-1,1,-2,2,-3};
        for(int i=0;i<crew;++i){
            const int row=y+shift[i/2]*(mirror?-1:1);
            b.entry[i]=cell(start.x-i%2,row);
        }
        for(int i=-4;i<=3;++i)for(int j=-2;j<=1;++j){
            open(cell(start.x+j,start.y+i),LOT_DOCK,0,landing+1);
        }
        // A breakwater or transfer station separates the two ways out
        // of the delivery bay. Reserve space to pass on both sides.
        const int split=next(3)-2;
        for(int i=-3;i<=2;++i)
            for(int j=2;j<=3;++j)open(cell(start.x+j,start.y+i),LOT_LANE,0);
        for(int i=0;i<2;++i)
            block(cell(start.x+2,start.y+split+i),mine || wild ? LOT_ROCK : deck ? LOT_MACHINE : LOT_CRATE);
        for(int i=-1;i<=1;++i)for(int j=0;j<start.x;++j)
            open(cell(j,start.y+i),LOT_DOCK,0,landing+1);
        const auto east=nodes[at(across-1,next(down))];
        for(int i=0;i<2;++i)for(int j=east.x;j<W;++j){
            open(cell(j,east.y+i),LOT_LANE,0);
            spine[cell(j,east.y+i)]=true;
        }
        const int north=next(across-1)+1;
        const bool top=next(2);
        const auto out=nodes[at(north,top?0:down-1)];
        for(int i=out.y;i>=0 && i<H;i+=top?-1:1)
            for(int j=0;j<2;++j){
                open(cell(out.x+j,i),LOT_LANE,0);
                spine[cell(out.x+j,i)]=true;
            }
    }
    // A flood through the actual walkable hexes, with all reserved
    // occupants in place. The same distances bound the first encounter.
    bool flood(){
        int head=0,tail=0,free=0;
        for(int id=0;id<N;++id){
            depth[id]=-1;
            free+=b.vacant(id);
        }
        const int source=b.entry[0]+1;
        if(!b.vacant(source))return false;
        depth[source]=0;
        queue[tail++]=source;
        while(head<tail){
            const int p=queue[head++];
            for(int d=0;d<6;++d){
                const int q=b.adjacent(p,d);
                if(!b.vacant(q) || depth[q]>=0 || !b.inContact(p,q))continue;
                depth[q]=depth[p]+1;
                queue[tail++]=q;
            }
        }
        return free==tail;
    }
    int degree(int id)const{
        int result=0;
        for(int d=0;d<6;++d)result+=b.vacant(b.adjacent(id,d));
        return result;
    }
    // Keep distinct suites even where two wings touch. Close a shared
    // face exactly once. Actual crossings of the street's centre line
    // become doors, with one extra leaf at a broad freight entrance.
    void partitions(){
        if(mine || wild)return;
        unsigned char seam[N]{},door[N]{};
        for(int i=W;i<N-W;++i){
            const auto& t=b.tiles[i];
            if(t.cover!=OPEN || t.part==LOT_DOCK || b.perimeter(i))continue;
            for(int d=0;d<6;++d){
                const int v=b.adjacent(i,d);
                const auto& other=b.tiles[v];
                if(other.part!=LOT_HALL || (t.part==LOT_HALL && other.zone<=t.zone))continue;
                seam[i]=other.zone;
                if(spine[i] && spine[v])door[i]=1;
            }
        }
        for(int i=0;i<N;++i)if(door[i]==1){
            for(int d=0;d<6;++d){
                const int v=b.adjacent(i,d);
                if(v>=0 && seam[v]==seam[i] && !door[v]){
                    if(degree(v)>=4)door[v]=2;
                    break;
                }
            }
        }
        for(int i=0;i<N;++i)if(seam[i]){
            if(door[i]){
                b.tiles[i].part=LOT_GATE;
                b.tiles[i].zone=seam[i];
            } else if(!spine[i]){
                block(i,LOT_WALL);
                b.tiles[i].zone=seam[i];
            }
        }
        // Reopen a doorway if a partition cut off a street or a room.
        // Short recesses too small to serve as a room become solid piers.
        while(!flood()){
            int cut=-1;
            for(int i=0;i<N;++i)if(seam[i] && b.tiles[i].part==LOT_WALL){
                int outside=0,inside=0;
                for(int d=0;d<6;++d){
                    const int v=b.adjacent(i,d);
                    if(!b.vacant(v))continue;
                    if(depth[v]>=0)++outside;else ++inside;
                }
                if(outside && inside && (inside>=2 || outside>=2)){cut=i;break;}
            }
            if(cut<0){
                for(int i=0;i<N;++i)if(b.vacant(i) && depth[i]<0)block(i,LOT_WALL);
                break;
            }
            open(cut,LOT_GATE,0,seam[cut]);
        }
    }
    void block(int id,DistrictPart part){
        auto& t=b.tiles[id];
        t.part=part;
        t.cover=part==LOT_BENCH ? LOW_COVER : HIGH_COVER;
        t.terrain=PLAIN;
    }
    void fit(int anchor,int dir,int len,DistrictPart part,bool central=false){
        Tile before[5];
        int ids[5],n=0;
        for(int v=anchor;n<len && b.vacant(v);v=b.adjacent(v,dir)){
            const auto& t=b.tiles[v];
            if(t.part==LOT_DOCK || t.part==LOT_GATE || b.perimeter(v) || (!central && (spine[v] || degree(v)<3)))break;
            before[n]=t;
            ids[n++]=v;
            block(v,part);
        }
        if(n && !flood())for(int i=0;i<n;++i)b.tiles[ids[i]]=before[i];
    }
    void furnish(){
        if(deck){
            const auto hall=nodes[engine];
            for(int dy=-1;dy<=0;++dy)fit(hall.id()-2+dy*W,0,5,LOT_MACHINE,true);
        }
        for(int i=0;i<count;++i)if(i!=landing){
            const int c=nodes[i].id();
            const int groups=2+next(3);
            for(int g=0;g<groups;++g){
                const int a=next(6);
                const int id=b.adjacent(b.adjacent(c,a),next(6));
                const int dir=deck || (!wild && !mine) ? 3*next(2) : next(6);
                const int len=1+next(3);
                const DistrictPart kind=next(3)==0 ? LOT_BENCH :
                    mine || wild ? LOT_ROCK : deck && next(2) ? LOT_MACHINE : LOT_CRATE;
                fit(id,dir,len,kind);
            }
        }
        // Break up long straight vistas where two neighbouring rooms
        // opened onto the same line. A blocked service lane is reverted.
        for(int y=1;y<H-1;++y){
            int run=0;
            for(int x=0;x<W;++x){
                const int id=cell(x,y);
                run=b.vacant(id) ? run+1 : 0;
                if(run<14)continue;
                const int anchor=id-5-next(3);
                const int dir=next(2)?1:5;
                fit(anchor,dir,2,mine || wild ? LOT_ROCK : deck ? LOT_MACHINE : LOT_CRATE,true);
                if(!b.vacant(anchor))run=id-anchor;
            }
        }
        for(int i=0;i<N;++i){
            auto& t=b.tiles[i];
            bool hall=false,street=false;
            int zone=0;
            for(int d=0;d<6;++d){
                const int v=b.adjacent(i,d);
                if(v<0)continue;
                const auto& other=b.tiles[v];
                if(other.part==LOT_HALL){hall=true;zone=other.zone;}
                if(other.cover==OPEN)street=true;
            }
            if(t.part==LOT_VOID){
                if(!street)continue;
                if(mine && !next(3))continue;
                block(i,(mine || wild || (!deck && !hall && next(3)==0)) ? LOT_ROCK : LOT_WALL);
                t.zone=zone;
            } else if(t.part==LOT_COURT || t.part==LOT_LANE){
                if(next(mine || wild ? 8 : 17)==0)t.terrain=next(5) ? ROUGH : DIFFICULT;
            }
        }
        // After adjoining a yard or another wing, a broad opening may
        // have lost both jambs. Reserve threshold markings for real doors.
        for(int i=0;i<N;++i)if(b.tiles[i].part==LOT_GATE){
            bool wall=false,hall=false;
            for(int d=0;d<6;++d){
                const int v=b.adjacent(i,d);
                if(v<0)continue;
                wall|=b.tiles[v].part==LOT_WALL;
                hall|=b.tiles[v].part==LOT_HALL;
            }
            if(!wall || !hall)open(i,LOT_LANE,b.tiles[i].level);
        }
    }
    int rangeFromParty(int id)const{
        int range=N;
        for(int i=0;i<crew;++i)range=min(range,b.distance(id,b.entry[i]));
        return range;
    }
    bool reserved(int id,int circuits)const{
        for(int i=0;i<circuits;++i)
            for(int j=0;j<4;++j)if(b.patrol[i][j]==id)return true;
        return false;
    }
    // Measure the actual approach after furnishings have displaced the
    // centre lines. Prefer a watch position that can still be reached
    // around a five-hex blockage halfway down the shortest approach.
    bool bypass(int goal){
        const auto search=[&](int avoid){
            int head=0,tail=0;
            for(int& v:depth)v=-1;
            for(int i=0;i<crew;++i){
                depth[b.entry[i]]=0;
                queue[tail++]=b.entry[i];
            }
            while(head<tail){
                const int p=queue[head++];
                if(p==goal)return depth[p];
                for(int d=0;d<6;++d){
                    const int v=b.adjacent(p,d);
                    if(!b.vacant(v) || depth[v]>=0 || (avoid>=0 && b.distance(v,avoid)<=2))continue;
                    depth[v]=depth[p]+1;
                    queue[tail++]=v;
                }
            }
            return N;
        };
        const int length=search(-1);
        if(length==N)return false;
        int mid=goal;
        while(depth[mid]>length/2){
            for(int d=0;d<6;++d){
                const int v=b.adjacent(mid,d);
                if(v>=0 && depth[v]==depth[mid]-1){mid=v;break;}
            }
        }
        return search(mid)<=length+20;
    }
    void circuit(int slot,int start){
        // Draw successive legs from the reachable neighbourhood of the
        // post. The first watch comes down to the edge of crew sight, then
        // crosses the lane and returns. Other patrols cover further wings.
        int distance[N];
        for(auto& d:distance)d=-1;
        int head=0,tail=1;
        queue[0]=start;
        distance[start]=0;
        while(head<tail){
            const int a=queue[head++];
            if(distance[a]==5)continue;
            for(int d=0;d<6;++d){
                const int v=b.adjacent(a,d);
                if(!b.vacant(v) || distance[v]!=-1 || b.perimeter(v) || rangeFromParty(v)<5)continue;
                distance[v]=distance[a]+1;
                queue[tail++]=v;
            }
        }
        const int axis=next(6);
        for(int j=0;j<3;++j){
            int best=start,score=-100000;
            const int heading=(axis+2*j)%6;
            const int ahead=b.adjacent(start,heading);
            for(int k=1;k<tail;++k){
                const int p=queue[k];
                if(reserved(p,slot))continue;
                int value=next(10)+5*(b.distance(start,p)-b.distance(ahead,p))-3*absInt(distance[p]-3);
                if(!j)value-=5*absInt(rangeFromParty(p)-(slot?9:6));
                for(int h=0;h<j;++h)value+=4*min(3,b.distance(b.patrol[slot][h],p));
                if(value>score){score=value;best=p;}
            }
            b.patrol[slot][j]=best;
        }
        b.patrol[slot][3]=start;
    }
    bool sentries(unsigned mask){
        // Place the present lookouts first, even on a second meeting
        // with a fleet whose lower-numbered members have already fallen.
        int order[crew],n=0;
        for(int present=1;present>=0;--present)
            for(int i=0;i<crew;++i)if(int((mask>>i)&1u)==present)order[n++]=i+crew;
        const int startDepth=b.infiltration ? 8+next(3) : 5+next(3);
        int dist[N];
        for(int i=0;i<N;++i)dist[i]=depth[i];
        for(int j=0;j<crew;++j){
            const int actor=order[j];
            const int goal=startDepth+(b.infiltration ? (j<3?j*4:8+next(12)) : (j<3?j:2+next(7)));
            bool banned[N]{};
            for(int retry=0;;++retry){
                int best=-1,score=-100000;
                for(int p=0;p<N;++p){
                    if(banned[p] || !b.vacant(p) || b.perimeter(p) || b.tiles[p].part==LOT_DOCK ||
                       reserved(p,b.infiltration ? min(j,3) : 0))continue;
                    const int freedom=degree(p);
                    if(freedom<2 || rangeFromParty(p)<(b.infiltration ? 8:5))continue;
                    int value=-11*absInt(dist[p]-goal)+next(16)+freedom*2;
                    for(int i=0;i<j;++i){
                        const int d=b.distance(b.entry[order[i]],p);
                        value-=max(0,(b.infiltration && j<3 ? 8:3)-d)*6;
                    }
                    if(value>score){best=p;score=value;}
                }
                if(best<0)return false;
                if(b.infiltration && !j && retry<10 && !bypass(best)){
                    banned[best]=true;
                    continue;
                }
                b.entry[actor]=best;
                b.tiles[best].occupant=actor;
                bool free=true;
                for(int i=0;i<=j;++i)if(!degree(b.entry[order[i]]))free=false;
                if(free && flood()){
                    if(j<3 && b.infiltration)circuit(j,best);
                    if(!j)b.patrol[0][3]=best;
                    break;
                }
                b.tiles[best].occupant=-1;
                banned[best]=true;
            }
        }
        return true;
    }
    bool build(bool mirror,unsigned mask){
        network();
        for(auto& t:b.tiles){t.cover=HIGH_COVER;t.occupant=-1;}
        for(int i=0;i<count;++i)
            for(int j=0;j<i;++j)if(nodes[i].links&(1u<<j))road(nodes[i],nodes[j]);
        for(int i=0;i<count;++i)if(i!=landing)room(i);
        docks(mirror);
        for(int i=0;i<crew;++i)b.tiles[b.entry[i]].occupant=i;
        partitions();
        // Eroded corners of an organic chamber may form an isolated
        // pocket. Never advertise such a sliver as playable ground.
        if(!flood())for(int p=0;p<N;++p)if(b.vacant(p) && depth[p]<0)block(p,LOT_VOID);
        furnish();
        if(!flood() || !sentries(mask))return false;
        for(int i=0;i<slots;++i)b.positions[i]=i<b.extent ? b.entry[i] : -1;
        return b.rebuild();
    }
};

inline bool generate(Board& b,unsigned key,unsigned seed,int extent,bool quiet,bool wild,unsigned mask){
    b={};
    static_cast<Grid&>(b)=estateGrid;
    b.extent=extent;
    b.map=key;
    b.infiltration=quiet;
    b.wild=wild;
    Plan p{b,{pattern(key,seed)},b.site()==DECK,b.site()==ASTEROID,wild};
    return p.build(reflected(key,seed),mask);
}
} // namespace estate19
