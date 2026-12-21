// Projected surfaces in the model's own coordinates. No screen-space texture
// slides over the deck as the camera moves. 243 = steel on architecture,
// 244/245/246 = the three finishes on the shared walk plane.
float shipBand(float d,float halfWidth,float pixel) {
    return 1.-smoothstep(halfWidth-pixel,halfWidth+pixel,abs(d));
}
float shipPool(vec2 q){
    float k=max(0.,1.-dot(q,q));
    return k*k;
}
bool isYard(){
    return (lighting[9].z==1. || lighting[9].z==19.) && lighting[9].w==1.;
}
vec4 foundry(vec2 p){
    return texture(radiance,p*(district()?3.:4.)/vec2(256.,160.)+.5);
}
vec3 lamps(vec4 oc){
    return oc.g*vec3(1.,.393,.116)+oc.b*vec3(.245,.535,.72);
}
// A cut through two levels of skylights, continuous across objects. Narrow
// shadows share the slope of the orthographic sun.
float clerestory(vec3 w){
    vec2 p=w.xy+w.z*vec2(1.31,.83);
    float q=.795*p.x-.522*p.y;
    float rib=abs(fract(q*.094+.255)-.5);
    float beam=smoothstep(.15,.206,rib)*(1.-smoothstep(.36,.425,rib));
    return beam*mix(.17,1.,smoothstep(.016,.14,abs(fract(q*1.548)-.5)))*(.61+.55*field(.27*p));
}
// Rust follows gravity on walls. A film of old lacquer survives between
// pits in the oxide, while raised parts have been rubbed down to metal.
vec3 castIron(vec3 color,vec3 p,float shade){
    vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(0.,0.,1.e-10));
    float face=1.-smoothstep(.38,.84,abs(n.z));
    vec2 uv=face<.5?p.xy+vec2(.17,.11)*p.z:
        (abs(n.x)>abs(n.y)?p.yz+.29*p.x:p.xz+.41*p.y);
    float grainy=grain(floor(uv*132.));
    float rust=field(uv*2.7),v=field(uv*13.9);
    float drip=field(uv*vec2(24.,1.24)+.15*rust);
    float brush=field(uv*vec2(9.,76.)+.093*v);
    float rot=.42*rust+.24*v+.14*grainy+.20*mix(brush,drip,face);
    float flake=smoothstep(.613,.689,rot);
    float run=face*smoothstep(.55,.79,.78*drip+.38*rust-.06);
    vec3 body=mix(color,vec3(dot(color,vec3(.31,.53,.16))),.26);
    vec3 oxide=vec3(.371,.161,.064)*(.41+.65*v);
    body=mix(body,oxide,clamp(flake*.85+.43*run,0.,.92));
    body*=.65+.42*rust+.29*(grainy-.5)+.28*(v-.5)+.31*(brush-.5)-.28*run;
    vec4 oc=isYard()?foundry(p.xy):vec4(0.);
    float dust=oc.r*(1.-smoothstep(.08,1.02,p.z));
    vec3 tint=lamps(oc);
    float slit=isYard()?clerestory(p):.54;
    float direct=(1.-shade)*(.685+.27*slit);
    vec3 sky=vec3(.405,.486,.554)+vec3(.74,.683,.58)*direct;
    float glint=smoothstep(.74,.95,brush+.14*grainy)*smoothstep(.47,.77,v+.19*rust);
    float steel=1.-smoothstep(.47,.71,rot);
    vec3 cool=vec3(.54,.72,.81);
    vec3 ref=reflect(-normalize(vec3(projection.wz*.626,.78)),n);
    float strip=pow(max(0.,dot(ref,normalize(vec3(-.44,-.61,.71)))),13.);
    body*=sky*(1.-.47*dust)*(1.+face*.42);
    body+=tint*(.094+.41*body)*(.64+.46*rust);
    body+=(cool*direct+.48*tint)*(.151*glint+.116*strip*steel);
    return body;
}
// Dirt builds up under the skirting and around machines. A narrow, broken
// line of sky reflected in the water keeps the wet patch readable in shade.
vec3 runoff(vec3 base,vec3 w,vec4 oc,float soil,float grit,float sweep){
    float grime=oc.r*(.79+.57*(grit-.5));
    float damp=.55*soil+.27*sweep+.18*grit+.18*oc.r;
    float water=smoothstep(.616,.643,damp)*(1.-smoothstep(.79,.98,oc.r));
    float lip=(1.-smoothstep(.002,.021,abs(damp-.63)))*sweep;
    float deck=lighting[7].w==3.?1.:.34;
    float beam=clerestory(w)*deck;
    vec3 lamp=lamps(oc);
    vec3 sky=vec3(.48,.69,.79);
    vec3 sun=sky*(.42+.69*beam);
    float trail=.22+.59*sweep+.43*grit;
    float spec=water*(.38+.58*trail);
    vec3 c=base*(1.-.8*grime)*(1.-.36*water);
    c+=vec3(.231,.104,.04)*grime*smoothstep(.52,.77,soil+.26*grit);
    c+=lamp*(.071+.86*c+.082*trail+.148*spec);
    c+=sun*(.148*spec+.073*lip+.081*beam*grit);
    return c;
}
vec3 yardBounce(vec3 base,vec3 w){
    if(!district() && max(abs(w.x)-29.,abs(w.y)-18.)>0.)return base;
    vec4 oc=foundry(w.xy);
    float mud=field(w.xy*.86);
    float rough=field(w.xy*11.7);
    float trail=field(w.xy*vec2(3.21,43.77)+rough*.39);
    if(material>=244.){
        base*=.86+.23*clerestory(w);
        return runoff(base,w,oc,mud,rough,trail);
    }
    return base*(1.-.69*oc.r)+lamps(oc)*(.15+.65*base)*(.47+rough);
}
vec4 shipMetal(vec4 c,vec3 world){
    vec2 p=world.xy;
    vec2 extra=lighting[9].w>0.?lighting[8].xy:vec2(0.);
    float px=.56/max(1.,viewpoint.w);
    float shade=terrainShadow(world);
    if(material==243.){
        if(world.z< -2.)return vec4(c.rgb*.58,1.);
        if(district()&&lighting[7].w==5.){
            // Lacquered steel, stone and curtain glass of the central
            // district. Narrow sky streaks move with the vertical panes.
            vec3 normal=normalize(cross(dFdx(world),dFdy(world))+vec3(0.,0.,.00001));
            float facade=1.-abs(normal.z);
            vec2 uv=vec2(dot(world.xy,vec2(.74,.82)),world.z);
            float fleck=field(17.*uv)-.5;
            float pane=facade*smoothstep(.022,.115,c.b-c.r);
            float band=smoothstep(.56,.94,field(uv*vec2(.5,.27)+projection.zw));
            vec3 base=c.rgb*(1.+.55*facade)*(1.+.088*fleck);
            vec3 sky=vec3(.67,.75,.86)+vec3(.46,.395,.31)*(1.-shade);
            base=base*sky+pane*vec3(.09,.18,.21)*(.34+.68*band);
            return vec4(base,1.);
        }
        vec3 metal=castIron(c.rgb,world,shade);
        // Keep the gunmetal of the section in shade, but catch the
        // upper lip at each coupling where it picks up the key.
        float rim=max(abs(p.x)-10.6-extra.x,abs(p.y)-5.8-extra.y);
        float structure=smoothstep(.86,2.1,rim);
        vec3 lamps=vec3(0.);
        float aisle=shipPool(vec2(p.y*.38,(p.x-13.6-extra.x)*.61));
        lamps+=vec3(1.,.303,.040)*aisle;
        float window=shipPool(vec2((fract(p.x/4.08+.5)-.5)*2.8,(abs(p.y)-7.5-extra.y)*1.12));
        lamps+=vec3(1.,.593,.26)*window*(1.-smoothstep(.0,2.43,world.z));
        float decline=smoothstep(.27,4.13,world.z);
        metal*=vec3(1.,1.018,1.055)*(.98-.22*structure*decline);
        metal*=1.-.205*shade;
        metal+=metal*lamps*.781+lamps*.097;
        metal+=vec3(.014,.019,.027)*structure;
        float penumbra=max(abs(p.x)-16.-extra.x,abs(p.y)-10.-extra.y);
        metal*=1.-.72*smoothstep(1.,9.,penumbra);
        return vec4(metal,1.);
    }

    bool dock=material==244., flying=material==245.;
    vec2 q=abs(p);
    vec3 plate=dock?vec3(.247,.256,.256):flying?vec3(.25,.312,.329):vec3(.296,.247,.22);
    vec3 gold=flying?vec3(.596,.586,.48):vec3(.624,.439,.213);
    vec2 size=dock?vec2(2.72,1.78):flying?vec2(3.55,1.06):vec2(1.34,2.52);
    vec2 grid=p/size+.5;
    grid.x+=.5*mod(floor(grid.y),2.);
    vec2 uv=fract(grid)-.5;
    vec2 edge=(.5-abs(uv))*size;
    float id=grain(floor(grid)+39.);
    float d=min(min(edge.x,edge.y),.707*(edge.x+edge.y-.135));
    float side=edge.x<edge.y?uv.x:uv.y;
    float panel=shipBand(d,.018,px);
    float chamfer=shipBand(d-.034,.013,px);
    float pit=field(p*1.72)+.51*field(p*4.73)+.35*field(p*17.);
    float wipe=field(p*vec2(2.1,17.2));
    float scuff=field(mat2(1.31,23.,.86,-44.)*p);
    float drag=field(mat2(67.,-2.6,-18.,-3.1)*p+.41*pit);
    float scar=field(mat2(1.45,-37.,.3,-96.)*p+.093*drag);
    float grit=grain(floor(p*163.));
    float dirty=smoothstep(1.03,1.57,pit+wipe*.15);
    vec3 steel=plate*(.77+.32*id+.18*(grit-.5)+.28*(pit-.91)+.19*(scuff-.5)+.113*(drag-.5));
    steel=mix(steel,vec3(.225,.135,.064),dirty*.53);
    float scratches=smoothstep(.83,.94,scar)*smoothstep(.42,.82,drag+.18*grit);
    steel+=vec3(.236,.224,.19)*scratches;
    steel*=1.-.19*shipBand(d,.081,px)-.57*panel;
    steel+=chamfer*(.069+.16*side);
    float bolt=length(edge-vec2(.154,.104));
    steel*=1.-.76*shipBand(bolt,.037,px);
    steel+=.139*shipBand(bolt-.049,.009,px);
    // Inset slotted channels, clamps and a worn ochre boundary stripe.
    float rail=dock?3.92:flying?2.36:3.17;
    float rd=abs(q.y-rail);
    float channel=shipBand(rd,.17,px);
    float slots=shipBand(fract(p.x*6.)-.5,.16,px*6.);
    float joint=shipBand(fract(p.x/1.82)-.5,.052,px/1.82);
    vec3 trough=vec3(.05,.055,.059)+plate*(.54*slots+.58*joint);
    steel=mix(steel,trough,channel);
    steel+=.14*shipBand(rd-.197,.025,px);
    steel*=1.-.40*shipBand(rd-.24,.013,px);
    float rub=smoothstep(.26,.64,.27*grit+.4*wipe+.23*scuff+.09*pit);
    float paint=shipBand(q.y-rail+.41,.037,px);
    if(dock){
        // The circular hatch under the middle of the customs hall.
        float r=length(p);
        vec2 axis=abs(mat2(.707,.707,-.707,.707)*p);
        float spoke=min(min(q.x,q.y),min(axis.x,axis.y));
        float bars=shipBand(spoke,.022,px)*smoothstep(1.92,2.01,r)*(1.-smoothstep(2.62,2.71,r));
        steel*=1.-.39*shipBand(r-2.37,.132,px)-.31*shipBand(r-1.96,.028,px);
        paint+=bars+shipBand(r-2.51,.045,px)+shipBand(r-2.23,.031,px);
        float spear=abs(min(q.x,q.y)+.22*max(q.x,q.y)-.409);
        paint+=shipBand(spear,.025,px);
    }else if(flying){
        paint+=.97*shipBand(q.y,.047,px)*step(.38,fract(p.x*.62));
        paint+=shipBand(q.y-1.78,.022,px);
        steel*=1.-.33*shipBand(q.x-5.8,.084,px);
    }else{
        float rung=shipBand(q.x-5.62,.31,px);
        steel=mix(steel,trough,.79*rung);
        paint+=shipBand(abs(q.x-5.62)-.418,.062,px);
    }
    // A continuous steel threshold leads into the open docking sleeve.
    float approach=smoothstep(9.2,9.34,q.x-extra.x);
    float hazard=shipBand(q.y-1.68,.161,px)*approach;
    steel*=1.-.65*hazard;
    paint+=hazard*smoothstep(.35,.47,fract((q.x+.7*q.y)*2.44));
    steel=mix(steel,gold,min(1.,paint)*rub);
    // Orthographic key lights, tarnished reflections and shadows of the ribs.
    float wall=max(q.x-10.17-extra.x,q.y-5.17-extra.y);
    float edgeLight=1.-.58*smoothstep(.18,2.32,wall);
    vec2 offset=vec2(4.7,1.48);
    float shaft=shipPool((p-offset)/vec2(4.79,4.64))+shipPool((p+offset)/vec2(4.29,5.));
    float overhead=shipPool((p+vec2(.23,0.))/vec2(3.26,4.48));
    if(lighting[9].w>0.){
        shaft+=shipPool((p-vec2(-10.,3.))/vec2(6.7,7.4))+shipPool((p-vec2(14.,-3.))/vec2(5.3,6.6));
        overhead+=shipPool((fract((p+vec2(.38,.275)*p.y)/vec2(9.,11.))-.5)*2.1);
    }
    float slant=abs(fract((p.x+.39*p.y)*.129)-.51);
    float shadow=(1.-.24*(1.-smoothstep(.032,.096,slant)))*(1.-.462*shade);
    float oil=clamp(.39*pit+.218*scuff+.23*wipe+.192*drag-.21,0.,1.);
    vec3 key=flying?vec3(.52,.79,.91):vec3(.72,.79,.82);
    vec3 light=vec3(.534,.601,.665)+key*(.91*shaft+.81*overhead);
    float dawn=shipPool(vec2((12.77+extra.x-p.x)*.214,p.y*.293));
    float cool=shipPool(vec2((12.05+extra.x+p.x)*.23,p.y*.34));
    float torches=shipPool(vec2((fract((p.x+2.01)/4.05)-.5)*2.23,(q.y-7.37-extra.y)*.345));
    vec3 flare=vec3(1.,.352,.083)*(dawn*1.58+torches*.96)+vec3(.51,.68,.75)*cool;
    steel*=light*(.15+.93*edgeLight)*shadow;
    steel+=steel*.14*world.z;
    steel+=oil*oil*.218*key*(shaft+overhead)*shadow;
    steel+=flare*(.082+oil*.52);
    // Warm shafts from the divided clerestory break up the spill against
    // the colder specular streaks on the centre of the landing lane.
    float pool=shipPool(vec2((fract(p.x/4.08)-.5)*2.09,(p.y+6.46+extra.y)*.51));
    float bars=shipBand(fract((p.x-.154*p.y)*2.)-.5,.173,px*2.);
    steel+=vec3(.91,.606,.281)*pool*(.16+.148*bars)*(.1+oil)*(dock?1.:.34);
    // The local channels describe only contact shadows and fog of war.
    // Shared UVs never reset on a hex boundary.
    vec2 local=2.*(c.rg-.5);
    float radius=length(local);
    if(c.b<.09&&lighting[9].w==0.)steel*=.52;
    if(c.b>.34){
        float spread=c.b>.68?.71:.55;
        steel*=.36+.64*smoothstep(.23,spread+.13,radius);
        steel*=1.-.57*shipPool((local-vec2(.24,.16))/vec2(.57,.53));
    }
    if(c.b>.12&&c.b<.31){
        // Tiny, broken locator crosses leave the plating uninterrupted.
        float tick=shipBand(min(abs(local.x),abs(local.y)),.011,px)*shipBand(radius-.067,.039,px);
        steel+=vec3(.22,.216,.191)*tick;
    }
    if(lighting[9].w>0.)steel=surveyLines(steel,p);
    return vec4(steel,1.);
}

