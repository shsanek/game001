// A survey marks safe ground and old shafts independently of enemy sight.
struct Quarry {
    int drill=int(readGame(MINE,-1,ORE_DRILL));
    int wave=drill<0 ? 0 : int(readGame(MINE,-1,ORE_WAVE));
    int gate[3]{int(readGame(MINE,0,ORE_GATE)),int(readGame(MINE,1,ORE_GATE)),int(readGame(MINE,2,ORE_GATE))};
    bool inside(int p) const {return p>=0 && readGame(MINE,p,ORE_PAD)>0;}
    void draw(int id,float time,bool lights,int mover) const {
        constexpr Color teal=0x5fe9cd,amber=0xffbc53,vein=0xbe90ff,iron=0x495965;
        const bool bay=inside(id);
        const int step=mover<0 ? int(readGame(MINE,id,ORE_PATH)) : -1;
        if(bay && !lights){
            depthBias=-.0012f;
            for(int d=0;d<6;d++){
                const bool edge=!inside(neighbor(id,d));
                const float r=edge?.865f:.95f;
                quad(corner(d,.98f,.037f),corner(d+1,.98f,.037f),corner(d+1,r,.037f),
                     corner(d,r,.037f),edge?teal:0x288980);
            }
            depthBias=0;
        }
        if(step>0){
            const Color ink=wave?teal:amber;
            if(lights)glow(0,0,.12f,.6f,ink,85+40*fsin(5*time-step));
            else stripe(.31f,.19f,.068f,ink);
        }
        if(id==drill){
            if(lights){
                glow(0,0,.24f,1.16f,vein,92+25*fsin(8*time));
                glow(.05f,-.62f,1.49f,.6f,amber,wave?105+65*fsin(9*time):80);
                return;
            }
            // A reciprocating plunger rides between steel posts behind
            // the operator. Crystals grow out of the broken base plate.
            stripe(.95f,.81f,.06f,amber);
            stripe(.74f,.69f,.06f,vein);
            box(0,-.59f,.13f,1.22f,.45f,.26f,iron);
            for(int s=-1;s<=1;s+=2){
                box(s*.43f,-.61f,.86f,.13f,.2f,1.52f,0x965523);
                for(int j=0;j<4;++j)box(s*.43f,-.61f,.4f+j*.33f,.15f,.23f,.08f,amber);
                for(int n=0;n<3;++n){
                    const float h=.38f+.23f*((n+1)%3);
                    cyl(s*(.63f-.09f*n),-.33f+.21f*n,h*.5f,.13f,h,n==2?0x9566da:vein,5,.032f);
                }
            }
            box(0,-.61f,1.62f,1.1f,.35f,.25f,amber);
            box(0,-.61f,1.84f,.55f,.32f,.18f,iron);
            const float stroke=wave?.14f*fsin(11*time):.15f;
            cyl(0,-.61f,1.04f+stroke,.17f,.93f,iron,7);
            cyl(0,-.61f,.51f+stroke,.1f,.34f,amber,6,.22f);
        }
        for(int j=0;j<3;++j)if(id==gate[j]){
            const bool next=wave>=2 || j==wave || (wave && j==2);
            const Color heat=next?0xff633b:0xa65344;
            if(lights){
                glow(0,0,.18f,1.05f,heat,next?125+46*fsin(6*time):47);
                return;
            }
            cyl(0,0,.032f,.84f,.06f,0x1b151c,9);
            stripe(.89f,.77f,.078f,heat);
            for(int n=0;n<7;n++){
                const float a=PI*(n+3)/6;
                box(.71f*fcos(a),.71f*fsin(a),.21f,.31f,.33f,.45f+.19f*fsin(a),iron,a);
            }
            for(int n=-1;n<=1;++n)box(n*.24f,0,.09f,.064f,.86f,.056f,heat);
        }
    }
};
