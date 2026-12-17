#pragma once

// A campaign tick is always 1/6300 of a day. Distances in each map are in
// different units. These divisors convert a navigation step to calendar time.
namespace pace {
#ifdef ASTERA_16
// Only used to replay the frozen pre-17 integration traces in tests.
constexpr bool historical = true;
#else
constexpr bool historical = false;
#endif
constexpr unsigned system = historical ? 1 : 36;
constexpr unsigned surface = historical ? 1 : 3;
constexpr unsigned stellar = historical ? 1 : 60;
}
