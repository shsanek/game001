// Presentation of one committed command. All times, waypoints, arm
// positions and damage counters are reconstructed for this frame alone.
namespace motion {
using namespace suits;
using sites::ramp;
using sites::min2;
using sites::max2;
static V at(int cell){return {coord(cell,X),coord(cell,Z),coord(cell,Y)};}
static V direction(V a,V b){return unitV({b.x-a.x,b.y-a.y,0},1);}
static V turn(V a,V b,float u){
    // Split wide turns around their bisector. A straight about-face
    // has no bisector, so pick the same shoulder throughout that turn.
    float alignment=dot(a,b);
    if(alignment<0){
        V mid=alignment<-.998f?V{-a.y,a.x,0}:unitV(sumV(a,b),1);
        return unitV(u<.5f?blend(a,mid,2*u):blend(mid,b,2*u-1),1);
    }
    return unitV(blend(a,b,u),1);
}
struct Beat {
    int actor,victim,cell,type,hp,armor,remaining,kind,wear,charge,species,prey;
    bool seen,hit,critical,out,scatter,continued,stance,stunned;
    bool drum=false,secondary=false,screened=false;
    int pushed=-1,stagger=0;
    V source,target,axis,side,hand;
    float t,launch,arrival;
    float since()const{return t-arrival;}
    bool miss()const{return victim>=0&&!hit&&!screened;}
    bool near()const{return !itemskills::ranged(type);}
    bool focus()const{return itemskills::mastery(type)==PERK_PRISM;}
    Color color()const{
        if(type==IRT_CHORD)return 0xda87ff;
        if(type==IRT_SNARE)return 0xffc054;
        if(type==IRT_BASH)return 0x53ffdf;
        if(type==PORT_HAUL)return locals::dock;
        if(type==MINE_CHIP)return locals::mine;
        if(type==DECK_TRIP)return locals::deck;
        return species==SUNCROWN?0xffcf53:species==SPARKPAW?0xff8a28:species==SHELLBACK?0x52ffcf:species==NEEDLEBLOOM?0xf586ff:energy(kind);}
    V end()const{
        V point=target;
        point.z+=victim<0?.46f:critical?1.32f:.95f;
        if(prey==SPARKPAW)point.z=target.z+(critical?.847f:.561f);
        if(prey==SHELLBACK)point.z=target.z+(critical?1.15f:.797f);
        if(prey==NEEDLEBLOOM||prey==SUNCROWN)point.z=target.z+(critical?1.13f:.644f);
        if(prey){
            const int form=int(readGame(UNIT,victim,WILD_FORM));
            point.z=target.z+(point.z-target.z)*(form==WILD_YOUNG?.725f:form==WILD_ELDER?1.16f:1);
        }
        if(miss())point=offset(point,side,.51f);
        return point;
    }
};
struct Play {
    // At most six neighbouring reactions per departure and four steps.
    Beat beats[24]{};
    int count=0,mover=-1,partner=-1,steps=0;
    int door=-1;
    bool opening=false;
    int *cells=nullptr;
    const int *positions=nullptr;
    int cell(int actor)const{
        return positions?positions[actor]:int(readGame(UNIT,actor,CELL));
    }
    // Seconds on the presentation clock, independent of AP and frame rate.
    static constexpr float step=.68f,plant=.14f;
    float age=-1,depart[4]{},length=0;
    bool rest[5]{},leaving=false,pipe=false;
    struct Run {
        V p{},heading{};
        float aim=0,walk=0,stride=0,progress=0;
    } runner;

