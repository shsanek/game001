// The field and studio use the same head, clothes, shoulder housings,
// wrist, glove and active module. Studio poses keep both hands off the face.
namespace portraits {
using namespace suits;
static void draw(int index,int source,const Outfit *fitting=nullptr){
    if(index<0)return;
    const bool battle=source==UNIT,applicant=source==APPLICANT;
    const bool pirate=battle&&readGame(UNIT,index,SIDE)==PIRATES;
    if(source!=0&&source!=PERSON&&!battle&&!applicant)return;
    if(source&&index>=readGame(GAME,0,battle?UNITS:applicant?APPLICANTS:ROSTER_COUNT))return;
    int species=battle?int(readGame(UNIT,index,SPECIES)):0;
    if(species&&readGame(UNIT,index,CELL)<0)return;
    if(!species&&battle&&itemInfo(index,MODULE,KIND)<0)return;
    int id=source&&!pirate?int(readGame(applicant?APPLICANT:PERSON,index,PROFILE_ID)):index;
    if(id<0||(!source&&id>=castCount))return;
    // A cached studio image can be requested directly from the surface,
    // before the first tactical draw resets the planet lighting mode.
    cameraData[47]=0;
    rx=1;originX=ry=cx=cy=0;
    originY=.293f;sx=sy=3.34f;depthScale=.62f;rise=.997f;dip=.078f;
    studio=true;
    origin();
    // Cool diffuse backdrop, warmed on the pirate side. No scene texture
    // dependency, so a saved portrait has the same light in port and at sea.
    Color top=rgba(pirate?0x4c3434:0x2d3e51,1),lower=rgba(0x11151c,1);
    Vertex a={-1,1,.97f,top},b={1,1,.97f,top},c={1,-1,.97f,lower},d={-1,-1,.97f,lower};
    vertices[countV++]=a;vertices[countV++]=b;vertices[countV++]=c;
    vertices[countV++]=a;vertices[countV++]=c;vertices[countV++]=d;
    const int role=pirate?int(readGame(UNIT,index,FOE_ROLE)):-1;
    if(role>=CHOIR_VOICE){
        sx=sy=1.35f;
        dip=.223f;rise=fsqrt(1-dip*dip);depthScale=.195f;
        originY=0;
        origin(-.025f,0,role==CHOIR_WEAVER?-1.003f:role==CHOIR_VOICE?-1.31f:-1.17f,1.31f);
        tactical::wildlife::Track track;
        tactical::choir::model(track,role,index,.25f,true,0,0,{});
        opaque=countV;
        studio=false;
        return;
    }
    if(species){
        const bool paw=species==SPARKPAW,crab=species==SHELLBACK;
        // Level three-quarter portraits of the head or seed crown.
        float angle=paw?1.14f:crab?1.12f:1.32f;
        float focus=paw?.441f:crab?.234f:.095f;
        sx=sy=paw?2.16f:crab?1.31f:1.33f;
        dip=paw?.224f:crab?.292f:.574f;rise=fsqrt(1-dip*dip);
        depthScale=.235f;
        originX=0;originY=0;
        origin(-focus*fcos(angle),-focus*fsin(angle),paw?-.897f:crab?-.735f:-1.07f,angle);
        if(readGame(UNIT,index,WILD_FORM)==WILD_SPECIAL){
            sx=sy=paw?1.31f:crab?1.08f:.97f;
            if(paw||crab)oz-=.17f;
        }
        tactical::wildlife::Track track;
        tactical::wildlife::model(track,species,index,.1f,true,0,0,{});
        opaque=countV;
        track.illuminate(species);
        studio=false;
        return;
    }
    if(!pirate){
        // The rail and the two lanterns of the crew quarters sit behind the
        // bust. They leave the field silhouette and the face unobstructed.
        for(int s=-1;s<=1;s+=2){
            float x=.213f*s;
            panel({x-.049f,-.428f,-.37f},{x+.049f,-.428f,-.37f},{x+.049f,-.428f,.157f},{x-.049f,-.428f,.157f},iron);
            flute({x,-.418f,-.296f},{x,-.418f,.086f},.036f,.036f,oil);
            flute({x,-.411f,.068f},{0,-.411f,.236f},.035f,.023f,slate);
            flute({x,-.399f,.05f},{0,-.399f,.218f},.007f,.009f,bronze);
            for(int j=-1;j<=1;j++){
                float u=x+j*.016f;
                flute({u,-.379f,-.049f},{u,-.379f,.043f-.016f*fabsf(j)},.004f,.005f,
                      j?bronze:lamp|0xcc8d4a);
            }
        }
    }
    const auto kit=fitting?*fitting:source?Outfit::read(index,battle,applicant):Outfit{};
    const auto l=livery(id,pirate,true,kit);
    const auto &p=cast[id%castCount];
    auto trunk=heading({0,-.039f,-.178f},PI*.5f+p.turn*.49f);
    if(l.post>=RAIDER_MINER){
        sx=sy=1.98f;
        originY=.077f;
        locals::frame(trunk,l,0,0);
    }
    jacket(trunk,l);
    arm(trunk,-1,.21f,.54f,.25f,l);
    arm(trunk,1,.44f,kit.module.worn()?2.7f:.77f,.32f,l);
    head(heading({.009f,0,0},PI*.5f+p.turn,-.026f),l);
    // Bring the working face of the module into view at the shoulder.
    auto mount=heading({-.155f,.226f,-.181f},PI*.5f-.17f,-.12f);
    mount.x=mul(mount.x,.517f);mount.y=mul(mount.y,.517f);mount.z=mul(mount.z,.517f);
    V point=module(mount,l);
    opaque=countV;
    if(kit.module.worn()&&!kit.module.broken()&&(kit.charged||kit.module.contact()))
        glow(point.x,point.y+.05f,point.z,.115f,energy(kit.module.kind),54);
    if(!pirate)for(int s=-1;s<=1;s+=2)glow(.213f*s,-.376f,0,.168f,0xff9834,52);
    glow(.08f,.17f,.086f,.17f,kit.helmet.amount?0x8deaff:0xffae6b,18);
    studio=false;
}
} // namespace portraits
