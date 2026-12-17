namespace sites {
#include "world-terrain.inc"
#include "world-rock.inc"
#include "world-space.inc"
#include "world-flora.inc"
#include "world-abbey.inc"
#include "world-air.inc"

static void mark(int id,bool active,bool hover,bool showRanks){
    int team=showRanks?int(coord(id,DEPLOYMENT)):-1;
    depthBias=-.00081f;
    if(team>=0)for(int i=0;i<6;i++){
        const int next=neighbor(id,i);
        if(next>=0&&int(coord(next,DEPLOYMENT))==team)continue;
        V a=corner(i,.94f,.008f),b=corner(i+1,.94f,.008f);
        V c=corner(i,.902f,.008f),d=corner(i+1,.902f,.008f);
        quad(suits::blend(a,b,.12f),suits::blend(a,b,.88f),suits::blend(c,d,.88f),
             suits::blend(c,d,.12f),team==CREW?0x75afbc:0xc27253);
    }
    if(active||hover){
        depthBias=-.00121f;
        highlight(active,hover);
    }
    depthBias=0;
}
static void scene(int site,int location,float time,bool lights){
    if(lights){
        if(!space){air(time);monuments(true);}
        return;
    }
    begin(site,location);
    earth();
    if(space)coreStone(time);
    else{
        cliffBand();
        grove();
        monuments(false);
    }
}
static void ground(int id,int,int terrain,int cover,int,bool lights){
    if(!lights&&wide&&cover!=OPEN&&(biome==1||biome==7)&&hash(id+seed)%3!=0){
        int start=countV;
        float h=cover==HIGH_COVER?1.27f:.65f;
        block(0,0,-.02f,.39f,.39f,h*.43f,seed+id,bed.shale);
        if(biome==1)pine(0,0,0,h,seed+id);
        else snag(0,0,0,h*.91f,seed+id);
        material(start,221);
    }else if(!lights)feature(id,terrain,cover);
    else if(terrain==DIFFICULT&&biome==3)glow(0,0,.13f,.64f,0xee5627,103);
}
} // namespace sites
