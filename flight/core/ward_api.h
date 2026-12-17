#pragma once
// GALAXY. BERTH(PERSON_ID, bed or -1 to discharge, 0). Occupied beds
// cannot be overwritten. Patients keep their formation and inventory.
// WARD, -1: bed count, prototype bonus, standard and improved HP rates.
// WARD, bed: WARD_PATIENT gives PERSON_ID or -1 for a free bed.
// WARD, PERSON_ID: placement (-1 when unassigned), eligibility, actual
// hourly bonus, daily need and cover at present stock in treatment order.
enum WardKey {
    WARD_BEDS, WARD_BONUS, WARD_TRAVEL, WARD_CAMP,
    WARD_PATIENT, WARD_BED, WARD_ELIGIBLE, WARD_EXTRA, WARD_NEED, WARD_COVERED,
    WARD_FIT_TRAVEL, WARD_FIT_CAMP,
    WARD_CLINIC // PERSON_ID, additional HP next hour if camping at this port
};
