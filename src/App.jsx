import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Crosshair,
  Globe,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
} from 'lucide-react';
import SpaceScene from './components/SpaceScene';
import { EARTH_DATA, EARTH_SLIDES, LIGHTING_PRESETS } from './data/planets';
import { spaceAudio } from './utils/audioEngine';

gsap.registerPlugin(ScrollTrigger);

export default function App() {
  const [showAtmosphere, setShowAtmosphere] = useState(true);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [sunAngle, setSunAngle] = useState(58);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [audioOn, setAudioOn] = useState(false);

  const containerRef = useRef(null);

  // Scroll-driven slide zoom across 5 clean transparent sections
  useEffect(() => {
    const ctx = gsap.context(() => {
      EARTH_SLIDES.forEach((slide, idx) => {
        const el = document.getElementById(slide.id);
        if (!el) return;
        ScrollTrigger.create({
          trigger: el,
          start: 'top 55%',
          end: 'bottom 45%',
          onEnter: () => setActiveSlideIndex(idx),
          onEnterBack: () => setActiveSlideIndex(idx),
        });
      });
    }, containerRef);

    const isThailandActive = Boolean(EARTH_SLIDES[activeSlideIndex]?.isThailandFocus);

  const handleZoomThailand = () => {
    const thIdx = EARTH_SLIDES.findIndex((s) => s.isThailandFocus);
    if (thIdx >= 0) {
      setZoomLevel(1.08);
      handleJumpToSlide(thIdx);
      spaceAudio.ping(980);
    }
  };

  return () => ctx.revert();
  }, []);

  useEffect(() => () => spaceAudio.stop(), []);

  const activeLightingMode = useMemo(() => {
    const norm = ((sunAngle % 360) + 360) % 360;
    if (norm <= 30 || norm >= 330) return 'day';
    if (norm >= 130 && norm <= 230) return 'night';
    return 'twilight';
  }, [sunAngle]);

  const handleSelectLighting = (angle) => {
    setSunAngle(angle);
    spaceAudio.ping(760);
  };

  const handleJumpToSlide = (idx) => {
    const target = document.getElementById(EARTH_SLIDES[idx].id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
      setActiveSlideIndex(idx);
      spaceAudio.ping(680 + idx * 45);
    }
  };

  const handleToggleAudio = () => {
    const enabled = spaceAudio.toggle();
    setAudioOn(enabled);
    if (enabled) spaceAudio.ping(740);
  };

  const handleZoom = (delta) => {
    setZoomLevel((z) => Number(Math.min(1.8, Math.max(0.75, z + delta)).toFixed(2)));
    spaceAudio.ping(820);
  };

  const isThailandActive = Boolean(EARTH_SLIDES[activeSlideIndex]?.isThailandFocus);

  const handleZoomThailand = () => {
    const thIdx = EARTH_SLIDES.findIndex((s) => s.isThailandFocus);
    if (thIdx >= 0) {
      setZoomLevel(1.08);
      handleJumpToSlide(thIdx);
      spaceAudio.ping(980);
    }
  };

  return (
    <div ref={containerRef} className="orbital-root">
      {/* Unobstructed Full-Screen 8K Earth */}
      <SpaceScene
        earth={EARTH_DATA}
        selectedMarker={null}
        onSelectMarker={() => {}}
        showAtmosphere={showAtmosphere}
        showOverlays={false}
        zoomLevel={zoomLevel}
        sunAngle={sunAngle}
        activeSlideIndex={activeSlideIndex}
      />

      {/* Minimal Top Slide Switcher */}
      <nav className="minimal-topbar" aria-label="Earth region slides">
        {EARTH_SLIDES.map((slide, idx) => (
          <button
            key={slide.id}
            type="button"
            className={`nav-pill ${activeSlideIndex === idx ? 'nav-pill--active' : ''}`}
            onClick={() => handleJumpToSlide(idx)}
          >
            {slide.index} {slide.navLabel}
          </button>
        ))}
      </nav>

      {/* Subtle Target Lock Pill when zoomed into Thailand */}
      {isThailandActive && (
        <div className="target-lock-pill" role="status">
          <Crosshair size={12} />
          <span>THAILAND · 13.75°N 100.50°E</span>
        </div>
      )}

      {/* Minimal Bottom Controls Dock (Day/Night + Thailand Dive + Layers + Zoom) */}
      <div className="minimal-dock" role="region" aria-label="Earth viewport controls">
        <button
          type="button"
          className={`dock-btn dock-btn--thailand ${isThailandActive ? 'dock-btn--active' : ''}`}
          onClick={handleZoomThailand}
        >
          <Crosshair size={12} />
          <span>THAILAND</span>
        </button>

        <div className="dock-divider" />

        <div className="dock-group" role="group" aria-label="Day and night presets">
          {LIGHTING_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`dock-btn ${activeLightingMode === preset.id ? 'dock-btn--active' : ''}`}
              onClick={() => handleSelectLighting(preset.angle)}
            >
              {preset.id === 'day' && <Sun size={12} />}
              {preset.id === 'twilight' && <Sunrise size={12} />}
              {preset.id === 'night' && <Moon size={12} />}
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        <label className="dock-slider">
          <input
            type="range"
            min="0"
            max="360"
            value={sunAngle}
            onChange={(e) => setSunAngle(Number(e.target.value))}
            aria-label="Solar angle"
          />
          <span>{Math.round(sunAngle)}°</span>
        </label>

        <div className="dock-divider" />

        <div className="dock-group">
          <button
            type="button"
            className={`dock-icon ${showAtmosphere ? 'dock-icon--active' : ''}`}
            onClick={() => setShowAtmosphere((v) => !v)}
            title="Toggle Atmosphere"
            aria-label="Toggle Atmosphere"
          >
            <Globe size={14} />
          </button>
          <button
            type="button"
            className="dock-icon"
            onClick={() => handleZoom(-0.15)}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="dock-icon"
            onClick={() => handleZoom(0.15)}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            className="dock-icon"
            onClick={() => setZoomLevel(1)}
            title="Reset zoom"
            aria-label="Reset zoom"
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            className={`dock-icon ${audioOn ? 'dock-icon--active' : ''}`}
            onClick={handleToggleAudio}
            title="Toggle Ambient Audio"
            aria-label="Toggle Ambient Audio"
          >
            {audioOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
        </div>
      </div>

      {/* Right-Edge Slide Dots */}
      <aside className="slide-rail" aria-label="Slide navigation">
        {EARTH_SLIDES.map((slide, idx) => (
          <button
            key={slide.id}
            type="button"
            className={`slide-dot ${activeSlideIndex === idx ? 'slide-dot--active' : ''}`}
            onClick={() => handleJumpToSlide(idx)}
            title={`${slide.index} ${slide.navLabel}`}
            aria-label={`Zoom to ${slide.navLabel}`}
          >
            <span className="slide-dot__pip" />
          </button>
        ))}
      </aside>

      {/* Pure Transparent Scroll Slides — Zero Text Blocking the Globe */}
      <main className="slide-track" aria-hidden="true">
        {EARTH_SLIDES.map((slide) => (
          <section key={slide.id} id={slide.id} className="slide-spacer" />
        ))}
      </main>
    </div>
  );
}
