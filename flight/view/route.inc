// Cost markers are part of the 3D pass so rotation, screenshots and
// off-screen tests all use exactly the same projected route as the game.
static void digit(int n,float x,Color ink){
    // Segments run clockwise from the top. Bit 6 is the middle stroke.
    static constexpr int masks[]={63,6,91,79,102,109,125,7,127,111};
    int mask=masks[n];
    if(n==1)x-=.086f;
    if(mask&1)tile(x,-.20f,.02f,.208f,.058f,ink);
    if(mask&2)tile(x+.081f,-.10f,.02f,.057f,.208f,ink);
    if(mask&4)tile(x+.081f,.10f,.02f,.057f,.208f,ink);
    if(mask&8)tile(x,.20f,.02f,.208f,.058f,ink);
    if(mask&16)tile(x-.081f,.10f,.02f,.057f,.208f,ink);
    if(mask&32)tile(x-.081f,-.10f,.02f,.057f,.208f,ink);
    if(mask&64)tile(x,0,.02f,.208f,.058f,ink);
}
// One or two filled bars on a shield. Mark the adjacent objects, never
// imply a flat bonus for the hex. The shot still depends on the ray.
static void obstacleSign(int kind,float x,float z,float h,float zoom) {
    origin(x,z,h+(kind==HIGH_COVER?.92f:.53f));
    rc=rx;rs=-ry;
    modelScale=zoom<30?.91f:zoom>64?.47f:28.f/zoom;
    depthBias=-.025f;
    const Color tone=kind==HIGH_COVER?0xffcd86:0x84e8f4;
    auto edge=[&](float size,Color ink){
        const float k=size*.33f;
        quad({-k,-k,0},{k,-k,0},{k,k*.56f,0},{-k,k*.56f,0},ink);
        tri({-k,k*.56f,0},{k,k*.56f,0},{0,k*1.16f,0},ink);
        depthBias-=.00005f;
    };
    edge(1.19f,0x0b1621);edge(1,tone);edge(.8f,0x0b1621);
    tile(0,.067f,0,.365f,.112f,tone);
    if(kind==HIGH_COVER)tile(0,-.116f,0,.365f,.112f,tone);
}
static void route(float zoom,int actor){
    const int steps=routeInfo(0,PATH_STEPS);
    if(steps<=0)return;
    const int budget=int(readGame(UNIT,actor,AP));
    const int stamina=int(readGame(UNIT,actor,MAX_FATIGUE)-readGame(UNIT,actor,FATIGUE));
    const int alarm=routeInfo(0,PATH_AP)<=budget && routeInfo(0,PATH_FATIGUE)<=stamina ?
        routeInfo(0,PATH_EXPOSURE) : 0;
    int ap=0,fatigue=0;
    float size=zoom>48?.82f:zoom<28?1.38f:39.f/zoom;
    const Color pathColor=readGame(UNIT,actor,SIDE)==PIRATES?0xff9776:ice;
    constexpr Color base=0x0b1b2c;
    for(int i=1;i<=steps && (!alarm||i<=alarm);i++){
        const int from=routeInfo(i-1,PATH_CELL),to=routeInfo(i,PATH_CELL);
        ap+=routeInfo(i,PATH_AP);
        fatigue+=routeInfo(i,PATH_FATIGUE);
        // Costs include earlier flights even when the camera cuts away
        // their rooms. Keep the arrival marker on this landing.
        if(!fieldView::onFloor(to))continue;
        const bool danger=routeInfo(i,PATH_THREATS)>0,within=ap<=budget&&fatigue<=stamina;
        const Color line=alarm==i?0xff6248:danger?coral:within?pathColor:0xa2acbe;
        const float x=coord(from,X),y=coord(from,Z),h=coord(from,Y);
        const float x2=coord(to,X),y2=coord(to,Z),h2=coord(to,Y);
        if(fieldView::wide){
            const float dx=x2-cx,dy=y2-cy;
            if(fabsf(dx*rx-dy*ry)>1/sx+2.6f||
               fabsf(h2*rise-dip*(dx*ry+dy*rx)+originY/sy)>1/sy+2.6f)continue;
        }
        // Keep the guide above the rubble without moving it off its hex.
        origin(x,y,h+.04f);
        depthBias=-.011f;
        rc=(x2-x)/1.7320508f;
        rs=(y2-y)/1.7320508f;
        const float dh=h2-h;
        auto point=[&](float t,float v){return V{t*1.7320508f,v,t*dh};};
        const float start=i==1?.34f:0;
        auto bridge=[&](float half,Color color){
            quad(point(start,-half),point(1,-half),point(1,half),point(start,half),color);
        };
        if(fieldView::onFloor(from)){
            bridge(.078f*size,base);
            depthBias-=.00004f;
            bridge(.044f*size,line);
            tri(point(.472f,-.155f*size),point(.633f,0),point(.472f,.155f*size),line);
        }
        // A transit cost belongs to an occupied cell, never a stop.
        // Set the number beside the ally rather than under their feet.
        const bool passing=i<steps && coord(to,OCCUPANT)>=0;
        const float side=passing?.58f:0;
        origin(x2+rx*side,y2-ry*side,h2+.04f);
        depthBias=-.016f;
        // Face the digits towards the screen, even during a camera spin.
        rc=rx;rs=-ry;
        modelScale=passing?size*.82f:size;
        disk(0,0,.41f,.475f,0,base);
        disk(0,0,.374f,.438f,.006f,alarm!=i&&routeInfo(i,PATH_CONTROL)>0?honey:line);
        disk(0,0,.333f,.390f,.012f,base);
        const Color ink=within?0xf9fcff:0xb4bfcd;
        if(danger||alarm==i){
            depthBias-=.00006f;
            disk(.30f,-.35f,.178f,.215f,.02f,0x431a19);
            disk(.30f,-.35f,.14f,.174f,.026f,0xff7553);
            tile(.30f,-.41f,.035f,.055f,.132f,base);
            tile(.30f,-.267f,.035f,.055f,.054f,base);
        }
        if(ap>=100)modelScale*=.72f;
        if(ap>=100)digit(ap/100%10,-.267f,ink);
        if(ap>=10)digit(ap/10%10,ap>=100?0:-.132f,ink);
        digit(ap%10,ap>=100?.267f:ap>=10?.132f:0,ink);
    }
}
