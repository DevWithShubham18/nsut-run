# NSUT RUN — GTA Campus Edition

Open-world 2.5D top-down GTA-style driving & free-roam game set directly on the real **Netaji Subhas University of Technology (NSUT), Sector-3, Dwarka, New Delhi** campus using **Google Maps Satellite / Hybrid imagery** and **Google Street View**.

## Features
- **Real NSUT Google Maps Background**: Live Web Mercator `z=17–20` Google Hybrid / Satellite / Roadmap tile renderer centered on NSUT Dwarka (`28.6102° N, 77.0377° E`), with 2.5D perspective-extruded campus buildings (Admin Block, Blocks 4–6, APJ Abdul Kalam Complex, Student Centre, Central Library, Boys & Girls Hostels, Guest House).
- **Synced Google Street View**: Live Street View Dashcam PiP + Full-Screen Street View Explorer (`V` key). Works out of the box with zero API key, plus an optional Settings slot for a Google Maps JavaScript API key (`google.maps.StreetViewPanorama` SDK).
- **GTA Vehicles & Drift Physics**: Drive and hijack the *Moksha GT Supercar*, *Hostel Raider 220 Bike*, *Dwarka Auto-Rickshaw*, *NSUT Eco Golf Cart*, *Day Scholar Swift*, *DTC 764 Shuttle Bus*, and *NSUT Security Gypsy* with handbrake drifting, nitro boost, skidmarks, and Moksha/Cricket stunt ramps.
- **Missions, Wanted System & 400m Track Timer**: 5 campus missions (*8:55 AM Proxy Dash*, *Nescafe Express Delivery*, *Moksha Fest Headliner Run*, *400m Track Lap Record*, *Fountain Drift King*), 5-star Campus Security chases, and live lap timing on the 400m running track.

## Controls
- `WASD` / `Arrow Keys`: Drive / Walk
- `Space`: Handbrake Drift
- `Shift`: Nitro Boost / Sprint
- `F` / `Enter`: Enter / Exit / Hijack Vehicle
- `H`: Horn / Toggle Security Siren
- `V`: Toggle Full-Screen Google Street View Explorer
- `M`: Cycle Map Layer (Hybrid / Satellite / Street Map)
- `T`: Cycle Time of Day (Afternoon / Sunset / Night)
- `Tab`: Open Campus GPS & Fast Travel Map
- `U`: Mute / Unmute Procedural Web Audio

## Local Development
```bash
npm install
npm run dev
```
