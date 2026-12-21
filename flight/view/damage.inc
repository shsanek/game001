// The strip stays on the near edge of a damaged suit's base at every yaw.
// Helmet and body have independent tracks above the shared health bar.
static void condition(int actor,float zoom,const motion::Play &play){
    auto fraction=[&](int key,int maximum){
        float capacity=float(readGame(UNIT,actor,maximum));
        return capacity>0?(float(readGame(UNIT,actor,key))+play.pending(actor,key))/capacity:1;
    };
    float hp=fraction(HP,MAX_HP);
    float head=fraction(HEAD_ARMOR,MAX_HEAD_ARMOR);
    float body=fraction(BODY_ARMOR,MAX_BODY_ARMOR);
    if(hp==1&&head==1&&body==1)return;
    const float w=zoom<29?1.12f:zoom>45?.72f:32.4f/zoom;
    rc=rx;rs=-ry;
    // Keep an adjacent figure on a raised tile from occluding the gauges.
    depthBias=-.014f;
    const float y=.55f;
    tile(0,y,.008f,1.08f*w,.277f*w,0x0b1628);
    auto bar=[&](float left,float top,float length,float f,Color c){
        tile((left+length*.5f)*w,y+top*w,.012f,length*w,.087f*w,0x33465a);
        if(f>0)tile((left+length*f*.5f)*w,y+top*w,.018f,length*f*w,.087f*w,c);
    };
    bar(-.5f,-.062f,.37f,head,0xb4eaff);
    bar(-.08f,-.062f,.58f,body,0x62c7ff);
    bar(-.5f,.062f,1,hp,0x56f5ab);
}