// The bunk room shares the yard's world-space projection. Its glass looks
// out on a single horizon behind all three openings. The two pairs of
// practical lights are placed at the actual lantern positions.
vec4 cabinMetal(vec3 paint,vec3 p){
    vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(1.e-10));
    vec3 eye=normalize(vec3(projection.wz*viewpoint.z,viewpoint.w));
    if(dot(n,eye)<0.)n=-n;
    if(paint.b>.99&&paint.g>.96){
        if(p.y>-.65)return vec4(.58,.93,1.,1.);
        vec2 st=p.xz*vec2(23.,21.);
        float star=smoothstep(.867,1.,grain(floor(st)))*exp(-68.*dot(fract(st)-.5,fract(st)-.5));
        float r=length(p.xz-vec2(.65,-.33))-1.91;
        float mist=swirl(p.xz*3.);
        vec3 atmosphere=vec3(.32,.68,.97)*exp(-6.*abs(r));
        vec3 planet=vec3(.085,.218,.348)+vec3(.31,.41,.42)*smoothstep(.42,.76,mist);
        vec3 sky=vec3(.024,.043,.094)+vec3(.046,.18,.27)*mist+star*.94;
        return vec4(mix(planet,sky,smoothstep(-.013,.014,r))+atmosphere,1.);
    }
    if(paint.r>.99&&paint.g>.86)return vec4(1.,.839,.561,1.);
    vec2 uv=abs(n.z)>.63?p.xy:p.xz+.48*p.y;
    float grit=grain(floor(uv*116.));
    float peel=field(uv*5.)+.52*field(uv*23.)+.33*grit;
    float wear=smoothstep(1.19,1.54,peel)*(lighting[0].x>.5?.14:.54);
    vec3 coat=mix(paint,vec3(.506,.217,.114),wear)*(.82+.21*peel+.21*(grit-.5));
    vec3 cloth=lighting[0].x>.5?vec3(.48,.88,1.):vec3(1.,.53,.219);
    vec3 glow=vec3(0.);
    for(int i=0;i<2;i++){
        vec3 lamp=i==0?vec3(1.166,.607,1.873):vec3(3.835,.736,1.437);
        lamp.x*=sign(p.x);
        vec3 v=lamp-p;
        float falloff=.91/(.434+dot(v,v));
        glow+=cloth*falloff*(.54+1.06*max(0.,dot(n,normalize(v))));
    }
    vec3 pane=vec3(.34,.648,1.)*exp(-.82*abs(p.x));
    float front=clamp(.64+.6*n.z-.39*n.y,0.,1.4);
    vec3 key=vec3(.33,.372,.435)+vec3(.384,.432,.452)*front;
    float outer=1.-.56*smoothstep(3.35,5.57,abs(p.x));
    float ambient=smoothstep(-.01,.36,p.z);
    if(p.z<.032)ambient=.29+.5*shipPool(vec2(p.x*.64,p.y*.46));
    float dust=1.-.28*smoothstep(.72,1.38,dot(p.xz*vec2(.12,.59),vec2(.17,1.)));
    float rim=pow(1.-clamp(dot(n,eye),0.,1.),2.);
    vec3 color=coat*(key+glow*.98+pane*front);
    color+=(.09+.18*rim)*glow+(.026+.147*rim)*pane;
    return vec4(color*(.52+.48*ambient)*outer*dust,1.);
}

