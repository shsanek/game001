#pragma once
// REPUTATION. SCORE through DAY use FactionId. A group's last recorded
// change survives the port's rolling log. SHOP uses the current dock.
// ACCESS and CLIENT take JobKind and describe eligibility only.
// Forecasts use id = (JobKind+1)*FCT_COUNT + faction (-1 for signed)
// or StoryId*FCT_COUNT + faction. Values are signed and cap-aware.
// SHIPMENT takes a cargo index. The three radio/raid previews use id 0.
enum ReputationKey {
    REP_SCORE, REP_REASON, REP_CHANGE, REP_DAY, REP_SHOP, REP_ACCESS, REP_CLIENT,
    REP_FINISH, REP_CANCEL, REP_FAIL, REP_DONATE, REP_STORY_A, REP_STORY_B, REP_STORY_C,
    REP_STORY_QUIT, REP_STORY_FAIL, REP_SHIPMENT, REP_PEACE, REP_CLASH, REP_DEFEAT,
    REP_PURSUIT, REP_PASSAGE, REP_THRESHOLD, REP_TRADE, REP_WRONG_SIGNAL
};
enum ReputationReason {
    REP_NONE, REP_COMMISSION, REP_CANCELED, REP_FAILED, REP_DIVERTED, REP_GIFT,
    REP_RELIEF, REP_AID, REP_RESTOCK, REP_PARLEY, REP_ATTACK, REP_RAID,
    REP_SURVIVORS, REP_FILTERS, REP_COOLING, REP_GARDEN, REP_BROADCAST, REP_SILENCE,
    REP_RESCUE, REP_MINE, REP_RETURN, REP_SHARE, REP_RESERVE, REP_UNCOVER, REP_FORGERY,
    REP_EMPTY, REP_BEDS, REP_WRONG, REP_REASON_COUNT
};
