import katex from 'katex';
import { Check, Copy } from 'lucide-react';
import { useState, type ReactNode } from 'react';

interface MarkdownViewProps {
  content: string;
  className?: string;
}

function renderKatexHtml(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return expr;
  }
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    void navigator.clipboard?.writeText(code.trimEnd());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="overflow-hidden rounded-[12px] border border-strong bg-[#11131A] text-[#F4F5FA]">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#181B25] px-3 py-1.5">
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wide text-white/60">
          {lang || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[12px] leading-relaxed">
        <code>{code.trimEnd()}</code>
      </pre>
    </div>
  );
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

/**
 * Publication-grade academic Markdown + KaTeX math renderer supporting headings,
 * block & inline LaTeX math ($$...$$, $...$), GFM tables, checklists, bullet/numbered lists,
 * fenced code blocks with copy, blockquotes, strikethrough, inline code, bold, italic, and links.
 */
export function MarkdownView({ content, className = '' }: MarkdownViewProps) {
  const safeContent = content || '';
  const blocks = safeContent.split(/```([\s\S]*?)```/g);

  const renderInline = (line: string): ReactNode[] => {
    const tokens = line.split(
      /(\$[^$\n]+?\$|\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g
    );
    return tokens.map((tok, i) => {
      if (tok.startsWith('$') && tok.endsWith('$') && tok.length > 2 && !tok.startsWith('$$')) {
        const inner = tok.slice(1, -1).trim();
        // Avoid matching plain currency like "$5 and $10" when inner begins with digit+space
        if (inner && !/^\d[\d,.]*\s/.test(inner)) {
          return (
            <span
              key={i}
              className="inline-block align-middle"
              dangerouslySetInnerHTML={{ __html: renderKatexHtml(inner, false) }}
            />
          );
        }
      }
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return (
          <strong key={i} className="font-semibold text-primary">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith('~~') && tok.endsWith('~~') && tok.length > 4) {
        return (
          <del key={i} className="text-muted line-through">
            {tok.slice(2, -2)}
          </del>
        );
      }
      if (tok.startsWith('`') && tok.endsWith('`')) {
        return (
          <code
            key={i}
            className="rounded-md bg-elevated px-1.5 py-0.5 font-mono text-[12px] text-primary"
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

  const renderProseSegment = (segment: string, segKey: string): ReactNode[] => {
    // Extract display math blocks ($$ ... $$) before line-by-line parsing
    const mathParts = segment.split(/\$\$([\s\S]*?)\$\$/g);
    const out: ReactNode[] = [];

    mathParts.forEach((part, mIdx) => {
      if (mIdx % 2 === 1) {
        out.push(
          <div
            key={`${segKey}_math_${mIdx}`}
            dangerouslySetInnerHTML={{ __html: renderKatexHtml(part, true) }}
          />
        );
        return;
      }

      const lines = part.split('\n');
      let i = 0;
      while (i < lines.length) {
        const rawLine = lines[i];
        const line = rawLine.trim();

        if (!line) {
          i++;
          continue;
        }

        // GFM Markdown Table detection
        if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
          const headers = parseTableRow(line);
          i += 2;
          const rows: string[][] = [];
          while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
            rows.push(parseTableRow(lines[i]));
            i++;
          }
          out.push(
            <div
              key={`${segKey}_tbl_${mIdx}_${i}`}
              className="my-2 overflow-x-auto rounded-xl border border-subtle bg-surface"
            >
              <table className="w-full border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-subtle bg-elevated/70">
                    {headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-3.5 py-2 font-display text-[12px] font-bold text-primary"
                      >
                        {renderInline(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {rows.map((r, rIdx) => (
                    <tr key={rIdx} className="transition-colors hover:bg-canvas/60">
                      {headers.map((_, cIdx) => (
                        <td key={cIdx} className="px-3.5 py-2 text-secondary">
                          {renderInline(r[cIdx] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
          continue;
        }

        // Horizontal rule
        if (/^([-*_]){3,}$/.test(line)) {
          out.push(<hr key={`${segKey}_hr_${mIdx}_${i}`} className="my-3 border-subtle" />);
          i++;
          continue;
        }

        // Headings
        if (line.startsWith('### ')) {
          out.push(
            <h4 key={`${segKey}_h4_${mIdx}_${i}`} className="pt-1.5 font-display text-[14.5px] font-bold text-primary">
              {renderInline(line.slice(4))}
            </h4>
          );
          i++;
          continue;
        }
        if (line.startsWith('## ')) {
          out.push(
            <h3 key={`${segKey}_h3_${mIdx}_${i}`} className="pt-2 font-display text-[16px] font-bold text-primary">
              {renderInline(line.slice(3))}
            </h3>
          );
          i++;
          continue;
        }
        if (line.startsWith('# ')) {
          out.push(
            <h2 key={`${segKey}_h2_${mIdx}_${i}`} className="pt-2 font-display text-[18.5px] font-extrabold text-primary">
              {renderInline(line.slice(2))}
            </h2>
          );
          i++;
          continue;
        }

        // Blockquote
        if (line.startsWith('> ')) {
          out.push(
            <blockquote
              key={`${segKey}_bq_${mIdx}_${i}`}
              className="rounded-r-lg border-l-2 border-[var(--accent-cobalt)] bg-elevated/55 py-2 pl-3.5 pr-3 text-[13px] italic text-primary"
            >
              {renderInline(line.slice(2))}
            </blockquote>
          );
          i++;
          continue;
        }

        // Task checklist item (- [ ] / - [x])
        const checkMatch = line.match(/^[-*]\s+\[([ xX])\]\s+(.*)$/);
        if (checkMatch) {
          const checked = checkMatch[1].toLowerCase() === 'x';
          out.push(
            <div key={`${segKey}_chk_${mIdx}_${i}`} className="flex items-start gap-2.5 pl-0.5">
              <span
                className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                  checked
                    ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald)] text-white'
                    : 'border-strong bg-surface'
                }`}
              >
                {checked && <Check className="h-3 w-3" strokeWidth={3} />}
              </span>
              <span className={`flex-1 ${checked ? 'text-muted line-through' : ''}`}>
                {renderInline(checkMatch[2])}
              </span>
            </div>
          );
          i++;
          continue;
        }

        // Ordered list item
        const numMatch = line.match(/^(\d+)\.\s+(.*)$/);
        if (numMatch) {
          out.push(
            <div key={`${segKey}_ol_${mIdx}_${i}`} className="flex items-start gap-2 pl-1">
              <span className="min-w-[1.25rem] font-mono text-[12px] font-semibold text-[var(--accent-cobalt)]">
                {numMatch[1]}.
              </span>
              <span className="flex-1">{renderInline(numMatch[2])}</span>
            </div>
          );
          i++;
          continue;
        }

        // Unordered bullet item
        if (line.startsWith('- ') || line.startsWith('* ')) {
          const body = line.slice(2);
          out.push(
            <div key={`${segKey}_ul_${mIdx}_${i}`} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-cobalt)]" />
              <span className="flex-1">{renderInline(body)}</span>
            </div>
          );
          i++;
          continue;
        }

        out.push(<p key={`${segKey}_p_${mIdx}_${i}`}>{renderInline(line)}</p>);
        i++;
      }
    });

    return out;
  };

  return (
    <div className={`space-y-2.5 text-[13.5px] leading-relaxed text-secondary ${className}`}>
      {blocks.map((block, bIdx) => {
        if (bIdx % 2 === 1) {
          const firstNewline = block.indexOf('\n');
          const lang = firstNewline > -1 ? block.slice(0, firstNewline).trim() : '';
          const code = firstNewline > -1 ? block.slice(firstNewline + 1) : block;
          return <CodeBlock key={bIdx} lang={lang} code={code} />;
        }

        return (
          <div key={bIdx} className="space-y-2">
            {renderProseSegment(block, `b${bIdx}`)}
          </div>
        );
      })}
    </div>
  );
}
