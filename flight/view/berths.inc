// A cut through the upper watch room. The old bunks are part of the hull.
// The optional residential module has four additional pressurised berths.
namespace berths {
using yard::soot;using yard::boiler;using yard::steel;using yard::oxide;using yard::cold;
using yard::putty;using yard::rim;using yard::gilt;using yard::lamp;using yard::blue;
constexpr Color dark=0x141b22, pine=0x6e4532, paper=0xd6c6a7, wick=0xffe6a3;
static void lantern(float x,float y,float z,bool lit,bool electric){
    if(lit){
        glow(x,y,z,.73f,electric?0x42caff:0xff8a30,134);
        glow(x,y,z,.23f,electric?0xc1faff:lamp,94);
        return;
    }
    rod({x,y,z},{x,y,4.7f},.018f,dark);
    cyl(x,y,z,.078f,.25f,electric?blue:wick);
    for(int s=-1;s<=1;s+=2){
        cyl(x,y,z+.128f*s,.115f,.047f,rim);
        rod({x+.078f*s,y+.04f,z-.13f},{x+.078f*s,y+.04f,z+.14f},.012f,soot);
    }
    cyl(x,y,z+.233f,.161f,.187f,boiler,8,.029f);
}
static void lancet(float x,float width,float height){
    // Separate panes share one view through the pressure glass.
    const float z=.76f,y=-.677f;
    for(int s=-1;s<=1;s+=2){
        float u=x+width*s;
        V a={u,y,z},b={u,y,z+height*.648f},c={x+s*width*.61f,y,z+height*.883f},e={x,y,z+height};
        quad({x,y,z},a,b,c,blue);tri({x,y,z},c,e,blue);
        for(int i=0;i<2;i++){
            V d{0,.032f+i*.049f,0};
            float r=i?.023f:.072f;
            Color col=i?rim:steel;
            rod(sumV(a,d),sumV(b,d),r,col,7);
            rod(sumV(b,d),sumV(c,d),r,col,7);
            rod(sumV(c,d),sumV(e,d),r,col,7);
        }
        rod({u,y+.021f,z+height*.61f},{x,y+.021f,z+height*.78f},.026f,soot);
        rod({u,y+.021f,z+height*.44f},{x,y+.021f,z+height*.44f},.025f,boiler);
    }
    rod({x,y+.018f,z},{x,y+.018f,z+height},.018f,boiler);
}
static void quilt(float x,float z,int s,int key,Color cloth,bool premium){
    const float w=premium?.126f:.119f+.022f*jitter(key+16);
    V prev[5]{};
    for(int i=0;i<=11;i++){
        float u=x+s*(i-7)*w;
        float sag=premium?0:.092f*jitter(i+key),edge=.635f+.58f*sag;
        V a[]={{u,-.376f,z},{u,-.32f,z+.077f+sag*.46f},{u,.456f,z+.073f+sag*.71f},
               {u,edge,z+.03f+sag},{u,edge+.041f,z-(premium?.086f:.214f)-sag*2}};
        if(i)for(int j=0;j<4;j++){
            Color dye=i==10||i==2?(premium?steel:putty):cloth;
            if(!premium&&i==7&&j>=2)dye=(key&2)?oxide:0x82714f;
            quad(prev[j],prev[j+1],a[j+1],a[j],dye);
            if(!premium&&j==3&&i==7){
                for(int m=0;m<3;m++){
                    float t=(m+1)*.25f;
                    V l=prev[j],r=a[j];
                    l.z+=(prev[j+1].z-l.z)*t;r.z+=(a[j+1].z-r.z)*t;
                    l.y+=.041f*t+.011f;r.y+=.041f*t+.011f;
                    rod({l.x-w*.24f*s,l.y,l.z},{l.x+w*.23f*s,l.y,l.z+.016f},.009f,paper,4);
                    rod({r.x-w*.24f*s,r.y,r.z},{r.x+w*.23f*s,r.y,r.z+.016f},.009f,paper,4);
                }
            }
        }
        for(int j=0;j<5;j++)prev[j]=a[j];
    }
}
static void berth(int s,bool extra,int hull){
    const float x=2.534f*s;
    const Color dye[]={0x40646c,0x904537,0x597460};
    Color brace=extra?0x9caebe:0x52575d;
    for(int i=-1;i<=1;i+=2){
        float u=x+1.052f*i;
        box(u,.578f,1.317f,.095f,.127f,2.634f,brace);
        for(int j=0;j<4;j++)
            box(u,.578f,.19f+.717f*j,.144f,.166f,.106f,j==3?rim:boiler);
        rod({u,.576f,1.951f},{u-i*.49f,.576f,2.547f},.064f,brace);
        rod({u,.631f,1.951f},{u-i*.49f,.631f,2.547f},.018f,rim);
    }
    for(int k=0;k<2;k++){
        float h=.365f+1.019f*k;
        int key=27+k*8+s*3;
        box(x,.08f,h,2.106f,1.037f,.118f,extra?cold:boiler);
        box(x,.59f,h+.023f,2.11f,.058f,.044f,extra?0x95c1bd:rim);
        box(x,.07f,h+.129f,1.96f,.96f,.148f,extra?paper:0x948879);
        box(x+s*.691f,.125f,h+.248f,.404f,.711f,.147f,extra?0xe2e1cd:putty,extra?0:s*.16f);
        box(x+s*.69f,.14f,h+.325f,.331f,.58f,.032f,extra?0xb7d4da:paper,-.08f);
        quilt(x,h+.214f,s,key,extra?0x467483:k==(s>0)?dye[hull]:(s>0?0x80462c:0x8c3323),extra);
        // Hinge rails and low reading lights are carried by the new module.
        if(extra){
            box(x,.04f,h+.832f,2.05f,1.014f,.112f,brace);
            box(x,.557f,h+.81f,1.26f,.036f,.039f,blue);
            for(int j=0;j<5;j++)box(x+s*(.532f+j*.094f),.561f,h+.84f,.043f,.046f,.084f,soot);
            box(x+s*.843f,.634f,h+.464f,.325f,.099f,.89f,cold);
            box(x+s*.85f,.69f,h+.491f,.21f,.035f,.312f,boiler);
            for(int j=0;j<3;j++)box(x+s*.85f,.711f,h+.409f+j*.067f,.112f,.013f,.024f,j?blue:rim);
        }else{
            // A small light and three exposed heating pipes per bunk.
            rod({x+s*.73f,-.48f,h+.46f},{x+s*.73f,-.48f,h+.772f},.057f,wick,6);
            box(x+s*.73f,-.526f,h+.61f,.23f,.16f,.421f,soot);
            for(int i=0;i<3;i++)box(x+s*.73f,-.402f,h+.465f+.147f*i,.177f,.047f,.034f,rim);
            for(int i=0;i<3;i++)rod({x-.81f*s,-.534f,h+.491f+.113f*i},{x+.51f*s,-.534f,h+.491f+.113f*i},
                                    .042f,i?boiler:oxide,6);
        }
    }
    if(!extra){
        // Reused post bags on the courier, tool rolls and bundled laundry
        // aboard the two larger hulls. Each hangs from an actual rail.
        const int slots=hull==SWIFT?2:1;
        for(int j=0;j<slots;j++){
            float u=x+s*(hull==SWIFT?.219f+.389f*j:s>0?.491f:-.179f);
            float top=hull==SWIFT||s<0?2.54f:1.393f;
            float y=top>2?.87f:.825f;
            Color bag=hull==SWIFT?0x875035:s>0?0x46615c:0x614738;
            for(int i=-1;i<=1;i+=2)
                rod({u,.571f,top+.011f},{u+.153f*i,y,top-.369f},.018f,pine);
            box(u,y,top-.493f,.347f,.156f,.33f,bag);
            box(u,y+.062f,top-.381f,.361f,.094f,.12f,0x956447);
            box(u,y+.119f,top-.422f,.068f,.026f,.103f,rim);
            box(u,y+.131f,top-.443f,.039f,.013f,.047f,boiler);
        }
    }
    // Access ladder, closed personal lockers and hand-painted numbers.
    for(int i=-1;i<=1;i+=2)
        rod({x-.743f*s+.159f*i,.971f,.028f},{x-.743f*s+.159f*i,.653f,1.841f},.033f,brace,6);
    for(int j=0;j<6;j++){
        float u=x-.743f*s,y=.926f-j*.046f,z=.205f+.266f*j;
        rod({u-.16f,y,z},{u+.16f,y,z},.03f,j%2?brace:rim,5);
    }
    for(int i=-1;i<=1;i++){
        float u=x+i*.65f;
        box(u,.04f,.16f,.62f,.971f,.293f,i==0?cold:boiler);
        box(u,.546f,.139f,.183f,.033f,.042f,extra?steel:rim);
    }
    box(x,.09f,2.534f,2.213f,1.23f,.174f,soot);
    box(x,.679f,2.574f,2.221f,.073f,.041f,brace);
    for(int j=0;j<2+(s>0);j++)box(x-.117f+.115f*j,.712f,2.499f,.044f,.017f,.093f,putty);
}
static void mess(){
    box(0,1.357f,.717f,1.379f,.82f,.127f,boiler);
    for(int i=-2;i<=2;i++)box(0,1.357f+.157f*i,.791f,1.347f,.149f,.03f,pine);
    for(int s=-1;s<=1;s+=2){
        box(.56f*s,1.359f,.354f,.081f,.59f,.663f,boiler);
        cyl(.894f*s,1.499f,.208f,.143f,.413f,boiler,8,.088f);
        cyl(.894f*s,1.499f,.438f,.234f,.08f,pine,12);
        // Tin mugs, handles and the rim of the tea.
        float x=.488f*s,y=1.36f+.13f*s;
        cyl(x,y,.889f,.073f,.158f,s>0?paper:cold,9,.087f);
        cyl(x,y,.972f,.07f,.006f,0x372521,9);
        for(int j=0;j<2;j++)box(x+.086f*s,y,.849f+.091f*j,.108f,.026f,.017f,steel);
        box(x+.13f*s,y,.899f,.022f,.027f,.097f,steel);
        if(s<0)for(int j=0;j<2;j++){
            box(s*(2.88f+.211f*j),1.032f,.082f,.171f,.34f,.151f,0x3e3028,s*.22f);
            cyl(s*(2.898f+.211f*j),.94f,.217f,.093f,.227f,0x5a4739);
            cyl(s*(2.898f+.211f*j),.94f,.327f,.097f,.033f,dark);
        }
    }
    box(.043f,1.463f,.82f,.422f,.399f,.02f,paper,-.163f);
    for(int j=0;j<4;j++)box(.047f,1.353f+.052f*j,.833f,.264f,.012f,.004f,steel,-.163f);
    cyl(-.187f,1.14f,.914f,.113f,.229f,oxide,8,.142f);
    // Seedling growing in half of a ration tin.
    for(int j=0;j<7;j++){
        float a=j*2.39f,dx=fcos(a),dy=fsin(a),h=1.121f+.29f*jitter(j);
        V tip{-.19f+dx*.181f,1.141f+dy*.153f,h+.16f};
        V stem{-.19f,1.14f,1.007f};
        for(int s=-1;s<=1;s+=2)tri(stem,tip,{-.19f+.132f*dx+s*.077f*dy,1.14f+.112f*dy-s*.068f*dx,h},s<0?0x6a8c46:0x99ac54);
    }
}
static void scene(float w,float h){
    int hull=int(readGame(HULL,-1,HULL_ID));
    if(unsigned(hull)>=HULL_COUNT)return;
    const bool extra=readGame(HULL,QUARTERS,MODULE_INSTALLED)>0;
    cx=cy=0;rx=fcos(.124f);ry=fsin(.124f);rise=fcos(.304f);dip=fsin(.304f);
    float zoom=w/7.87f;
    if(zoom>h/3.82f)zoom=h/3.82f;
    sx=zoom*2/w;sy=zoom*2/h;depthScale=.003f;
    originX=.067f*sx;originY=-1.195f*sy;
    for(float& x:cameraData)x=0;
    const float norm=rx*rx+ry*ry;
    cameraData[0]=1/sx;cameraData[1]=1/sy;
    cameraData[2]=rx/norm;cameraData[3]=ry/norm;
    cameraData[4]=originX;cameraData[5]=originY;
    cameraData[6]=rise;cameraData[7]=dip;
    cameraData[8]=extra;cameraData[47]=-2;
    yardLight=true;
    origin();
    box(0,-.988f,1.35f,65,.5f,14,soot);
    box(0,8,-.491f,65,19,.971f,dark);
    for(int j=-8;j<=8;j++){
        box(0,1.421f*j,-.037f,41,1.39f,.072f,j%2?0x403b37:0x515254);
        box(0,1.421f*j+.651f,.007f,40,.016f,.021f,steel);
        box(1.34f*j,-.743f,1.606f,1.31f,.077f,3.8f,j%2?boiler:0x262e33);
        box(1.34f*j+.65f,-.592f,1.61f,.113f,.183f,3.53f,dark);
        box(1.34f*j+.65f,-.488f,1.633f,.048f,.031f,3.47f,steel);
    }
    for(int i=-1;i<=1;i++)lancet(i*.504f,i?.172f:.28f,i?1.52f:2.108f);
    box(0,-.424f,.731f,2.14f,.612f,.072f,rim);
    for(int j=0;j<5;j++)
        box(0,-.433f,.135f+.116f*j,2.016f,.417f,.081f,j?boiler:oxide);
    for(int s=-1;s<=1;s+=2){
        berth(s,extra,hull);
        // Tall pointed framing, counter-braced at both sides.
        box(1.239f*s,-.192f,1.14f,.278f,1.064f,2.376f,soot);
        box(1.239f*s,.36f,1.086f,.158f,.109f,2.27f,steel);
        rod({1.239f*s,.31f,2.076f},{s*.876f,.31f,2.637f},.142f,boiler,8);
        rod({s*.876f,.31f,2.637f},{0,.31f,3.293f},.142f,boiler,8);
        rod({1.251f*s,.436f,2.105f},{s*.9f,.436f,2.673f},.019f,rim);
        rod({s*.9f,.436f,2.673f},{0,.436f,3.335f},.019f,rim);
        box(3.83f*s,.09f,1.398f,.22f,.891f,2.887f,boiler);
        for(int i=0;i<4;i++){
            float z=.23f+.58f*i;
            box(1.239f*s,.25f,z,.315f,.42f,.083f,i==3?rim:cold);
            box(3.83f*s,.162f,z,.291f,.924f,.092f,steel);
        }
        for(int i=0;i<3;i++){
            float z=2.747f+.178f*i;
            rod({1.26f*s,.085f,z},{8.f*s,.085f,z},.085f,i==1?oxide:steel,8);
            for(int j=0;j<5;j++)box((1.7f+1.22f*j)*s,.079f,z,.14f,.222f,.21f,boiler);
        }
        for(int j=0;j<4;j++){
            float x=(4.402f+j*.846f)*s;
            box(x,.096f,1.358f,.822f,1.317f,2.616f,dark);
            box(x,.756f,1.358f,.764f,.09f,2.469f,j%2?boiler:cold);
            for(int i=0;i<4;i++)box(x,.809f,2.316f-.088f*i,.42f,.018f,.039f,soot);
            box(x+s*.186f,.816f,1.167f,.069f,.072f,.364f,rim);
            box(x,.814f,1.771f,.293f,.056f,.121f,putty);
        }
        yard::stay({s*1.196f,.539f,2.642f},{s*3.832f,.65f,3.183f},.268f);
        for(int i=0;i<3;i++){
            float x=(1.772f+.833f*i)*s;
            float y=1.899f+.732f*jitter(i+s*12);
            box(x,y,.007f,.342f,.509f,.017f,0x76604a,.132f*i);
        }
        lantern(1.166f*s,.607f,1.873f,false,extra);
        lantern(3.835f*s,.736f,1.437f,false,extra);
    }
    if(hull==ARGOS){
        // Children's height marks scratched into the lower upright.
        for(int i=0;i<6;i++)box(3.84f,.541f,.78f+.112f*i,.129f+.082f*jitter(i),.03f,.018f,putty);
    }
    mess();
    yardLight=false;
    opaque=countV;
    for(int s=-1;s<=1;s+=2){
        lantern(1.166f*s,.607f,1.873f,true,extra);
        lantern(3.835f*s,.736f,1.437f,true,extra);
    }
}
}
