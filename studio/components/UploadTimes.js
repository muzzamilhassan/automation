'use client';
// The scheduler (PC4): which days and at what time a channel publishes.
import { Clock } from '@phosphor-icons/react';
import Drawer from '@/components/Drawer';
import SchedulePanel from '@/components/SchedulePanel';

export default function UploadTimes({ slug, label, open, onClose }) {
  if (!open || !slug) return null;
  const frame = (body, footer, opts) => (
    <Drawer open onClose={onClose} title="Upload times" description={label} icon={Clock} size="md" footer={footer || undefined} dirty={Boolean(opts?.dirty)}>
      {body}
    </Drawer>
  );
  return <SchedulePanel key={slug} slug={slug} frame={frame} />;
}
