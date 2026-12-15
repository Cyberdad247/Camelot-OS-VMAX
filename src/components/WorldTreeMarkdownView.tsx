import type { ReactNode } from 'react';

export interface CitedSourceRef {
  citationIndex: number;
  id: string;
  title: string;
  path: string;
  repoId: string;
  repoSlug: string;
  levelId: string;
}

interface WorldTreeMarkdownViewProps {
  markdown: string;
  citations?: CitedSourceRef[];
  onClickCitation?: (citationIndex: number) => void;
  compact?: boolean;
}

function renderInlineText(
  text: string,
  citations?: CitedSourceRef[],
  onClickCitation?: (citationIndex: number) => void,
): ReactNode[] {
  const tokenRegex =
    /(\[Source\s+\d+\]|`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/gi;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    const sourceMatch = part.match(/^\[Source\s+(\d+)\]$/i);
    if (sourceMatch) {
      const num = Number(sourceMatch[1]);
      const matchedRef = citations?.find((c) => c.citationIndex === num);
      if (onClickCitation) {
        return (
          <button
            key={`cit-${idx}`}
            type="button"
            title={matchedRef ? `${matchedRef.title} (${matchedRef.path})` : `Jump to Source ${num}`}
            onClick={() => onClickCitation(num)}
            className="inline-flex items-center mx-0.5 px-1.5 py-0.5 text-[11px] font-mono font-medium bg-[#d4af37]/15 text-[#e5c158] border border-[#d4af37]/40 hover:bg-[#d4af37]/25 transition-colors cursor-pointer align-baseline tabular-nums"
          >
            Source {num}
          </button>
        );
      }
      return (
        <span key={`cit-${idx}`} className="font-mono text-xs text-[#d4af37] tabular-nums">
          [Source {num}]
        </span>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={`code-${idx}`}
          className="px-1.5 py-0.5 text-[0.9em] font-mono bg-white/[0.06] text-[#e5c158] border border-white/10"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={`bold-${idx}`} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }

    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={`link-${idx}`}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#38bdf8] underline underline-offset-2 hover:text-white transition-colors"
        >
          {linkMatch[1]}
        </a>
      );
    }

    return <span key={`txt-${idx}`}>{part}</span>;
  });
}

export function WorldTreeMarkdownView({
  markdown,
  citations,
  onClickCitation,
  compact = false,
}: WorldTreeMarkdownViewProps) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <div
          key={`pre-${i}`}
          className="my-3 border border-white/10 bg-[#0a0e15] overflow-x-auto"
        >
          {lang && (
            <div className="px-3 py-1 border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              {lang}
            </div>
          )}
          <pre className="p-3 text-xs font-mono text-neutral-200 leading-relaxed whitespace-pre">
            {codeLines.join('\n')}
          </pre>
        </div>,
      );
      continue;
    }

    if (trimmed === '---' || trimmed === '***') {
      blocks.push(<hr key={`hr-${i}`} className="my-5 border-white/10" />);
      i += 1;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h3
          key={`h3-${i}`}
          className={`${compact ? 'text-sm mt-4 mb-1.5' : 'text-base mt-6 mb-2'} font-semibold text-white tracking-tight`}
        >
          {renderInlineText(trimmed.slice(4), citations, onClickCitation)}
        </h3>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      blocks.push(
        <h2
          key={`h2-${i}`}
          className={`${compact ? 'text-base mt-5 mb-2' : 'text-xl mt-7 mb-2.5 font-display'} font-semibold text-[#e5c158] tracking-tight`}
        >
          {renderInlineText(trimmed.slice(3), citations, onClickCitation)}
        </h2>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('# ')) {
      blocks.push(
        <h1
          key={`h1-${i}`}
          className={`${compact ? 'text-lg mt-3 mb-2' : 'text-2xl mt-2 mb-4'} font-display font-semibold text-white tracking-tight`}
        >
          {renderInlineText(trimmed.slice(2), citations, onClickCitation)}
        </h1>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-3 px-4 py-3 border border-white/10 bg-[#0d1219] text-neutral-300 italic leading-relaxed"
        >
          {renderInlineText(quoteLines.join(' '), citations, onClickCitation)}
        </blockquote>,
      );
      continue;
    }

    // Bullet list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className={`my-3 space-y-1.5 list-disc pl-5 ${compact ? 'text-xs' : 'text-[15px]'} text-neutral-200 leading-relaxed`}
        >
          {items.map((item, idx) => (
            <li key={`li-${idx}`}>{renderInlineText(item, citations, onClickCitation)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className={`my-3 space-y-1.5 list-decimal pl-5 ${compact ? 'text-xs' : 'text-[15px]'} text-neutral-200 leading-relaxed`}
        >
          {items.map((item, idx) => (
            <li key={`oli-${idx}`}>{renderInlineText(item, citations, onClickCitation)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('> ') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      lines[i].trim() !== '---'
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p
        key={`p-${i}`}
        className={`my-3 ${compact ? 'text-xs leading-relaxed' : 'text-[15px] leading-[1.7]'} text-neutral-200`}
      >
        {renderInlineText(paraLines.join(' '), citations, onClickCitation)}
      </p>,
    );
  }

  return <div className="min-w-0">{blocks}</div>;
}
