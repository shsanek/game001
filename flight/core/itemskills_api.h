#pragma once
// Persistent journal IDs. A module + skill pair fixes the historical rolls
// even after a gear swap. 0..2 are the legacy training and wildlife actions.
enum ActionType {
    CONTACT, PULSE, FOCUSED,
    TICK_TOUCH, TICK_PUSH, COMB_TOUCH, COMB_PHASE, FORK_TOUCH, FORK_CROWN,
    CORE_TOUCH, CORE_LOCK, WHIP_TOUCH, WHIP_FAULT, WHIP_RETURN,
    GLINT_PULSE, GLINT_FOCUS, RIPPLE_PULSE, RIPPLE_FOCUS,
    PRISM_PULSE, PRISM_FOCUS, TIDE_PULSE, TIDE_FOCUS, NOVA_PULSE, NOVA_FOCUS,
    PIKE_REACH, GUARD_TOUCH, GUARD_WALL,
    // Requires the corresponding crew of a mine, dock or deck.
    MINE_CHIP, PORT_HAUL, DECK_TRIP,
    IRT_CHORD, IRT_SNARE, IRT_BASH,
    FAN_SWEEP, SHEAR_CUT, BEAM_ARC, BEAM_LANE, ACTION_COUNT
};
