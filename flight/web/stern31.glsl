// s[0..3] eye/focal, right/centre, up/width, forward/height.
// s[4..11] first pair, s[12..19] optional flankers. Surface codes 3
// and 4 are reserved for the station and rocks in every formation.
precision highp float;
precision highp int;
uniform vec4 s[20];
uniform int pass;
const vec3 sun=vec3(.630,.574,.523);
vec4 craft(int id,int k){
    return s[id<2?4+id+2*k:12+(id-2)*4+k];
}
vec3 shadow(vec3 p,int ship) {
    vec4 body=craft(ship,0);
    vec3 d=(p-body.xyz)/body.w;
    vec3 u=normalize(vec3(-sun.y,sun.x,0.)),v=cross(sun,u);
    float y=1.58*dot(d,v);
    if(s[11].z>1.) y=.5*y+(ship<2?-.5:.5);
    return vec3(.79*dot(d,u)+float(ship%2)-.5,y,-1.42*dot(d,sun));
}
#ifdef VERTEX
layout(location=0) in vec3 p;
layout(location=1) in vec4 c;
uniform int solid;
out vec3 world;
out vec4 albedo;
flat out int surface;
void main(){
    vec2 resolution=vec2(s[2].w,s[3].w);
    vec2 shift=vec2(0.,1.-2.*s[1].w);
    vec2 k=2.*s[0].w/resolution;
    albedo=c;
    world=p;
    surface=gl_VertexID<solid?int(c.a*255.+.5):0;
    if(pass==1){
        int id=surface>4?surface-3:surface-1;
        gl_Position=(surface==3||surface==4)?vec4(3.,3.,3.,1.):vec4(shadow(p,id),1.);
    }else if(pass<0){
        vec2 uv=2.*vec2((gl_VertexID<<1)&2,gl_VertexID&2)-1.;
        vec2 q=(uv-shift)/k;
        world=s[3].xyz+s[1].xyz*q.x+s[2].xyz*q.y;
        gl_Position=vec4(uv,1.,1.);
    }else{
        vec3 delta=p-s[0].xyz;
        vec2 a=vec2(dot(delta,s[1].xyz),dot(delta,s[2].xyz));
        float z=dot(delta,s[3].xyz);
        gl_Position=vec4(a*k+z*shift,1.00012*z-.54,z);
    }
}
#else
uniform highp sampler2D shadows;
in vec3 world;
in vec4 albedo;
flat in int surface;
out vec4 color;
float noiseAt(vec2 q){
    vec3 p=fract(q.xyx*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}
float noise(vec2 p){
    vec2 k=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(noiseAt(k),noiseAt(k+vec2(1.,0.)),u.x),
               mix(noiseAt(k+vec2(0.,1.)),noiseAt(k+1.),u.x),u.y);
}
float octave(vec2 p){
    float a=0.,b=.5;
    for(int i=0;i<5;i++){
        a+=b*noise(p);
        p=mat2(1.7,-1.2,1.2,1.7)*p+5.23;
        b*=.5;
    }
    return a;
}
vec3 starlight(vec2 p,float frequency,float size){
    vec2 tile=floor(p*frequency);
    vec2 d=fract(p*frequency)-.22-.56*vec2(noiseAt(tile),noiseAt(tile+93.));
    float l=length(d)/size,v=noiseAt(tile+11.);
    vec3 rgb=mix(vec3(.48,.73,1.),vec3(1.,.71,.47),noiseAt(tile+74.));
    float light=1.-smoothstep(.0,1.3,l);
    if(v>.974)light+=.27*exp(-.51*l)+.52*(1.-smoothstep(.0,3.8,l))*
                  (1.-smoothstep(.0,.018,min(abs(d.x),abs(d.y))));
    return rgb*light*v*v;
}
// A ringed planet. The foreground dust crosses the sunlit crescent and
// disappears in the shadow of the sphere. All rays rotate with the camera.
vec3 planet(vec3 d,vec3 sky){
    vec3 center=normalize(vec3(.73,-.69,-.01));
    float radius=.279;
    float z=dot(d,center);
    if(z<.73)return sky;
    vec3 diff=d*z-center;
    float b=length(diff),entry=4.;
    vec3 rim=vec3(.26,.61,.94);
    float glow=exp(-31.*abs(b-radius));
    sky+=glow*rim*.22;
    if(b<radius){
        entry=z-sqrt(radius*radius-b*b);
        vec3 n=normalize(d*entry-center);
        float diffuse=dot(n,sun);
        vec2 p=vec2(dot(n,vec3(.69,.73,0.)),n.z)+n.y*.23;
        p=mat2(.92,.39,-.39,.92)*p;
        float land=octave(p*7.5+3.);
        float cloud=octave(p*24.+land*1.6);
        float storm=octave(p*109.+cloud*2.7);
        vec3 ocean=vec3(.066,.145,.226);
        vec3 rock=mix(vec3(.205,.139,.104),vec3(.53,.4,.31),storm);
        vec3 ground=mix(ocean,rock,smoothstep(.45,.525,land-.085*cloud));
        ground=mix(ground,vec3(.91,.855,.79),smoothstep(.44,.81,cloud+.21*storm));
        float air=pow(max(0.,1.+dot(n,d)),2.4);
        float sunlight=smoothstep(-.16,.65,diffuse);
        sky=vec3(.014,.025,.048)+ground*(.061+.93*sunlight);
        sky+=rim*air*(.34+.85*sunlight)+glow*rim*(.13+.28*sunlight);
        sky+=vec3(.87,.435,.155)*smoothstep(.73,.82,storm)*smoothstep(.35,.52,land)*(1.-sunlight);
    }
    vec3 axis=normalize(vec3(-.39,-.16,.9));
    float h=dot(d,axis),t=dot(center,axis)/h;
    vec3 v=d*t-center;
    float r=length(v)/radius;
    if(t>0.&&t<entry&&r>1.17&&r<2.1){
        float band=smoothstep(1.17,1.34,r)*(1.-smoothstep(1.83,2.1,r));
        band*=.34+.66*noise(vec2(r*18.,.1));
        band*=.53+.47*noise(vec2(r*210.,3.));
        band*=.4+.6*smoothstep(.009,.013,abs(r-1.52));
        float dist=length(v-min(0.,dot(v,sun))*sun);
        vec3 dust=mix(vec3(.075,.114,.187),vec3(.924,.723,.515),smoothstep(.24,.31,dist));
        sky=mix(sky,dust,band);
    }
    return sky;
}
vec3 background(vec3 d){
    vec2 p=vec2(atan(d.y,d.x),asin(d.z));
    float a=octave(d.xy*2.9+d.z*4.5);
    float b=octave(d.xz*9.3+d.y*6.4+a*1.3);
    float c=octave(d.yz*22.2+d.x*15.+b*2.);
    float haze=d.z-.2*d.y+.54*(a-.57)+.104*(c-.6)+.02;
    float lane=exp(-4.83*abs(haze));
    float core=exp(-14.6*abs(haze+.084*(b-.44)));
    vec3 dust=mix(vec3(.153,.25,.386),vec3(.47,.238,.126),smoothstep(.29,.83,b));
    vec3 sky=vec3(.007,.013,.024)+(.012+.048*b)*vec3(.4,.61,.89);
    sky+=dust*(.16+.75*lane+.59*core)*smoothstep(.23,.89,b+.26*c-.18*a);
    sky*=1.-.77*lane*smoothstep(.42,.71,c);
    sky+=starlight(p,99.,.078)*(.27+.5*core)+.58*starlight(p+6.,44.,.053)+.7*starlight(p,14.,.032);
    sky=planet(d,sky);
    float angle=length(d-sun);
    sky+=vec3(1.,.684,.366)*(.033/(angle+.048)+.7*exp(-angle*14.)+2.*exp(-angle*140.));
    return sky+(noiseAt(gl_FragCoord.xy)-.5)*.021;
}
float visibility(vec3 worldPos,int id,float incidence){
    vec3 uvz=.5+.5*shadow(worldPos,id);
    float z=uvz.z-.00073-.00115*(1.-incidence);
    vec2 t=vec2(.52,-.52)/1536.;
    return .25*(step(z,texture(shadows,uvz.xy+t.xx).r)+step(z,texture(shadows,uvz.xy+t.xy).r)+
                step(z,texture(shadows,uvz.xy+t.yx).r)+step(z,texture(shadows,uvz.xy+t.yy).r));
}
vec3 metal(vec3 p,vec3 paint,int id){
    vec3 eye=normalize(s[0].xyz-p);
    vec3 n=normalize(cross(dFdy(p),dFdx(p)));
    float incidence=max(dot(n,sun),0.);
    float light=incidence;
    vec3 axis=vec3(1.,0.,0.);
    vec3 local=p;
    float hull=1.;
    if(id<4){
        light*=visibility(p,id,incidence);
        axis=craft(id,1).xyz;
        local-=craft(id,0).xyz;
        hull=craft(id,1).w;
    }
    vec2 horizontal=vec2(dot(local.xy,axis.xy),dot(local.xy,vec2(-axis.y,axis.x)));
    vec2 grid=horizontal*.74+local.z*vec2(.397,.92);
    grid.x+=floor(grid.y)*.5;
    vec2 seam=abs(fract(grid)-.5);
    float edge=max(seam.x,seam.y);
    float plate=noiseAt(floor(grid));
    float grain=noise(grid*24.);
    float joints=smoothstep(.45,.49,edge);
    float scratches=noise(vec2(1.89*grid.x,56.*grid.y));
    float scorch=1.-smoothstep(.04,.44,octave(grid*.67)+.38*hull-.36);
    float wear=grain*.16+.28*plate+.22*scratches-.22*joints-.19;
    float facing=max(0.,dot(n,eye));
    float fresnel=pow(1.-facing,3.);
    vec3 reflectSky=reflect(-eye,n);
    float sheen=max(0.,dot(reflectSky,sun));
    vec3 warm=vec3(1.,.869,.704);
    vec3 cool=vec3(.48,.697,.953);
    float bounce=.229+.16*(n.z*.5+.5)+.19*max(0.,-n.y);
    paint=mix(paint,vec3(dot(paint,vec3(.3,.55,.15))),.2);
    vec3 color=paint*(1.+wear)*(cool*bounce+1.25*warm*light);
    color+=warm*(.36*pow(sheen,13.)+.91*pow(sheen,87.))*light*(1.+wear);
    color+=cool*(.14+.26*fresnel)*smoothstep(.06,.91,reflectSky.z)*(.71+wear);
    color+=fresnel*cool*.18;
    color*=1.-.73*scorch*(1.-hull);
    if(id<4){
        bool warmLamp=distance(albedo.rgb,vec3(1.,.87,.565))<.015;
        bool blueLamp=distance(albedo.rgb,vec3(.569,.98,1.))<.015;
        if(warmLamp||blueLamp)color=mix(color,albedo.rgb*1.17,smoothstep(.1,.45,hull));
        if(craft(id,2).y>.5)color=color*.36+vec3(.14,.46,.59)*fresnel;
        vec3 event=id==0?s[10].xyz:id==1?vec3(s[10].w,s[11].xy):craft(id,3).xyz;
        vec2 polar=normalize(horizontal);
        vec2 hit=vec2(cos(event.x*1.570796),sin(event.x*1.570796));
        float spill=pow(max(0.,dot(polar,hit)),4.)*max(0.,1.-event.y*2.);
        color+=spill*vec3(.11,.54,.88);
        if(event.z>=0.){
            vec2 breach=vec2(cos(event.z*1.570796),sin(event.z*1.570796));
            float heat=smoothstep(.57,.98,dot(polar,breach));
            float ash=heat*smoothstep(.09,.49,scorch+.2*grain);
            color*=1.-ash*.77;
            color+=vec3(1.,.22,.04)*heat*smoothstep(.67,.92,scorch+.12*grain);
        }
        // Cold spill around the engine cowls.
        float aft=smoothstep(.27,.53,-horizontal.x/craft(id,0).w);
        color+=vec3(.033,.112,.211)*aft*(.41+craft(id,2).x)*hull;
    }else if(id==5){
        vec2 face=p.xy+vec2(.31,.67)*p.z;
        float strata=octave(face*.58);
        float grit=noise(face*3.);
        color=mix(color,vec3(.28,.225,.21),.12);
        color*=.34+strata*.51+grit*.28;
        color=mix(color,vec3(.071,.098,.143),smoothstep(191.,1190.,length(p-s[0].xyz))*.73);
    }else{
        color=mix(color*.67,vec3(.093,.116,.153),smoothstep(240.,1380.,length(p-s[0].xyz))*.81);
    }
    return color;
}
void main(){
    if(pass==1)color=vec4(0.);
    else if(pass<0)color=vec4(background(normalize(world)),1.);
    else if(surface==0)color=vec4(albedo.rgb*albedo.a,0.);
    else {
        int id=surface<=2?surface-1:surface<=4?surface+1:surface-3;
        color=vec4(metal(world,albedo.rgb,id),1.);
    }
}
#endif