    // Give each crossing a pair of shoulder lanes. On bends the
    // walker cuts inside the corner. Use the queued frame's occupants
    // so a later order cannot move someone out of an earlier crossing.
    int yielding[5]{-1,-1,-1,-1,-1};
    V lane[5]{};
    void passages(){
        const int n=int(readGame(GAME,0,UNITS));
        for(int i=1;i<steps;i++){
            for(int id=0;id<n;id++){
                if(id==mover || cell(id)!=cells[i])continue;
                yielding[i]=id;
                const V a=at(cells[i-1]),b=at(cells[i]),c=at(cells[i+1]);
                const V axis=direction(a,cells[i-1]==cells[i+1]?b:c);
                V side={-axis.y,axis.x,0};
                lane[i]=dot(side,sub(a,b))<-.01f?mul(side,-1):side;
                break;
            }
        }
    }
    V waypoint(int i)const{return offset(at(cells[i]),lane[i],.57f);}
    float aside(int i)const{return ramp(.95f,.16f,fabsf(runner.progress-i));}
    V position(int actor,int id)const{
        if(actor==mover)return runner.p;
        if(actor==partner)return sub(sumV(at(cells[0]),at(cells[1])),runner.p);
        for(int i=1;i<steps;i++)if(actor==yielding[i])
            return offset(at(id),lane[i],-.41f*aside(i));
        for(int i=0;i<count;i++){
            const Beat &b=beats[i];
            if(b.victim==actor&&b.pushed==id)return blend(b.target,at(id),ramp(.01f,.36f,b.since()));
        }
        return at(id);
    }

