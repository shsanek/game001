// Habitation, trade, industrial backdrop and orbital hangars.
static void gantry(float x,float y,float h,float w,Color color){
    for(int s=-1;s<=1;s+=2)
        box(x+s*w*.5f,y,h*.5f,.081f,.32f,h,steel);
    int floors=int(h/(w*1.35f))+1;
    for(int i=0;i<floors;i++){
        float side=w*.5f*(i%2?1:-1);
        rod({x-side,y,h*i/floors},{x+side,y,h*(i+1)/floors},.056f,color,4);
    }
    box(x,y,h,w+.23f,.47f,.144f,iron);
}
static void habitat(const Place& p,bool lights,bool inn){
    float h=inn?1.86f:3.06f;
    if(lights){
        glow(0,1.43f,h-.59f,1.64f,inn?0xffbe5b:0x72ecff,85);
        return;
    }
    plinth(1.58f,1.31f,.17f);
    const int side=(hash(p.seed+(inn?INN:HIRE)*13)&1)?-1:1;
    unsigned key=p.seed+inn;
    Color c=coat[p.product],windows=inn?lamp:blue;
    if((p.patched()&&!p.orbital)||(p.plan()==Place::VIADUCT&&inn)){
        walkup(key,0,0,.15f,2.77f,inn?2:3,c);
        walkup(key+2,.57f*side,-.13f,inn?1.54f:2.26f,1.41f,inn?1:2,dark);
        chimney(-.78f*side,-.17f,h+.46f,.214f,false);
        leanTo(0,.84f,1.72f,2.94f,.74f,0x854632,key);
    }else if(p.orbital){
        // Stacked pressure modules with recessed glass observation decks.
        for(int i=0;i<(inn?1:2);i++){
            float z=.89f+i*1.09f,r=1.43f+.21f*i;
            cyl(0,0,z,r,1.17f,steel,12);
            cyl(0,0,z+.31f,r+.004f,.42f,windows,12);
            band(0,0,z+.66f,r+.063f,.44f,.13f,ivory,12);
            for(int j=0;j<12;j++){
                float a=j*PI/6;
                box(r*fcos(a),r*fsin(a),z+.12f,.18f,.18f,1.03f,iron,a);
            }
        }
        cyl(0,0,h-.24f,1.26f,.37f,c,12,.84f);
        cyl(0,0,h,.71f,.21f,iron,12);
        if(!inn&&p.product==THERMOCLOTH){
            for(int j=-1;j<=1;j++)bobbin(.69f*j,0,h,.27f,j==0?1.12f:.79f,j?red:ivory);
        }else if(!inn&&p.product==HELIOCLUSTER){
            for(int j=-1;j<=1;j++)shard({.32f*j,0,h},{.94f*j,0,h+1.41f-.53f*fabsf(j)},.31f,false);
        }else if(!inn){
            for(int s=-1;s<=1;s+=2){
                V a{s*.39f,0,h};
                rod(a,{s*1.21f,0,h+.84f},.081f,gilt);
                ball(s*1.21f,0,h+.84f,.07f,.07f,.12f,blue);
            }
            lens(0,0,h+.19f,.58f,1.17f,ivory,20);
        }
    }else if(p.product==LUMINRESIN&&!p.remote()){
        // The nursery's open-air canteen is built into a rain collector.
        cyl(0,0,.97f,1.41f,1.46f,ivory,12);
        for(int j=0;j<(inn?1:2);j++){
            float z=1.54f+j*.97f;
            cyl(0,0,z,1.23f,.51f,roof,12,1.69f);
            band(0,0,z+.31f,1.71f,.36f,.118f,rim,12);
            if(!inn&&j==0)cyl(0,0,z+.59f,.93f,.74f,lamp,12);
            for(int i=0;i<12;i++){
                float a=i*PI/6;
                crown(1.34f*fcos(a),1.34f*fsin(a),z+.29f,.54f,p.seed+i,1);
                if(!inn)rod({1.21f*fcos(a),1.21f*fsin(a),z-.31f},
                            {1.17f*fcos(a),1.17f*fsin(a),z+.71f},.069f,iron);
            }
        }
        if(!inn)dome(0,0,2.76f,1.09f,.59f,0x469769);
    }else if(p.industrial()||p.plan()==Place::BASIN){
        // Box-like barracks and stacked maintenance catwalks.
        box(0,0,h*.46f,2.68f,1.88f,h*.8f,steel);
        for(int s=-1;s<=1;s+=2){
            gantry(s*1.29f,.61f,h-.21f,.54f,rim);
            box(s*1.24f,.13f,h-.19f,.25f,2.11f,.39f,c);
        }
        box(0,-.12f,h-.19f,2.91f,2.06f,.255f,iron);
        box(0,-.18f,h-.02f,2.79f,1.82f,.163f,c);
        for(int j=0;j<4;j++)box(.74f,-.5f+.2f*j,h+.1f,.77f,.1f,.15f,steel);
        if(!inn){
            box(0,1.08f,2.18f,2.81f,.34f,.52f,windows);
            for(int j=-4;j<=4;j++)box(.32f*j,1.19f,2.28f,.084f,.19f,.83f,iron);
            box(0,1.14f,2.63f,3.04f,.6f,.11f,gilt);
            chimney(-.83f,-.44f,3.75f,.214f,false);
        }
    }else{
        cyl(0,0,1.01f,1.41f,1.6f,wall,10);
        if(inn)greenhouse(0,0,1.74f,1.38f,.51f,p.seed);
        else{
            cyl(0,0,2.06f,1.31f,.71f,iron,14);
            dome(0,0,2.41f,1.39f,1.03f,0x315556);
            for(int j=-3;j<=3;j++)arch(j*.306f,1.34f,1.67f,.102f,.81f,j%2?blue:dark);
            walkup(key,side*1.14f,.38f,.18f,.86f,4,dark);
        }
    }
    // External hot water risers and insulated flues.
    for(int j=0;j<3;j++){
        float x=(1.34f+j*.106f)*side,top=h*(.77f+.12f*j);
        rod({x,1.12f,.09f},{x,1.12f,top},.061f,j==1?rim:steel);
        rod({x,1.12f,top},{x*.23f,.14f,top},.065f,j==1?rim:steel);
    }
    if(!inn){
        float x=side*1.21f;
        box(x,.66f,h-.26f,.58f,.63f,1.24f,dark);
        arch(x,.98f,h-.72f,.164f,.96f,windows);
        cyl(x,.66f,h+.94f,.411f,1.23f,0x353c3b,6,.026f);
        cable({x,.73f,h+1.24f},{-x,.98f,h*.81f},.76f,.022f,dark,5);
    }
    arcade(0,1.25f,.31f,5,.41f,.913f,windows);
    if(inn){
        float z=2.44f;
        for(int s=-1;s<=1;s+=2)
            rod({s*.21f,.84f,1.41f},{s*.21f,.92f,z-.31f},.047f,iron);
        box(0,.93f,z-.45f,.73f,.12f,.081f,rim);
        for(int i=0;i<23;i++){
            float a=(i+1)*PI/14,b=a+PI/14;
            auto at=[z](float q,float r){return V{r*fcos(q),.94f,z+r*fsin(q)};};
            quad(at(a,.46f),at(b,.46f),at(b,.38f),at(a,.38f),lamp);
        }
    }
}
static void market(const Place& p,bool lights){
    if(lights){
        glow(0,1.61f,1.13f,1.73f,0xff9832,107);
        if(p.stock)glow(.98f,1,2.11f,.86f,0xff8a27,87);
        return;
    }
    plinth(1.87f,1.46f,.21f);
    // The local output runs down as the player buys lots. Empty bays
    // keep their supports, while their individual work lights go dark.
    Color c=coat[p.product];
    const int side=(hash(p.seed+13*MARKET_HALL)&1)?-1:1;
    for(int j=0;j<4;j++){
        float x=side*(.66f+.78f*(j%2));
        if(j<p.stock)cargo(x,1.91f,.02f+.481f*(j/2),.73f,coat[p.product]);
        box(x,2.23f,.34f+.481f*(j/2),.085f,.059f,.106f,j<p.stock?pollen:dark);
    }
    if(!p.orbital){
        bool shed=p.plan()==Place::SLOPE||p.patched();
        walkup(p.seed,0,-.51f,.21f,3.01f,shed?2:3,iron);
        float h=shed?2.54f:3.37f;
        for(int s=-1;s<=1;s+=2){
            float x=1.61f*s;
            gantry(x,-.29f,h,.49f,steel);
            rod({x,-.3f,h},{x,.94f,h-.37f},.127f,slate);
            rod({x,-.3f,h-.99f},{x,.91f,h-.37f},.082f,rim);
            box(x,.94f,h-.37f,.34f,.364f,.23f,iron);
        }
        box(0,.9f,h-.37f,3.87f,.52f,.26f,dark);
        box(0,.93f,h-.24f,3.93f,.57f,.061f,rim);
        for(int i=-5;i<=5;i++)
            box(.329f*i,1.18f,h-.37f,.186f,.026f,.084f,i%3?slate:lamp);
        float x=side*.71f;
        if(p.stock){
            for(int s=-1;s<=1;s+=2)rod({x+.32f*s,.91f,h-.48f},{x+.32f*s,.91f,h-.92f},.027f,steel);
            cargo(x,.91f,h-1.22f,1.04f,c);
        }
        if(!shed){
            walkup(p.seed+3,-side*.94f,-.41f,2.24f,.98f,2,c);
            cable({-side*.94f,-.39f,3.72f},{side*1.61f,.93f,h-.3f},.58f,.027f,dark);
        }
        // The receiving bay keeps shuttered stalls when nobody is buying.
        arcade(0,1.03f,.42f,7,.428f,.9f,p.need?lamp:dark);
        leanTo(side*.75f,1.11f,1.75f,1.76f,.94f,p.garden()?0x516552:0x9b442e,p.seed);
        if(p.garden())for(int j=0;j<3;j++)crown(side*(1.63f-.38f*j),1.55f,.5f,.49f,p.seed+j,2);
        else if(p.product==CRYOSALT||p.product==HELIOCLUSTER)
            shard({side*1.54f,1.04f,.23f},{side*1.68f,1.19f,1.94f},.32f,p.product==CRYOSALT);
        return;
    }
    walkup(p.seed,0,-.57f,.21f,2.82f,2,c);
    arcade(0,1.12f,.34f,7,.428f,1.04f,p.need?lamp:dark);
    if(p.orbital){
        // A freighter's loading throat, striped gantries and overhead conveyor.
        for(int s=-1;s<=1;s+=2){
            gantry(s*1.57f,.24f,3.27f,.48f,ivory);
            box(s*1.53f,.21f,3.42f,.71f,.88f,.28f,c);
            box(s*1.53f,.68f,3.43f,.57f,.09f,.074f,blue);
        }
        for(int i=0;i<3;i++){
            float x=i*.75f-.75f;
            if(p.product==THERMOCLOTH){bobbin(x,0,1.84f,.26f,.89f,i==1?ivory:red);continue;}
            if(p.product==HELIOCLUSTER){shard({x,0,1.72f},{x*1.21f,0,2.71f},.39f,false);continue;}
            box(x,0,2.07f,.71f,1.4f,.71f,i==1?rim:c);
            for(int s=-1;s<=1;s+=2)box(x+.19f*s,0,2.07f,.061f,1.43f,.74f,iron);
        }
        box(0,0,3.09f,3.76f,1.46f,.49f,steel);
        for(int i=0;i<7;i++)box(i*.51f-1.51f,.74f,3.09f,.36f,.044f,.19f,blue);
        box(0,0,3.32f,3.71f,1.61f,.098f,ivory);
        if(p.product==THERMOCLOTH){
            for(int i=-5;i<=5;i++){
                float x=.31f*i;
                quad({x-.155f,.79f,3.37f},{x+.155f,.79f,3.37f},
                     {x+.155f,1.77f,2.19f},{x-.155f,1.77f,2.19f},i%2?ivory:red);
            }
        }
        return;
    }
}
static void hangar(float span,const Place& p){
    // Through the aperture we see the outer docking wheel. Its distant arc
    // and a set of articulated piers replace the buildings on the horizon.
    origin(0,-9,-.91f);
    float r=span*.622f;
    auto arc=[=](float a,float radius,float y){
        return V{radius*fcos(a),y,(4.17f+.16f*p.size)*radius/r*fsin(a)};
    };
    if(p.product==THERMOCLOTH){
        // Tensioned twin gantries like the long spine on the orbital chart.
        for(int s=-1;s<=1;s+=2){
            float z=4.94f+s*.19f;
            for(int j=0;j<2;j++){
                float x=s*span*(.57f-.19f*j);
                rod({x,0,-1},{x,0,z},.21f,steel,8);
                for(int k=0;k<8;k++)cyl(x,0,.07f+k*.64f,.28f,.147f,k%2?rim:red,8);
                rod({x,0,2.39f},{x*.62f,0,z},.14f,iron);
            }
            box(.42f*span*s,0,z,.42f*span,1,.48f,steel);
            for(int j=0;j<12;j++)
                box(s*span*(.222f+j*.027f),.51f,z,span*.017f,.11f,.097f,lamp);
        }
    }else if(p.product==HELIOCLUSTER){
        // Three bay mineral dock. Angular struts frame exposed ore.
        for(int s=-1;s<=1;s+=2){
            V a{span*.47f*s,0,.16f},b{span*.28f*s,0,5.04f};
            rod(a,b,.42f,iron,6);
            a.y=b.y=.36f;
            rod(a,b,.1f,gilt,4);
            for(int j=0;j<3;j++){
                float x=span*s*(.42f+.04f*j);
                shard({x,0,.01f},{x-.89f*s,0,2.61f+.63f*j},.48f,false);
            }
        }
    }else for(int i=0;i<66;i++){
        float a=PI*i/66,b=PI*(i+1)/66;
        quad(arc(a,r,.21f),arc(b,r,.21f),arc(b,r-.86f,.21f),arc(a,r-.86f,.21f),i%4?steel:dark);
        quad(arc(a,r-.86f,.21f),arc(b,r-.86f,.21f),arc(b,r-.86f,-.41f),arc(a,r-.86f,-.41f),iron);
        for(int k=0;k<2;k++){
            float d=r-.81f*k;
            rod(arc(a,d,.22f),arc(b,d,.22f),.056f,k?gilt:ivory,4);
        }
        if(i%4){
            V q=arc(a,r-.44f,.21f);
            rod(q,arc(b-.009f,r-.44f,.21f),.036f,pane[p.product],4);
        }else rod(arc(a,r+.09f,.21f),arc(a,r-.92f,.21f),.116f,rim,5);
    }
    for(int s=-1;s<=1;s+=2){
        float edge=span*.477f*s;
        origin(edge,-3.61f);
        gantry(0,0,6.42f,.91f,rim);
        for(int i=0;i<4;i++){
            float h=i*1.77f;
            box(0,0,h,1.52f,1.26f,.49f,steel);
            box(0,0,h+.25f,1.57f,1.36f,.096f,ivory);
            box(0,.64f,h,1.19f,.06f,.091f,blue);
        }
        rod({0,0,4.52f},{-s*1.53f,0,6.59f},.18f,ivory);
        if(p.product!=PHOTOFIBER)continue;
        // A pair of cantilevered photovoltaic wings. A clear aperture to
        // either side of the gantry keeps the planet in sight.
        float x=-s*.069f*span;
        rod({0,0,.8f},{x*2.f,-.29f,.8f},.116f,rim);
        for(int j=-1;j<=1;j++){
            float u=x-.63f*j*s;
            box(u,-.28f,1.25f,.578f,.097f,2.13f,steel);
            for(int i=0;i<8;i++){
                float h=.34f+.257f*i;
                box(u,-.2f,h,.54f,.076f,.226f,0x2965a4);
                box(u,-.15f,h,.02f,.03f,.23f,ivory);
            }
            box(u,-.21f,2.31f,.61f,.171f,.073f,gilt);
        }
    }
}
#include "war28.inc"
// Clusters leave a different notch in the skyline at each dock. The rear
// factories run to the horizon, brick housing clings to the nearer viaduct.
static void skyline(float span,const Place& p){
    if(p.orbital)hangar(span,p);
    int wings=p.remote()?1:2;
    for(int j=0;j<wings;j++){
        int s=p.side()*(j?-1:1);
        unsigned key=hash(p.seed+151*j);
        float edge=s*span*.49f;
        if(!p.orbital&&!p.remote()){
            float gap=p.plan()==Place::BASIN?.16f:.3f+.135f*jitter(key+33);
            int n=6+p.size*3;
            for(int i=0;i<n;i++){
                unsigned k=hash(key+182*i);
                if(k%100<unsigned(p.damage))continue;
                float t=i/float(n);
                float x=edge*((gap+t*(1-gap))+.12f*jitter(k));
                float h=1.51f+p.size*.32f+2.39f*jitter(k+3)-(j?1.14f:0);
                origin(x,-7.16f+jitter(k+7),-1.42f);
                float r=.36f+.25f*jitter(k+6);
                if(k%3==0)cyl(0,0,h*.5f,r,h,dark,7,r*.67f);
                else box(0,0,h*.5f,r*2,r*1.36f,h,slate,.17f);
                if(k%2)cyl(0,0,h+.43f,r,.87f,dark,5,.029f);
                else box(0,0,h+.22f,r*1.35f,r,.51f,iron);
                if(k%4==0)cyl(.124f,0,h+.61f,.032f,1.54f,dark,4);
            }
        }
        float length=(j?.28f:.41f)+.21f*jitter(key);
        if(p.orbital)length*=.52f;
        float start=edge*(1-length);
        origin();
        int n=(p.works+1-j)/2+(p.capital?1:0);
        float last=0;
        for(int i=0;i<n;i++){
            unsigned k=hash(key+i*71);
            float x=edge*(1-i*length/n);
            float y=-4.76f+.59f*jitter(k+1);
            float h=(p.remote()?1.67f:p.orbital?2.52f:1.88f+.43f*p.size)
                +jitter(k+6)*1.32f-(j?.8f:0);
            float r=.44f+.19f*jitter(k+3);
            origin(x,y,-.61f);
            if(p.state && (i==1 || k%100<unsigned(p.damage))){
                recoveryBlock(k,2.4f+h,2.21f*r,p.state);
                last=x;
                continue;
            }
            box(0,0,h*.361f,r*2.08f,1.25f,h*.72f,dark);
            if(p.product==FOAMSTONE||p.product==TITANATE||i%3==1){
                int stacks=p.product==TITANATE?3:2;
                for(int l=0;l<stacks;l++){
                    float a=l*.389f,b=h+.78f*jitter(k+l);
                    cyl(a,0,b*.5f,.245f,b,slate,8,.164f);
                    for(int e=0;e<4;e++)cyl(a,0,b-e*.45f,.204f,.082f,dark,8);
                    cyl(a,0,b+.049f,.163f,.029f,p.industrial()?hot:pollen,8);
                }
            }else if(p.garden()){
                cyl(0,0,.46f*h,r,h,slate,10);
                cyl(0,0,.97f*h,r*1.08f,.127f,rim,10);
                cyl(0,0,.97f*h+.26f,r,.52f,0x446660,10,r*.29f);
            }else if(p.product==CRYOSALT||p.product==HELIOCLUSTER){
                shard({0,0,.67f*h},{-.47f*s,0,h+.34f},.44f,p.product==CRYOSALT);
            }else gantry(0,0,h+.71f,.64f,steel);
            if(i%2==0){
                box(0,.61f,h*.67f,1.19f,.17f,.58f,iron);
                for(int e=-3;e<=3;e++)
                    box(.139f*e,.71f,h*.65f,.077f,.03f,.29f,(e+k)%3?lamp:slate);
            }
            if(i && p.state<WAR_RAVAGED)cable({0,0,h*.86f},{last-x,0,h*.78f},.29f,.021f,iron);
            last=x;
        }
        origin();
        if(p.remote() || p.state==WAR_DEVASTATED)continue;
        float bridge=p.plan()==Place::VIADUCT?2.04f:p.orbital?.62f:1.04f;
        float extent=p.plan()==Place::VIADUCT?edge:edge-start*.71f;
        float x=edge-.5f*extent;
        box(x,-3.69f,bridge,fabsf(extent),.86f,.26f,dark);
        for(int k=0;k<2;k++)
            box(x,-3.21f,bridge-.094f+k*.33f,fabsf(extent),.075f,.058f,k?rim:iron);
        for(int i=0;i<8;i++){
            float u=edge-extent*(i+.33f)/8;
            box(u,-3.27f,bridge+.14f,.073f,.11f,.31f,steel);
            if(!(i%2)){
                box(u,-3.61f,bridge*.5f,.39f,.79f,bridge+.41f,slate);
                for(int d=-1;d<=1;d+=2)
                    rod({u,-3.4f,bridge-.91f},{u+.76f*d,-3.4f,bridge-.15f},.124f,iron);
            }
        }
        if((key&2)&&!p.orbital){
            int cars=p.plan()==Place::VIADUCT?4:2;
            for(int i=0;i<cars;i++){
                float u=x+(.5f*cars-i)*.81f;
                box(u,-3.46f,bridge+.39f,.74f,.51f,.42f,steel);
                box(u,-3.18f,bridge+.413f,.56f,.051f,.113f,lamp);
            }
        }
    }
}
