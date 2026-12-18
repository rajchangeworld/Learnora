import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { api } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

type TargetType = 'chapter' | 'material' | 'video' | 'paper' | 'question';

export function BookmarkButton({ targetType, targetId }: { targetType: TargetType; targetId: string }) {
  const { status } = useAuth();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status !== 'authenticated') return;
    api
      .get<{ targetId: string }[]>(`/student/bookmarks`, { type: targetType })
      .then((r) => setSaved(r.data.some((b) => b.targetId === targetId)))
      .catch(() => setSaved(false));
  }, [status, targetType, targetId]);

  if (status !== 'authenticated') return null;

  async function toggle() {
    setBusy(true);
    try {
      if (saved) await api.delete('/student/bookmarks', { targetType, targetId });
      else await api.post('/student/bookmarks', { targetType, targetId });
      setSaved(!saved);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="secondary" size="sm" onClick={toggle} disabled={busy || saved === null} aria-pressed={Boolean(saved)}>
      {saved ? <BookmarkCheck className="size-4 text-brand-600" /> : <Bookmark className="size-4" />}
      {saved ? 'Saved' : 'Save'}
    </Button>
  );
}
