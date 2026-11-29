interface MarkdownViewProps {
  content: string;
  className?: string;
}

/**
 * Clean, zero-dependency Swiss editorial Markdown renderer supporting headings,
 * bullet/numbered lists, fenced code blocks, blockquotes, inline code, bold, italic, and links.
 */
export function MarkdownView({ content, className = '' }: MarkdownViewProps) {
  const blocks = content.split(/```([\s\S]*?)```/g);

  const renderInline = (line: string) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return (
          <strong key={i} className="font-semibold text-primary">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith('`') && tok.endsWith('`')) {
        return (
          <code
            key={i}
            className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[12px] text-primary"
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
        return (
          <em key={i} className="italic">
            {tok.slice(1, -1)}
          </em>
        );
      }
      const linkMatch = tok.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (linkMatch) {
        return (
          <a
            key={i}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[var(--accent-cobalt)] underline underline-offset-2 hover:opacity-80"
          >
            {linkMatch[1]}
          </a>
        );
      }
      return <span key={i}>{tok}</span>;
    });
  };

  return (
    <div className={`space-y-2.5 text-[13.5px] leading-relaxed text-secondary ${className}`}>
      {blocks.map((block, bIdx) => {
        if (bIdx % 2 === 1) {
          const firstNewline = block.indexOf('\n');
          const lang = firstNewline > -1 ? block.slice(0, firstNewline).trim() : '';
          const code = firstNewline > -1 ? block.slice(firstNewline + 1) : block;
          return (
            <div
              key={bIdx}
              className="overflow-hidden rounded-[10px] border border-strong bg-[#111214] text-[#F4F4F5]"
            >
              {lang && (
                <div className="border-b border-[#27272A] bg-[#18181B] px-3 py-1 font-mono text-[10px] uppercase text-[#A1A1AA]">
                  {lang}
                </div>
              )}
              <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed">
                <code>{code.trimEnd()}</code>
              </pre>
            </div>
          );
        }

        const lines = block.split('\n');
        return (
          <div key={bIdx} className="space-y-2">
            {lines.map((rawLine, lIdx) => {
              const line = rawLine.trim();
              if (!line) return null;
              if (line.startsWith('### ')) {
                return (
                  <h4 key={lIdx} className="pt-1 font-display text-[14.5px] font-bold text-primary">
                    {renderInline(line.slice(4))}
                  </h4>
                );
              }
              if (line.startsWith('## ')) {
                return (
                  <h3 key={lIdx} className="pt-1.5 font-display text-[16px] font-bold text-primary">
                    {renderInline(line.slice(3))}
                  </h3>
                );
              }
              if (line.startsWith('# ')) {
                return (
                  <h2 key={lIdx} className="pt-2 font-display text-[18px] font-extrabold text-primary">
                    {renderInline(line.slice(2))}
                  </h2>
                );
              }
              if (line.startsWith('> ')) {
                return (
                  <blockquote
                    key={lIdx}
                    className="border-l-2 border-[var(--accent-cobalt)] bg-elevated/50 py-1.5 pl-3 pr-2 text-[13px] italic text-primary"
                  >
                    {renderInline(line.slice(2))}
                  </blockquote>
                );
              }
              if (line.startsWith('- ') || line.startsWith('* ') || /^\d+\.\s/.test(line)) {
                const body = line.replace(/^([-*]|\d+\.)\s+/, '');
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-cobalt)]" />
                    <span className="flex-1">{renderInline(body)}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInline(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}