// Inspection camera. Normals and machining marks stay on each bevel while
// the viewer moves. Gold leaf and dark enamel reflect different amounts.
vec4 yardMetal(vec3 paint,vec3 p){
    vec3 n=normalize(cross(dFdx(p),dFdy(p)));
    vec3 eye=normalize(vec3(projection.wz*viewpoint.z,viewpoint.w));
    if(dot(n,eye)<0.)n=-n;
    vec3 sun=normalize(vec3(-1.31,-.83,1.));
    vec3 edge=normalize(vec3(.64,.93,.9));
    vec3 ref=reflect(-eye,n);
    float lit=1.-.77*terrainShadow(p);
    float gilt=smoothstep(.15,.43,paint.r-paint.b)*smoothstep(.38,.57,paint.g);
    vec3 uv=vec3(p.x+.16*p.y,p.y+p.z*.34,p.z-p.y*.09);
    float plate=grain(floor(uv.xy*vec2(.83,1.83))+floor(uv.z*2.)*13.);
    float streak=field(vec2(p.x*3.,p.y*61.+p.z*62.));
    float wear=stNoise(p*2.7)+.4*stNoise(p*11.);
    vec3 base=paint*(.88+.18*(wear-.65)+.17*plate+.17*(streak-.5));
    // Salt spray stripped the old lacquer unevenly, mostly along joints.
    vec2 plane=abs(n.z)>.65?p.xy:abs(n.y)>.65?p.xz:p.yz;
    float scale=lighting[9].w<0.?.24:lighting[8].w==0.?1.:.65;
    vec2 seam=abs(fract(plane*vec2(.584,1.12)+.51)-.5);
    float weld=1.-smoothstep(.007,.03,min(seam.x,seam.y));
    float pit=grain(floor(plane*92.));
    float tarnish=field(plane*2.9)+.51*field(plane*13.4)+pit*.36;
    float stain=smoothstep(1.08,1.44,tarnish+.24*weld)*scale;
    base=mix(base,vec3(.39,.166,.057)*(.6+pit*.44),stain);
    base*=1.-scale*(.29*weld+.21*stain+.15*(.5-pit));
    vec3 diffuse=vec3(.127,.151,.208)+max(0.,dot(sun,n))*vec3(1.,.88,.75)*lit
        +max(0.,dot(n,edge))*vec3(.27,.38,.53);
    float grazing=pow(1.-clamp(dot(n,eye),.0,1.),3.);
    vec3 spec=mix(vec3(.67,.84,1.),vec3(1.,.72,.34),gilt);
    float shine=pow(max(0.,dot(ref,sun)),24.)*lit;
    float strip=pow(max(0.,dot(ref,edge)),18.);
    float flash=exp(-19.*abs(ref.z-.37))+.52*exp(-23.*abs(ref.z+.18));
    vec3 metal=base*diffuse+spec*(.48*shine+.2*strip+.36*grazing+.19*flash)*(.46+.82*gilt+.38*wear);
    if(paint.b>.99 && paint.g>.96)metal=vec3(.53,1.,1.);
    if(paint.r>.99 && paint.g>.86)metal=vec3(1.,.78,.41)*(.78+.36*wear);
    return vec4(metal,1.);
}
// The dock opens onto a cool dust lane, framed by the faint arcs of the
// outer cradle. Aspect comes from the same orthographic scales as the ship.
vec4 yardSky(vec2 uv){
    vec2 p=uv*vec2(projection.x/projection.y,1.);
    vec2 q=mat2(.91,.42,-.42,.91)*p;
    float gas=swirl(q*1.41+vec2(4.,2.));
    float vein=swirl(q*3.6+gas*2.);
    float trace=swirl(q*8.6+vein*1.4);
    float wisps=gas*.71+vein*.42+trace*.36;
    float band=exp(-1.7*abs(q.y-.41+.54*(wisps-.72)));
    vec3 sky=vec3(.017,.029,.054)+.29*wisps*vec3(.09,.17,.22);
    sky+=mix(vec3(.06,.23,.37),vec3(.86,.61,.41),smoothstep(.35,1.1,q.x))*band*wisps*.55;
    sky+=vec3(.08,.14,.18)*smoothstep(.68,1.21,wisps)*band;
    for(int i=1;i<4;i++){
        vec2 cell=p*(22.+13.*float(i));
        vec2 id=floor(cell);
        float a=grain(id);
        vec2 d=fract(cell)-.25-.5*vec2(grain(id+8.),grain(id-13.));
        sky+=smoothstep(.91,1.,a)*exp(-dot(d,d)*86.)*vec3(.48,.62,.74);
    }
    float r=length(p);
    float arc=shipBand(r-1.42,.004,.004)+shipBand(r-1.49,.018,.004);
    arc+=shipBand(r-1.35,.04,.004)*step(.89,fract(atan(p.y,p.x)*26.));
    sky+=arc*vec3(.108,.083,.061);
    sky*=1.-.58*smoothstep(.53,1.27,length(uv));
    return vec4(sky,1.);
}

