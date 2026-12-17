#pragma once
// Shared zone numbers for movement, table fixtures and streetscape.
// The first seven are addresses. Rows of vertical and horizontal wall
// use the same address, so the renderer can recover an entire frontage.
namespace avenue28 {
enum Zone {
    Clinic=1, Transit, Market, Cafe, Hotel, Garage, Courtyard,
    Deck=16, Sidewalk, Apron, Junction, Crossing, Platform, Service,
    Tree=32, Seat, Kiosk, Ramp, Shuttle, Overhaul, Planter, Basin, Lamp,
    AirAmbulance, Nacelle, Lighter, Hoist, CargoLift,
    Desk=48, Screen, Rack, Table, Lift, Stock, Power, Island, Flower, Medpod
};
}
