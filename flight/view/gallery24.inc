// Maintenance gallery. All parts, including the two stair flights, are
// attached to surveyed cells. The ground survey texture is independent.
namespace gallery24 {
constexpr Color beam=0x293f4b, rim=0x527581, tread=0x436873, edge=0x83b4b8;
constexpr Color signal=0xffac45, lamp=0x69f2fb;
// The two A-frames bear on the stair landing itself. Its exact height
// is visible even if the lane under the next panel is still unsurveyed.
static void flight(float height,bool lit,bool section=false){
    if(lit){
        glow(.49f,0,.2f,.75f,signal,79);
        return;
    }
    const float run=.85f;
    const int steps=section?3:9;
    for(int s=-1;s<=1;s+=2){
        float y=s*.61f;
        box(.57f,y,.05f,.385f,.21f,.1f,beam);
        box(.60f,y,.177f,.248f,.197f,.24f,rim);
        box(.60f,y,.296f,.258f,.207f,.08f,signal);
        if(!section){
            // Bearing plates and knee braces meet the side girder above.
            box(.60f,y,height*.5f,.14f,.14f,height-.24f,beam);
            box(.60f,y,height-.24f,.27f,.208f,.26f,rim);
            rod({.60f,y,height-.94f},{1.36f,y,height-.16f},.069f,rim);
            box(.915f,y,height-.16f,.834f,.169f,.16f,beam);
            for(int j=0;j<3;++j)box(.60f,y,.43f+j*.225f,.149f,.146f,.092f,signal);
        }
        const float span=run*steps/9,h=height*steps/9;
        rod({.08f,s*.43f,.02f},{.08f+span,s*.43f,h-.09f},.073f,beam);
        rod({.075f,s*.485f,.5f},{.075f+span,s*.485f,h+.42f},.045f,signal);
        box(.075f,s*.485f,.25f,.095f,.095f,.5f,beam);
        box(.075f+span,s*.485f,h+.21f,.092f,.092f,.42f,rim);
        if(!section)rod({.925f,s*.485f,h+.42f},{1.16f,s*.708f,h+.435f},.043f,signal);
    }
    for(int j=0;j<steps;++j){
        float x=.08f+run*(j+.5f)/9,z=height*(j+1)/9;
        box(x,0,z-.045f,.177f,.88f,.09f,beam);
        box(x-.071f,0,z-.018f,.052f,.88f,.046f,j%3?edge:signal);
    }
}
static void platform(int id,bool lit){
    const int lower=int(coord(id,STAIR_TO));
    const bool seen=coord(id,VISIBLE);
    if(!seen && lit)return;
    const int start=countV;
    if(!seen)lum=.31f;
    if(!lit){
        for(int k=0;k<6;++k){
            const auto v=corner(k,.994f,-.009f),w=corner(k+1,.994f,-.009f);
            tri({0,0,-.009f},v,w,tread);
            quad(v,w,corner(k+1,.994f,-.174f),corner(k,.994f,-.174f),beam);
        }
        stripe(.984f,.956f,.001f,edge);
        // Longitudinal grating with a solid walking strip.
        for(int j=-5;j<=5;++j){
            tile(j*.143f,0,-.006f,.069f,1.08f,beam);
            tile(j*.143f-.038f,0,-.004f,.02f,1.06f,rim);
        }
        tile(0,0,-.002f,1.658f,.45f,rim);
        for(int e=-1;e<=1;e+=2){
            for(int j=-1;j<=1;++j)
                tile(e*.68f,j*.098f,.002f,.123f,.054f,beam);
            for(int s=-1;s<=1;s+=2){
                tile(e*.744f,s*.413f,.002f,.1f,.1f,beam);
                tile(e*.744f,s*.413f,.003f,.056f,.056f,edge);
            }
        }
        if(lower>=0){
            const int sign=coord(lower,X)>coord(id,X)?1:-1;
            for(int side=-1;side<=1;side+=2){
                for(int j=0;j<2;++j){
                    float x=.67f-.309f*j;
                    quad({x*sign,0,.013f},{(x-.185f)*sign,.282f*side,.013f},
                         {(x-.323f)*sign,.282f*side,.013f},{(x-.138f)*sign,0,.013f},signal);
                }
                box(.69f*sign,.708f*side,.54f,.161f,.171f,.143f,signal);
            }
        }
    }
    for(int side=-1;side<=1;side+=2){
        if(lit){glow(.62f,.72f*side,.49f,.36f,lamp,116);continue;}
        float y=.708f*side;
        box(0,y,-.089f,1.737f,.182f,.25f,beam);
        box(0,y,.033f,1.735f,.113f,.054f,rim);
        box(0,y,.435f,1.735f,.055f,.057f,edge);
        box(0,y,.215f,1.735f,.028f,.034f,beam);
        for(int e=-1;e<=1;e+=2){
            box(.63f*e,y,.213f,.068f,.081f,.473f,beam);
            box(.63f*e,y,.466f,.108f,.105f,.076f,e>0?lamp:signal);
            rod({0,y,-.362f},{.67f*e,y,-.129f},.049f,rim,4);
        }
        box(.016f,y,-.376f,1.724f,.074f,.089f,beam);
        tile(0,.516f*side,.003f,1.55f,.054f,lamp);
    }
    if(lower>=0){
        const int sign=coord(lower,X)<coord(id,X)?1:-1;
        origin(coord(lower,X),coord(lower,Z),coord(lower,Y),sign==1?0:PI);
        if(!seen)lum=.31f;
        flight(coord(id,Y)-coord(lower,Y),lit);
    }
    // A gallery over undiscovered ground must not sample its fog.
    if(!lit)for(int i=start;i<countV;++i)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(241u<<24);
}
static void landing(int id){
    const int other=int(coord(id,STAIR_TO));
    if(other>=0){
        const int sign=coord(other,X)>coord(id,X)?1:-1;
        for(int s=-1;s<=1;s+=2){
            tile(0,.545f*s,.05f,1.215f,.126f,beam);
            tile(-.135f*sign,.545f*s,.053f,.894f,.089f,signal);
        }
        for(int k=1;k<=2;++k)for(int s=-1;s<=1;s+=2){
            float x=-sign*(k*.22f);
            quad({x,0,.05f},{x-.17f*sign,.28f*s,.05f},{x-.04f*sign,.28f*s,.05f},{x+.13f*sign,0,.05f},signal);
        }
        // The cutaway still shows the foot, three treads and both rails.
        if(!fieldView::showGallery){
            origin(coord(id,X),coord(id,Z),coord(id,Y),sign==1?0:PI);
            flight(coord(other,Y)-coord(id,Y),false,true);
            origin(coord(id,X),coord(id,Z),coord(id,Y));
        }
    }else if(!fieldView::showGallery && coord(id,OTHER_FLOOR)>=0 && coord(id,COVER)==OPEN){
        // Dashed guide under the cut-away bridge leaves the lane open.
        for(int side=-1;side<=1;side+=2)for(int k=-1;k<=1;++k)
            tile(k*.51f,side*.54f,.044f,.342f,.055f,rim);
    }
}
}
