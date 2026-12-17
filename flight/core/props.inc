// Included inside namespace field. Fit objects into existing solid hexes,
// after generation and pipe reservations. No new obstruction on a route.
namespace props {
// Walk far enough around a partition to distinguish a useful shortcut
// from a door with an identical two-step path right beside it.
inline int detour(const Board& b,int from,int to){
    int depth[capacity]{},queue[capacity],head=0,tail=0;
    queue[tail++]=from;
    depth[from]=1;
    while(head<tail){
        const int p=queue[head++];
        if(depth[p]>=12)break;
        for(int d=0;d<6;++d){
            const int v=b.adjacent(p,d);
            if(v<0 || depth[v] || b.tiles[v].cover!=OPEN || !b.inContact(p,v))continue;
            if(v==to)return depth[p];
            depth[v]=depth[p]+1;
            queue[tail++]=v;
        }
    }
    return 12;
}
inline void fit(Board& b){
    if(b.wild || (b.site()!=DECK && b.site()!=SURFACE))return;
    const auto solid=[&](int p){
        return p>=0 && !b.perimeter(p) && b.tiles[p].cover==HIGH_COVER &&
            b.pipeEnd(p)<0 && b.tiles[p].part!=LOT_VOID && b.tiles[p].occupant<0;
    };
    const auto floor=[&](int p,int v){
        return b.inContact(p,v) && b.tiles[v].cover==OPEN;
    };
    for(int i=0;i<Board::props;++i){
        int best=-100000;
        for(int p=0;p<b.cells;++p){
            if(!solid(p))continue;
            bool spaced=true;
            for(int j=0;j<i;++j){
                if(b.fixtureCell[j]>=0 && b.distance(p,b.fixtureCell[j])<(j<Board::doors ? 3 : 5))spaced=false;
            }
            if(!spaced)continue;
            const int near=b.distance(p,b.entry[0]);
            const auto part=b.tiles[p].part;
            if(i<Board::doors){
                if(part!=LOT_WALL && part!=LOT_MACHINE && part!=LOT_CRATE)continue;
                // The two flanks of a solid jamb must each have a walkable
                // hex in contact with both the panel and the threshold.
                for(int d=0;d<6;++d){
                    const int panel=b.adjacent(p,d);
                    if(!solid(panel))continue;
                    const int a=b.adjacent(p,(d+5)%6),c=b.adjacent(p,(d+1)%6);
                    if(!floor(p,a) || !floor(p,c) || !floor(panel,a) || !floor(panel,c))continue;
                    const int walk=detour(b,a,c);
                    if(walk<=2)continue;
                    const bool known=b.tiles[p].visible && b.tiles[panel].visible;
                    const int score=(part==LOT_WALL ? 7 : 0)+walk*3+
                        (!i ? (known?50:0)-near*6-b.distance(b.entry[0],panel)*3 :
                              -2*b.distance(p,b.entry[crew]));
                    if(score<=best)continue;
                    best=score;
                    b.fixtureCell[i]=p;
                    b.axis[i]=d;
                    b.panel[i]=panel;
                }
            }else{
                if(part!=LOT_CRATE && part!=LOT_MACHINE)continue;
                // The blast can roughen a whole ring. Keep both hatches
                // clear even when the outlet is still beyond the survey.
                if(b.distance(p,b.pipe[0])==1 || b.distance(p,b.pipe[1])==1)continue;
                int open=0,enemies=0;
                for(int d=0;d<6;++d){
                    const int v=b.adjacent(p,d);
                    if(!floor(p,v))continue;
                    ++open;
                    if(b.tiles[v].occupant>=crew)++enemies;
                }
                if(open<2)continue;
                int score=open*3;
                if(i==Board::doors)score+=(b.tiles[p].visible?40:0)-absInt(near-4)*5;
                else if(i==Board::doors+1)score+=20*enemies-3*b.distance(p,b.entry[crew]);
                else score-=b.distance(p,b.base()/2);
                if(score>best){best=score;b.fixtureCell[i]=p;}
            }
        }
    }
}
inline void change(Board& b,int index){
    const int p=b.fixtureCell[index];
    b.changedProps^=1u<<index;
    b.tiles[p].cover=(b.changedProps&(1u<<index)) ? OPEN : HIGH_COVER;
    if(index>=Board::doors){
        b.tiles[p].terrain=DIFFICULT;
        for(int d=0;d<6;++d){
            const int v=b.adjacent(p,d);
            if(b.inContact(p,v) && b.tiles[v].cover==OPEN)b.tiles[v].terrain=DIFFICULT;
        }
    }
}
inline bool restore(Board& b,unsigned changes){
    if(changes>>Board::props)return false;
    for(int i=0;i<Board::props;++i)if(changes&(1u<<i)){
        if(b.fixtureCell[i]<0)return false;
        change(b,i);
    }
    return true;
}
} // namespace props
