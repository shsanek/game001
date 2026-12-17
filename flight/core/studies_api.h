#pragma once
// GALAXY only. STUDY(PERSON_ID, course or -1 to pause, 0) assigns one
// course per person. Changing courses preserves all unfinished work.
// readGame(STUDIES, course, ...) gives the prerequisite (-1 at the root),
// base flight ticks and bonus percentage. All other queries take PERSON_ID.
// STUDY_WORK_0 + course gives completed base ticks, including fractions.
// STUDY_LEFT_0 + course estimates ticks to finish at the current rate.
enum Course { STUDY_METHOD, STUDY_ASSEMBLY, STUDY_MENTOR, STUDY_PRECISION, STUDY_SEMINAR, STUDY_COUNT };
enum StudyKey {
    STUDY_NEEDS, STUDY_TICKS, STUDY_BONUS,
    STUDY_ACTIVE, STUDY_KNOWN, STUDY_AVAILABLE, STUDY_RATE, STUDY_CRAFT, STUDY_GROUP,
    STUDY_WORK_0, STUDY_WORK_1, STUDY_WORK_2, STUDY_WORK_3, STUDY_WORK_4,
    STUDY_LEFT_0, STUDY_LEFT_1, STUDY_LEFT_2, STUDY_LEFT_3, STUDY_LEFT_4,
    // By program id, then by PERSON_ID from FLIGHT_ACTIVE onward.
    FLIGHT_TICKS, FLIGHT_BONUS, FLIGHT_BATTLES,
    FLIGHT_ACTIVE, FLIGHT_READY, FLIGHT_USES, FLIGHT_LAST_XP,
    FLIGHT_WORK_0, FLIGHT_WORK_1, FLIGHT_WORK_2,
    FLIGHT_LEFT_0, FLIGHT_LEFT_1, FLIGHT_LEFT_2
};

// TRAIN_FLIGHT(PERSON_ID, program or -1 to pause, 0). One activity at a
// time, shared with STUDY. A finished program may not be replaced while
// it still has uses. The same person may study permanent skills meanwhile.
enum FlightProgram { FLIGHT_BRIEFING, FLIGHT_PRACTICE, FLIGHT_SERIES, FLIGHT_PROGRAMS };
