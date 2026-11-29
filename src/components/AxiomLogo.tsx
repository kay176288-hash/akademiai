interface AxiomLogoProps {
  size?: number;
  variant?: 'default' | 'on-brand';
  className?: string;
}

export function AxiomLogo({ size = 30, variant = 'default', className = '' }: AxiomLogoProps) {
  if (variant === 'on-brand') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex shrink-0 items-center justify-center rounded-[10px] bg-white/14 p-[5px] ring-1 ring-white/20 ${className}`}
      >
        <img
          src="/axiom-logo.png"
          alt="akademiai"
          className="axiom-logo-on-brand h-full w-full select-none object-contain"
          draggable={false}
        />
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={`flex shrink-0 items-center justify-center rounded-[9px] border border-subtle bg-surface p-[4px] shadow-xs ${className}`}
    >
      <img
        src="/axiom-logo.png"
        alt="akademiai"
        className="axiom-logo-mark h-full w-full select-none object-contain"
        draggable={false}
      />
    </div>
  );
}

interface AxiomWordmarkProps {
  height?: number;
  variant?: 'default' | 'on-brand';
  className?: string;
}

export function AxiomWordmark({
  height = 20,
  variant = 'default',
  className = '',
}: AxiomWordmarkProps) {
  return (
    <img
      src="/akademiai-wordmark.png"
      alt="akademiai"
      style={{ height }}
      className={`w-auto shrink-0 select-none object-contain ${
        variant === 'on-brand' ? 'axiom-logo-on-brand' : 'axiom-logo-mark'
      } ${className}`}
      draggable={false}
    />
  );
}