// In surveyed decks the fourth channel is the local damage field.
// Fractured scale, soot and oil use the plate coordinates so joins,
// fog edges and navigable grid lines survive rotation and zoom.
vec3 scorched(vec3 rgb,vec2 p,float heat){
    if(heat<.02)return rgb;
    float scale=field(3.1*p),ash=field(p*1.7+.26*scale);
    float grains=field(27.*p);
    float burn=smoothstep(.03,.78,heat+.23*(ash-.5)+.39*(scale-.5));
    float flow=field(vec2(p.x*17.+scale,p.y*.86+.7*ash));
    float oil=smoothstep(.54,.67,.67*flow+.21*scale+.19*ash);
    vec3 coal=vec3(.039,.032,.037)+vec3(.128,.072,.062)*ash*grains;
    vec3 charred=.24*rgb+coal+oil*vec3(.04,.053,.085);
    float hot=smoothstep(.52,.95,heat)*smoothstep(.59,.87,scale+.12*grains);
    float slag=smoothstep(.6,.81,field(p*vec2(2.4,28.)+grains*.17));
    charred+=hot*vec3(.46,.081,.013)*(.41+.83*slag)*(.86+.14*sin(viewpoint.z*6.+4.*p.y));
    return mix(rgb,charred,clamp(burn*1.22,0.,1.));
}

