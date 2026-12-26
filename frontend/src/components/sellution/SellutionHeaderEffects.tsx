import React, { useEffect, useRef } from 'react';

export const SellutionHeaderEffects: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let width = (canvas.width = canvas.parentElement?.clientWidth || window.innerWidth);
    let height = (canvas.height = 360);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.height = 360;
    };
    window.addEventListener('resize', handleResize);

    // Subtle starfield stars
    const stars = Array.from({ length: 48 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 1.2 + 0.3,
      alpha: Math.random() * 0.7 + 0.1,
      speed: Math.random() * 0.02 + 0.008,
    }));

    // Soft light streaks
    const streaks = Array.from({ length: 4 }, (_, i) => ({
      x: (width / 4) * i + Math.random() * 100,
      y: Math.random() * 80 + 20,
      length: Math.random() * 140 + 80,
      angle: -Math.PI / 6,
      opacity: Math.random() * 0.12 + 0.04,
      speed: Math.random() * 0.4 + 0.2,
    }));

    let t = 0;
    const render = () => {
      t++;
      ctx.clearRect(0, 0, width, height);

      // Radial purple ambient glow in the center top
      const glow = ctx.createRadialGradient(
        width * 0.5,
        -40,
        10,
        width * 0.5,
        180,
        width * 0.6
      );
      glow.addColorStop(0, 'rgba(197, 132, 254, 0.22)');
      glow.addColorStop(0.45, 'rgba(110, 48, 175, 0.12)');
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Draw subtle stars
      stars.forEach((s) => {
        const pulse = s.alpha * (0.6 + Math.sin(t * s.speed + s.x) * 0.4);
        ctx.fillStyle = `rgba(212, 200, 255, ${pulse})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      });

      // Draw drifting soft light streaks
      streaks.forEach((st) => {
        st.x += st.speed;
        st.y += st.speed * 0.5;
        if (st.x > width + 100 || st.y > height) {
          st.x = Math.random() * width * 0.5 - 50;
          st.y = -20;
        }

        const grad = ctx.createLinearGradient(
          st.x,
          st.y,
          st.x + Math.cos(st.angle) * st.length,
          st.y + Math.sin(st.angle) * st.length
        );
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(0.5, `rgba(197, 132, 254, ${st.opacity})`);
        grad.addColorStop(1, 'transparent');

        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(
          st.x + Math.cos(st.angle) * st.length,
          st.y + Math.sin(st.angle) * st.length
        );
        ctx.stroke();
      });

      animId = requestAnimationFrame(render);
    };

    render();
    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <div className="absolute top-0 inset-x-0 h-96 pointer-events-none select-none overflow-hidden z-0">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
