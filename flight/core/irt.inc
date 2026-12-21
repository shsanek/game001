// Included by intercept.h. The ship, scanners and player use the same
// continuous coordinates. These two crews never enter the pirate job pool.
namespace irt {
constexpr int first=chart::routeLimit;
constexpr int count=chart::vessels-first;
constexpr int hull(int id){return id==first ? IRT_NEEDLE : IRT_MANTLE;}
// Immutable profiles are local to a world, hull and berth. The live mask
// owns the occupied berths, so losing a berth need never renumber a crew.
inline Word profile(Word world,int id,int seat){
    return mix(world^mix(Word(id*16+seat)));
}
inline int role(Word world,int id,int seat){
    return seat==0 ? IRT_VOICE : seat==1 ? IRT_WEAVER : seat==2 ? IRT_SENTINEL :
           profile(world,id,seat)&1 ? IRT_WEAVER : IRT_SENTINEL;
}
// Resolve name collisions before filtering dead berths, so losing a
// namesake can never rename a survivor. Two twelve-syllable tables in UI.
inline int name(Word world,int id,int seat){
    int names[6];
    for(int i=0;i<=seat;++i){
        const auto key=profile(world,id,i);
        const int base=12*((key>>8)%12);
        names[i]=base+int(key%12);
        for(int j=0;j<i;++j)if(names[i]==names[j]){
            names[i]=base+(names[i]+1)%12;
            j=-1;
        }
    }
    return names[seat];
}
inline double scan(double radius){return radius+5;}
inline int deck(const chart::Chart& map,int id){return 101+id+100*map.system;}

struct Link {
    Word visits=0,accepted=0,clearance=0,invited=0,boarding=0;
    static constexpr int words=Group::words+4;
    template<class Visit> void fields(Visit v){
        // v46 stored the caller in bit zero. Bit one records the
        // commitment to board, including the formation screen.
        Word call=invited|(boarding<<1);
        v(visits);v(accepted);v(clearance);v(call);
        invited=call&1;boarding=call>>1;
    }
    // A reply grants permanent passage past this crew. Ignoring the call
    // permits one departure, until the two craft separate. Either crew
    // can still be addressed explicitly with PURSUE.
    bool advance(Group& g,const Route& r,int id,const chart::Chart& map,Point player,
                 double radius,bool safe,bool pursuing,bool& warn,int passage=0){
        if(g.state==DISBANDED)return false;
        const bool present=radius>=0;
        const double before=distance(g.pos,player);
        const double home=distance(r.base,player);
        if(present && home<=scan(radius))g.known=1;
        if(!present || before>scan(radius)+2)clearance=0;
        const bool guard=hull(id)==IRT_MANTLE;
        // Scouts share a trusted call sign. Nursery guards still require
        // their own agreement. Hostile crews close faster after a hail,
        // never beyond sensor range and never through a prior truce.
        const bool hail=!accepted && !clearance && !safe && (guard || passage<=0);
        const bool challenge=hail && present &&
            home<=(guard ? 8.5 : 11.) && before<=(guard ? 8. : 7.);
        g.state=challenge ? HUNTING : PATROLLING;
        // A triangular circuit for the fast courier, a figure eight
        // through the nursery for its larger escort.
        const Point run[]={r.base,r.watch,r.turn,r.base,r.crossing,r.turn};
        const auto goal=challenge ? player : run[g.leg];
        const double d=distance(g.pos,goal);
        if(d>0)g.heading=toward(g.pos,goal);
        const auto terrain=chart::terrain[chart::mediumAt(g.pos.x,g.pos.z,map)];
        const double speed=challenge ? (guard ? 8.1 : 9.2)*(passage<0 ? 1.15 : 1.) : (guard ? 3.2 : 4.7);
        const double step=speed*terrain.speed/(60*(present ? pace::system : 1));
        if(d<=step){
            g.pos=goal;
            if(!challenge)g.leg=(g.leg+1)%(guard ? 6 : 3);
        }else{
            g.pos.x+=g.heading.x*step;
            g.pos.z+=g.heading.z*step;
        }
        if(!present)return false;
        const double separation=distance(g.pos,player);
        g.visible=separation<=scan(radius);
        if(g.visible && hail && !g.warned){warn=true;g.warned=1;}
        if(separation>scan(radius)+2)g.warned=0;
        return (challenge || pursuing) && separation<=contactRadius;
    }
    bool valid(const Group& g,const Route& r,int id,Word ticks,bool pending) const {
        if(g.contract!=-1 || g.leg<0 || g.leg>=(hull(id)==IRT_NEEDLE ? 3 : 6) ||
           (g.mask&~r.crew) || (g.mask!=r.crew && !visits) || visits>ticks ||
           accepted>1 || clearance>1 || boarding>1 || (boarding && (!pending || accepted)))return false;
        if(!g.mask)return g.state==DISBANDED && g.result==VICTORY && !pending &&
            !g.visible && !g.warned && !accepted && !clearance && !invited;
        return g.state>=PATROLLING && g.state<=HUNTING && g.result==ONGOING &&
            (!invited || pending) && (!(accepted || clearance) || visits) &&
            (g.state!=HUNTING || (!accepted && !clearance && g.visible)) &&
            (!pending || invited || g.state==HUNTING);
    }
};
}
