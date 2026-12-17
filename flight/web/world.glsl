// Fixed in world space. Keep the same orthographic light coordinates in
// the vertex pass. Four depth comparisons soften self-shadow at dawn.
float terrainShadow(vec3 p){
    vec2 sun=p.xy+p.z*vec2(1.31,.83);
    vec2 uv=.5+(lighting[9].w>0.?(sun-lighting[9].xy)/lighting[8].w:sun/24.)*.5;
    if(max(abs(uv.x-.5),abs(uv.y-.5))>.496)return 0.;
    float d=.5-p.z/32.-.001;
    vec2 r=vec2(.67,-.31)/1536.;
    vec4 depths=vec4(texture(occlusion,uv+r).r,texture(occlusion,uv-r).r,
                     texture(occlusion,uv+vec2(r.y,-r.x)).r,texture(occlusion,uv+vec2(-r.y,r.x)).r);
    return dot(smoothstep(vec4(.0),vec4(.0013),vec4(d)-depths),vec4(.25));
}
bool district(){
    return lighting[9].w==1. && lighting[9].z==19.;
}
// Odd rows are shifted half a step. Keep explored and visible as separate
// weights so interpolating an unknown and a lit cell never creates a
// strip of "remembered" ground between them.
vec2 surveySample(ivec2 cell){
    if(any(lessThan(cell,ivec2(0)))||any(greaterThanEqual(cell,ivec2(39,29))))return vec2(0.);
    float v=texelFetch(survey,cell,0).r;
    return step(vec2(.25,.75),vec2(v));
}
vec2 surveyCell(ivec2 axial){
    int row=axial.y+14;
    return surveySample(ivec2(axial.x+(row>>1)+12,row));
}
vec2 crewSight(vec2 p){
    vec2 hex=vec2(p.x*.57735027+.25-p.y/3.,p.y/1.5);
    ivec2 ij=ivec2(floor(hex));
    vec2 uv=fract(hex);
    bool top=uv.x+uv.y>1.;
    if(top)uv=1.-uv;
    vec2 cover=(1.-uv.x-uv.y)*surveyCell(ij+(top?ivec2(1):ivec2(0)))
        +uv.x*surveyCell(ij+(top?ivec2(0,1):ivec2(1,0)))
        +uv.y*surveyCell(ij+(top?ivec2(1,0):ivec2(0,1)));
    // The shuttle and the outside of its airlock extend beyond the
    // playable hexes. Borrow the light from the actual surveyed dock.
    float gate=lighting[0].y;
    if(p.x< -31. && abs(p.y-gate)<7.){
        vec2 dock=surveySample(ivec2(0,14+int(round(gate/1.5))));
        float entry=step(.0001,lighting[8].z);
        float ramp=smoothstep(-44.,-40.,p.x)*(1.-smoothstep(-33.5,-31.,p.x));
        float cone=1.-smoothstep(2.6+entry,5.4+entry,abs(p.y-gate));
        cover=max(cover,max(vec2(entry),dock)*ramp*cone);
    }
    return cover;
}
// A layer of airborne dust in world space. Project each fragment to the
// same horizontal slice along the view ray so the veil is continuous
// over ledges, vertical walls and the distant scenery beneath the floor.
vec3 districtAir(vec3 p){
    bool deck=lighting[7].w==3.,town=lighting[7].w==1.;
    vec2 q=p.xy-p.z*(.626/.78)*projection.wz;
    vec2 wind=vec2(.018,-.012)*viewpoint.z;
    vec2 a=mat2(.91,.42,-.42,.91)*q;
    float plume=field(a*.095+wind*.31);
    float cloud=field(a*vec2(.22,.32)+1.4*plume+wind);
    float veil=field(a*.79+cloud*1.6+wind*1.2);
    float dust=field(q*2.35+veil*.67+wind*1.8);
    float t=.34*plume+.36*cloud+.22*veil+.08*dust;
    vec3 base=deck?vec3(.045,.064,.083):town?vec3(.127,.109,.106):vec3(.068,.073,.097);
    vec3 glow=deck?vec3(.135,.234,.279):town?vec3(.376,.302,.227):vec3(.209,.237,.309);
    vec2 uv=mat2(projection.z,projection.w,-projection.w,projection.z)*(q-viewpoint.xy);
    float falloff=smoothstep(.59,1.31,length(uv*vec2(1.,.78)/projection.xy));
    vec3 air=mix(base,glow,smoothstep(.22,.91,t))*(.9+.1*smoothstep(18.,55.,viewpoint.w));
    air*=1.-.23*falloff;
    return air+.014*(grain(gl_FragCoord.xy)-.5);
}
// Decorative strata are generated independently of the navigable map.
// Cool steel and amber oxide alternate on ironwork, while the asteroid
// has a colder, irregular banding in its rock faces.
vec3 distantWorks(vec3 base,vec3 p){
    float depth=smoothstep(1.7,13.,-p.z);
    vec3 air=districtAir(p);
    vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(0.,0.,1.e-10));
    vec2 q=abs(n.z)>.52?p.xy:abs(n.x)>abs(n.y)?p.yz:p.xz;
    float ridge=field(.45*q),grainy=field(q*4.8+.51*ridge);
    float grit=field(q*16.+.84*grainy);
    float age=.56*grit+.29*grainy+.15*grain(floor(q*77.));
    vec3 lamp=base*smoothstep(.51,.81,max(base.r,base.b))*smoothstep(.17,.28,base.g);
    if(lighting[7].w==2.){
        float seam=sin(.25*q.x+8.*p.z+9.*ridge+3.1*grainy+1.6*age);
        float rift=field(q*vec2(.89,1.56)+.24*age);
        base*=.43+.46*ridge+.46*age+.19*seam;
        base*=.43+.57*smoothstep(.007,.062,abs(rift-.52));
        base+=vec3(.182,.162,.126)*smoothstep(.68,.85,age)*smoothstep(.72,.91,seam);
    }else{
        float rust=field(q*vec2(2.18,.66)+ridge);
        float run=field(q*vec2(11.,.76)+.25*age);
        float oxide=.37*rust+.42*age+.21*run;
        base=mix(base,vec3(.327,.138,.059)*(.52+.61*grit),.81*smoothstep(.55,.74,oxide));
        base*=.36+.63*grainy+.29*ridge+.38*run;
        base+=vec3(.21,.243,.247)*smoothstep(.71,.83,age)*smoothstep(.24,.84,run);
    }
    float direct=.62+.52*(1.-terrainShadow(p+.024*n));
    vec3 works=air*(.47+.31*depth)+(base*direct+.42*lamp)*(.46-.29*depth);
    // At chart scale the industrial backdrop recedes behind thicker
    // vapour. Keep a little parallax and the lamps' colour for bearings.
    return mix(.76*air,works,.29+.71*smoothstep(19.,55.,viewpoint.w));
}
vec4 districtMist(vec4 c,vec3 p){
    if(p.z< -2.3 && material<256.)return vec4(distantWorks(c.rgb,p),c.a);
    vec2 sight=crewSight(p.xy);
    if(sight.y>.94)return c;
    float drift=field(p.xy*.45+vec2(.024,-.017)*viewpoint.z);
    float smoke=field(p.xy*1.42+.59*drift);
    float curl=.26*(drift-.5)+.14*(smoke-.5);
    bool floorTile=material<=210.||material==242.||(material>=244.&&material<=246.);
    float seen=smoothstep(floorTile?.09:.04,floorTile?.81:.72,sight.x+curl);
    float lit=smoothstep(.14,.81,sight.y+curl);
    // Translucent vertices use premultiplied black for contact shadows
    // and additive RGB for lamps and effects. Never add air a second time.
    if(material>=256.)return c*seen*(.18+.82*lit);
    vec3 haze=districtAir(p);
    float luma=dot(c.rgb,vec3(.31,.53,.16));
    vec3 memory=(.27*c.rgb+.35*luma)*vec3(.68,.87,1.08)+.23*haze;
    if(lighting[7].w==5.)memory=(.53*c.rgb+.25*luma)*vec3(.74,.93,1.09)+.15*haze;
    // At the outer apron feather into the decorative layer, which is
    // already behind the geometry. Premultiplication preserves soft wisps
    // without drawing the silhouettes of empty hexagons in the mist.
    float density=smoothstep(.04,floorTile?.62:.39,sight.x+curl);
    return vec4(mix(haze,mix(memory,c.rgb,lit),seen),1.)*density;
}
// Analytic odd-row pointy hexes. Fade the centre of each edge and leave a
// slightly stronger tick at junctions. Never tessellate the ground into tiles.
vec3 surveyLines(vec3 c,vec2 p){
    p.x+=.433012702;
    vec2 period=vec2(1.732050808,3.);
    vec2 u=mod(p+.5*period,period)-.5*period;
    vec2 v=mod(p,period)-.5*period;
    vec2 d=dot(u,u)<dot(v,v)?u:v;
    vec2 centre=p-d;
    vec2 extra=lighting[9].w>0.?lighting[8].xy:vec2(0.);
    if(centre.x < -10.4-extra.x||centre.x>11.27+extra.x||abs(centre.y)>6.1+extra.y)return c;
    if(district()){
        float row=centre.y/1.5;
        if(surveyCell(ivec2(round(vec2(centre.x*.57735027-.5*row,row)))).x==0.)return c;
    }
    d=abs(d);
    float edge=.8660254-max(d.x,dot(d,vec2(.5,.8660254)));
    float aa=clamp(.65/viewpoint.w,.004,.046);
    float joint=smoothstep(.86,.99,length(d));
    float line=1.-smoothstep(.0,.006+aa*(1.15+.6*joint),edge);
    float ink=1.-smoothstep(.0,.009+aa*2.15,edge);
    c*=1.-ink*(.27+.18*joint);
    float power=lighting[9].w>0.?mix(.34,.95,smoothstep(12.,56.,viewpoint.w)):1.;
    return mix(c,vec3(.85,.83,.73),line*(.32+.34*joint)*power);
}
// Interpolate the three surrounding centres of the axial lattice. Each
// highp uniform stores one entire 21-bit column of the crew's sight mask.
float known(ivec2 cell){
    int row=cell.y+10;
    int x=cell.x+(row>>1)+9;
    if(x<0||x>=29||row<0||row>=21)return 0.;
    highp int bits=int(lighting[x>>2][x&3]);
    return float((bits>>row)&1);
}
vec3 fieldMist(vec3 c,vec2 p){
    vec2 axial=vec2(p.x*.57735027+.25-p.y/3.,p.y/1.5);
    ivec2 ij=ivec2(floor(axial));
    vec2 uv=fract(axial);
    bool top=uv.x+uv.y>1.;
    if(top)uv=1.-uv;
    float sight=dot(vec3(1.-uv.x-uv.y,uv),vec3(
        known(ij+(top?ivec2(1):ivec2(0))),
        known(ij+(top?ivec2(0,1):ivec2(1,0))),
        known(ij+(top?ivec2(1,0):ivec2(0,1)))));
    if(sight>.88)return c;
    float mist=field(p*.265+vec2(.019,-.012)*viewpoint.z);
    float open=smoothstep(.15,.83,sight+.08*(mist-.5));
    float edge=max(abs(p.x)-25.49,abs(p.y)-15.95);
    // Keep landmarks beyond the grid in silhouette. The open gate is
    // locally lit for the boarding shot even before the crew can see it.
    open=max(open,.34*smoothstep(.1,2.7,edge));
    if(lighting[8].z>0.)
        open=max(open,smoothstep(9.,19.,p.x)*(1.-smoothstep(1.36,2.14,lighting[8].z)));
    float value=dot(c,vec3(.31,.53,.16));
    vec3 distant=(.22*c+.31*value)*vec3(.76,.88,1.)+vec3(.006,.013,.023);
    // Retain the identity of utility lines, gate colours and bay numbers
    // under the cold fill light of a surveyed industrial district.
    if(lighting[9].z==1. && edge<.2 && (material==242. || material==243.))
        distant=(.59*c+.19*value)*vec3(.76,.91,1.)+vec3(.006,.013,.023);
    distant*=.78+.4*mist;
    return mix(distant,c,open);
}
vec4 geology(vec4 c,vec3 p){
    bool soil=material<211.;
    bool rock=!soil&&material<221.;
    int id=int(mod(material-201.,10.));
    bool moon=id==8;
    vec3 n=normalize(cross(dFdy(p),dFdx(p))+vec3(0.,0.,1.e-10));
    // Use side projections on steep cuts so sediment never stretches
    // vertically into a solid band on the near side of a cliff.
    vec2 a=p.xy+vec2(.22,.38)*p.z;
    if(abs(n.z)<.62)a=abs(n.x)>abs(n.y)?p.yz+.29*p.x:p.xz+.37*p.y;
    vec2 q=mat2(.84,-.54,.54,.84)*a;
    float broad=field(q*.83);
    float drift=field(q*vec2(2.2,3.7)+broad);
    float grit=field(a*8.6+drift);
    float rough=field(q*23.4+grit*.65);
    float fine=field(a*66.3);
    float f=.31*broad+.27*drift+.21*grit+.13*rough+.08*fine;
    float scale=clamp(viewpoint.w/90.,.25,1.);
    float dust=grain(floor(a*127.))-.5;
    float shadow=terrainShadow(p+.021*n);
    vec3 light=normalize(vec3(-1.31,-.83,1.));
    float direct=max(0.,dot(n,light));
    float cracking=field(q*vec2(1.08,1.6)+.28*grit+.1*rough);
    float fracture=(1.-smoothstep(.003,.051,abs(cracking-.52)))*smoothstep(.38,.55,f+.18*grit-.04);
    vec3 base=c.rgb;
    float r=dot(abs(p.xy),vec2(.058,.093));
    if(lighting[9].w>0.)r=dot(abs(p.xy),vec2(.026,.039));
    if(soil){
        float chips=smoothstep(.74,.87,.77*rough+.23*fine);
        float silt=field(q*vec2(.94,9.)+2.7*f);
        float stripe=sin(q.y*32.+f*21.+5.*broad+2.*silt);
        float stain=clamp(.19+1.58*(f-.34),0.,1.);
        if(id==0){
            base=mix(base,vec3(.82,.59,.35),.37*stain);
            base*=1.+stripe*.07*smoothstep(.39,.58,drift);
        }else if(id==1){
            float moss=smoothstep(.4,.62,f+.16*rough-.1);
            base=mix(base,vec3(.32,.39,.18),.8*moss);
            base*=1.-.33*max(.0,.8-2.*drift);
        }else if(id==3){
            base=mix(base,vec3(.15,.128,.15),.75*smoothstep(.41,.67,f));
            base+=vec3(.28,.067,.015)*smoothstep(.75,.91,rough*.78+.22*broad);
        }else if(id==4){
            base=mix(base,vec3(.32,.52,.65),.74*smoothstep(.57,.74,f+.12*broad));
            float frost=smoothstep(.22,.67,drift+.21*fine);
            base=mix(base,vec3(.812,.889,.91),.44*frost);
            base+=vec3(.11)*stripe*.24;
        }else if(id==5){
            float tide=smoothstep(.28,.62,f-.66*p.z+.08*grit);
            base=mix(base,vec3(.105,.235,.245),.77*tide);
            base+=vec3(.17,.24,.21)*tide*pow(abs(stripe),12.)*.66;
        }else if(id==7){
            base=mix(base,vec3(.35,.082,.044),.67*smoothstep(.56,.74,f+.08*rough));
        }
        // Deposits, exposed stone, grit and coarse windblown sediment.
        base*=.9+.53*(f-.5)+.13*silt+.19*(rough-.5)+.15*(fine-.5)*scale;
        base*=1.-fracture*(moon?.74:id==4?.52:.39);
        base+=vec3(.12,.111,.094)*chips;
    }else if(rock){
        float seam=sin(21.*(p.z+.12*q.x)+7.*f+2.65*drift);
        float vein=smoothstep(.8,1.,seam)*smoothstep(.25,.68,grit);
        base=pow(base,vec3(.78));
        base*=1.+1.06*(f-.5)+.34*(rough-.5)+.29*(fine-.5)*scale;
        base*=1.-.63*fracture-.19*smoothstep(.72,.99,-seam);
        base+=vec3(.21,.19,.16)*vein;
    }else{
        base=pow(base,vec3(.76))*(.79+.41*grit+.32*(rough-.5));
        direct=max(direct,.25);
    }
    vec3 sky=moon?vec3(.29,.335,.415):vec3(.39,.431,.505);
    vec3 sun=moon?vec3(1.21,1.23,1.28):vec3(1.21,1.067,.872);
    if(!moon){
        float cloudCover=field(.18*p.xy+vec2(.016,-.009)*viewpoint.z+2.5);
        shadow=max(shadow,.72*smoothstep(.35,.8,cloudCover+.2*(broad-.5)));
    }
    vec3 rgb=base*(sky*(.78+.22*n.z)+sun*(1.-shadow)*direct);
    if(soil&&moon){
        // A second scale of pitting between the large modelled impacts.
        vec2 cell=floor(.76*p.xy);
        float key=grain(cell+2.3);
        vec2 uv=fract(.76*p.xy)-.5+.24*(vec2(grain(cell+7.6),grain(cell))-.5);
        float ring=length(uv)/(.075+.19*grain(cell+61.));
        float sunward=dot(normalize(uv+.0001),light.xy);
        float ejecta=smoothstep(.59,.9,ring)*(1.-smoothstep(.94,1.23,ring));
        float pit=1.-smoothstep(.63,.91,ring);
        rgb*=1.+smoothstep(.76,.87,key)*(ejecta*(.21+.53*sunward)-pit*(.27+.38*sunward));
    }else if(soil&&id==3){
        // A little light escapes through the deepest cooling fissures.
        float heat=smoothstep(.43,.84,broad-.41*p.z+.15*f);
        float pulse=.91+.09*sin(viewpoint.z*1.6+p.x*.72);
        rgb+=vec3(.83,.213,.044)*heat*fracture*pulse;
        rgb+=vec3(.27,.055,.014)*heat*smoothstep(.0,.32,.32-abs(cracking-.52));
    }else if(soil&&id==5){
        float pool=1.-smoothstep(-.4,-.067,p.z+.12*(f-.5));
        float phase=14.*p.y+5.*broad+2.8*drift+.71*viewpoint.z;
        float foam=pow(max(0.,cos(phase)),13.)*smoothstep(.28,.72,grit);
        vec3 water=vec3(.06,.145,.159)+vec3(.17,.33,.31)*(.38*f+.34*foam);
        rgb=mix(rgb,water*(1.-shadow*.47),pool);
        rgb+=vec3(.34,.42,.38)*pool*(1.-pool)*foam;
    }
    rgb+=dust*scale*(soil?.066:.091);
    if(!moon){
        vec3 air=(id==4||id==5)?vec3(.42,.57,.62):id==1?vec3(.42,.49,.42):
            id==7?vec3(.52,.354,.34):vec3(.65,.445,.28);
        float mist=field(q*.24+vec2(viewpoint.z*.036,0.));
        float haze=smoothstep(.25,1.54,r-.15*p.z)*(.05+.22*mist);
        haze+=.21*smoothstep(.66,.98,mist+.12*broad)*smoothstep(.42,1.27,r);
        rgb=mix(rgb,air,haze);
    }
    float edgeFade=smoothstep(1.02,1.74,r);
    rgb*=1.-edgeFade*(moon?.37:.43);
    if(soil){
        if(lighting[9].w>0.){
            float d=district()?0.:max(abs(p.x)-25.49,abs(p.y)-15.95);
            // Raking light reveals the terrace shoulders, even in fog.
            rgb*=1.+.21*smoothstep(.07,.62,p.z)-.20*smoothstep(.01,.14,1.-n.z);
            rgb*=1.-.33*smoothstep(-.25,2.26,d);
            if(!moon){
                // Beyond the scarp use continuous ground colour. The outer
                // skirt has huge triangles at the most distant zoom.
                float ridge=field(p.xy*.129+.32*broad);
                vec3 plain=id==0?vec3(.39,.256,.17):id==1?vec3(.158,.21,.115):
                    id==4?vec3(.36,.45,.51):id==5?vec3(.11,.19,.21):
                    id==3?vec3(.25,.099,.068):vec3(.23,.148,.156);
                vec3 expanse=plain*(.16+.63*ridge+.27*drift+.13*grit-.23*fracture);
                rgb=mix(rgb,expanse,smoothstep(5.1,10.7,d+1.4*ridge));
            }
        }
        rgb=surveyLines(rgb,p.xy);
    }
    return vec4(rgb,1.);
}
