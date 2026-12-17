#pragma once
// Shared survey labels. A zone identifies the physical use of the tile,
// while the district part always owns its mobility and cover rules.
namespace afterwar28 {
enum Zone {
    Shell=1, Ward, Flats, Relay, Hut, Workshop, Kitchen, Pump,
    Ash=10, Avenue, Span, Crater, Ejecta, Fracture, Scar, Wreck, Scanner, Triage,
    Square=20, Guide, Anchor, Dock, Clamp, Coil, Switch, Lift, Shutter, Cradle,
    Dust=30, Market, Basin, Tank, Tap, Garden, Stall, Cask, Bed, Boiler, Bin, Freight, SmallImpact, LargeImpact
};
}
