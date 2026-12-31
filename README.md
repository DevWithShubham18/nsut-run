# NSUT RUN 3D — GTA Campus Edition

Full **3D third-person open-world GTA-style game** set on the real **Netaji Subhas University of Technology (NSUT), Sector-3, Dwarka, New Delhi** campus using **real Google Maps Satellite / Hybrid 3D ground tiles** and **synced Google Street View**.

## Features
- **3D NSUT Open World (`Three.js`)**: Real-time WebGL camera modes (`Chase 3D`, `1st Person`, `Action Low`, `Tactical High`, mouse-drag 360° orbit & zoom) over streaming `z=18–20` Google Maps Hybrid / Satellite / Roadmap tiles (`28.6102° N, 77.0377° E`) with 3D paved asphalt roads, curbs, sandstone plazas, 400m terracotta running track, sports courts, and cricket pitch.
- **Real Exact 3D NSUT Campus Map (`Three.js`)**: Full OSM-accurate 3D campus adapted from [`amananand958123/nsut-campus-3d`](https://github.com/amananand958123/nsut-campus-3d) with 88 campus buildings, walkable Admin Block portico & passage (with photo-relief mural), Library twin staircases, curved `"NETAJI SUBHAS UNIVERSITY OF TECHNOLOGY"` Main Gate fountain entrance, North Gate, Central Fountain Plaza, Mother Dairy, Nescafé, Design Dept, Boy's & Girl's Hostels, Sulahkul Bridge, 400m running track, Meta/WRI trees, Poly Haven PBR textures, and real-time Google Maps Hybrid / Satellite / Roadmap ground tiles (`28.6102° N, 77.0377° E`).
- **Sculpted 3D Main Character & Walking Controls**: Contoured clothed NSUT student protagonist with rucksack, wristwatch, procedural cloth weave, and 2-bone analytical IK stride/sprint/jump animation (`WASD` walk, `Shift` sprint, `Space` jump, `H` scatter, `F` enter/exit vehicles, `C` 1st/3rd person camera modes).
- **Synced Google Street View**: Live Street View Dashcam PiP + Full-Screen Street View Explorer (`V`) with verified NSUT campus & perimeter Street View anchors, working out of the box with zero API key plus optional Google Maps JS API Key (`google.maps.StreetViewPanorama`) support in Settings (`⚙`).
- **3D Vehicles, Missions & 400m Track**: Drive *Moksha GT*, *Hostel Raider 220*, *Dwarka Auto-Rickshaw*, *NSUT Eco Golf Cart*, *Day Scholar Swift*, *DTC 764 Bus*, and *NSUT Security Gypsy* with 3D spinning wheels, nitro flames, drift skidmarks, 5 campus missions, 5-star Campus Security chases, and live 400m track lap timing.

## Controls
- `WASD` / `Arrow Keys`: Walk / Drive (camera-relative on foot)
- `Mouse Drag` or `Q` / `E`: Orbit 3D Camera 360°
- `Scroll Wheel`: Zoom Camera
- `Space`: Jump (on foot) / Handbrake Drift (driving)
- `Shift`: Sprint (on foot) / Nitro Boost (driving)
- `F` / `Enter`: Enter / Exit / Hijack Vehicle
- `C`: Cycle 3D Camera Mode (Chase, 1st Person, Action Low, Tactical High)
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

## Attribution & Data Sources
- **3D NSUT Campus Architecture & Sculpted Character IK**: Adapted from [`amananand958123/nsut-campus-3d`](https://github.com/amananand958123/nsut-campus-3d)
- **Campus Buildings & Footpaths**: &copy; OpenStreetMap contributors (ODbL)
- **Tree Canopy Coordinates**: Meta &amp; World Resources Institute (CC BY 4.0)
- **PBR Stone, Brick, Road, Lawn &amp; Bark Textures**: Poly Haven (CC0)
- **Admin Block Portico Relief Photo**: Prateek Karandikar (CC BY-SA 3.0)

