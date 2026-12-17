// Floor lamps mark the rival service lift. Our ramp is the original entry
// point. The field pick remains on the deck below each loose fitting.
struct Breakers {
    int home=int(readGame(JOB,-1,SALVAGE_PAD));
    int other=-1,cell[3],carrier[3];
    Breakers(){
        if(home<0)return;
        other=int(readGame(JOB,1,SALVAGE_PAD));
        for(int i=0;i<3;i++){
            cell[i]=int(readGame(JOB,i,SALVAGE_CELL));
            carrier[i]=int(readGame(JOB,i,SALVAGE_CARRIER));
        }
    }
    void berth(bool lights)const{
        landing::sill={-34.45f,coord(home,Z),.47f};
        landing::shuttle(1.83f,lights);
    }
    void draw(int id,float time,bool lights,int mover)const{
        const int area=int(readGame(JOB,id,SALVAGE_ZONE));
        if(area){
            const Color tint=area==1 ? 0x60ffe0 : 0xf7886d;
            if(lights)glow(0,0,.14f,.94f,tint,32);
            else{
                depthBias=-.00115f;
                for(int d=0;d<6;d++){
                    const int next=neighbor(id,d);
                    const bool border=next<0 || int(readGame(JOB,next,SALVAGE_ZONE))!=area;
                    const float r=border?.986f:.94f,s=border?.884f:.922f;
                    quad(corner(d,r,.043f),corner(d+1,r,.043f),corner(d+1,s,.043f),corner(d,s,.043f),tint);
                }
                depthBias=0;
                if(id==other||id==home){
                    disk(0,0,.72f,.72f,.06f,0x293740);
                    ring(.64f,.08f,tint,24,.084f,true);
                    for(int i=-1;i<=1;i++)box(i*.2f,0,.09f,.1f,.77f,.04f,tint);
                }
            }
        }
        for(int i=0;i<3;i++){
            if(cell[i]!=id || (carrier[i]>=0 && carrier[i]==mover))continue;
            const bool worn=carrier[i]>=0 || coord(id,OCCUPANT)>=0;
            const float s=worn?.52f:.9f,x=worn?.5f:0,h=worn?.77f:.36f;
            const Color tint=i==0 ? 0x76ecda : i==1 ? 0xf88a61 : 0xffc34a;
            if(lights){glow(x,0,h,.94f,tint,82+26*fsin(time*4));continue;}
            if(!worn)stripe(.86f,.79f,.064f,tint);
            if(i==0){
                box(x,0,h,1.35f*s,.91f*s,.67f*s,0x34565d);
                box(x,0,h+.31f*s,1.4f*s,.97f*s,.12f*s,0xc0e3db);
                for(int j=-1;j<=1;j+=2)box(x+j*.49f*s,0,h,.125f*s,1.04f*s,.83f*s,0x21404a);
                box(x,0,h+.41f*s,.6f*s,.19f*s,.08f*s,0xba3e39);
                box(x,0,h+.41f*s,.19f*s,.6f*s,.08f*s,0xba3e39);
            }else{
                box(x,0,h-.19f*s,1.24f*s,.89f*s,.33f*s,0x29313b);
                rod({x-.67f*s,0,h+.18f*s},{x+.67f*s,0,h+.18f*s},.4f*s,tint,12);
                for(int j=-2;j<=2;j++){
                    const float k=x+j*.27f*s;
                    rod({k,0,h+.18f*s},{k+.11f*s,0,h+.18f*s},.46f*s,i==2?0x76513f:0x393e4d,12);
                }
                box(x,0,h+.66f*s,1.03f*s,.19f*s,.095f*s,0xe9f7fe);
            }
        }
    }
};
