import { useEffect } from 'react';

const SITE = 'Learnora';

/** Sets <title> and meta description per page (SPA-level SEO). */
export function useDocumentMeta(title: string | undefined, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} · ${SITE}` : `${SITE} — Your Learning Journey Starts Here`;
    if (description) {
      let tag = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (!tag) {
        tag = document.createElement('meta');
        tag.name = 'description';
        document.head.appendChild(tag);
      }
      tag.content = description;
    }
  }, [title, description]);
}
