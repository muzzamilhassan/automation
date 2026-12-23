'use client';
// #132 public service S7 — the TikTok composer page, /app/compose/<publication id>
// (spec D7). The logic lives in components/svc/Composer.js.
import { use, useEffect } from 'react';
import Link from 'next/link';
import SvcShell from '@/components/svc/SvcShell';
import Composer from '@/components/svc/Composer';

export default function ComposePage({ params }) {
  const { id } = use(params);
  useEffect(() => { document.title = 'Compose · Quarry Studio'; }, []);
  return (
    <SvcShell>
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h1 className="font-display font-bold t-20 text-ink">Post to TikTok</h1>
        <Link href="/app" className="t-13 text-faint underline underline-offset-2">My posts</Link>
      </div>
      <Composer postId={id} />
    </SvcShell>
  );
}
