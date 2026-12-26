import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Pause, RefreshCw } from 'lucide-react';

interface Ripple {
  id: number;
  x: number;
  y: number;
  radius: number;
  opacity: number;
}

export const AnimeBoyWalking: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [isVideoReady, setIsVideoReady] = useState<boolean>(false);
  const [renderMode, setRenderMode] = useState<'extracted_video' | 'vector_recreation'>('extracted_video');

  // Fallback / Kinematic phase for vector mode
  const [phase, setPhase] = useState<number>(0);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const lastStepRef = useRef<'left' | 'right' | null>(null);

  // Video playback management (always strictly muted per requirement 7)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    video.playbackRate = playbackSpeed;

    if (isPlaying) {
      video.play().catch(() => {
        // Autoplay policy fallback
      });
    } else {
      video.pause();
    }
  }, [isPlaying, playbackSpeed, renderMode]);

  // Video Frame Cropper & Feathering Mask Render Loop
  // Extracts ONLY the 3D Anime Boy from the 384x848 video:
  // Cuts off right-side Instagram action buttons (x > 305: like, comment, share)
  // Cuts off bottom Instagram caption & username overlay (y > 675)
  // Cuts off top Instagram status bar (y < 70)
  useEffect(() => {
    let animId: number;
    const canvas = canvasRef.current;
    const video = videoRef.current;

    const render = () => {
      if (renderMode === 'extracted_video' && canvas && video && video.readyState >= 2) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const cw = canvas.width;
          const ch = canvas.height;

          // 1. Clear frame
          ctx.clearRect(0, 0, cw, ch);

          // 2. Source crop coordinates precisely isolating the 3D anime boy
          // Video natural dimensions: 384 x 848
          const sx = 22; // Skip left border
          const sy = 75; // Skip top status bar
          const sWidth = 282; // Strictly stop before right-side likes & comments column (starts at x=310)
          const sHeight = 595; // Strictly stop before bottom caption/user tag (starts at y=680)

          // 3. Draw cropped character centered onto canvas
          ctx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, cw, ch);

          // 4. Smooth elliptical feathering mask: blends character seamlessly into dark blue background
          // Completely eliminates any sharp rectangular video borders or video edges
          ctx.globalCompositeOperation = 'destination-in';
          const featherMask = ctx.createRadialGradient(
            cw * 0.5,
            ch * 0.5,
            ch * 0.22,
            cw * 0.5,
            ch * 0.5,
            ch * 0.49
          );
          featherMask.addColorStop(0, 'rgba(0, 0, 0, 1)');
          featherMask.addColorStop(0.72, 'rgba(0, 0, 0, 0.95)');
          featherMask.addColorStop(0.88, 'rgba(0, 0, 0, 0.4)');
          featherMask.addColorStop(1, 'rgba(0, 0, 0, 0)');

          ctx.fillStyle = featherMask;
          ctx.fillRect(0, 0, cw, ch);
          ctx.globalCompositeOperation = 'source-over';
        }
      }

      // Kinematic simulation phase for vector mode & ground ripples
      if (isPlaying) {
        setPhase((prev) => {
          const next = prev + 0.045 * playbackSpeed;
          return next >= Math.PI * 2 ? next - Math.PI * 2 : next;
        });
      }

      // Update ground ripples
      setRipples((prev) =>
        prev
          .map((r) => ({
            ...r,
            radius: r.radius + 1.8,
            opacity: r.opacity - 0.024,
          }))
          .filter((r) => r.opacity > 0)
      );

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [renderMode, isPlaying, playbackSpeed]);

  // Track footstep impacts for ambient ground pulse
  useEffect(() => {
    const sinVal = Math.sin(phase);
    if (sinVal > 0.94 && lastStepRef.current !== 'right') {
      lastStepRef.current = 'right';
      setRipples((prev) => [
        ...prev.slice(-4),
        { id: Date.now() + Math.random(), x: 140, y: 460, radius: 10, opacity: 0.8 },
      ]);
    } else if (sinVal < -0.94 && lastStepRef.current !== 'left') {
      lastStepRef.current = 'left';
      setRipples((prev) => [
        ...prev.slice(-4),
        { id: Date.now() + Math.random(), x: 180, y: 460, radius: 10, opacity: 0.8 },
      ]);
    }
  }, [phase]);

  // Vector kinematics calculations (when vector recreation mode is activated)
  const sinP = Math.sin(phase);
  const cosP = Math.cos(phase);
  const verticalBob = -Math.abs(sinP) * 11;
  const lateralSway = sinP * 3;
  const torsoTilt = sinP * 1.6;
  const headBob = Math.sin(phase * 2) * 2;
  const rightHipAngle = sinP * 28;
  const leftHipAngle = -sinP * 28;
  const rightKneeAngle = Math.max(0, -cosP * 38);
  const leftKneeAngle = Math.max(0, cosP * 38);
  const rightArmAngle = -sinP * 25;
  const leftArmAngle = sinP * 25;

  return (
    <div
      className="relative flex flex-col items-center justify-center w-full max-w-lg select-none"
      aria-label="3D Anime Boy Walking Character Stage"
    >
      {/* Hidden Source Video Element (Never directly visible to prevent showing Instagram controls) */}
      <video
        ref={videoRef}
        src="/anime_walk.mp4"
        autoPlay
        loop
        muted
        playsInline
        onLoadedData={() => setIsVideoReady(true)}
        className="hidden"
      />

      {/* Volumetric Blue Atmospheric Light Halo */}
      <div className="absolute -top-14 left-1/2 -translate-x-1/2 w-96 h-[480px] bg-gradient-to-b from-cyan-400/25 via-blue-600/15 to-transparent blur-3xl pointer-events-none rounded-full" />
      <div className="absolute top-1/3 left-1/4 w-72 h-72 bg-cyan-400/15 rounded-full blur-[90px] pointer-events-none animate-pulse" />

      {/* Main Character Display Stage */}
      <div className="relative w-[320px] sm:w-[360px] h-[480px] sm:h-[520px] flex items-center justify-center">
        {/* Soft Radial Ambient Ground Glow & Reflection */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-64 h-12 bg-cyan-400/20 blur-2xl rounded-full pointer-events-none" />

        {/* Ambient Ground Contact Ripples */}
        <svg
          className="absolute bottom-6 left-1/2 -translate-x-1/2 w-80 h-24 pointer-events-none"
          viewBox="0 0 320 96"
        >
          {ripples.map((r) => (
            <ellipse
              key={r.id}
              cx={r.x}
              cy={48}
              rx={r.radius * 2.2}
              ry={r.radius * 0.6}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.5"
              opacity={r.opacity}
            />
          ))}
        </svg>

        {/* PRESENTATION MODE 1: EXTRACTED VIDEO CHARACTER (No Instagram UI, seamless feathered edges) */}
        {renderMode === 'extracted_video' && (
          <div className="relative w-full h-full flex items-center justify-center">
            <canvas
              ref={canvasRef}
              width={340}
              height={520}
              className="w-full h-full object-contain filter drop-shadow-[0_20px_50px_rgba(6,182,212,0.35)]"
            />

            {!isVideoReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-cyan-400 text-xs space-y-2">
                <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
                <span>Isolating character...</span>
              </div>
            )}
          </div>
        )}

        {/* PRESENTATION MODE 2: RECREATED 3D ANIME VECTOR ENGINE (Pristine zero-artifact walk rig) */}
        {renderMode === 'vector_recreation' && (
          <div className="relative w-full h-full flex items-center justify-center">
            <svg
              viewBox="0 0 340 520"
              className="w-full h-full filter drop-shadow-[0_15px_30px_rgba(6,182,212,0.25)]"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="capRedGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ef4444" />
                  <stop offset="50%" stopColor="#dc2626" />
                  <stop offset="100%" stopColor="#991b1b" />
                </linearGradient>
                <linearGradient id="visorBrimGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#f87171" />
                  <stop offset="40%" stopColor="#dc2626" />
                  <stop offset="100%" stopColor="#7f1d1d" />
                </linearGradient>
                <linearGradient id="hoodieGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="60%" stopColor="#0f172a" />
                  <stop offset="100%" stopColor="#050811" />
                </linearGradient>
                <linearGradient id="pantsGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="40%" stopColor="#111827" />
                  <stop offset="100%" stopColor="#090d16" />
                </linearGradient>
                <linearGradient id="cyanSoleGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#06b6d4" />
                  <stop offset="50%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
                <linearGradient id="skinGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffedd5" />
                  <stop offset="70%" stopColor="#fed7aa" />
                  <stop offset="100%" stopColor="#fdba74" />
                </linearGradient>
              </defs>

              <g
                id="character-rig"
                transform={`translate(${160 + lateralSway}, ${170 + verticalBob}) rotate(${torsoTilt})`}
              >
                {/* Back Arm */}
                <g id="back-arm" transform={`translate(-35, -45) rotate(${leftArmAngle})`}>
                  <path d="M -5 0 Q -12 40 -8 70" stroke="url(#hoodieGrad)" strokeWidth="24" strokeLinecap="round" />
                  <g transform="translate(-8, 70) rotate(-14)">
                    <path d="M 0 0 Q -3 35 2 65" stroke="url(#hoodieGrad)" strokeWidth="20" strokeLinecap="round" />
                    <circle cx="2" cy="72" r="9" fill="url(#skinGrad)" />
                    <ellipse cx="0" cy="62" rx="10" ry="3" fill="#06b6d4" opacity="0.8" />
                  </g>
                </g>

                {/* Back Leg */}
                <g id="back-leg" transform={`translate(-18, 55) rotate(${leftHipAngle})`}>
                  <path d="M 0 0 Q -6 55 -4 95" stroke="url(#pantsGrad)" strokeWidth="28" strokeLinecap="round" />
                  <rect x="-18" y="35" width="14" height="22" rx="4" fill="#0b0f19" stroke="#1e293b" strokeWidth="1.5" />
                  <line x1="-18" y1="42" x2="-4" y2="42" stroke="#06b6d4" strokeWidth="1.5" opacity="0.7" />

                  <g transform={`translate(-4, 95) rotate(${leftKneeAngle})`}>
                    <path d="M 0 0 Q 3 45 4 85" stroke="url(#pantsGrad)" strokeWidth="22" strokeLinecap="round" />
                    <g transform="translate(4, 88) rotate(6)">
                      <path d="M -12 -5 L 14 -5 L 18 16 L 28 20 L 26 28 L -14 28 Z" fill="#0f172a" stroke="#1e293b" strokeWidth="1.5" />
                      <path d="M -14 0 L -8 0 L -8 24 L -14 24 Z" fill="#dc2626" />
                      <rect x="-14" y="24" width="41" height="5" rx="1" fill="#f8fafc" />
                      <rect x="-13" y="29" width="40" height="4" rx="2" fill="url(#cyanSoleGrad)" />
                    </g>
                  </g>
                </g>

                {/* Torso & Streetwear Hoodie */}
                <g id="torso">
                  <path d="M -26 -55 C -35 -60 -40 -35 -35 -20 C -30 -5 -25 5 -15 10 C 15 10 25 -5 32 -20 C 35 -35 30 -60 22 -55 Z" fill="#090d16" />
                  <path d="M -30 -45 Q -38 10 -24 60 L 24 60 Q 38 10 30 -45 Q 0 -58 -30 -45 Z" fill="url(#hoodieGrad)" stroke="#334155" strokeWidth="1.5" />
                  <line x1="0" y1="-42" x2="0" y2="58" stroke="#475569" strokeWidth="2.5" />
                  <line x1="0" y1="-42" x2="0" y2="58" stroke="#06b6d4" strokeWidth="1" strokeDasharray="3 3" opacity="0.8" />
                  <path d="M -28 -20 L -8 -5 L -8 22" stroke="#06b6d4" strokeWidth="1.8" fill="none" opacity="0.85" />
                  <path d="M 28 -20 L 8 -5 L 8 22" stroke="#06b6d4" strokeWidth="1.8" fill="none" opacity="0.85" />
                  <path d="M -20 22 L 20 22 L 18 52 L -18 52 Z" fill="#0b0f19" stroke="#1e293b" strokeWidth="1.5" />
                  <circle cx="0" cy="35" r="3.5" fill="#38bdf8" opacity="0.9" />
                  <path d="M -20 -48 Q 0 -42 20 -48 Q 15 -62 0 -60 Q -15 -62 -20 -48 Z" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.2" />
                </g>

                {/* Front Leg */}
                <g id="front-leg" transform={`translate(16, 55) rotate(${rightHipAngle})`}>
                  <path d="M 0 0 Q 6 55 4 95" stroke="url(#pantsGrad)" strokeWidth="30" strokeLinecap="round" />
                  <rect x="6" y="32" width="16" height="24" rx="4" fill="#0b0f19" stroke="#1e293b" strokeWidth="1.5" />
                  <rect x="18" y="40" width="3" height="8" rx="1" fill="#06b6d4" />

                  <g transform={`translate(4, 95) rotate(${rightKneeAngle})`}>
                    <path d="M 0 0 Q -2 45 -2 85" stroke="url(#pantsGrad)" strokeWidth="24" strokeLinecap="round" />
                    <g transform="translate(-2, 88) rotate(-4)">
                      <path d="M -14 -6 L 16 -6 L 22 16 L 32 20 L 30 28 L -16 28 Z" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
                      <path d="M -16 0 L -9 0 L -9 24 L -16 24 Z" fill="#dc2626" />
                      <rect x="-16" y="24" width="47" height="5.5" rx="1.5" fill="#f8fafc" />
                      <rect x="-15" y="29.5" width="46" height="4.5" rx="2" fill="url(#cyanSoleGrad)" />
                      <path d="M -2 8 Q 8 10 16 4" stroke="#38bdf8" strokeWidth="2" fill="none" opacity="0.9" />
                    </g>
                  </g>
                </g>

                {/* Head, Face & Red Cap */}
                <g id="head" transform={`translate(0, ${-68 + headBob})`}>
                  <path d="M -10 -2 L 10 -2 L 8 16 L -8 16 Z" fill="url(#skinGrad)" />
                  <path d="M -11 6 Q 0 10 11 6 L 10 12 Q 0 15 -10 12 Z" fill="#0f172a" stroke="#06b6d4" strokeWidth="1" />
                  <circle cx="0" cy="9" r="2" fill="#38bdf8" />
                  <path d="M -22 -32 C -24 -14 -20 2 -6 12 Q 0 16 6 12 C 18 4 24 -14 22 -32 Z" fill="url(#skinGrad)" stroke="#fed7aa" strokeWidth="1" />
                  <ellipse cx="-12" cy="-6" rx="6" ry="3" fill="#f87171" opacity="0.3" />
                  <ellipse cx="12" cy="-6" rx="6" ry="3" fill="#f87171" opacity="0.3" />

                  {/* Left Eye */}
                  <g transform="translate(-11, -12)">
                    <path d="M -8 -2 Q -1 -8 7 -2" stroke="#0f172a" strokeWidth="2.8" strokeLinecap="round" fill="none" />
                    <ellipse cx="0" cy="-1" rx="4.5" ry="6.5" fill="#0284c7" />
                    <ellipse cx="0" cy="1" rx="3.5" ry="4" fill="#38bdf8" />
                    <circle cx="1" cy="-3" r="1.8" fill="#ffffff" />
                  </g>

                  {/* Right Eye */}
                  <g transform="translate(11, -12)">
                    <path d="M -7 -2 Q 0 -8 8 -2" stroke="#0f172a" strokeWidth="2.8" strokeLinecap="round" fill="none" />
                    <ellipse cx="1" cy="-1" rx="4.5" ry="6.5" fill="#0284c7" />
                    <ellipse cx="1" cy="1" rx="3.5" ry="4" fill="#38bdf8" />
                    <circle cx="2" cy="-3" r="1.8" fill="#ffffff" />
                  </g>

                  <path d="M -4 7 Q 0 9 4 7" stroke="#991b1b" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.8" />

                  {/* Hair */}
                  <g id="anime-hair">
                    <path d="M -22 -20 L -25 -2 L -19 -8 Z" fill="#090d16" />
                    <path d="M 22 -20 L 25 -2 L 19 -8 Z" fill="#090d16" />
                    <path d="M -18 -26 L -14 -12 L -8 -22 Z" fill="#0f172a" />
                    <path d="M -9 -26 L -4 -10 L 1 -24 Z" fill="#0b0f19" />
                    <path d="M 1 -26 L 8 -11 L 14 -24 Z" fill="#0f172a" />
                    <path d="M 12 -26 L 19 -14 L 23 -22 Z" fill="#090d16" />
                    <path d="M -16 -18 L -14 -12" stroke="#38bdf8" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
                    <path d="M 6 -17 L 8 -11" stroke="#38bdf8" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
                  </g>

                  {/* Red Cap */}
                  <g id="red-cap">
                    <path d="M -26 -28 C -30 -58 -15 -74 0 -74 C 15 -74 30 -58 26 -28 Z" fill="url(#capRedGrad)" stroke="#7f1d1d" strokeWidth="1.5" />
                    <path d="M 0 -74 Q 0 -50 0 -28" stroke="#b91c1c" strokeWidth="1.8" fill="none" />
                    <ellipse cx="0" cy="-74" rx="4" ry="2.5" fill="#7f1d1d" stroke="#ef4444" strokeWidth="0.8" />
                    <g transform="translate(0, -48)">
                      <polygon points="0,-7 6,4 -6,4" fill="#ffffff" opacity="0.9" />
                      <circle cx="0" cy="0" r="1.5" fill="#dc2626" />
                    </g>
                    <path d="M -30 -30 C -36 -24 -20 -15 0 -15 C 20 -15 36 -24 30 -30 C 24 -38 -24 -38 -30 -30 Z" fill="url(#visorBrimGrad)" stroke="#991b1b" strokeWidth="1.8" />
                    <path d="M -24 -24 Q 0 -18 24 -24 Q 0 -28 -24 -24 Z" fill="rgba(0, 0, 0, 0.45)" />
                  </g>
                </g>

                {/* Forearm */}
                <g id="front-arm" transform={`translate(32, -45) rotate(${rightArmAngle})`}>
                  <path d="M 5 0 Q 14 40 10 70" stroke="url(#hoodieGrad)" strokeWidth="26" strokeLinecap="round" />
                  <path d="M -2 15 Q 8 28 6 45" stroke="#06b6d4" strokeWidth="2" fill="none" opacity="0.8" />
                  <g transform="translate(10, 70) rotate(16)">
                    <path d="M 0 0 Q 4 35 -2 65" stroke="url(#hoodieGrad)" strokeWidth="22" strokeLinecap="round" />
                    <circle cx="-2" cy="72" r="9.5" fill="url(#skinGrad)" />
                    <ellipse cx="-2" cy="62" rx="11" ry="3.5" fill="#06b6d4" opacity="0.85" />
                  </g>
                </g>
              </g>
            </svg>
          </div>
        )}
      </div>

      {/* Clean Status & Mode Toggle Pill (Audio toggle removed per requirement 7) */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.5 }}
        className="mt-3 flex items-center space-x-2.5 sm:space-x-3 px-3.5 py-1.5 rounded-full bg-slate-900/80 border border-cyan-500/30 backdrop-blur-md shadow-[0_0_20px_rgba(6,182,212,0.15)] text-xs"
      >
        {/* Isolated Character Badge */}
        <div className="flex items-center space-x-1.5 pr-2 border-r border-slate-700/60">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_#22d3ee]" />
          <span className="text-[11px] font-medium text-slate-200">
            {renderMode === 'extracted_video' ? 'Isolated Video Character' : 'Recreated 3D Engine'}
          </span>
        </div>

        {/* Play/Pause */}
        <button
          onClick={() => setIsPlaying(!isPlaying)}
          className="p-1 rounded text-slate-400 hover:text-cyan-300 transition-colors"
          title={isPlaying ? 'Pause animation' : 'Resume animation'}
          aria-label={isPlaying ? 'Pause animation' : 'Resume animation'}
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>

        {/* Speed Adjust */}
        <button
          onClick={() => {
            const next = playbackSpeed === 1.0 ? 0.75 : playbackSpeed === 0.75 ? 1.25 : 1.0;
            setPlaybackSpeed(next);
          }}
          className="px-1.5 py-0.5 rounded text-[10px] font-mono text-cyan-400 bg-cyan-500/10 border border-cyan-500/30 hover:border-cyan-400 transition-colors"
          title="Adjust animation speed (1.0x, 0.75x, 1.25x)"
        >
          {playbackSpeed}x
        </button>

        {/* Mode Switcher */}
        <button
          onClick={() =>
            setRenderMode(renderMode === 'extracted_video' ? 'vector_recreation' : 'extracted_video')
          }
          className="px-2 py-0.5 rounded text-[10px] font-medium text-slate-300 hover:text-cyan-300 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 transition-colors flex items-center space-x-1"
          title="Toggle between Isolated Video Character and Recreated 3D Vector Engine"
        >
          <RefreshCw className="w-3 h-3 text-cyan-400" />
          <span>{renderMode === 'extracted_video' ? 'Vector 3D' : 'Video'}</span>
        </button>
      </motion.div>
    </div>
  );
};
