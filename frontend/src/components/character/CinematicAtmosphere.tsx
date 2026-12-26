import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  size: number;
  speedY: number;
  speedX: number;
  opacity: number;
  pulseSpeed: number;
}

interface CodeGlyph {
  text: string;
  x: number;
  y: number;
  opacity: number;
  speedY: number;
  size: number;
}

export const CinematicAtmosphere: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    // Subtle blue floating bokeh particles
    const particles: Particle[] = Array.from({ length: 45 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() * 2.5 + 0.8,
      speedY: -(Math.random() * 0.4 + 0.15),
      speedX: (Math.random() - 0.5) * 0.3,
      opacity: Math.random() * 0.5 + 0.15,
      pulseSpeed: Math.random() * 0.02 + 0.01,
    }));

    // Ambient floating codebase glyphs
    const glyphsPool = ['{ }', '=>', '01', 'λ', 'async', 'fn', 'AST', 'AI', '::', '//', '<Code/>'];
    const codeGlyphs: CodeGlyph[] = Array.from({ length: 14 }, () => ({
      text: glyphsPool[Math.floor(Math.random() * glyphsPool.length)],
      x: Math.random() * width,
      y: Math.random() * height,
      opacity: Math.random() * 0.15 + 0.05,
      speedY: -(Math.random() * 0.3 + 0.1),
      size: Math.floor(Math.random() * 4) + 11,
    }));

    let frame = 0;

    const render = () => {
      frame++;
      ctx.clearRect(0, 0, width, height);

      // 1. Deep cinematic gradient base
      const bgGrad = ctx.createRadialGradient(
        width * 0.35,
        height * 0.55,
        50,
        width * 0.5,
        height * 0.5,
        width * 0.9
      );
      bgGrad.addColorStop(0, '#0a1324');
      bgGrad.addColorStop(0.4, '#060a14');
      bgGrad.addColorStop(1, '#020408');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Volumetric blue atmospheric light cone (behind character on left)
      const lightCone = ctx.createRadialGradient(
        width * 0.28,
        height * 0.45,
        10,
        width * 0.28,
        height * 0.65,
        height * 0.75
      );
      lightCone.addColorStop(0, 'rgba(6, 182, 212, 0.22)');
      lightCone.addColorStop(0.35, 'rgba(14, 116, 144, 0.12)');
      lightCone.addColorStop(0.7, 'rgba(3, 105, 161, 0.05)');
      lightCone.addColorStop(1, 'transparent');
      ctx.fillStyle = lightCone;
      ctx.fillRect(0, 0, width, height);

      // 3. Cybernetic floor grid perspective (horizontal horizon)
      const horizonY = height * 0.72;
      ctx.save();
      ctx.lineWidth = 1;

      // Horizon glow line
      const horizonGrad = ctx.createLinearGradient(0, horizonY, width, horizonY);
      horizonGrad.addColorStop(0, 'transparent');
      horizonGrad.addColorStop(0.2, 'rgba(6, 182, 212, 0.15)');
      horizonGrad.addColorStop(0.4, 'rgba(56, 189, 248, 0.35)');
      horizonGrad.addColorStop(0.6, 'rgba(6, 182, 212, 0.2)');
      horizonGrad.addColorStop(1, 'transparent');
      ctx.strokeStyle = horizonGrad;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(width, horizonY);
      ctx.stroke();

      // Perspective floor lines
      const vanishingX = width * 0.32;
      const numLines = 16;
      for (let i = 0; i <= numLines; i++) {
        const bottomX = (width / numLines) * i * 1.6 - width * 0.3;
        const lineAlpha = Math.max(0.02, 0.12 - Math.abs(i - numLines / 2) * 0.012);
        ctx.strokeStyle = `rgba(6, 182, 212, ${lineAlpha})`;
        ctx.beginPath();
        ctx.moveTo(vanishingX, horizonY);
        ctx.lineTo(bottomX, height);
        ctx.stroke();
      }

      // Horizontal floor rungs
      for (let y = horizonY + 12; y < height; y += (y - horizonY) * 0.28 + 6) {
        const floorAlpha = Math.min(0.18, ((y - horizonY) / (height - horizonY)) * 0.15);
        ctx.strokeStyle = `rgba(56, 189, 248, ${floorAlpha})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      // 4. Floating code glyphs
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      codeGlyphs.forEach((glyph) => {
        glyph.y += glyph.speedY;
        if (glyph.y < -20) {
          glyph.y = height + 20;
          glyph.x = Math.random() * width;
        }
        ctx.globalAlpha = glyph.opacity * (0.8 + Math.sin(frame * 0.03 + glyph.x) * 0.2);
        ctx.fillText(glyph.text, glyph.x, glyph.y);
      });
      ctx.globalAlpha = 1.0;

      // 5. Subtle floating bokeh dust particles
      particles.forEach((p) => {
        p.y += p.speedY;
        p.x += p.speedX;
        if (p.y < 0) {
          p.y = height;
          p.x = Math.random() * width;
        }

        const currentOpacity = p.opacity * (0.7 + Math.sin(frame * p.pulseSpeed) * 0.3);
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 2);
        grad.addColorStop(0, `rgba(56, 189, 248, ${currentOpacity})`);
        grad.addColorStop(0.5, `rgba(6, 182, 212, ${currentOpacity * 0.5})`);
        grad.addColorStop(1, 'transparent');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2, 0, Math.PI * 2);
        ctx.fill();
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0">
      <canvas ref={canvasRef} className="w-full h-full block" />
      {/* Top subtle blue spotlight overlay */}
      <div className="absolute -top-32 left-1/4 w-[600px] h-[600px] bg-cyan-500/10 rounded-full blur-[140px] pointer-events-none" />
      {/* Right side subtle glow behind login card */}
      <div className="absolute top-1/3 right-10 w-[450px] h-[450px] bg-blue-600/10 rounded-full blur-[130px] pointer-events-none" />
    </div>
  );
};
