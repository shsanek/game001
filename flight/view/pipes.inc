// Floor socket, bolted pressure flange, recessed ladder, pipe bends and
// two grab rails. The hex stays open to people moving across the cover.
static void pipeHatch(int id,int end,float time,float zoom,bool lights,const motion::Play& play){
    const bool cycling=play.pipe && play.mover>=0 && (play.cells[0]==id || play.cells[1]==id);
    const Color amber=0xffaa44,iron=0x51616a,black=0x101b23,brass=0xc68743;
    const Color lamp=cycling?0x70ffe3:amber;
    const bool near=zoom>32;
    if(lights){
        if(!coord(id,VISIBLE))return;
        glow(0,0,.19f,.99f,lamp,cycling?100:43);
        for(int s=-1;s<=1;s+=2)glow(.62f*s,0,.24f,.27f,lamp,134+34*fsin(3*time));
        return;
    }
    // Run the paired feed into a surveyed service wall. A hidden wall
    // cannot reveal its direction or leave a line pointing into the fog.
    for(int d=0;d<6;++d){
        int v=neighbor(id,d);
        if(v<0 || !coord(v,EXPLORED) || coord(v,PROP_KIND)>0)continue;
        int kind=int(coord(v,DISTRICT_PART));
        if(kind!=LOT_MACHINE && kind!=LOT_WALL && kind!=LOT_CRATE)continue;
        origin(coord(id,X),coord(id,Z),coord(id,Y),d*PI/3);
        for(int s=-1;s<=1;s+=2){
            box(.822f,.178f*s,.096f,.226f,.134f,.176f,iron);
            box(.822f,.178f*s,.19f,.207f,.076f,.038f,brass);
        }
        break;
    }
    const int sides=near?24:12;
    // The top annulus sits above a dark shaft. Keep the centre low for
    // normal footfalls, step numbers and target selection.
    cyl(0,0,.011f,.82f,.044f,black,sides,.79f);
    ring(.79f,.041f,iron,sides,.28f);
    ring(.76f,.043f,amber,24,.133f,true);
    ring(.56f,.049f,brass,sides,.04f);
    disk(0,0,.51f,.51f,.04f,0x080e14);
    for(int i=0;i<4;i++){
        const float y=-.34f+i*.133f;
        tile(0,y,.044f,.53f-.056f*i,.052f,i==0?0xb5b7a3:i==1?iron:0x273b48);
    }
    for(int s=-1;s<=1;s+=2){
        const float x=s*.631f;
        box(x,0,.118f,.163f,.51f,.162f,iron);
        box(x,0,.213f,.13f,.19f,.035f,lamp);
        if(!near)continue;
        // Paired copper return pipes with crimped collars.
        for(int j=0;j<2;j++){
            const float dx=s*(.22f+.104f*j),y=-.625f+.062f*j;
            rod({dx,y,.11f},{x,y,.11f},.046f,brass);
            rod({x,y,.11f},{x,-.21f,.11f},.049f,brass);
            rod({dx,y,.11f},{dx,y,0},.053f,iron);
            rod({x,-.35f,.11f},{x,-.29f,.11f},.077f,iron);
        }
        rod({s*.45f,.34f,.06f},{s*.45f,.34f,.40f},.047f,brass);
        rod({s*.45f,.34f,.40f},{s*.26f,.58f,.40f},.047f,amber);
        rod({s*.26f,.58f,.40f},{s*.26f,.58f,.06f},.047f,brass);
        for(int j=0;j<4;j++){
            const float a=j*PI*.25f+.37f;
            cyl(.667f*fcos(a)*s,.667f*fsin(a)*s,.067f,.039f,.046f,0xc0c3bc,6);
        }
    }
    box(0,.68f,.075f,.33f,.167f,.064f,black);
    for(int i=0;i<=end;i++)tile((i-.5f*end)*.117f,.68f,.109f,.067f,.12f,lamp);
}
