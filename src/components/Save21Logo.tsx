import React from 'react';

interface Save21LogoProps {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
}

export const Save21Logo: React.FC<Save21LogoProps> = ({
  variant = 'dark',
  size = 'md',
}) => {
  const heightClass =
    size === 'lg' ? 'h-12 sm:h-14' : size === 'sm' ? 'h-8 sm:h-9' : 'h-10 sm:h-11';

  const wrapperClass =
    variant === 'light'
      ? 'inline-flex items-center rounded-xl bg-white px-3.5 py-2 shadow-xs shrink-0'
      : 'inline-flex items-center shrink-0';

  return (
    <div className={wrapperClass}>
      <img
        src="/assets/aistudio/image_cf19394f.png"
        alt="Save21 - Assistência & Manutenção"
        className={`${heightClass} w-auto object-contain select-none`}
      />
    </div>
  );
};
