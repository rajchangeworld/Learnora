import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useMemo } from 'react';
import { cn } from '../../lib/cn';

marked.setOptions({ gfm: true, breaks: false });

/** Renders admin-authored markdown. Output is always sanitised (no scripts, no inline handlers). */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const html = useMemo(() => {
    const raw = marked.parse(source, { async: false }) as string;
    return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true }, FORBID_TAGS: ['style', 'form', 'input', 'iframe'] });
  }, [source]);
  return <div className={cn('prose-learnora', className)} dangerouslySetInnerHTML={{ __html: html }} />;
}
