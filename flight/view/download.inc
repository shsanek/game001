// Field terminal is offset to the rim. The entire hex remains walkable
// and the operator stays visible. Fog clipping follows ordinary ground.
struct DataPost {
    int street=int(readGame(GAME,0,URBAN_GOAL));
    int cell=street>=0 && readGame(JOB,-1,SHUTTLE_CRATE)<0 ? street : int(readGame(JOB,-1,DATA_CELL));
    int a=cell<0 ? -1 : int(readGame(JOB,-1,DATA_GATE_A));
    int b=cell<0 ? -1 : int(readGame(JOB,-1,DATA_GATE_B));
    int next=cell<0 ? -1 : int(readGame(JOB,-1,DATA_NEXT_GATE));
    int done=cell<0 ? 0 : int(readGame(JOB,-1,DATA_PROGRESS));
    int total=cell<0 ? 0 : int(readGame(JOB,-1,JOB_DURATION));
    void draw(int id,float time,bool lights) const {
        if(id==a || id==b){
            if(next<0)return;
            if(lights){
                glow(0,0,.12f,.68f,0xff603a,id==next?115:42);
                return;
            }
            stripe(.96f,.88f,.046f,id==next?0xff6542:0xb96248);
            for(int i=-1;i<=1;i+=2)
                for(int j=0;j<2;++j)box(i*.19f,-.35f+j*.33f,.045f,.51f,.115f,.04f,0xff7c53,-i*.63f);
        }
        if(id!=cell)return;
        // Recess the cabinet against the nearest surveyed service edge.
        for(int d=0;d<6;++d){
            const int v=neighbor(id,d);
            if(v<0 || !coord(v,EXPLORED) || coord(v,PROP_KIND)>0)continue;
            const int part=coord(v,DISTRICT_PART);
            if(part!=LOT_WALL && part!=LOT_MACHINE && part!=LOT_CRATE)continue;
            origin(coord(id,X),coord(id,Z),coord(id,Y),d*PI/3+PI*.5f);
            break;
        }
        const Color mint=0x5ef7e0;
        if(lights){
            glow(0,0,.18f,1.15f,mint,80);
            glow(0,-.59f,.91f,.52f,mint,110+40*fsin(4*time));
            return;
        }
        stripe(.97f,.835f,.047f,0x103538);
        stripe(.95f,.89f,.052f,mint);
        stripe(.70f,.67f,.047f,mint);
#if __has_include("outskirts28.inc")
        if(street>=0 && readGame(GAME,0,URBAN_KIND)==6){
            district18::precinct19::outskirts28::crystalKey(time);
            return;
        }
#endif
        if(readGame(JOB,-1,JOB_KIND)==JOB_RAID)relayMast(time,total-done);
        else if(readGame(STORY,-1,STORY_STAGE)==STORY_STAGE_AIR)relayMast(time,done);
        // Cast pedestal, split casing, luminous screen and progress keys.
        box(0,-.65f,.14f,.80f,.37f,.28f,0x394751);
        box(0,-.65f,.49f,.50f,.24f,.62f,0x162530);
        box(0,-.65f,.90f,.83f,.22f,.54f,0x47535b);
        for(int i=-1;i<=1;i+=2){
            box(.35f*i,-.65f,.90f,.065f,.29f,.58f,0xc79962);
            box(0,-.65f+i*.12f,.91f,.60f,.035f,.37f,0x122729);
            for(int j=0;j<3;j++)
                box(-.05f*j,-.65f+i*.15f,.81f+j*.095f,.46f-.10f*j,.03f,.043f,mint);
        }
        box(0,-.48f,.65f,.76f,.24f,.11f,0x807667);
        for(int k=0;k<total;k++)box((k-(total-1)*.5f)*.13f,-.48f,.72f,.09f,.12f,.04f,k<done?mint:0x233541);
    }
};
