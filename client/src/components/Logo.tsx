import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface LogoProps {
  dark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const Logo: React.FC<LogoProps> = ({ dark = false, size = 'md' }) => {
  const iconSizes = {
    sm: 'h-7 w-7',
    md: 'h-8 w-8',
    lg: 'h-10 w-10',
  };
  const textSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-2xl',
  };

  return (
    <div className="inline-flex items-center gap-2.5">
      <div
        className={`${iconSizes[size]} flex items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm`}
      >
        <ShieldCheck className="h-5 w-5" />
      </div>
      <div className="flex flex-col leading-none">
        <span
          className={`${textSizes[size]} font-bold tracking-tight ${
            dark ? 'text-white' : 'text-navy-900'
          }`}
        >
          Trust<span className="text-blue-500">Vault</span>
        </span>
      </div>
    </div>
  );
};
