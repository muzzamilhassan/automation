'use client';
// First page: every channel on one calendar.
import { PageHeader } from '@/components/ui';
import VideoCalendar from '@/components/calendar/VideoCalendar';

export default function Home() {
  return (
    <div className="min-w-0">
      <PageHeader title="Calendar" sub="Every video on every channel, in your own time." />
      <VideoCalendar />
    </div>
  );
}
