// Port sky and aerial perspective. See quay::scene for the lighting arrays.
// The horizon is tied to the six surface climates. Only the orbital docks
// have an unobstructed view below the horizon, out past the mooring wheel.
vec3 quayHaze(){
    float day=.5-.5*cos(.261799*lighting[0].z);
    int kind=int(lighting[1].x);
    vec3 air=kind==0?vec3(.39,.66,.72):kind==1?vec3(.89,.46,.24):
        kind==2?vec3(.78,.28,.21):kind==3?vec3(.44,.77,.94):
        kind==4?vec3(.44,.32,.72):vec3(.95,.61,.32);
    if(kind<0)return vec3(.069,.127,.234);
    return mix(vec3(.058,.093,.149),mix(air,vec3(.36,.43,.48),.24),.32+.52*day);
}
vec3 portPlanet(vec3 sky,vec2 moon,float seed,vec3 tint,bool rings,bool ocean){
    float radius=length(moon);
    vec2 spin=mat2(.945,-.328,.328,.945)*moon;
    if(radius<1.){
        vec3 n=vec3(moon,sqrt(1.-radius*radius));
        float day=smoothstep(-.05,.8,dot(n,normalize(vec3(-.84,.49,-.23))));
        float land=continents(n*4.+seed);
        if(ocean){
            vec3 coast=mix(vec3(.035,.18,.4),vec3(.34,.48,.42),smoothstep(.48,.53,land));
            float cloud=continents(n*7.+land+.49*seed);
            coast=mix(coast,vec3(.84,.89,.92),smoothstep(.47,.69,cloud));
            sky=mix(vec3(.024,.043,.1),coast,day);
            sky+=vec3(.7,.91,1.)*pow(radius,19.)*(.09+.82*day);
        }else{
            float lat=spin.y+.042*land;
            float stripes=field(vec2(lat*37.,seed))*.54+field(vec2(lat*140.,seed))*.29;
            sky=mix(vec3(.041,.078,.115),tint*(.61+stripes),day);
            sky+=tint*pow(radius,37.)*(.22+.78*day);
        }
    }else sky+=tint*(.145*exp(-6.*(radius-1.))+.38*exp(-82.*(radius-1.)));
    if(rings&&(radius>1.||spin.y<0.)){
        float r=length(spin*vec2(1.,4.7));
        sky=mix(sky,tint*.86,ringBand(r,seed)*.74);
    }
    return sky;
}
// View-plane vapour behind the works, also in front of distant towers.
// Draw through the arch openings, but keep the sun side of the plume lit.
vec3 quayPlume(vec3 sky,vec2 p){
    if(lighting[0].y>.5)return sky;
    float seed=mod(lighting[0].x,109.);
    float heat=lighting[1].y==3.?1.:.22;
    float density=0.;
    for(int i=0;i<2;i++){
        float side=i==0?-1.:1.;
        float start=.36+.14*sin(seed*side+5.)-.047*heat;
        float h=p.y-start;
        if(h<=0.)continue;
        float x=p.x+(.25+.22*sin(seed))*h-side*(.31+.11*cos(seed+side));
        float w=.046+.34*h;
        vec2 uv=vec2(4.*x,1.56*h);
        float bulk=swirl(uv*1.95+seed);
        float curl=swirl(uv*5.7+bulk*2.7+seed);
        float vapour=bulk*.48+curl*.52;
        float edge=abs(x/w+(vapour-.5)*2.);
        density+=smoothstep(.0,.11,h)*(1.-smoothstep(.24,1.98,edge))*smoothstep(.22,.74,vapour);
    }
    return mix(sky,vec3(.145,.159,.18)+quayHaze()*.16,density*(.41+.51*heat));
}
vec4 quaySky(vec2 uv){
    float aspect=projection.x/projection.y;
    vec2 p=uv*vec2(aspect,1.);
    float seed=lighting[0].x;
    float base=mod(seed,137.);
    int kind=int(lighting[1].x);
    bool station=kind<0, ice=kind==3, dusk=kind==4, sand=kind==5;
    float layer=swirl(p*vec2(1.37,2.4)+base);
    float stream=swirl(p*vec2(2.9,6.1)+layer*2.7+base);
    float wisps=swirl(p*vec2(5.3,17.)+stream*1.7+base);
    float vapor=layer*.64+stream*.47+wisps*.23;
    vec3 haze=quayHaze();
    vec3 sky=vec3(.01,.021,.057)+.047*vapor;
    float veil=exp(-2.7*abs(p.y-.42-.26*p.x+.63*(vapor-.7)));
    sky+=vec3(.062,.13,.21)*veil;
    if(station||dusk)sky+=vec3(.247,.105,.387)*veil*smoothstep(.57,1.14,vapor);
    for(int i=1;i<=3;i++){
        vec2 cell=p*(21.+17.*float(i));
        vec2 id=floor(cell);
        float a=grain(id);
        vec2 d=fract(cell)-.25-.5*vec2(grain(id+8.),grain(id-13.));
        sky+=smoothstep(.885,1.,a)*exp(-dot(d,d)*94.)*vec3(.58,.68,.86);
    }
    vec3 tint=mod(base,4.)<2.?vec3(.98,.67,.47):vec3(.36,.79,.91);
    if(station){
        int dock=int(lighting[1].y);
        if(dock==6){
            vec2 moon=(p-vec2(aspect*.874,-.375))/min(1.17,.65+.34*aspect);
            sky=portPlanet(sky,moon,base,vec3(.31,.67,1.),false,true);
        }else if(dock==1){
            vec2 moon=(p-vec2(-.49*aspect,.36))/.42;
            sky=portPlanet(sky,moon,base,vec3(1.,.51,.34),true,false);
        }else{
            vec2 moon=(p-vec2(.55*aspect,.41))/.29;
            sky=portPlanet(sky,moon,base,vec3(.31,.65,.81),false,false);
            sky=portPlanet(sky,(moon+vec2(1.13,-.73))/.29,13.+base,tint,false,true);
        }
    }else{
        vec2 moon=(p-vec2(aspect*.546,.59+.08*sin(base)))/(min(1.21,aspect)*(dusk?.341:ice?.183:.266));
        sky=portPlanet(sky,moon,base,tint,kind==0||dusk||sand,kind==1||kind==2);
        if(ice||kind==1)sky=portPlanet(sky,(moon+vec2(1.29,-.47))/.278,base+11.,tint.bgr,false,false);
        if(ice||dusk){
            float fold=.36*sin(3.*p.x+base)+.11*sin(p.x*7.+base)+.21*layer;
            float aurora=exp(-11.*abs(p.y-.45-fold))*smoothstep(.03,.93,stream);
            sky+=(ice?vec3(.08,.82,.62):vec3(.11,.48,.91))*aurora;
        }
    }
    vec2 sun=p-vec2(-.53*aspect,.415+.061*cos(base));
    float day=.5-.5*cos(.261799*lighting[0].z);
    vec3 key=station?vec3(.39,.76,1.):ice?vec3(.72,.93,1.):vec3(1.,.61,.3);
    float cloud=smoothstep(.35,.91,vapor)*smoothstep(.08,.84,.96-p.y);
    sky=mix(sky,haze*(.49+vapor*.94),cloud*(station?.15:dusk?.42:.81));
    sky+=key*exp(-length(sun*vec2(2.6,6.)))*(.56+vapor)*(station?.44:day+.21);
    sky+=key*exp(-length(sun)*13.)*(station?.76:2.1*day);
    if(!station){
        // Dunes, volcanic spurs, glacial crests or tree-covered ridges.
        for(int i=0;i<3;i++){
            float s=float(i);
            float ridge=swirl(vec2(p.x*3.,base+s*36.));
            float rock=swirl(vec2(p.x*13.+ridge,base+s*13.));
            float line=.12+.43*ridge+.19*rock-.092*s;
            if(ice)line+=.114*rock;
            if(sand)line=.33+.079*sin(p.x*(5.+s)+base+1.6*s)-.061*s+.056*ridge;
            float snow=smoothstep(-.015,.082,p.y-line+.12*stream+.037*wisps-.034);
            float sunlit=1.-smoothstep(.03,.96,abs(sun.x));
            vec3 mountain=haze*(.68-.19*s+.21*stream+.32*sunlit);
            mountain+=snow*haze*(ice?.83:sand?.11:.19);
            if(kind==2)mountain+=vec3(.86,.12,.021)*pow(rock,4.)*s;
            if(i==0)mountain+=key*.25*sunlit;
            sky=mix(sky,mountain,1.-smoothstep(line,line+.003,p.y));
        }
        sky=mix(haze,sky,smoothstep(-.14,.42,p.y));
    }
    sky=quayPlume(sky,uv);
    return vec4(sky+.019*(grain(gl_FragCoord.xy)-.5),1.);
}
vec4 quayMetal(vec3 paint,vec3 p){
    vec3 metal=yardMetal(paint,p).rgb;
    float dist=1.-smoothstep(-10.4,-1.69,p.y);
    vec3 haze=quayHaze();
    vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(0.,0.,1.e-10));
    bool station=lighting[0].y>.5;
    int kind=int(lighting[1].x),works=int(lighting[1].y);
    float graininess=grain(gl_FragCoord.xy);
    vec2 worksXY=p.xy-lighting[2].xy;
    bool patched=lighting[7].w>.5;
    float scale=lighting[0].w;
    vec3 surface=vec3(p.x+p.y*.23,p.y+p.z*.41,p.z);
    float flakes=field(surface.xy*17.+surface.z*12.);
    float seam=field(vec2(surface.x*22.,surface.z*2.6)+surface.y*4.);
    float rain=field(vec2(surface.x*4.,surface.z*.8)+surface.y*.37);
    float rust=smoothstep(.75,1.04,.47*rain+.34*seam+.29*flakes+(patched?.089:0.));
    float wet=field(p.xy*1.7+p.z*.62)+.48*flakes;
    // Runoff, corroded seams and chipped patches in the plating.
    metal=mix(metal,metal.ggr*vec3(1.64,.73,.42),rust*.79);
    metal*=vec3(.82,.86,.89)*(.64+.36*rain+.33*flakes+.231*(graininess-.5));
    float ridge=1.-smoothstep(.0,.049,abs(fract(p.z*3.94+.021*seam)-.5));
    metal*=1.-.19*ridge*(1.-abs(n.z));
    float night=.5+.5*cos(.261799*lighting[0].z);
    vec3 rimLight=vec3(.83,.46,.23)*(1.-.76*night)+haze*.24;
    metal+=rimLight*max(0.,-.81*n.x+.34*n.z)*.135*wet;
    // Reflected glow on the frayed standards and on the blankets.
    if(p.y>-.6&&p.y<3.2&&p.z>1.16&&p.z<3.56){
        float fabric=step(.16,paint.r-paint.b)*step(.45,paint.r);
        metal+=paint*fabric*(.15+.09*graininess);
    }
    // Warm stained glass, the photonic thread, exposed brine and
    // greenhouse panes are integral surfaces, independent of sun angle.
    if(paint.b>.99&&paint.g>.96)metal=vec3(.43,.88,1.)*(.71+.28*wet);
    if(abs(paint.r*255.-254.)<.1)metal=paint*(.86+.11*graininess);
    if(paint.b>.99&&paint.g<.57&&paint.r>.74)metal=paint*vec3(.59,.43,.84)+metal*.26;
    if(paint.g>.85&&paint.r<.37&&paint.b>.89)metal=paint*(.81+.21*field(p.xy*8.));
    if(paint.g>.98&&paint.b<.64)metal=paint*.71+metal*.41;
    if(abs(paint.r*255.-56.)<.1&&abs(paint.g*255.-173.)<.1){
        float plants=field(p.xy*6.+p.z*6.)+.52*field(p.xy*13.+p.z*7.);
        float edge=pow(1.-abs(n.y),3.);
        metal+=vec3(.14,.37,.09)*smoothstep(.43,1.12,plants)*(.37+.77*fract(p.z*2.));
        metal+=vec3(.21,.56,.67)*edge;
    }
    if(works==1&&abs(worksXY.x)<1.16&&abs(worksXY.y)<1.21&&p.z>2.12){
        metal=metal*1.37+paint*.168*graininess;
    }
    if(works==7&&paint.r>paint.g*1.43&&paint.b<.28&&p.z>1.64&&abs(p.x)<2.6){
        float facet=stNoise(p*.93)+.29*stNoise(p*6.);
        metal+=paint*(.28+facet*.43);
    }
    if(works==3&&abs(worksXY.x)<2.57&&abs(worksXY.y)<1.41){
        float core=exp(-1.4*length(vec2(worksXY.x,p.z)-vec2(0.,3.2)));
        metal+=vec3(.82,.19,.04)*core;
    }
    bool street=p.z<-.014&&abs(n.z)>.93;
    if(street){
        bool road=p.z>-.061;
        vec2 grid=p.xy*(road?vec2(1.63,2.1):vec2(.81,.69));
        grid.x+=.5*mod(floor(grid.y),2.);
        vec2 seams=.5-abs(fract(grid)-.5);
        float panel=smoothstep(.004,.027,min(seams.x,seams.y));
        float tile=grain(floor(grid));
        float shade=1.-.69*terrainShadow(p);
        vec3 base=road?vec3(.21,.197,.173):station?vec3(.083,.121,.159):vec3(.108,.131,.148)+haze*.071;
        float dust=field(p.xy*4.)+.36*field(p.xy*17.);
        float roughness=.54+.29*tile+.42*dust+.24*(graininess-.5);
        metal=base*roughness*(.43+.57*panel)*shade;
        metal+=vec3(.098,.057,.032)*rust;
        // Wet plates reflect distant windows in streaks down the lanes.
        float pool=smoothstep(.73,1.14,wet+.15*rain);
        metal=mix(metal,metal*.34+haze*(.083+.15*seam),pool);
        if(road)metal+=vec3(.037,.04,.046)*shade;
        if(station){
            float hatch=abs(fract((p.y+.6)*.27)-.5);
            metal+=vec3(.096,.27,.39)*(1.-smoothstep(.004,.016,hatch))*step(1.7,abs(p.x));
        }
        float berth=length(p.xy-lighting[6].xy);
        metal*=.35+.65*smoothstep(-.14,.46,berth-2.93*scale);
        float lip=abs(berth-3.23*scale);
        metal+=vec3(.68,.39,.083)*step(.46,fract(atan(p.y-lighting[6].y,p.x-lighting[6].x)*12.))*
           (1.-smoothstep(.03,.11,lip))*shade*(.31+.53*dust);
        float trench=lighting[7].x==0.?abs(p.x-lighting[7].y):lighting[7].x==1.?abs(p.y-3.77):9.;
        metal+=(works==3?vec3(.42,.095,.03):vec3(.075,.166,.19))*exp(-1.61*trench);
    }
    // Light spills from the doors, on both the vertical and horizontal
    // faces. The ink-dark strip at each building's foot grounds the walls.
    if(p.y>-3.&&p.z<3.7){
        for(int i=2;i<=5;i++){
            vec2 d=(p.xy-lighting[i].xy)/scale;
            vec3 c=i==3?vec3(.116,.47,.69):vec3(1.,.345,.055);
            if(i==2&&works==3)c=vec3(1.,.123,.013);
            float threshold=i==2?2.36:1.9;
            float dx=d.x+(i==2?.0:sign(lighting[i].x)*.41);
            vec3 span=vec3(.71*dx,d.y-threshold,p.z-.6);
            float light=1./(1.+dot(span,span)*2.1);
            if(street){
                vec2 outer=max(abs(d)-vec2(i==2?2.11:1.69,i==2?2.:1.42),0.);
                metal*=.33+.67*smoothstep(.0,.89,length(outer));
                vec2 streak=vec2(dx*2.8+.16*seam,(d.y-threshold)*.31);
                light+=max(0.,wet-.33)*exp(-length(streak))*(.21+.89*flakes);
            }
            metal+=c*light*(.34+.42*seam)*(.47+.39*night+.19*graininess);
        }
    }
    if(!station&&p.y< -4.11&&abs(n.z)<.32&&paint.g<.63){
        vec2 cell=vec2(p.x+p.y*.34,p.z)*vec2(16.,11.);
        // Dark apartments behind the still-functioning services.
        float losses=lighting[8].w*.01;
        float windows=step(.69+.31*losses,grain(floor(cell)));
        metal+=vec3(1.,.67,.31)*windows*smoothstep(.49,.65,fract(cell.y))*.46;
    }
    float lightwell=exp(-.51*abs(p.x+.53*projection.x));
    vec3 fog=haze+(station?vec3(.067,.093,.139):vec3(.57,.33,.15))*lightwell;
    if(!station)dist=1.-smoothstep(-9.7,-.83,p.y);
    float fogbank=.48+.13*rain+.29*field(vec2(p.x*.62,p.z*1.1));
    float density=dist*(station?.48:.79);
    metal=mix(metal,fog,density*fogbank);
    if(!station&&p.y< -3.1){
        vec2 uv=vec2(p.x,(p.z*viewpoint.z-p.y*viewpoint.w))/projection.xy+viewpoint.xy;
        metal=quayPlume(metal,uv);
        float base=(1.-smoothstep(-1.,1.64,p.z))*.33;
        metal=mix(metal,haze,base);
    }
    return vec4(metal,1.);
}
