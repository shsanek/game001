// Port workwear leaves the face open. Wrapped cloth, a reclaimed visor and
// padded goggles each sit at a different height on the same head.
static void fabricCap(const Frame &f,const Livery &l){
    int kind=l.kit.helmet.kind;
    bool peak=kind==HELM_2,wrap=kind==HELM_3;
    Color dye=l.cap,band=wrap?wool|0x303731:peak?wool|0x48342d:wool|0x544238;
    float tilt=peak?.016f:wrap?-.018f:.007f;
    const Section knit[]={
        {-.088f,.061f,.09f,band,-.058f},{.021f,.076f,.111f,dye,-.041f},
        {.057f,.112f,.108f,band,-.003f,0,-.013f,tilt},
        {.071f,.121f,.113f,dye,-.002f,0,-.011f,tilt},
        {.097f,.116f,.111f,band,-.004f,0,-.017f,tilt},
        {.119f,.097f,.094f,dye,-.008f,0,-.011f},
        {peak?.136f:wrap?.159f:.175f,.071f,.064f,dye,-.027f,peak?.024f:-.018f,.012f,tilt}};
    loft(f,knit,l.detail?12:8);
    if(l.detail&&!l.pirate){
        // A contrasting darn, held down with coarse thread.
        auto p=[&](float u,float v,float bump=0.f){
            float y=-.031f+.038f*u;
            return f.at(.111f-.033f*u*u-.015f*v+bump,y,.114f+.024f*v-.009f*u);
        };
        panel(p(-1,-1),p(1,-1),p(1,1),p(-1,1),wool|0x974035);
        for(int i=-1;i<=1;i+=2)for(int j=0;j<3;j++){
            float u=.52f*j-.55f;
            flute(p(u,.67f*i,.009f),p(u+.219f,1.19f*i,.009f),.002f,.003f,tape);
        }
    }
    if(peak){
        // Folded sun peak with two lengths of improvised edging.
        for(int s=-1;s<=1;s+=2){
            V a=f.at(.163f,0,.048f),b=f.at(.14f,s*.088f,.045f);
            panel(f.at(.069f,s*.087f,.056f),b,a,f.at(.107f,0,.065f),dye);
            flute(a,b,.006f,.004f,strap);
            block(f.move(.004f,s*.098f,.011f),.039f,.016f,.038f,band);
        }
        patch(f.move(.115f,0,.085f),.04f,.019f,l.detail,tape);
    }else if(wrap){
        const Section mask[]={{-.119f,.101f,.081f,band,.011f},
            {-.082f,.112f,.099f,dye,.009f,0,0,.013f},{-.063f,.12f,.1f,band,.006f,0,.015f},
            {-.047f,.118f,.101f,dye,.008f,0,.031f,-.008f}};
        loft(f,mask,10);
        for(int s=-1;s<=1;s+=2){
            auto socket=f.move(.093f,s*.045f,l.pirate?.055f:.084f);
            Frame optic={socket.p,f.y,f.z,f.x};
            const Section glass[]={{-.032f,.054f,.045f,oil},{.023f,.047f,.04f,black},
                {.026f,.045f,.039f,bronze},{.027f,.036f,.031f,pane|0x334341}};
            loft(optic,glass,8);
        }
    }else{
        patch(f.move(.109f,-.043f,.068f),.029f,.018f,l.detail,wool|0xa58e74);
        if(l.detail)for(int j=-4;j<=4;j++){
            float y=j*.021f,x=.12f-.00189f*j*j;
            flute(f.at(x,y,.055f),f.at(x-.005f,y,.081f),.0025f,.001f,dye);
        }
    }
    scuff(f.move(wrap?.126f:.118f,0,wrap?-.062f:.074f),l.kit.helmet,l.detail);
}
// A segmented curved windscreen follows the brow without clipping the
// eyes. The stepped lower edge slopes away to expose the wearer's jaw.
static void canopy(const Frame &f,const Livery &l,float bottom,float top,Color glass,bool enclosed){
    const GearPart &piece=l.kit.helmet;
    Color signal=piece.broken()?iron:l.pirate?lamp|0xc8713b:lamp|0x5ea7b0;
    for(int s=-1;s<=1;s+=2)for(int j=0;j<4;j++){
        auto v=[&](int i,float z,float inset=0.f){
            float a=.31416f*i;
            return f.at((.158f-inset)*fcos(a),(.135f-inset)*fsin(a)*s,z+.012f*fsin(a));
        };
        const bool swept=piece.kind==HELM_9||piece.kind==HELM_10;
        auto chin=[&](int i){return v(i,bottom+(swept?.003f*i*i:0));};
        V a=chin(j),b=chin(j+1),c=v(j+1,top),d=v(j,top);
        panel(a,b,c,d,piece.broken()?oil:glass);
        panel(d,c,v(j+1,top+.018f,.029f),v(j,top+.018f,.029f),l.cap);
        flute(a,b,.005f,.005f,rubber);
        if(enclosed){
            panel(a,b,v(j+1,bottom-.03f,.027f),v(j,bottom-.03f,.027f),j==3?l.cap:oil);
            if(l.detail||j==2){
                V left=v(j,top-.009f,-.002f),right=v(j+1,top-.009f,-.002f);
                flute(left,right,.0025f,.0025f,j==2?signal:slate);
                if(swept&&j>=2){
                    V p=v(j,top-.025f,-.003f);
                    flute(p,v(j+1,top-.025f,-.003f),.003f,.003f,j==2?signal:iron);
                }
            }
        }
    }
    scuff(f.move(.157f,.014f,(bottom+top)*.5f),piece,l.detail);
}
static void pressureCap(const Frame &f,const Livery &l){
    const auto &piece=l.kit.helmet;
    int kind=piece.kind;
    const bool sealed=piece.finish()==3;
    const bool ring=kind==HELM_6,bulb=kind==HELM_5,polar=kind==HELM_8,
               sensor=kind==HELM_9,zenith=kind==HELM_10;
    Color edge=sealed?steel|0x687781:iron;
    Color signal=piece.broken()?iron:l.pirate?lamp|0xc77137:lamp|0x629ca7;
    float span=sealed?.142f:bulb?.129f:.117f;
    float height=polar?.179f:ring?.132f:zenith?.171f:.153f;
    const Section dome[]={
        {sealed?-.13f:-.084f,.082f,span*.78f,rubber,-.059f},
        {.013f,.097f,span,l.cap,-.051f},{.055f,.145f,span,oil,-.004f},
        {.083f,.147f,span+.004f,ring?edge:zenith?oil:l.cap,-.004f},
        {height-.027f,.129f,span*.89f,kind==HELM_7?rubber:l.cap,-.012f},
        {height,bulb?.056f:.09f,span*(bulb?.43f:.59f),l.cap,-.014f}};
    loft(f,dome,l.detail?12:8);
    for(int s=-1;s<=1;s+=2){
        auto ear=f.move(-.023f,s*(span-.008f),-.007f);
        if(polar||sensor||kind==HELM_4){
            // Comms pads, with a telescoped lens on one side of the sensor rig.
            Frame axis={ear.p,f.x,f.z,mul(f.y,s)};
            const Section pad[]={{-.027f,.077f,.083f,oil},{.018f,.076f,.079f,rubber},
                {.026f,.065f,.071f,l.cap},{.031f,.04f,.044f,edge}};
            loft(axis,pad,l.detail?10:6);
            if(sensor&&s<0){
                block(f.move(.067f,-.13f,.051f),.085f,.029f,.033f,oil);
                block(f.move(.154f,-.13f,.051f),.007f,.019f,.017f,signal);
            }
        }else{
            block(ear,.051f,.023f,.06f,rubber);
            block(ear.move(.012f,.02f*s,.008f),.041f,.009f,.051f,l.cap);
        }
        if(sealed||kind==HELM_7){
            V a=f.at(.001f,s*.122f,.049f),b=f.at(.082f,s*.102f,-.066f);
            flute(a,b,.025f,.016f,l.cap,5);
            flute(b,f.at(.103f,s*.062f,-.11f),.02f,.016f,edge);
            if(l.detail)block(ear.move(.054f,.017f*s,.002f),.005f,.007f,.022f,signal);
        }
        if(zenith||kind==HELM_4)
            block(f.move(-.009f,.048f*s,height),.079f,.012f,.005f,zenith?steel|0x978568:oil);
        if(sealed&&l.detail){
            V anchor=f.at(.103f,s*.088f,height-.047f);
            flute(anchor,f.at(.034f,s*.098f,height-.016f),.009f,.008f,oil);
            block(ear.move(-.018f,s*.03f,.003f),.015f,.005f,.036f,oil);
            for(int i=-1;i<=1;i++)block(ear.move(-.018f,s*.036f,i*.019f),.01f,.003f,.004f,i?edge:signal);
        }
    }
    if(sealed&&!l.pirate&&!piece.broken()){
        for(int s=-1;s<=1;s+=2){
            V a=f.at(.143f,0,.109f),b=f.at(.109f,s*.099f,.119f);
            V c=f.at(.029f,s*.14f,.081f);
            flute(a,b,.008f,.006f,thread);
            flute(b,c,.006f,.009f,brass);
            if(l.detail)face(a,b,f.at(.107f,s*.068f,.145f),s<0?brass:bronze);
        }
    }
    if(ring){
        const Section rim[]={{.064f,.172f,.164f,oil},{.068f,.174f,.167f,signal},
            {.084f,.174f,.167f,l.cap},{.092f,.127f,.123f,edge}};
        loft(f,rim,12);
        scuff(f.move(.174f,0,.074f),piece,l.detail);
    }else if(kind==HELM_4){
        block(f.move(.122f,0,.07f),.024f,.077f,.022f,oil);
        block(f.move(.149f,-.026f,.073f),.006f,.039f,.005f,signal);
        scuff(f.move(.153f,0,.067f),piece,l.detail);
    }else{
        Color glass=bulb?0x28504c:polar?0x152939:sensor?0x442d22:zenith?0x11232a:0x353448;
        canopy(f,l,polar?-.073f:sensor?-.027f:zenith?-.085f:bulb?.036f:-.014f,
               zenith?.097f:.072f,pane|glass,sealed);
    }
    if(zenith||sensor){
        const Section seal[]={{-.135f,.108f,.109f,rubber},{-.111f,.139f,.115f,edge},
            {-.093f,.138f,.12f,l.cap,0,0,.015f}};
        loft(f,seal,10,false);
        for(int i=0;i<3;i++)block(f.move(.137f,-.012f+i*.012f,-.098f),.004f,.003f,.009f,oil);
    }
    if(polar||zenith){
        block(f.move(.113f,0,height-.051f),.013f,.051f,.016f,oil);
        block(f.move(.128f,0,height-.048f),.003f,.022f,.005f,zenith?steel|0xab906c:signal);
    }
}
