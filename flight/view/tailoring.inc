// Fixed points are in shoulder space, with the waist at -.32. Reinforcing
// folds and their shadows stay together through every pose.
static void canvasCoat(const Frame &f,const Livery &l){
    const auto &piece=l.kit.suit;
    bool thin=piece.kind==SUIT_1,quilt=piece.kind==SUIT_3;
    Color fabric=l.shell,fold=l.pad;
    if(quilt){
        // Three compressed layers and a loose rolled collar.
        for(int i=0;i<3;i++){
            const Section rib[]={{-.058f,.144f,.177f,fold},{-.051f,.153f,.196f,fold},
                {.009f,.159f,.198f,fabric},{.024f,.142f,.181f,fabric}};
            loft(f.move(0,0,-.214f+.083f*i),rib,l.detail?10:6,false);
        }
        const Section collar[]={{-.014f,.166f,.201f,fold},{.021f,.164f,.197f,fabric},
            {.068f,.145f,.159f,fold,0,0,-.045f,.021f},{.097f,.121f,.153f,fabric,-.017f,0,-.043f}};
        loft(f,collar,10);
        block(f.move(.16f,-.044f,-.135f),.007f,.009f,.146f,black);
        block(f.move(.17f,-.043f,-.069f),.005f,.016f,.017f,bronze);
    }else{
        // A diagonal closure with a hanging flap, or two recycled panels.
        for(int s=-1;s<=1;s+=2){
            const auto v=[&](float x,float y,float z){return f.at(x,y*s,z);};
            Color lapel=thin?fold:s<0?fabric:strap;
            V a=v(.143f,.012f,thin?-.153f:-.058f),b=v(.061f,.148f,.043f);
            V c=v(.156f,.029f,-.28f);
            panel(a,b,v(.096f,.137f,-.133f),c,lapel);
            face(a,b,v(.117f,.032f,.037f),thin?fabric:fold);
            if(thin)face(c,v(.116f,.099f,-.31f),v(.153f,.061f,-.451f),lapel);
            else{
                block(f.move(.136f,.09f*s,-.191f),.015f,.056f,.063f,fold);
                block(f.move(.15f,.09f*s,-.147f),.012f,.056f,.021f,l.stripe);
                for(int j=0;j<3;j++)
                    face(v(.128f,.042f*j,-.45f),v(.109f,.042f*j+.04f,-.463f),
                         v(.133f,.042f*j,-.524f-.038f*jitter(j+11*s)),fabric);
            }
        }
        if(thin){
            const Section wrap[]={{-.032f,.142f,.132f,fold},
                {.021f,.167f,.146f,l.stripe,0,0,-.026f,.018f},{.05f,.122f,.12f,fold}};
            loft(f,wrap,8);
            patch(f.move(.133f,-.104f,-.119f),.041f,.031f,l.detail,wool|0x503b38);
        }else{
            flute(f.at(.16f,.121f,.015f),f.at(.167f,-.08f,-.345f),.018f,.015f,strap);
            patch(f.move(.142f,.083f,-.056f),.039f,.046f,l.detail,wool|0x8e7855);
        }
    }
    patch(f.move(-.141f,.071f,-.092f),.064f,.052f,l.detail,fold);
    if(piece.damaged())patch(f.move(.168f,.071f,-.163f),.039f,.041f,l.detail,tape);
    scuff(f.move(.168f,.066f,-.168f),piece,l.detail);
}
static void pressureSuit(const Frame &f,const Livery &l){
    const auto &piece=l.kit.suit;
    const int kind=piece.kind;
    bool heavy=piece.finish()==3;
    bool layer=kind==SUIT_4,reef=kind==SUIT_5,bark=kind==SUIT_6,
        rock=kind==SUIT_7,basalt=kind==SUIT_8,mono=kind==SUIT_9,titan=kind==SUIT_10;
    Color shell=l.shell,lit=piece.broken()?iron:l.light;
    Color trim=piece.broken()?rubber:l.stripe;
    float spread=titan?.238f:mono?.222f:.205f;
    // The overlap of each diagonal plate falls below the ribs. It follows
    // the chest instead of being a rectangle perpendicular to the viewer.
    const Section gasket[]={{-.308f,.147f,.174f,oil},{-.249f,.146f,.176f,l.pad},
        {-.192f,.157f,.187f,oil},{-.141f,.166f,.201f,l.pad}};
    loft(f,gasket,8,false);
    const Section shellTop[]={{-.231f,.15f,.179f,l.pad},
        {-.207f,.169f,.192f,shell,0,0,0,layer?.04f:0},
        {-.093f,.172f,spread,shell},{-.009f,.161f,spread,l.pad},
        {.027f,.137f,.182f,shell},{heavy?.07f:.048f,.126f,.151f,trim,0,0,-.017f}};
    loft(f,shellTop,l.detail?12:8);
    if(layer||basalt){
        for(int j=0;j<(layer?2:3);j++){
            auto row=f.move(.009f,0,-.12f+.064f*j);
            const Section fold[]={{-.06f,.169f,.197f,l.pad},{-.053f,.177f,.212f,oil,0,0,-.012f,.031f},
                {-.013f,.166f,.196f,shell,0,0,-.017f,.031f}};
            loft(row,fold,l.detail?10:6,false);
        }
        if(basalt)block(f.move(.183f,-.081f,-.084f),.009f,.016f,.059f,trim);
    }else if(reef||mono){
        for(int s=-1;s<=1;s+=2){
            V a=f.at(.092f,s*.181f,.012f),b=f.at(.181f,s*.035f,-.078f);
            V c=f.at(.184f,s*.026f,-.191f);
            panel(a,b,c,f.at(.146f,s*.116f,-.177f),mono?l.pad:shell);
            flute(a,b,.009f,.008f,trim);
            flute(b,c,.01f,.009f,oil);
        }
        if(mono){
            block(f.move(.185f,0,-.086f),.012f,.02f,.123f,oil);
            block(f.move(.198f,0,-.054f),.004f,.003f,.053f,lit);
        }
    }else{
        // Insulated buckle, square maintenance panel, or split ceramic yoke.
        for(int s=-1;s<=1;s+=2){
            V outer=f.at(.094f,s*.186f,-.07f),point=f.at(.191f,s*.015f,-.079f);
            V top=f.at(.134f,s*.111f,.019f);
            face(outer,point,top,titan?shell:l.pad);
            panel(outer,point,f.at(.175f,s*.012f,-.209f),f.at(.116f,s*.146f,-.176f),shell);
            flute(top,point,titan?.017f:.008f,.009f,trim);
        }
        if(rock){
            block(f.move(.172f,0,-.117f),.019f,.119f,.059f,l.pad);
            for(int j=-1;j<=1;j++)block(f.move(.192f,.062f*j,-.112f),.004f,.021f,.033f,shell);
        }
        if(bark)block(f.move(.172f,.053f,-.126f),.026f,.049f,.052f,strap);
    }
    float y=reef?-.074f:mono?.121f:bark?.054f:0;
    float z=mono?-.13f:rock?-.173f:-.097f;
    if(reef||bark||titan){
        Frame hub={f.at(.163f,y,z),f.y,f.z,f.x};
        const Section port[]={{-.017f,.058f,.058f,oil},{.019f,.055f,.055f,l.pad},
            {.031f,.05f,.05f,trim},{.038f,.032f,.032f,oil},{.042f,.012f,.012f,lit}};
        loft(hub,port,l.detail?10:6);
    }else{
        block(f.move(.183f,y,z),.014f,.047f,.018f,oil);
        block(f.move(.199f,y-.011f,z),.003f,.025f,.004f,lit);
    }
    // The spindle pack, heat exchanger, and twin manifold are visible
    // from above on the field. Clamps are kept only in the close model.
    float size=heavy?.096f:.072f;
    block(f.move(-.162f,0,-.101f),size,rock?.119f:.093f,heavy?.206f:.151f,l.pad);
    for(int s=-1;s<=1;s+=2){
        if(layer&&s<0)continue;
        float w=heavy?.145f:.113f;
        const Section tank[]={{-.287f,.036f,.039f,oil},{-.259f,.054f,.056f,trim},
            {-.049f,.057f,.057f,l.pad},{heavy?.074f:.041f,.058f,.058f,shell},
            {titan?.117f:heavy?.093f:.06f,.037f,.043f,oil}};
        loft(f.move(-.152f,w*s,0),tank,l.detail?8:5);
        if(l.detail||titan){
            V high=f.at(-.092f,s*w,heavy?.104f:.067f);
            flute(f.at(-.151f,w*s,0),high,.014f,.015f,trim);
            flute(high,f.at(.017f,s*.135f,.018f),.015f,.014f,rubber);
        }
    }
    if(l.detail)for(int j=0;j<5;j++)block(f.move(-.162f-size,0,-.142f+.027f*j),.006f,.071f,.007f,j==4?lit:oil);
    if(heavy){
        for(int s=-1;s<=1;s+=2){
            V a=f.at(.162f,.088f*s,-.177f),b=f.at(.117f,.154f*s,-.112f);
            flute(a,b,.014f,.012f,oil);
            if(l.detail)for(int j=0;j<3;j++){
                V p=blend(a,b,.18f+.3f*j);
                flute(p,offset(p,sub(b,a),.15f),.015f,.014f,j==2?trim:l.pad);
            }
        }
    }
    scuff(f.move(.18f,-.035f,-.136f),piece,l.detail);
}
static void shoulderCase(const Frame &bicep,int s,const Livery &l){
    const auto &piece=l.kit.suit;
    int k=piece.kind;
    if(piece.finish()==1){
        if(s<0||k!=SUIT_1)patch(bicep.move(.082f,0,s<0?.177f:.065f),.046f,.036f,l.detail,s<0?l.pad:l.stripe);
        if(k==SUIT_2)block(bicep.move(0,s*.076f,.164f),.037f,.014f,.054f,l.pad);
        return;
    }
    if(s>0&&(piece.broken()||k==SUIT_4||k==SUIT_6))return;
    bool heavy=piece.finish()==3;
    float r=k==SUIT_10?.113f:heavy?.105f:.094f;
    float h=k==SUIT_9?.142f:heavy?.132f:.104f;
    auto shoulder=bicep.move(0,.019f*s,.203f);
    const Section caseTop[]={{-.089f,.077f,.074f,oil},{-.054f,r,r,l.pad},
        {h*.49f,r+.004f,r,l.shell},{h*.55f,r,r,l.stripe},
        {h*.84f,r*.91f,r*.9f,l.shell},{h,r*.67f,r*.61f,l.pad}};
    loft(shoulder,caseTop,l.detail?8:5,true,true);
    if(l.detail||heavy){
        block(shoulder.move(0,r*s,.002f),.047f,.009f,.041f,l.pad);
        if(k==SUIT_10)block(shoulder.move(.039f,(r+.007f)*s,.007f),.007f,.006f,.023f,piece.broken()?iron:l.light);
        if(heavy){
            block(shoulder.move(.093f,0,.002f),.014f,.042f,.045f,l.pad);
            for(int i=-1;i<=1;i++)block(shoulder.move(.108f,0,.017f*i),.003f,.029f,.004f,i?oil:l.stripe);
        }
        scuff(shoulder.move(r,0,.011f),piece,true);
    }
}
