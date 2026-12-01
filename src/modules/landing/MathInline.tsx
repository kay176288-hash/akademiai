import katex from 'katex';
import { useMemo } from 'react';

interface MathFormulaProps {
  tex: string;
  display?: boolean;
  className?: string;
}

export function MathFormula({ tex, display = false, className = '' }: MathFormulaProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return tex;
    }
  }, [tex, display]);

  if (display) {
    return (
      <div
        className={`landing-katex overflow-x-auto ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className={`landing-katex ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
