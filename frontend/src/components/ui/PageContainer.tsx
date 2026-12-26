import React from 'react';
import { cn } from '../../lib/utils';

export interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  maxWidth?: 'standard' | 'wide' | 'full';
}

export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  maxWidth = 'wide',
  className,
  ...props
}) => {
  return (
    <div
      className={cn(
        'w-full min-w-0',
        maxWidth === 'standard' && 'max-w-6xl mx-auto',
        maxWidth === 'wide' && 'max-w-[1520px] mx-auto',
        maxWidth === 'full' && 'max-w-full',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};
