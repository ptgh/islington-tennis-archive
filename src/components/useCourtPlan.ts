import { useMemo, useState } from 'react';
import type { CourtAvailability } from './useCourtAvailability';
import { venues } from '../data/venues';
import { courtStarts, type CourtStart } from '../data/courtInvites';
import { DEFAULT_PLANNER, playWindow, type PlayPeriod } from '../data/courtPlanner';

type Period = PlayPeriod | 'twoDays';
type Selection = { venueId: string; period: Period; startId?: string; practice?: string };

export function localWindow(period: Period, now: number) {
  return period === 'twoDays'
    ? { start: now, end: now + 48 * 3600000 }
    : playWindow({ ...DEFAULT_PLANNER, period }, now);
}

// Remember the visitor's intent across Atlas tabs and the booking panel.
// Availability, dates and links always come from the latest fresh snapshot.
export function useCourtPlan(availability: CourtAvailability) {
  const [plan, setPlan] = useState<Selection>({ venueId: '', period: 'next24' });
  const venue=plan.startId?venues.find(v=>v.id===plan.venueId):undefined;
  const chosen=useMemo(()=>venue
    ? courtStarts(venue,availability.slots,availability.now,availability.now+48*3600000).find(s=>s.id===plan.startId)
    : undefined,[venue,availability.slots,availability.now,plan.startId]);
  function visit(venueId: string) {
    setPlan(p => p.venueId === venueId ? p : { venueId, period: p.period });
  }
  function changePeriod(period: Period) {
    setPlan(p => p.period === period ? p : { venueId: p.venueId, period });
  }
  function choose(venueId: string, start: CourtStart, now: number, practice?: string) {
    setPlan(p => {
      const periods: Period[] = [p.period, 'next24', 'tomorrow'];
      const period = periods.find(id => {
        const window = localWindow(id, now);
        return start.start >= window.start && start.start < window.end;
      }) ?? 'twoDays';
      const same = p.venueId === venueId && p.startId === start.id;
      return { venueId, period, startId: start.id, practice: practice ?? (same ? p.practice : undefined) };
    });
  }
  function clearTime() {
    setPlan(({venueId,period}) => ({venueId,period}));
  }
  return { ...plan, venue, chosen, visit, changePeriod, choose, clearTime };
}

export type CourtPlan = ReturnType<typeof useCourtPlan>;