    void sample(){
        if(pipe){
            // Descend and climb at the collars. Never walk across a wall
            // or draw a figure in the unobserved ground between the ends.
            const float phase=age/length;
            const bool exit=phase>.5f;
            const float descent=ramp(.02f,.37f,exit?1-phase:phase);
            runner.p=at(cells[exit?1:0]);
            runner.p.z-=2.55f*descent;
            runner.progress=phase;
            runner.heading={0,1,0};
            runner.walk=runner.aim=ramp(0,.20f,descent);
            runner.stride=descent*3*PI;
            return;
        }
        // Arrive exactly at every cell. Across an uninterrupted bend the
        // incoming and outgoing cubics share the same tangent and speed.
        // Stop, set both feet and look up before a reaction or the finish.
        runner.p=at(cells[steps]);
        runner.progress=float(steps);
        for(int i=0;i<steps;i++){
            float t=age-depart[i];
            bool start=rest[i],end=rest[i+1];
            if(t>=step+(end?plant:0))continue;
            V a=waypoint(i),b=waypoint(i+1);
            if(t<=-plant){runner.p=a;runner.progress=float(i);return;}
            V dir=direction(a,b);
            float u=max2(0,min2(1,t/step)),v=1-u;
            float f=u+(end?v*u*u*u*u*u:0)-(start?u*v*v*v*v*v:0);
            runner.p=blend(a,b,f);
            // A flight climbs from the lower landing to the edge of
            // the raised deck, then continues on level grating.
            const bool stairs=fabsf(a.z-b.z)>1.85f;
            if(stairs){
                const float along=b.z>a.z?f:1-f;
                runner.p.z=min2(a.z,b.z)+fabsf(b.z-a.z)*ramp(.045f,.56f,along);
            }
            runner.progress=i+f;
            runner.heading=dir;
            if(partner>=0){
                // Exchange places on opposite sides of the common edge.
                // The lateral curve and its derivative vanish at both ends.
                V left={-dir.y,dir.x,0};
                float bend=f*(1-f);
                runner.p=offset(runner.p,left,8.f*bend*bend);
                runner.heading=unitV(offset(dir,left,9.2376f*bend*(1-2*f)),1);
            }
            runner.aim=1;
            runner.walk=1;
            runner.stride=2*PI*f;
            if(start){
                runner.aim=ramp(-plant,.19f,t);
                runner.walk=ramp(-.025f,.17f,t);
            }else{
                V prev=waypoint(i-1);
                V bend=sub(sub(a,prev),sub(b,a));
                if(!stairs&&fabsf(prev.z-a.z)<1.85f)runner.p=offset(runner.p,bend,.5f*f*(1-f)*(1-f));
                runner.heading=turn(direction(prev,a),dir,ramp(-.23f,.23f,t));
            }
            if(end){
                runner.aim*=ramp(-plant,.19f,step-t);
                runner.walk*=ramp(-.025f,.17f,step-t);
            }else{
                V next=waypoint(i+2);
                V bend=sub(sub(b,a),sub(next,b));
                if(!stairs&&fabsf(next.z-b.z)<1.85f)runner.p=offset(runner.p,bend,.5f*f*f*(1-f));
                runner.heading=turn(runner.heading,direction(b,next),ramp(step-.23f,step+.23f,t));
            }
            return;
        }
    }
    void read(float seconds,int hops,int *path,int record=0,const int *snapshot=nullptr){
        if(!(seconds>=0)||record<0||record>=readGame(GAME,0,RECORDS))return;
        age=seconds;
        positions=snapshot;
        int event=int(readGame(LOG,record,EVENT));
        if(event==DOOR_OPENED||event==DOOR_CLOSED){
            length=.81f;
            opening=event==DOOR_OPENED;
            if(age<length)door=int(readGame(LOG,record,TARGET));
        }
        // A later click can select a target without truncating this shot.
        const double revision=readGame(LOG,record,SEQUENCE);
        const int rows=int(readGame(GAME,0,ATTEMPTS));
        int first=0;
        while(first<rows&&readGame(ACTION,first,SEQUENCE)>revision)first++;
        int n=first;
        while(n<first+24&&n<rows&&readGame(ACTION,n,SEQUENCE)==revision)n++;
        // On an intercepted pass the journal locates the blow beside
        // the ally. The move ends back on the last free hex. Show the
        // approach and recoil even when no ground was gained.
        if(event==INTERRUPTED && first<n && hops>=0 && hops<=2){
            const int via=int(readGame(ACTION,first,TARGET)),stop=int(readGame(LOG,record,TARGET));
            bool known=false;
            for(int i=0;i<hops;i++)if(path[i]==via)known=true;
            if(!known && readGame(ACTION,first,EVENT)==REACTED && hexDistance(stop,via)==1 &&
               coord(via,VISIBLE)==1 && coord(via,OCCUPANT)>=0){
                path[hops++]=stop;
                path[hops++]=via;
            }
        }
        int perk=event==ACTIVATED_PERK?int(readGame(LOG,record,ITEM_SLOT)):-1;
        bool crossing=hops==1&&(perk==PERK_PASSAGE||perk==PERK_EXCHANGE);
        pipe=event==USED_PIPE && hops==1 && coord(path[0],PIPE_END)>=0;
        if((event==MOVED||event==INTERRUPTED||event==EVACUATION||crossing||pipe)&&hops>0&&hops<=4){
            path[hops]=int(readGame(LOG,record,TARGET));
            const int actor=int(readGame(LOG,record,ACTOR));
            const bool friendly=readGame(UNIT,actor,SIDE)==CREW;
            // After a bend, cover can hide a crew member's own departure
            // tile. A pirate's route must be visible in its entirety.
            bool known=true;
            for(int i=0;i<=hops;i++)
                if(path[i]<0||(!friendly&&coord(path[i],VISIBLE)!=1)||(i&&!pipe&&hexDistance(path[i-1],path[i])!=1))known=false;
            if(known){
                mover=actor;
                if(perk==PERK_EXCHANGE){
                    for(int j=0;j<readGame(GAME,0,CREW_COUNT);j++)
                        if(j!=actor&&cell(j)==path[0])partner=j;
                }
                leaving=event==EVACUATION;
                steps=hops;cells=path;
                passages();
                rest[0]=rest[steps]=true;
                for(int i=0;i<steps;i++)depart[i]=plant+i*step;
            }
        }
        float delay=0;
        for(int i=n-1;i>=first;i--){
            auto a=[&](int k){return int(readGame(ACTION,i,k));};
            auto d=[&](int k){return int(readGame(DAMAGE,i,k));};
            const int from=a(FROM_CELL),to=a(TARGET);
            if(coord(to,VISIBLE)!=1)continue;
            Beat &b=beats[count++];
            b.actor=a(ACTOR);b.victim=a(VICTIM);b.cell=to;b.type=a(ACTION_TYPE);
            b.species=int(readGame(UNIT,b.actor,SPECIES));
            b.prey=b.victim>=0?int(readGame(UNIT,b.victim,SPECIES)):0;
            b.kind=b.species?EMPTY_GEAR:itemInfo(b.actor,MODULE,KIND);
            b.wear=a(WEAR_COST);b.charge=a(CHARGE_COST);
            b.seen=coord(from,VISIBLE)==1&&cell(b.actor)>=0;
            b.drum=a(DRUM_HIT)==1;
            b.stagger=a(DRUM_STUNNED);
            b.hit=!b.drum&&a(HIT)==1;
            b.stance=itemskills::self(b.type)&&a(EVENT)==ATTACKED;
            b.pushed=a(PUSH_CELL);
            b.stunned=a(STUN_APPLIED)==1;
            if(b.hit&&b.pushed<0){
                b.critical=d(CRITICAL)>0;b.out=d(HP_AFTER)==0;
                b.hp=d(HP_LOST);b.armor=d(ARMOR_LOST);b.remaining=d(ARMOR_AFTER);
            }
            b.source=at(from);b.target=at(to);
            if(b.victim==mover)for(int j=1;j<steps;j++)if(cells[j]==to)b.target=waypoint(j);
            b.scatter=a(EVENT)==SCATTERED;
            b.secondary=a(EVENT)==SECTOR_IMPACT;
            b.screened=itemskills::spread(b.type)&&a(COVER_ROLL)>a(PASS_CHANCE);
            if(b.scatter){
                // A dispersed pulse continues from the primary miss, never
                // a second discharge. A concealed leg stays concealed.
                b.seen=count>1&&beats[count-2].seen;
                if(b.seen){
                    b.source=beats[count-2].end();
                    beats[count-2].continued=true;
                }
            }
            b.axis=b.stance?V{1,0,0}:direction(b.source,b.target);
            b.side={-b.axis.y,b.axis.x,0};
            b.hand=offset(b.source,b.axis,.57f);b.hand.z+=1.07f;
            b.launch=b.near()?.24f:b.focus()?.41f:.256f;
            b.arrival=b.launch+(b.near()?.105f:b.focus()?.166f:.132f+min2(.21f,.028f*a(DISTANCE)));
            float start=0;
            if(b.scatter){
                start=b.seen?beats[count-2].arrival:.52f;
                b.launch=0;b.arrival=.11f;
            }else if(b.type==WHIP_RETURN&&a(EVENT)==REACTED){
                // A response starts after the neighbouring swing has missed.
                start=count>1?beats[count-2].arrival+.19f:0;
            }else if(a(EVENT)==REACTED){
                int j=0;
                while(j<steps&&cells[j]!=to)j++;
                // Hold the runner at the departure hex, then continue only
                // through steps the simulation actually completed.
                rest[j]=true;
                start=j*step+(j?2*plant:0)+delay;
                const bool more=i>first&&readGame(ACTION,i-1,TARGET)==to;
                float pause=more?.61f:.74f+(j?2*plant:0);
                delay+=pause;
                for(int k=j;k<steps;k++)depart[k]+=pause;
            }
            b.t=age-start;
            length=max2(length,start+b.arrival+.79f);
        }
        if(steps){
            length=pipe?1.54f:max2(length,depart[steps-1]+step+plant);
            sample();
        }
        // Avoid holding an extra frame at a millisecond boundary after
        // adding multiple float intervals (e.g. exactly four hexes).
        length=float(int(length*1000.f+.5f))/1000.f;
        if(age>=length){count=0;mover=partner=-1;positions=nullptr;}
    }
    int fallen(int actor)const{
        if(leaving&&actor==mover)return cells[steps];
        for(int i=0;i<count;i++){
            const Beat &b=beats[i];
            if(b.victim==actor&&b.out&&b.since()<.39f)return b.cell;
        }
        return -1;
    }
    float pending(int actor,int key)const{
        float n=0;
        for(int i=0;i<count;i++){
            const Beat &b=beats[i];
            if(b.victim!=actor||!b.hit)continue;
            int loss=key==HP?b.hp:key==(b.critical?HEAD_ARMOR:BODY_ARMOR)?b.armor:0;
            n+=loss*ramp(.19f,0,b.since());
        }
        return n;
    }
    Outfit equipment(int actor)const{
        auto kit=Outfit::read(actor,true);
        kit.helmet.amount+=int(pending(actor,HEAD_ARMOR)+.5f);
        kit.suit.amount+=int(pending(actor,BODY_ARMOR)+.5f);
        for(int i=0;i<count;i++){
            const Beat &b=beats[i];
            if(b.actor!=actor||b.scatter)continue;
            if(b.since()<0)kit.module.amount+=b.wear;
            if(b.charge>0&&b.t<b.launch)kit.charged=true;
        }
        return kit;
    }
    void pose(int actor,V &p,V &look,float &walk,float &stride,Gesture &g)const{
        for(int i=1;i<steps;i++)if(actor==yielding[i]){
            const float yield=aside(i);
            g.brace=.54f*yield;
            look=turn(look,lane[i],.22f*yield);
            walk=.4f*yield;
            stride=PI*yield;
        }
        if(actor==mover||actor==partner){
            V heading=actor==mover?runner.heading:mul(runner.heading,-1);
            if(runner.aim>0)look=turn(look,heading,runner.aim);
            walk=runner.walk;
            stride=runner.stride;
            g.travelling=true;
            if(pipe)g.brace=runner.aim;
        }
        for(int i=0;i<count;i++){
            const Beat &b=beats[i];
            if(b.t<0||b.since()>.52f)continue;
            float hit=b.since();
            if(b.stance){
                if(actor==b.actor)g.brace=ramp(0,.29f,b.t)*ramp(.5f,.03f,hit);
                continue;
            }
            if(actor==b.actor&&b.seen&&!b.scatter&&!b.secondary){
                float turnIn=ramp(0,.132f,b.t)*ramp(.44f,.13f,hit);
                look=turn(look,b.axis,turnIn);
                float send=ramp(b.launch-.08f,b.launch+(b.near()?.093f:0),b.t);
                float recover=ramp(.43f,.045f,hit);
                g.wind=ramp(.024f,b.launch-.054f,b.t)*(1-send);
                g.send=send*recover;
                g.type=b.type;
                p=offset(p,look,(b.near()?.477f:.089f)*g.send-.112f*g.wind);
                if(itemskills::spread(b.type)){
                    const float kick=ramp(0,.063f,b.t-b.launch)*ramp(.38f,.06f,b.t-b.launch);
                    p=offset(p,look,-(b.kind==MOD_SHEAR?.172f:.097f)*kick);
                }
            }
            if(b.drum&&(b.stagger&(1<<actor))){
                g.flinch=ramp(.03f,.12f,hit)*ramp(.45f,.18f,hit);
                p=offset(p,direction(b.target,p),.19f*g.flinch);
            }
            if(actor==b.victim){
                float strength=ramp(.39f,.08f,hit);
                if(b.seen)look=turn(look,mul(b.axis,-1),ramp(-.22f,-.04f,hit)*strength);
                g.brace=max2(g.brace,ramp(-.17f,-.02f,hit)*strength);
                if(b.hit){
                    g.flinch=ramp(-.012f,.056f,hit)*strength;
                    if(b.out)g.fall=ramp(.048f,.38f,hit);
                    p=offset(p,look,-.26f*g.flinch-.26f*g.fall);
                }else if(b.seen){
                    g.dodge=ramp(-.146f,.03f,hit)*strength;
                    p=offset(p,b.side,-.39f*g.dodge);
                }
            }
        }
    }
    void anchor(int actor,V p,V look){
        for(int i=0;i<count;i++){
            Beat &b=beats[i];
            if(actor!=b.actor||b.scatter)continue;
            V palm=emitter;
            b.hand=sumV(p,{look.x*palm.x-look.y*palm.y,look.y*palm.x+look.x*palm.y,palm.z});
        }
    }
};
} // namespace motion