namespace motion {
// Fixed-size, screen-facing counters. A blue shield and a red cross
// distinguish plating from vitality even when only one track changes.
static void counter(const Beat &b,float zoom){
    const float age=b.since();
    if(age<0||age>=.79f)return;
    const float scale=min2(2.64f,max2(.31f,35/zoom))*ramp(.79f,.67f,age);
    const Color cold=0x75d9ff,warm=0xff907d;
    origin(b.target.x,b.target.y,b.target.z+1.79f+age*.83f);
    rc=rx;rs=-ry;
    depthBias=-.025f;
    modelScale=scale;
    // Keep the bottom clear of tall helmets even at overview zoom.
    oz+=.39f*scale;
    auto label=[](float w){
        tile(0,0,0,w,.74f,0x101929);
        tile(0,-.331f,.01f,w-.06f,.034f,0x638497);
    };
    if(b.hit){
        label(2.84f);
        auto value=[](float x,int n,Color c){
            tile(x-(n>=100?.41f:.31f),0,.022f,.146f,.059f,c);
            if(n>=100)digit(n/100%10,x-.21f,c);
            if(n>=10)digit(n/10%10,x-.005f,c);
            digit(n%10,x+(n>=10?.258f:.12f),c);
        };
        // Shift the sign for three digits.
        value(-.53f,b.armor,cold);value(.91f,b.hp,warm);
        quad({-1.34f,-.176f,.02f},{-1.05f,-.176f,.02f},{-1.06f,.061f,.02f},{-1.33f,.061f,.02f},cold);
        tri({-1.33f,.061f,.02f},{-1.194f,.234f,.02f},{-1.06f,.061f,.02f},cold);
        tile(.122f,0,.02f,.30f,.115f,warm);tile(.122f,0,.02f,.105f,.384f,warm);
        return;
    }
    // A compact Cyrillic readout stays with its actual hex even when
    // the camera is rotating or the player closes the journal.
    const bool miss=b.miss();
    label(miss?1.95f:2.79f);
    const Color c=miss?0xfff0cc:0xffbd63;
    for(int i=0;i<(miss?4:6);i++){
        const char letter=(miss?"MIMO":"POMEXA")[i];
        float x=.432f*(i-(miss?1.5f:2.5f));
        auto line=[&](float a,float h,float d,float k){
            float dx=d-a,dy=k-h,f=.033f/fsqrt(dx*dx+dy*dy);
            float u=f*dy,v=-f*dx;
            quad({x+a+u,h+v,.03f},{x+a-u,h-v,.03f},{x+d-u,k-v,.03f},{x+d+u,k+v,.03f},c);
        };
        if(letter!='X'&&letter!='A'){
            line(-.13f,-.22f,-.13f,.22f);
            if(letter!='E')line(.13f,-.22f,.13f,.22f);
            if(letter=='P'||letter=='O'||letter=='E')line(-.15f,-.20f,.15f,-.20f);
            if(letter=='O'||letter=='E')line(-.15f,.20f,.15f,.20f);
            if(letter=='E')line(-.13f,0,.093f,0);
            if(letter=='I')line(-.13f,.19f,.13f,-.19f);
            if(letter=='M'){line(-.13f,-.20f,0,.07f);line(.13f,-.20f,0,.07f);}
        }else if(letter=='X'){
            line(-.144f,-.22f,.144f,.22f);line(.144f,-.22f,-.144f,.22f);
        }else{
            line(-.15f,.22f,0,-.22f);line(0,-.22f,.15f,.22f);line(-.095f,.07f,.095f,.07f);
        }
    }
}
static void halo(V p,float r,Color color,int strength){
    if(strength>0)ship::halo(p.x,p.y,p.z,r,color,strength);
}
static void orbit(V p,V side,float radius,float phase,float width,Color color){
    auto pt=[&](float a,float r){
        V v=offset(p,side,r*fcos(a));v.z+=r*fsin(a);return v;
    };
    for(int i=0;i<24;i++){
        if(i%8==7)continue;
        float a=phase+i*PI/12,b=a+PI/12;
        quad(pt(a,radius),pt(b,radius),pt(b,radius-width),pt(a,radius-width),color);
    }
}
#include "module-fx.inc"
#include "wildlife-fx.inc"
static void contact(const Beat &b,bool lights,float size){
    if(b.kind==ARC)return arc(b,lights,size);
    // A tilted crescent unfurls from the turning glove. The outside edge
    // catches the light first, then the narrow wake peels away.
    float u=sites::clip((b.t-b.launch+.06f)/.22f);
    float fade=ramp(.21f,.03f,b.since());
    if(u<=0||fade<=0)return;
    auto point=[&](float v,float inset){
        float a=1.48f-2.31f*v;
        float r=.61f+.88f*fsin(v*PI*.72f)-inset;
        V p=offset(offset(b.source,b.axis,r*fcos(a)),b.side,r*fsin(a));
        p.z+=1.38f-.51f*v+.14f*fsin(a);
        return p;
    };
    float tail=max2(0,u-.69f*fade);
    for(int i=0;i<20;i++){
        float f=i*.05f;
        float v=tail+f*(u-tail),next=v+(u-tail)*.05f;
        V a=point(v,0),d=point(next,0);
        if(lights){
            halo(a,.49f*size,b.color(),int(fade*(13+34*f)));
            continue;
        }
        float width=fade*size*(.018f+.178f*fsin(f*PI*.83f));
        quad(a,d,point(next,width),point(v,width),b.color());
        rod(a,d,.025f*size*fade,0xfffcdb,4);
        if(i%4)rod(point(v,.24f),point(next,.24f),.012f*fade,0x6ad8ff,3);
    }
}
static void flight(const Beat &b,bool lights,float size){
    float age=b.since();
    if(b.t<b.launch||age>.18f)return;
    const float progress=sites::clip((b.t-b.launch)/(b.arrival-b.launch));
    const float fade=ramp(.18f,0,age);
    const bool focus=b.focus();
    V a=b.scatter?b.source:b.hand,d=b.end();
    if(itemskills::spread(b.type)){
        // One simultaneous burst. A screened ray ends below the target.
        if(b.screened){d=blend(a,d,.61f);d.z=b.target.z+.53f;}
        for(int j=-2;j<=2;j++){
            const float s=j*(b.type==BEAM_LANE?.054f:.121f);
            V tip=offset(d,b.side,s);
            tip.z+=.11f*fsin(5.f*j+b.cell);
            const auto head=blend(a,tip,progress);
            if(lights)halo(head,.36f*size,b.color(),int(102*fade));
            else{
                rod(blend(a,tip,sites::max2(0,progress-.46f)),head,.023f*size*fade,b.color(),4);
                const float r=.048f*size*fade;
                ball(head.x,head.y,head.z,r,r,r,0xfffaeb,4);
            }
        }
        return;
    }
    if(b.kind==COIL)return induction(b,lights,size,a,d,progress,fade);
    float length=fsqrt(dot(sub(d,a),sub(d,a)));
    V head=blend(a,d,progress);
    Color color=b.color();
    if(lights){
        halo(head,.81f*size,color,int(102*fade));
        halo(head,.28f*size,0xffffff,int(139*fade));
    }else{
        float r=fade*size*(focus?.095f:.13f);
        ball(head.x,head.y,head.z,r,r,r,0xf5ffff,8);
        if(focus)orbit(head,b.side,2.1f*r,progress*PI,.31f*r,color);
        else diamond(head,b,2.3f*r,color);
    }
    if(progress<.002f)return;
    int n=int(length*3.1f)+8;
    for(int i=0;i<n;i++){
        float u=progress*i/n,v=progress*(i+1)/n;
        V p=blend(a,d,u),q=blend(a,d,v);
        float tail=(progress-u)*length;
        float pulse=ramp(2.83f,0,tail);
        float strength=fade*(focus?.88f:.19f+.81f*pulse);
        if(lights){
            halo(p,size*(focus?.48f:.44f),color,int((focus?72:41)*strength));
            continue;
        }
        rod(p,q,(focus?.032f:.056f)*size*strength,0xfeffff,4);
        for(int s=-1;s<=1;s+=2){
            auto winding=[&](V at,float x){
                float phase=length*x*3.18f-b.t*14;
                float r=s*(focus?.142f:.057f)*size*strength;
                at.z+=r*fsin(phase);
                return offset(at,b.side,r*fcos(phase));
            };
            rod(winding(p,u),winding(q,v),size*strength*.024f,color,4);
        }
    }
    if(focus&&!lights)for(float t=.24f;t<progress*length;t+=1.37f){
        orbit(blend(a,d,t/length),b.side,size*.217f*fade,t+b.t*8,.029f*size*fade,color);
    }
}
static void effect(const Beat &b,float zoom,bool lights){
    if(b.t<0||b.since()>.79f)return;
    float size=min2(1.86f,max2(.88f,42/zoom));
    origin();
    lum=1.17f;
    const float hit=b.since();
    if(b.seen&&b.species)natural(b,lights,size);
    else if(b.seen){
        if(!b.scatter&&!b.secondary){
            // A ring under the caster and a moving spark in the gauntlet
            // make the source clear even when it is not the active suit.
            float fade=ramp(.23f,-.012f,hit);
            if(!lights&&fade>0){
                origin(b.source.x,b.source.y,b.source.z+.057f,3*b.t);
                depthBias=-.00147f;
                ring(.674f,0,b.color(),30,.071f*fade,true);
                origin();
                lum=1.17f;
            }
            float power=ramp(0,b.launch-.025f,b.t)*ramp(b.launch+.17f,b.launch,b.t);
            if(power>0){
                float r=size*power*(b.focus()?.204f:.123f);
                if(lights){
                    halo(b.hand,4.7f*r,b.color(),b.kind==ARC?65:143);
                    halo(b.hand,1.8f*r,0xf8ffff,143);
                }else {
                    ball(b.hand.x,b.hand.y,b.hand.z,r,r,r,0xfffcee,7);
                    if(b.kind==DUPLEX)diamond(b.hand,b,r*1.84f,b.color());
                    else if(b.kind!=ARC)orbit(b.hand,b.side,r*1.82f,b.t*9,.039f*power,b.color());
                    if(b.focus())orbit(b.hand,b.side,r*2.35f,-b.t*11,.038f*power,b.color());
                }
            }
        }
        if(b.stance){
            float fade=ramp(.43f,0,hit);
            if(!lights&&fade>0)orbit(b.hand,{1,0,0},.26f*size,b.t*7,.037f*fade,b.color());
            return;
        }
        if(itemskills::pull(b.type)){
            // Carry the tether through the committed one-hex displacement.
            const float u=ramp(b.launch,b.arrival,b.t),fade=ramp(.36f,.15f,hit);
            if(u>0&&fade>0){
                V endpoint=b.end();
                if(b.pushed>=0)endpoint=sumV(endpoint,mul(sub(at(b.pushed),b.target),ramp(.01f,.36f,hit)));
                V tip=blend(b.hand,endpoint,u);
                if(lights)halo(tip,.53f*size,b.color(),int(fade*81));
                else{
                    rod(b.hand,tip,.027f*fade*size,b.color(),5);
                    for(int i=0;i<5;i++){
                        float v=.08f+i*.17f;
                        rod(blend(b.hand,tip,v),blend(b.hand,tip,v+.08f),.034f*fade*size,0xffe6c6,5);
                    }
                    orbit(tip,b.side,.29f*size,hit*8,.043f*fade,b.color());
                }
            }
        }else if(b.near())contact(b,lights,size);
        else flight(b,lights,size);
    }
    if(hit<0||b.stance||b.drum)return;
    if(b.pushed>=0){
        if(!lights&&hit<.36f&&coord(b.pushed,VISIBLE)==1){
            V centre=blend(b.target,at(b.pushed),ramp(.01f,.36f,hit));
            centre.z+=.81f;
            orbit(centre,b.side,.49f*size,hit*6,.045f*ramp(.36f,.11f,hit),b.color());
        }
        return;
    }
    if(!lights&&b.hit&&hit<.47f&&b.type==IRT_CHORD){
        const float k=ramp(0,.47f,hit);
        origin(b.target.x,b.target.y,b.target.z+.17f);
        ring(.36f+1.64f*k,.19f,b.color(),32,.074f*(1-k),true);
        ring(.17f+1.48f*k,.36f,b.color(),32,.054f*(1-k),true);
        origin();
    }
    if(!lights&&b.hit&&hit<.41f&&(b.type==MINE_CHIP||b.type==DECK_TRIP)){
        const float k=ramp(0,.41f,hit);
        V p=b.end();
        if(b.type==MINE_CHIP){
            for(int j=0;j<6;j++){
                const float a=j*PI/3;
                V q=offset(p,b.side,(.21f+.52f*k)*fcos(a));
                q.z+=.78f*k-.98f*k*k+.35f*fsin(a)*k;
                diamond(q,b,.078f*size*(1-k),b.color());
            }
        }else{
            for(int s=-1;s<=1;s+=2){
                V q=p;q.z+=s*.51f*k;
                orbit(q,b.side,size*(.58f-.41f*k),s*9*k,.042f*size*(1-k),b.color());
            }
        }
    }
    if(!lights&&b.stunned&&hit<.65f){
        V p=b.target;p.z+=1.58f;
        orbit(p,b.side,.27f*size,hit*8,.033f*ramp(.65f,.3f,hit),0xffbd63);
    }
    if(b.miss()){
        if(!b.species)trail(b,size,lights);
    }else if(b.prey)shed(b,lights,size);
    else impact(b,lights,size);
    if(!lights)counter(b,zoom);
}
} // namespace motion
