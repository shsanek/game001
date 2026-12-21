// District outposts have a small open landing circle, no trade beacon.
// Their silhouette remains on the surface for the return leg.
static void districtPad(){
    if(padArea<0 || !front(pad.p) || countV>220000)return;
    const Vec base=pad.p*(radius+pad.h);
    const double scale=pixels(base,5);
    if(!scale)return;
    const int first=countV;
    origin();
    cyl(0,0,-.17f,2.38f,.46f,iron,12,2.27f);
    cyl(0,0,.083f,1.31f,.16f,slate,16);
    ring(1.13f,.176f,amber,32,.077f,true);
    ring(.86f,.18f,porcelain,32,.028f);
    for(int s=-1;s<2;s+=2)box(.26f*s,0,.183f,.083f,.79f,.027f,amber);
    box(0,0,.183f,.48f,.093f,.027f,amber);
    const bool ruins=padArea==1||padArea==2;
    const bool high=padArea==0||padArea==7;
    const bool detail=scale>16;
    for(int j=0;j<12;j++){
        float a=j*PI/6,x=1.94f*fcos(a),y=1.94f*fsin(a);
        float h=.35f+.5f*jitter(seed+13*j);
        if((j+1)%6==0){
            cyl(x,y,.37f,.09f,.74f,iron,5);
            cyl(x,y,.76f,.115f,.16f,amber,6);
        }else if(padArea==8){
            if(j==2){
                for(int s=-1;s<=1;s+=2)rod({x+s*.45f,y,.0f},{x+s*.17f,y,1.87f},.085f,bronze,5);
                box(x,y,1.94f,.94f,.39f,.22f,amber);
                rod({x,y,1.89f},{x,y,.18f},.055f,iron,4);
            }else{
                cyl(x,y,.22f,.49f,h,slate,5,.13f);
                if(j%3==0)cyl(x,y,.66f,.25f,.88f,0xa682da,5,.04f);
            }
        }else if(padArea==6&&j%2){
            quay::shard({x,y,.11f},{x*1.25f,y*1.25f,1.4f+h},.42f,detail);
        }else if(padArea==5&&j==4){
            box(x,y,1,.19f,.19f,2,bronze);
            box(x,y,2,2.23f,.14f,.15f,amber);
            rod({x-1,y,2},{x-1,y,1.33f},.027f,iron,4);
        }else if(padArea==4&&j%2){
            dome(x,y,.09f,.49f,0x52b991,detail);
        }else if(ruins){
            box(x,y,h*.36f,.87f,.62f,.72f*h,slate,a);
            box(x,y,h,.6f,.13f,h+.24f,alloy,a+.65f);
            if(padArea==1&&j%3==0)cyl(x,y,.66f,.32f,1.29f,0x9b563c,6,.17f);
        }else{
            float top=padArea==7&&j==3 ? 3.9f : high ? 1+h*1.51f : h;
            block(x,y,top,a+PI*.5f,.82f,j%3?alloy:bronze,detail);
        }
    }
    finish(first,base,pad.p,east(pad.p),208);
}
static void padGuide(Vec pos,Vec dir,double size){
    const auto anchor=point(pad.p,.34);
    const double z=pixels(anchor,3);
    if(z&&front(pad.p)){
        const double r=maxf(13/z,1.48);
        auto at=[&](int i){
            const auto theta=globe::turn(i*globe::pi/24-globe::pi);
            return anchor+(right*theta.c+up*theta.s)*r;
        };
        for(int i=0;i<48;i++)if(i%12<9)strip(at(i),at(i+1),1.27/z,paint(amber,226));
    }
    if(readGame(SHIP,0,UNDERWAY))return;
    const double span=distance(pos,pad.p,radius);
    if(span<2)return;
    if(norm(cross(pos,pad.p))>1.e-10)dir=tangent(pos,pad.p);
    for(double d=size*2.15;d<span-1;){
        Vec q=offset(pos,dir,radius,d);
        double p=pixels(q*(radius+1),3);
        if(!p||!front(q)){d+=1;continue;}
        double step=clamp(11/p,.4,3);
        strip(point(q,.39+.6/p),point(offset(pos,dir,radius,d+.46*step),.39+.6/p),.91/p,paint(amber,181));
        d+=step;
    }
}