// Iridescent shell with paired growth bands. A wave crosses the living
// veins, while all seams stay fixed in the vessel's own coordinates.
vec4 choirFloor(vec3 paint,vec3 w){
    vec2 p=w.xy;
    vec2 q=vec2(p.x+18.5,p.y);
    float px=.65/max(1.,viewpoint.w);
    float grit=field(p*9.4),grainy=field(p*2.7+.3*grit);
    float phase=.79*q.x+.46*cos(q.y*.7)+.12*grainy;
    float rib=abs(q.y)-.51*cos(phase)-.26*sin(.68*q.x)+.041*grainy;
    float shell=length(vec2(q.x*.64,q.y))+.048*grainy+.17*sin(phase);
    float stream=abs(fract(rib*.51+.49)-.5);
    float waves=abs(fract(shell*.285)-.5);
    float glint=pow(.5+.5*cos(shell*4.48+.38*grit),4.);
    float streak=field(vec2(phase*1.41,rib*26.));
    vec3 pearl=mix(vec3(.067,.153,.187),vec3(.132,.34,.339),grainy);
    pearl=mix(pearl,vec3(.185,.136,.312),.33+.31*cos(.57*shell));
    vec3 rgb=mix(pearl,paint,.21)*(.82+.21*streak+.099*grit);
    rgb*=1.-.56*shipBand(stream,.047,.55*px);
    rgb+=vec3(.12,.27,.25)*shipBand(stream-.053,.01,.5*px);
    float glow=.61+.34*sin(viewpoint.z*1.7+phase*.87);
    rgb+=vec3(.12,.72,.69)*shipBand(stream,.009,.52*px)*glow;
    rgb+=vec3(.33,.21,.51)*shipBand(waves-.041,.005,.32*px)*(.5+.36*streak);
    rgb+=vec3(.042,.072,.076)*glint;
    vec4 oc=foundry(p);
    rgb*=1.-.34*terrainShadow(w)-.27*oc.r;
    rgb+=oc.g*vec3(.114,.042,.232)+oc.b*vec3(.022,.174,.184);
    rgb=scorched(rgb,p,oc.a);
    return vec4(surveyLines(rgb,p),1.);
}

