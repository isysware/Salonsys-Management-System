import React from 'react';
import { cn } from '../../lib/utils';

export interface LoadingSkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'card' | 'circle' | 'table-row';
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  className,
  variant = 'text',
  ...props
}) => {
  return (
    <div
      className={cn(
        'animate-pulse bg-slate-200/60',
        variant === 'text' && 'h-4 w-full rounded-md',
        variant === 'circle' && 'w-10 h-10 rounded-full',
        variant === 'card' && 'h-32 w-full rounded-2xl',
        variant === 'table-row' && 'h-10 w-full rounded-lg',
        className
      )}
      {...props}
    />
  );
};
