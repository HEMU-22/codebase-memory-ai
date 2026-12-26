import React from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';

interface FloatingEditor3DProps {
  /** Brightens the mint underglow while actively typing. */
  isTyping: boolean;
  children: React.ReactNode;
}

const MAX_TILT_DEG = 6;
const SPRING_CONFIG = { stiffness: 160, damping: 20, mass: 0.5 };

/**
 * 3D floating stage for the virtual code editor:
 * - perspective: 1400px stage with preserve-3d window
 * - spring-smoothed ±6° mouse tilt via Framer Motion values (zero setState on mousemove)
 * - 6px / 6s float oscillation with matching shrinking shadow
 * - faint dotted grid floor + typing-reactive mint underglow
 */
export const FloatingEditor3D: React.FC<FloatingEditor3DProps> = ({ isTyping, children }) => {
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, SPRING_CONFIG);
  const rotateY = useSpring(rawRotateY, SPRING_CONFIG);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5; // -0.5..0.5
    const ny = (e.clientY - rect.top) / rect.height - 0.5; // -0.5..0.5
    rawRotateY.set(nx * MAX_TILT_DEG * 2);
    rawRotateX.set(-ny * MAX_TILT_DEG * 2);
  };

  const handleMouseLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative w-full flex flex-col items-center justify-center py-6"
      style={{ perspective: '1400px' }}
    >
      {/* Dotted grid floor fading toward edges */}
      <div
        aria-hidden="true"
        className="showcase-grid-floor pointer-events-none absolute inset-x-[-8%] bottom-[-18%] h-[68%] opacity-70"
        style={{
          transform: 'rotateX(62deg)',
          transformOrigin: 'center bottom',
        }}
      />

      {/* Soft radial mint ambient glow behind editor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[540px] h-[340px] rounded-full blur-3xl transition-opacity duration-300"
        style={{
          background: 'radial-gradient(circle, rgba(128,230,174,0.22) 0%, rgba(128,230,174,0.04) 55%, transparent 75%)',
          opacity: isTyping ? 0.95 : 0.45,
        }}
      />

      {/* Floating wrapper (6px vertical oscillation, 6s cycle) */}
      <div className="relative z-10 w-full max-w-[630px] cmai-float-motion">
        <motion.div
          style={{
            rotateX,
            rotateY,
            transformStyle: 'preserve-3d',
            willChange: 'transform',
          }}
        >
          {children}
        </motion.div>
      </div>

      {/* Beneath shadow that shrinks & fades as window rises */}
      <div
        aria-hidden="true"
        className="relative z-0 mt-5 w-[72%] max-w-[460px] h-4 rounded-full blur-xl cmai-float-shadow-motion transition-colors duration-300"
        style={{
          background: isTyping
            ? 'radial-gradient(ellipse, rgba(128,230,174,0.42) 0%, transparent 72%)'
            : 'radial-gradient(ellipse, rgba(128,230,174,0.18) 0%, transparent 72%)',
        }}
      />
    </div>
  );
};
