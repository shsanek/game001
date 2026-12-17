// The same action preview supplies the HUD and this moving dotted link.
// Show only visible cells, then give way to the committed action.
static void link(float time,float zoom){
    if(readGame(GAME,0,AUTOMATIC)!=1)return;
    if(actionInfo(REASON)!=READY)return;
    const int from=int(actionInfo(FROM_CELL)),to=int(actionInfo(AIM_CELL));
    if(from<0||to<0||!coord(from,VISIBLE)||!coord(to,VISIBLE))return;
    const float x=coord(from,X),y=coord(from,Z),h=coord(from,Y);
    const float dx=coord(to,X)-x,dy=coord(to,Z)-y,dz=coord(to,Y)-h;
    const float len=fsqrt(dx*dx+dy*dy);
    if(len<1)return;
    const float size=zoom<26?1.4f:zoom>50?.72f:36/zoom;
    origin(x,y,h);
    rc=dx/len;rs=dy/len;
    depthBias=-.0038f;
    const float stride=.6f*size;
    const float shift=time*2-int(time*2);
    auto point=[&](float u,float v){return V{u,v,.56f+u*dz/len};};
    const Color tone=0xff7357;
    for(float u=.46f+stride*shift;u<len-.4f;u+=stride){
        const float span=.115f*size;
        tri(point(u-span,-span),point(u+span,0),point(u-span,span),tone);
    }
    origin(x+dx,y+dy,h+dz);
    depthBias=-.0019f;
    ring(.86f,.08f,tone,24,.083f*size,true);
}
