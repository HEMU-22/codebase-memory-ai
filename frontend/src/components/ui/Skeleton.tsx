import React from 'react';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  rounded?: 'sm' | 'md' | 'lg' | 'full';
}

const ROUNDED_MAP = {
  sm: 'rounded-[6px]',
  md: 'rounded-[10px]',
  lg: 'rounded-[16px]',
  full: 'rounded-full',
};

/** Space-reserving loading skeleton to prevent layout shift. */
export const Skeleton: React.FC<SkeletonProps> = ({
  rounded = 'md',
  className = '',
  ...props
}) => (
  <div
    aria-hidden="true"
    className={`cmai-skeleton ${ROUNDED_MAP[rounded]} ${className}`}
    {...props}
  />
);
