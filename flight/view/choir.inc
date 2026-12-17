// Irt use the same head, walking rhythm and paired shell halves in the
// portrait and on deck. Each occupation grows a different set of fins.
namespace choir {
using namespace suits;
using wildlife::blade;
using wildlife::bulb;
constexpr Color dark=hide|0x102335,skin=pane|0x25a3a2,pearl=steel|0xb3ffe1,
    jade=steel|0x3fb6b5,iris=lamp|0xe5ffef,bone=gilt|0xffce88,ink=wool|0x2d3660;
static void model(wildlife::Track& track,int role,int id,float t,bool detail,float walk,float stride,const Gesture& g){
    const bool voice=role==CHOIR_VOICE,web=role==CHOIR_WEAVER;
    const Color dye=lamp|(voice?0xcd8eff:web?0xffb33e:0x45ffe0);
    const Color trim=voice?pane|0x7946b5:web?gilt|0xc76c29:steel|0x1b908b;
    const float phase=t*2.7f+id*1.53f;
    const float sway=.039f*fsin(phase);
    const float forward=.26f*g.send-.108f*g.wind-.14f*g.flinch;
    V centre={forward-.051f, .13f*g.dodge, (web?.85f:voice?1.09f:.96f)+sway-.11f*g.wind-.6f*g.fall-.08f*walk};
    Frame f=heading(centre,sway*.92f,.08f+walk*.16f+g.send*.41f-g.flinch*.52f+1.23f*g.fall);
    Section rings[]={{-.54f,.06f,.081f,ink},{-.27f,.15f,.17f,dark},
        {-.14f,.22f,.211f,trim},{-.076f,.228f,.23f,dye},{.079f,.235f,.24f,skin},{.19f,.17f,.17f,jade}};
    loft(f,rings,8);
    for(int s=-1;s<=1;s+=2){
        // Two pairs of articulated legs fold under the mantle. The short
        // opposing legs carry the trunk during each returning stroke.
        for(int p=-1;p<=1;p+=2){
            const wildlife::Step step(2*stride+(s==p?PI:0),walk);
            V root=f.at(.061f*p,.126f*s,-.2f);
            V toe={.301f*p+step.x,.286f*s,.015f+.188f*step.z};
            V knee=sumV(blend(root,toe,.51f),{.125f*p,.211f*s,.032f});
            flute(root,knee,.088f,.061f,trim,5);
            flute(knee,toe,.073f,.018f,dark,5);
            blade(knee,toe,{.042f,0,0},{0,.051f,0},jade,pearl);
            bulb(heading(knee,0),.059f,.064f,.061f,dye);
            track.plant(toe);
        }
        // Paired ribbon tails and the rear arc of the mantle.
        blade(f.at(.08f,.106f*s,.16f),f.at(-.48f,(.33f+sway)*s,-.41f),
            mul(f.y,.148f),mul(f.z,.125f),jade,ink);
        V root=f.at(-.134f,.145f*s,.1f);
        for(int i=1;i<=5;++i){
            V q=f.at(-.17f-.086f*i,(.21f+.066f*fsin(phase-i*.59f))*s,
                     .07f-.111f*i+.068f*fsin(phase-i*.66f));
            flute(root,q,.026f,.018f,i==5?dye:pearl);
            root=q;
        }
    }
    const Frame head=f.move(.058f,0,.302f);
    bulb(head,.228f,.275f,.27f,dark,10,true);
    for(int s=-1;s<=1;s+=2){
        // Recessed paired eye wells under a sweeping cheek plate.
        blade(head.at(.035f,0,.245f),head.at(.053f,s*.463f,.119f),
              mul(head.x,.204f),mul(head.z,.122f),skin,pearl);
        blade(head.at(.141f,.199f*s,.063f),head.at(.17f,.093f*s,-.296f),
              mul(head.y,.069f),mul(head.x,.044f),jade,pearl);
        bulb(head.move(.194f,.124f*s,.012f),.042f,.077f,.036f,iris,8,true);
        bulb(head.move(.234f,.124f*s,.013f),.018f,.018f,.029f,dark);
        if(detail)bulb(head.move(.25f,.131f*s,.027f),.007f,.007f,.008f,iris);
        for(int n=0;n<3;++n){
            const float m=fsin(phase+n*.51f);
            const float width=voice?.526f:web?.38f:.44f;
            V start=head.at(-.02f,.156f*s,.146f-.051f*n);
            V q=head.at(-.326f-.105f*n,s*(width+.071f*n),.15f-.119f*n+.054f*m);
            blade(start,q,mul(head.z,.098f),mul(head.x,.07f),trim,n?skin:pearl);
            flute(q,sumV(q,{-.085f,0,.067f*m}),.024f,.008f,dye);
        }
    }
    blade(head.at(.212f,0,-.055f),head.at(.171f,0,.308f),mul(head.y,.076f),mul(head.x,.061f),dye,dye);
    blade(head.at(.226f,0,-.04f),head.at(.236f,0,-.171f),mul(head.y,.03f),mul(head.x,.036f),pearl,trim);
    if(voice){
        // Suspended sounding ring behind the crown, beating as it fires.
        for(int i=0;i<24;++i){
            auto radial=[&](int j,float r){
                float a=j*PI/12;
                return head.at(-.207f+.08f*fcos(a),r*fcos(a),r*fsin(a));
            };
            float r=.488f+sway+.151f*g.send;
            V q=radial(i,r);
            flute(q,radial(i+1,r),.039f,.034f,i%6?dye:pearl,5);
            if(i%3==0)blade(q,radial(i,r+.116f),{.076f,0,0},{0,.046f,.039f},trim,iris);
        }
        for(int i=-1;i<=1;++i){
            V resonator=f.at(.427f+.16f*g.send,.201f*i,-.063f+.086f*fsin(phase+i));
            flute(f.at(.102f,.124f*i,.071f),resonator,.064f,.037f,pearl);
            bulb(heading(resonator,0),.071f,.072f,.096f,dye,6,true);
        }
    }else if(web){
        // A pair of forked shuttles with luminous silk drawn between
        // their tips. The curve straightens at the committed pull.
        for(int s=-1;s<=1;s+=2){
            V a=f.at(.023f,.17f*s,.057f),b=f.at(.301f,.456f*s,-.156f+sway*s);
            flute(a,b,.114f,.081f,trim);
            V p=f.at(.728f+.26f*g.send,s*(.431f-.22f*g.send),.132f);
            blade(b,p,{0,.114f,0},{0,0,.077f},trim,bone);
            V last=p;
            for(int i=1;i<=7;++i){
                const float v=i/7.f;
                V q=f.at(.716f-.92f*v+.25f*g.send*(1-v),s*(.451f+.26f*fsin(v*PI)-.209f*g.send),
                         .137f+.31f*v-.337f*fsin(PI*v)*(1-g.send));
                flute(last,q,.024f,.022f,dye);
                last=q;
            }
            blade(f.at(-.212f,.06f*s,-.12f),last,{.088f,0,0},{0,.095f,0},trim,bone);
        }
    }else{
        // Two ribbed shields fold in towards the beak when guarding.
        const bool closed=readGame(UNIT,id,GUARDING)>0;
        for(int s=-1;s<=1;s+=2){
            V base=f.at(.298f+g.send*.19f,.196f*s,-.107f);
            V tip=f.at(.062f+g.send*.41f,(closed?.63f:.759f)*s,.357f+g.brace*.105f);
            for(int i=0;i<4;i++){
                V a=offset(base,f.z,.134f*i-.295f),b=offset(tip,f.z,.137f*i-.351f);
                blade(a,b,mul(f.x,.159f),mul(f.z,.178f),i==3?pearl:jade,i%2?trim:ink);
                flute(offset(a,f.x,.064f),offset(blend(a,b,.43f),f.x,.16f),.019f,.029f,i%2?dye:pearl);
            }
            blade(base,f.at(.526f,.221f*s,-.473f),mul(f.x,.127f),mul(f.y,.166f),jade,pearl);
        }
    }
}
}
