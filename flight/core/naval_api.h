#pragma once
// Drill or campaign engagement. Hull ids 0..2 agree with HullKind. World X,Z in
// metres. Heading zero faces +X, positive towards +Z (starboard).
enum NavalHull { NAV_VESPER, NAV_SWIFT, NAV_ARGOS, NAV_NEEDLE, NAV_MANTLE, NAV_HULLS };
enum NavalGroup { NAV_BOW, NAV_RIGHT, NAV_STERN, NAV_LEFT, NAV_GROUPS };
// a: PAUSE/CLOAK 1 or 0, THROTTLE [-.3,1], RUDDER [-1,1], COURSE
// [-2pi,2pi], TRACK/FIRE/CANCEL group, PRIORITY/BOOST PowerSlot.
// DISTRIBUTE (consumer,percent) for DRIVE, CAPACITOR or SHIELD. The
// remainder is shared proportionally. (CLOAK,1/0) reserves/releases
// cloak power ahead of the split. PRIORITY returns to the fixed queue.
// CHARGE 1 gives the capacitor first call on the bus until full,
// after a reserved cloak. CHARGE 0 returns to automatic charging.
// COAST cuts translational power without braking. DOCK and LEAVE commit
// a verified manual manoeuvre. Neither order can steer or advance time.
// SHIELD (group,percent) apportions shield recovery, 0..100. EQUALIZE
// (0,0) restores 25% per sector. AI and old commands still support
// FOCUS (a,b) = (starboard,forward), both [-1,1]. AUTOFIRE (1/0)
// is the master switch. ARM (group,1/0) sets one independent battery.
// Holding cancels queued orders for the affected batteries. Explicit
// FIRE remains a single shot regardless of the switches. Zero unused arguments.
enum NavalOrder {
    NAV_PAUSE, NAV_THROTTLE, NAV_RUDDER, NAV_COURSE, NAV_TRACK, NAV_FIRE, NAV_CANCEL,
    NAV_ESCAPE, NAV_BOARD, NAV_MANUAL, NAV_FOCUS, NAV_PRIORITY, NAV_BOOST, NAV_CLOAK, NAV_DISTRIBUTE,
    NAV_CHARGE, NAV_COAST, NAV_DOCK, NAV_LEAVE, NAV_SHIELD, NAV_EQUALIZE, NAV_TARGET,
    NAV_AUTOFIRE, NAV_ARM
};
enum NavalMode { NAV_HELM, NAV_STEER, NAV_AIM, NAV_FLEE, NAV_CLOSE, NAV_DRIFT };
enum NavalResult { NAV_IDLE, NAV_LIVE, NAV_VICTORY, NAV_DEFEAT, NAV_ESCAPED, NAV_BOARDED, NAV_DRAW };
// NAV_LAST after navalOrder. NAV_REASON previews a group including
// reserved energy. Values above NAV_POWER encode NAV_POWER+PowerReason.
enum NavalReason {
    NAV_OK, NAV_INVALID, NAV_INACTIVE, NAV_ARC, NAV_FAR, NAV_HIDDEN, NAV_QUEUED, NAV_EMPTY,
    NAV_POWER
};
// Ship ids are stable: 0 player, 1..NAV_OPPONENTS enemies. NAV_TARGET
// takes a living enemy id. NAV_SELECTED is the current helm and camera
// selection. Each battery aims at it if possible, otherwise the nearest
// visible contact in range and arc. A queued shot retains its own target.
// AIM_TARGET is that id or -1 without a solution. In that case aim fields
// describe how to reach the selected contact. Enemies aim at the player.
// DISTANCE and CLOSING use the selected enemy for ship=0 or the specified
// enemy otherwise. ESCAPE_TIME requires all survivors beyond ESCAPE_RANGE.
// CLOSEST is the nearest living opponent (0 if none). PURSUING indicates
// a living enemy inside the current exit radius. Group=0 for ship and
// match fields. SPEED is signed forward speed. PATH_SPEED is velocity magnitude.
// TARGET_SPEED is the helm setting, prior to power and boost effects.
// CENTER is absolute, OFFSET signed lead angle from CENTER, CHANCE 0..100.
// SECTOR and PROJECTION_* predict impact at current target velocity and
// current shield charge. The actual encounter can differ after a turn.
// PLOT_X/Z/HEADING take ship=0 and sample 0..20 in place of the
// group. Each sample advances .2 s under the current helm and power.
// SHOT_* and HIT_* are per firing group. AGEs are -1 before first use.
// *_SHIELD and *_HULL record points removed, not remaining reserves.
enum NavalKey {
    NAV_RESULT, NAV_PAUSED, NAV_SECONDS, NAV_LIMIT, NAV_DISTANCE, NAV_CLOSING,
    NAV_ESCAPE_RANGE, NAV_ESCAPE_TIME, NAV_ESCAPE_NEED, NAV_BOARD_RANGE, NAV_LAST,
    NAV_HULL, NAV_LENGTH, NAV_WIDTH, NAV_MASS, NAV_X, NAV_Z, NAV_VX, NAV_VZ, NAV_HEADING, NAV_YAW,
    NAV_SPEED, NAV_MAX_SPEED, NAV_TARGET_SPEED, NAV_THROTTLE_SET, NAV_RUDDER_SET, NAV_THRUST,
    NAV_MODE, NAV_TARGET_HEADING, NAV_TRACK_GROUP, NAV_BEARING, NAV_RELATIVE,
    NAV_CENTER, NAV_HALF_ARC, NAV_RANGE, NAV_OFFSET, NAV_IN_ARC, NAV_IN_RANGE,
    NAV_LEAD_X, NAV_LEAD_Z, NAV_FLIGHT, NAV_SECTOR, NAV_CHANCE, NAV_REASON, NAV_PENDING,
    NAV_SHOTS, NAV_HITS, NAV_SHOT_AGE, NAV_FROM_X, NAV_FROM_Z, NAV_TO_X, NAV_TO_Z, NAV_DURATION,
    NAV_HIT_AGE, NAV_HIT_SECTOR, NAV_HIT_X, NAV_HIT_Z, NAV_HIT_SHIELD, NAV_HIT_HULL,
    NAV_PATH_SPEED, NAV_YAW_MAX, NAV_ACCELERATION, NAV_TURN_DEMAND, NAV_SALVO_FLYING,
    NAV_RESERVED, NAV_PROJECTION_SHIELD, NAV_PROJECTION_HULL, NAV_SHOT_VELOCITY, NAV_BOARD_GAP,
    NAV_RELATIVE_SPEED, NAV_DOCK_SPEED, NAV_CAN_DOCK, NAV_CAN_LEAVE,
    NAV_PLOT_X, NAV_PLOT_Z, NAV_PLOT_HEADING,
    NAV_JETS, // signed maneuvering input (MW), including counter-steering
    NAV_INCOMING, // per player sector: 1 under fire, 2 struck within 1 s
    NAV_BREACH, // percent of full hull lost to fire on this receiving sector
    NAV_OPPONENTS, NAV_SELECTED, NAV_CLOSEST, NAV_PURSUING,
    NAV_QUEUED_TARGET, NAV_SHOT_TARGET, NAV_HIT_TARGET, // -1 without such an event
    NAV_AUTO_ENABLED, // player setting, temporarily inhibited by cloaking
    NAV_ELAPSED_MS, // exact simulated time including partial physics steps
    NAV_AIM_TARGET, NAV_ARMED // per-group solution and independent auto-fire setting
};
#ifdef __cplusplus
extern "C" {
#endif
// startNaval replaces only the drill. It starts paused. Commands and
// step return 1 on success. Time stops on terminal results. Step accepts
// 0..1000 ms per call. Split larger deltas in the caller, or skip suspended
// frames. A paused FIRE is committed on resume unless cancelled first.
int startNaval(unsigned seed,int hull,int enemy);
// count=1..3. Only the first count enemy hulls are used. Group drills
// require manual escape and docking. The campaign always has one enemy.
int startNavalGroup(unsigned seed,int hull,int count,int first,int second,int third);
int navalOrder(int order,double a,double b);
int navalStep(int milliseconds);
double readNaval(int ship,int group,int key);
double readPower(int ship,int id,int key);
#ifdef __cplusplus
}
#endif
