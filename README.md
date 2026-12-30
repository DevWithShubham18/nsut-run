# NSUT RUN 3D — GTA Campus Edition

Full **3D third-person open-world GTA-style game** set on the real **Netaji Subhas University of Technology (NSUT), Sector-3, Dwarka, New Delhi** campus using **real Google Maps Satellite / Hybrid 3D ground tiles** and **synced Google Street View**.

## Features
- **3D NSUT Open World (`Three.js`)**: Real-time WebGL camera modes (`Chase 3D`, `1st Person`, `Action Low`, `Tactical High`, mouse-drag 360° orbit & zoom) over streaming `z=18–20` Google Maps Hybrid / Satellite / Roadmap tiles (`28.6102° N, 77.0377° E`) with 3D paved asphalt roads, curbs, sandstone plazas, 400m terracotta running track, sports courts, and cricket pitch.
- **Real 3D NSUT Campus Buildings & Landmarks**: Multi-story textured 3D brick & glass architecture with real-time shadows for Administrative Block (with 4-column portico & arch frieze), Connecting Block, Blocks 4–6 (ECE/BT, COE/IT, ICE/Mech), domed Central Library, Dr. APJ Abdul Kalam Complex, Smart Block, Student Centre, Ramanujan & Boys Hostels (BH-1–BH-4), Girls Hostels, Guest House, NSUT Main Gate Archway, Central Fountain, Indian Tricolor Flagpole, 3D Campus Trees, and Stunt Ramps.
- **3D Main Character & Walking Controls**: Sculpted articulated NSUT student protagonist with smooth walking/sprinting stride animation, jumping (`Space`), melee/scatter (`H`), and seamless enter/exit (`F`) for any campus vehicle.
- **Synced Google Street View**: Live Street View Dashcam PiP + Full-Screen Street View Explorer (`V`) with verified NSUT campus & perimeter Street View anchors, working out of the box with zero API key plus optional Google Maps JS API Key (`google.maps.StreetViewPanorama`) support in Settings (`⚙`).
- **3D Vehicles, Missions & 400m Track**: Drive *Moksha GT*, *Hostel Raider 220*, *Dwarka Auto-Rickshaw*, *NSUT Eco Golf Cart*, *Day Scholar Swift*, *DTC 764 Bus*, and *NSUT Security Gypsy* with 3D spinning wheels, nitro flames, drift skidmarks, 5 campus missions, 5-star Campus Security chases, and live 400m track lap timing.

## Controls
- `WASD` / `Arrow Keys`: Walk / Drive (camera-relative on foot)
- `Mouse Drag` or `Q` / `E`: Orbit 3D Camera 360°
- `Scroll Wheel`: Zoom Camera
- `Space`: Jump (on foot) / Handbrake Drift (driving)
- `Shift`: Sprint (on foot) / Nitro Boost (driving)
- `F` / `Enter`: Enter / Exit / Hijack Vehicle
- `C`: Cycle 3D Camera Mode
- `H`: Horn / Security Siren (or Scatter/Shove on foot)
- `V`: Toggle Full-Screen Google Street View Explorer
- `M`: Cycle Google Map Layer (Hybrid / Satellite / Street Map)
- `T`: Cycle Time of Day (Afternoon / Sunset / Night)
- `Tab`: Campus GPS & Fast Travel Map
- `U`: Mute / Unmute Procedural Web Audio

## Local Development
```bash
npm install
npm run dev
```
