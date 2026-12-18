# ORBITAL — Interactive 8K Earth Observation

Interactive 3D 8K Earth landing experience built with **React**, **Vite**, **Three.js / React Three Fiber**, **Custom GLSL Shaders**, **GSAP ScrollTrigger**, and **Web Audio API**.

## Features
- **8K NASA Earth Textures** (Daylight Blue Marble, Nightside Black Marble City Lights, 8K Clouds, Normal Relief, Ocean Specular)
- **Physical Optical-Depth Rayleigh Atmosphere Shader** with seamless horizon-to-space falloff and horizon sunburst flare
- **Interactive Day / Twilight / Nightside Controls** + continuous `0°–360°` solar angle slider
- **Slide-Driven Regional Zoom** (`01 GLOBAL`, `02 EUROPE`, `03 THAILAND`, `04 AMERICAS`, `05 ARCTIC`)
- **Thailand Orbital Dive Effect** with telephoto FOV transition and pulsing cyan radar sonar beacon (`13.75°N 100.50°E`)

## Quick Start

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```
