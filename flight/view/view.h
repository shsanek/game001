#pragma once
// As in Kokon, one depth-tested batch of projected triangles. z in [0,1].
// The first two world coordinates correspond to X and Z in core/api.h.
// Vertical model coordinates are measured from that plane.
struct Vertex { float x,y,z; unsigned rgba; };
static_assert(sizeof(Vertex)==16,"The host expects XYZ + RGBA8");
extern "C" {
    // On a planetary surface pass the unit focus as (cameraX, cameraZ,
    // craftX) and camera right as (craftZ, entrySeconds, actionSeconds).
    // XYZ vertices store world (x,y,0.5-z/256) for perspective projection.
    int draw(float width, float height, float cameraX, float cameraZ,
             float pixelsPerUnit, float angle, float seconds,
             int hover, float craftX, float craftZ,
             float entrySeconds=0, float actionSeconds=-1,
             int steps=0,int start=0,int via1=0,int via2=0,int via3=0,int record=0,int queued=0);
    // View-only clocks. Zero entry skips the shot, a negative or omitted
    // action age skips playback. The destination comes from the log.
    // Pass record > 0 if a subsequent selection has advanced the log.
    float actionDuration(int steps,int start=0,int via1=0,int via2=0,int via3=0);
    // For overlapping orders, fill UNITS cell ids as of the displayed
    // command. Only draw(..., queued=1) reads this presentation buffer.
    int *actionCells();
    // Portrait by identity (0), roster slot (PERSON) or tactical actor (UNIT).
    int drawPortrait(int person,int source=0);
    // Replace one slot for inspection only. Same addressing as fitInfo.
    int drawFitting(int person,int source,int index,int slot);
    // Inspection camera. Independent of navigation, reads no campaign timers.
    int drawTitle(float width,float height,float seconds,int hull,int configuring);
    int drawCabin(float width,float height);
    int drawYard(float width,float height,int hull,float yaw,float elevation);
    // Frozen service panorama for the current port. Its camera reuses
    // yard projection with [47] = -1 and [8..11] = variation, site, hour, scale.
    int drawPort(float width,float height);
    const Vertex *mesh();
    // Two vec4 uniforms for reconstructing tactical world coordinates:
    // inverse XY scales, inverse XY rotation / centre, seconds, zoom.
    // Older fields use [8..36] for 29 column visibility masks. Layout
    // [46]=19 has [8] -> 39x29 R8 (unknown/memory/live 0/127/255).
    // Districts use [37..39] for the RGBA light map, revision and site,
    // [40..42] for deck expansion and entry time, [43..45] for the shadow
    // radius and centre, and [47] to select this layout.
    // Naval view [47]=31. [46] is the number of opponents. [16..45]
    // hold the original pair. Two optional ships use four vec4 each at
    // [48..79] (position, heading, engines, last impact).
    // In a generated world: nine vec4 (toward star XYZ, variation), then
    // stellar type and variation. draw() hover=-2 shows the star atlas
    // with craftX specifying a preview destination or -1 for no preview.
    const float *worldView();
}
// Vertices [0,opaqueCount()) use normal depth testing. The remainder is light.
extern "C" int opaqueCount();
// Mode 0 samples the relief beneath direction xyz. Mode 1 intersects
// the most recent globe mesh at (x,y) in focal lengths and returns
// eye-space axial distance or -1 if the ray missed the globe.
extern "C" float groundRay(float x,float y,float z,float mode);
