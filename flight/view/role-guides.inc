namespace roles {
using sites::min2;
using sites::max2;
using suits::blend;

// The unit's public bonus is already resolved for overlaps, contact and
// disabled guards. Never infer the position or stance of a hidden source.
struct Cover {
    int value=0;
    bool wall=false,owner=false;
    explicit Cover(int actor){
        if(actor<0)return;
        value=int(readGame(UNIT,actor,PROTECTION));
        if(value<=0)return;
        int source=int(readGame(UNIT,actor,GUARD_SOURCE));
        owner=source==actor;
        wall=source>=0&&readGame(UNIT,source,GUARDING)==1;
    }
    void badge(int actor,float zoom)const{
        if(value<=0)return;
        // Centre the crest between the boot markers. Make room for a
        // damaged suit's condition tracks on the near side.
        rc=rx;rs=-ry;
        auto damaged=[&](int n,int max){return readGame(UNIT,actor,n)<readGame(UNIT,actor,max);};
        const bool bars=damaged(HP,MAX_HP)||damaged(HEAD_ARMOR,MAX_HEAD_ARMOR)||damaged(BODY_ARMOR,MAX_BODY_ARMOR);
        const float side=bars?-.48f:0,front=bars?.03f:.365f;
        ox+=side*rx+front*ry;
        oy+=front*rx-side*ry;
        modelScale=max2(.19f,min2(.52f,22/zoom));
        depthBias=-.013f;
        const Color ink=0x092128,mint=wall?0x64ffcf:0x5bc5b7;
        auto crest=[&](float k,Color color){
            auto p=[&](float x,float y){return V{x*k,y*k,0};};
            quad(p(-.39f,-.41f),p(.39f,-.41f),p(.35f,.2f),p(-.35f,.2f),color);
            tri(p(-.39f,-.41f),p(.39f,-.41f),p(0,-.54f),color);
            tri(p(-.35f,.2f),p(.35f,.2f),p(0,.58f),color);
            depthBias-=.00004f;
        };
        lum=.84f;
        crest(1.21f,ink);crest(1,mint);
        if(!wall)crest(.82f,ink);
        if(zoom<25||value>99)return;
        const Color text=wall?ink:0xe6fff9;
        if(value>=10)digit(value/10,-.142f,text);
        digit(value%10,value>=10?.142f:0,text);
    }
    void light(float time)const{
        if(!wall)return;
        // Each covered ally gets a low broken rim. The guard has a higher
        // cut-glass skirt. Leave the outer hex free for orders and danger.
        const float pulse=fsin(time*2.7f);
        const float h=(owner?.395f:.116f)+.03f*pulse;
        const Color tint=0x67ffdc;
        auto at=[&](int side,float t,float height){
            float radius=.672f+.17f*height;
            return blend(corner(side,radius,height),corner(side+1,radius,height),t);
        };
        auto stripe=[&](int i,float inset,float low,float high,int a,int b){
            if(countV>MAX_VERTS-6)return;
            Color rgb=rgba(tint,1)&0xffffff;
            auto emit=[&](float t,float z,int alpha){
                vertex(at(i,t,z),rgb|(unsigned(alpha)<<24));
            };
            emit(inset,low,a);emit(1-inset,low,a);emit(inset,high,b);
            emit(inset,high,b);emit(1-inset,low,a);emit(1-inset,high,b);
        };
        for(int i=0;i<6;i++){
            const float edge=owner?.036f:.146f;
            stripe(i,edge,.008f,h,10,owner?85:63);
            stripe(i,edge,h,h+.04f,219,186);
            if(owner)stripe(i,.19f,.047f,.084f,122,57);
        }
    }
};

// The same preview drives the odds in the order strip and this highlight.
// The core chooses between equal routes. Draw both legs to that exact tile.
struct Reach {
    int from=-1,via=-1,to=-1;
    explicit Reach(bool planning){
        if(!planning||readGame(GAME,0,AUTOMATIC)||readGame(GAME,0,OUTCOME)||
           actionInfo(REASON)!=READY||actionInfo(ACTION_TYPE)!=PIKE_REACH)return;
        from=int(actionInfo(FROM_CELL));to=int(actionInfo(AIM_CELL));
        int mid=int(actionInfo(REACH_CELL));
        if(mid>=0&&coord(mid,VISIBLE)==1&&coord(from,VISIBLE)==1&&coord(to,VISIBLE)==1)via=mid;
    }
    void mark(float zoom)const{
        constexpr Color shadow=0x291537,violet=0xb283ff;
        depthBias=-.0021f;
        stripe(.968f,.798f,.031f,shadow);
        stripe(.939f,.848f,.046f,violet);
        stripe(.815f,.789f,.048f,0xeeceff);
        const float k=max2(.71f,min2(1.39f,48/zoom));
        auto arrows=[&](int cell,float sign){
            const auto dir=motion::direction(motion::at(via),motion::at(cell));
            rc=dir.x;rs=dir.y;
            float dz=coord(cell,Y)-coord(via,Y);
            depthBias=-.0058f;
            for(int j=0;j<2;j++){
                float x=.866f+(j-.5f)*.213f*k;
                auto p=[&](float u,float v){
                    float t=x+u*sign*k;
                    return V{t,v*k,.08f+t*dz/1.73205f};
                };
                for(int s=-1;s<=1;s+=2){
                    quad(p(.207f,0),p(.029f,s*.214f),p(-.147f,s*.214f),p(.012f,0),shadow);
                    depthBias-=.00004f;
                    quad(p(.163f,0),p(.011f,s*.174f),p(-.079f,s*.174f),p(.058f,0),0xe5bcff);
                }
            }
        };
        arrows(from,-1);arrows(to,1);
    }
};
} // namespace roles
