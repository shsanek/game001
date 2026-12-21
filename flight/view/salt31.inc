// The second case remains on its own hex until a carrier visits it. The
// extra refrigeration post can be switched on by a separate operator.
static void supplyCase(float x,float h,float k,Color band){
    constexpr Color enamel=0xe6ede4,steel=0x203644;
    box(x,0,h,1.2f*k,.76f*k,.5f*k,steel);
    box(x,0,h+.062f*k,1.23f*k,.8f*k,.32f*k,enamel);
    box(x,0,h+.29f*k,1.27f*k,.84f*k,.13f*k,enamel);
    for(int s=-1;s<=1;s+=2){
        const float u=x+s*.48f*k;
        box(u,0,h+.058f*k,.094f*k,.86f*k,.635f*k,band);
        box(u,.42f*k,h+.18f*k,.136f*k,.066f*k,.146f*k,steel);
    }
    box(x,0,h+.37f*k,.5f*k,.159f*k,.039f*k,0x008891);
    box(x,0,h+.374f*k,.16f*k,.51f*k,.039f*k,0x008891);
}
static void supplyCargo(int kind,bool second,bool carrying,bool occupied,bool lights,float t){
    const bool cold=kind==STORY_STAGE_COLD;
    const Color signal=second ? 0x93dfff : 0xffc167;
    // Leave room for the operator's feet on the collection hex.
    const float k=carrying ? .49f : occupied ? .53f : .94f;
    const float x=carrying ? .53f : occupied ? .52f : 0;
    const float h=carrying ? .79f : .33f*k;
    if(lights){
        glow(x,0,h+.19f,.99f,signal,75+26*fsin(4*t));
        return;
    }
    stripe(.89f,.819f,.055f,signal);
    if(!cold){
        supplyCase(x,h,k,signal);
        if(!second && readGame(STORY,-1,STORY_SUPPLY_COUNT)==2)supplyCase(x,h+.62f*k,k,0x93dfff);
        return;
    }
    // Brass radiator, an insulated sleeve and four pilot lamps that
    // show how many vials would survive a launch on this turn.
    constexpr Color steel=0x233d52,frost=0xd4f7ff;
    box(x,0,h,1.29f*k,.95f*k,.5f*k,steel);
    box(x,0,h+.28f*k,1.33f*k,.997f*k,.105f*k,frost);
    for(int side=-1;side<=1;side+=2){
        const float dx=x+side*.49f*k;
        cyl(dx,0,h+.36f*k,.176f*k,.55f*k,signal,10);
        cyl(dx,0,h+.68f*k,.155f*k,.113f*k,steel,10);
        cyl(dx,0,h+.745f*k,.096f*k,.032f*k,frost,10);
    }
    for(int i=-2;i<=2;++i)box(x+.112f*i*k,-.20f*k,h+.423f*k,.06f*k,.42f*k,.21f*k,0x875930);
    const int count=int(readGame(STORY,-1,STORY_SUPPLY_COUNT));
    for(int i=0;i<4;i++)box(x+(i-1.5f)*.155f*k,.23f*k,h+.41f*k,.106f*k,.222f*k,.15f*k,
        i<count ? 0x00bcd4 : 0x52444b);
}
