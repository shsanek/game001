// Equipment worn by one local member of a patrol. These frames turn
// with the torso or the head, independently of the exchangeable module.
namespace locals {
constexpr Color ochre=steel|0xd38c19, coral=steel|0xd63826, indigo=steel|0x2d4378;
constexpr Color mine=0xffdf50, dock=0xff7a56, deck=0x76efff;

static void helmet(const Frame &f,const Livery &l){
    // A round helmet lamp, padded hearing protectors or an insulated band.
    const auto live=l.kit.helmet.broken()?oil:l.light;
    if(l.post==RAIDER_MINER){
        block(f.move(.032f,0,.077f),.138f,.146f,.017f,ochre);
        Frame light={f.at(.125f,0,.124f),f.y,f.z,f.x};
        const Section lens[]={{-.085f,.046f,.042f,oil},{.018f,.067f,.067f,iron},
            {.044f,.058f,.058f,brass},{.048f,.041f,.041f,live}};
        loft(light,lens,9);
    }else if(l.post==RAIDER_STEVEDORE){
        for(int s=-1;s<=1;s+=2){
            Frame pad={f.at(-.021f,s*.112f,.027f),f.x,f.z,mul(f.y,s)};
            const Section ear[]={{-.035f,.055f,.078f,oil},{.027f,.069f,.086f,rubber},
                {.05f,.071f,.077f,coral},{.06f,.045f,.055f,porcelain}};
            loft(pad,ear,7);
            flute(f.at(-.023f,.145f*s,.068f),f.at(-.032f,.055f*s,.169f),.017f,.015f,coral);
        }
    }else if(l.post==RAIDER_ELECTRICIAN){
        for(int s=-1;s<=1;s+=2){
            V a=f.at(.16f,0,.059f),b=f.at(.117f,s*.109f,.07f);
            flute(a,b,.022f,.023f,indigo);
            flute(b,f.at(-.07f,.127f*s,.089f),.023f,.026f,indigo);
            flute(f.at(.18f,0,.06f),f.at(.138f,s*.113f,.07f),.01f,.009f,live);
        }
    }
}

static void frame(const Frame &f,const Livery &l,float t,float work){
    if(l.post<RAIDER_MINER)return;
    const Color signal=l.light;
    const int steps=l.detail?12:8;
    if(l.post==RAIDER_MINER){
        // Squat dust canisters behind both shoulders. A striped steel
        // rollover frame catches the rim light even with the back turned.
        for(int s=-1;s<=1;s+=2){
            Frame pod=f.move(-.25f,s*.246f,0);
            const Section can[]={{-.32f,.068f,.075f,oil},{-.266f,.105f,.122f,iron},
                {-.178f,.111f,.123f,ochre},{-.141f,.112f,.122f,oil},
                { .127f,.111f,.124f,ochre},{ .155f,.113f,.12f,signal},
                { .215f,.097f,.11f,iron},{ .238f,.06f,.064f,brass}};
            loft(pod,can,steps,true,true);
            V a=f.at(-.153f,s*.286f,.02f),b=f.at(-.172f,s*.286f,.419f);
            V c=f.at(-.134f,s*.19f,.492f),d=f.at(-.134f,0,.492f);
            flute(a,b,.049f,.059f,ochre);
            flute(b,c,.059f,.068f,oil);
            flute(c,d,.068f,.068f,ochre);
            for(int j=0;j<3;j++)
                flute(blend(c,d,j*.32f),blend(c,d,j*.32f+.14f),.071f,.071f,oil);
            flute(f.at(-.253f,s*.245f,.224f),f.at(-.19f,s*.262f,.314f),.029f,.024f,rubber);
            if(l.detail)for(int j=0;j<3;j++)
                block(pod.move(-.108f,0,.075f-.067f*j),.018f,.055f,.012f,oil);
        }
    }else if(l.post==RAIDER_STEVEDORE){
        // An open reel raised above one shoulder. Its loop contracts
        // while the cable is paying out and returns on the recovery.
        const V hub=f.at(-.187f,-.351f,.201f);
        const Frame reel={hub,f.y,f.z,f.x};
        flute(f.at(-.17f,-.094f,-.213f),hub,.072f,.051f,oil);
        flute(f.at(-.311f,0,-.076f),hub,.043f,.039f,slate);
        auto point=[&](float a,float r,float h){return reel.at(r*fcos(a),r*fsin(a),h);};
        const int n=steps*2;
        for(int i=0;i<n;i++){
            const float a=2*PI*i/n+.16f+work,b=2*PI*(i+1)/n+.16f+work;
            const auto trim=(i%(n/4)<n/8)?porcelain:coral;
            for(int s=-1;s<=1;s+=2){
                const float end=.086f*s;
                panel(point(a,.238f,end),point(b,.238f,end),point(b,.155f,end),point(a,.155f,end),trim);
                flute(point(a,.155f,end),point(b,.155f,end),.016f,.016f,signal);
            }
            panel(point(a,.238f,-.086f),point(b,.238f,-.086f),point(b,.238f,.086f),point(a,.238f,.086f),coral);
            panel(point(a,.153f,-.086f),point(b,.153f,-.086f),point(b,.153f,.086f),point(a,.153f,.086f),oil);
        }
        // A loop of slack cable hanging from the roller on the other side.
        const V a=f.at(-.219f,.225f,.072f),b=f.at(-.31f,.351f,-.123f);
        const V c=f.at(-.366f,.255f+.045f*fsin(t),-.496f+.195f*work);
        const V d=f.at(-.276f,.105f,-.069f);
        block(f.move(-.207f,.235f,.055f),.094f,.126f,.091f,coral);
        flute(hub,a,.033f,.037f,iron);
        flute(a,b,.043f,.034f,brass);
        flute(b,c,.028f,.03f,signal);
        flute(c,d,.03f,.027f,signal);
        flute(blend(b,c,.55f),blend(b,c,.75f),.046f,.046f,oil);
    }else if(l.post==RAIDER_ELECTRICIAN){
        // The tall fork is wider at the tips. Three alternating conductive
        // ribs on each side open in sequence as the field discharges.
        block(f.move(-.246f,0,-.087f),.076f,.172f,.171f,indigo);
        for(int s=-1;s<=1;s+=2){
            const auto p=[&](float h,float w){return f.at(-.23f,s*(w+work*h*.16f),h);};
            V a=p(-.104f,.145f),b=p(.117f,.308f),c=p(.565f,.428f);
            flute(a,b,.092f,.056f,iron);
            flute(b,c,.054f,.026f,indigo);
            for(int j=0;j<3;j++){
                V low=blend(b,c,j*.25f),high=blend(b,c,j*.25f+.18f);
                flute(low,high,.089f-j*.012f,.056f,porcelain,6);
                flute(high,blend(b,c,j*.25f+.235f),.057f,.055f,signal,6);
                if(l.detail)flute(low,blend(low,high,.26f),.093f-j*.012f,.08f,brass,6);
            }
            flute(blend(b,c,.79f),c,.036f,.013f,signal,5);
            flute(a,p(.273f,.193f),.044f,.028f,indigo,5);
            flute(p(.273f,.193f),p(.382f,.21f),.024f,.018f,signal,5);
            flute(p(.17f,.182f),b,.025f,.019f,iron);
        }
        for(int j=0;j<3;j++)block(f.move(-.329f,0,-.002f-.072f*j),.014f,.093f,.015f,signal);
    }
}
} // namespace locals