// Concrete, lacquered freight channels, galvanised plates and the remains
// of their markings. The finish is shared across all the separate meshes.
vec4 workFloor(vec3 paint,vec3 w){
    if(lighting[7].w==4.)return choirFloor(paint,w);
    if(lighting[7].w==5.){
        float px=.5/max(1.,viewpoint.w);
        vec2 p=w.xy;
        vec4 oc=foundry(p);
        float noise=.14*(field(.81*p)-.5)+.19*(field(16.7*p)-.5)+.19*(grain(floor(p*92.))-.5);
        float lane=1.-smoothstep(3.64,3.8,abs(p.y));
        vec2 grid=p/vec2(1.48,.746);
        vec2 gap=abs(fract(grid)-.5)*vec2(1.48,.746);
        float seam=shipBand(min(gap.x,gap.y),.011,px);
        float course=.951+.08*grain(floor(grid+.5))-.31*seam;
        float tyres=shipBand(abs(abs(p.y)-2.13)-.71,.19,.16);
        float road=1.-.19*tyres+.07*field(p*vec2(.73,29.3));
        vec3 shade=vec3(.58,.68,.79)+vec3(.53,.44,.33)*(1.-terrainShadow(w));
        vec3 rgb=paint*shade*(mix(course,road,lane)+noise)*(1.-.34*oc.r);
        rgb+=.17*lamps(oc);
        return vec4(surveyLines(rgb,p),1.);
    }
    vec2 p=w.xy;
    vec4 oc=foundry(p);
    bool ship=lighting[7].w==3.;
    bool town=lighting[7].w==1.;
    float px=.65/max(1.,viewpoint.w);
    vec2 size=ship?vec2(2.84,1.42):vec2(2.6,1.5);
    vec2 uv=p/size;
    uv.x+=.5*mod(floor(uv.y+.5),2.);
    vec2 edge=abs(fract(uv)-.5)*size;
    float d=min(min(edge.x,edge.y),.707*(edge.x+edge.y-.159));
    float id=grain(floor(uv+.5));
    float broad=field(p*.52+2.7),mud=field(p*1.73+.37*broad);
    float grit=field(p*11.7),pit=grain(floor(p*121.));
    float sweep=field(p*vec2(3.21,43.77)+grit*.39);
    float wear=field(mat2(1.27,29.3,-.27,11.3)*p);
    float peel=.23*pit+.27*sweep+.28*grit+.22*mud;
    // Knock back paint on the paths where the haulers run.
    float coat=smoothstep(.51,.81,max(paint.r,max(paint.g,paint.b)));
    vec3 concrete=town?vec3(.31,.275,.25):ship?vec3(.19,.231,.265):vec3(.267,.244,.223);
    vec3 body=mix(paint,concrete,coat*smoothstep(.513,.705,peel+.1*wear));
    body*=.70+.29*id+.48*(broad-.5)+.41*(mud-.5)+.26*(grit-.5)+.29*(pit-.5)+.32*(sweep-.5);
    float score=smoothstep(.76,.88,wear+.13*grit);
    body*=1.-.53*shipBand(d,.019,px)-.21*shipBand(d,.071,px);
    body+=.094*shipBand(d-.041,.018,px)*(.59+.56*wear);
    body+=.139*score*smoothstep(.48,.76,mud+.23*pit);
    float rust=smoothstep(.59,.83,.4*broad+.27*grit+.33*mud);
    body=mix(body,vec3(.32,.147,.05)*(.39+.61*grit),rust*.76);
    if(ship){
        float bolt=length(edge-vec2(.18,.12));
        body*=1.-.81*shipBand(bolt,.037,px);
        body+=.13*shipBand(bolt-.049,.009,px);
        // Dark service gutters carry the old traction rails.
        float y=abs(p.y);
        float trough=shipBand(y-.62,.121,px);
        body*=1.-.58*trough;
        body+=.072*shipBand(abs(y-.62)-.123,.013,px);
        body+=.063*shipBand(fract(p.x*4.)-.5,.067,px*4.)*trough;
    }
    float shadow=terrainShadow(w);
    float slit=clerestory(w);
    float key=ship?.77+.54*slit:1.04-.15*oc.a;
    vec3 light=vec3(.38,.476,.58)+vec3(.82,.76,.656)*(1.-shadow)*key;
    if(ship)light+=vec3(.054,.135,.141)*slit;
    vec3 rgb=runoff(body*light,w,oc,mud,grit,sweep);
    if(ship && district())rgb=scorched(rgb,p,oc.a);
    return vec4(surveyLines(rgb,p),1.);
}
