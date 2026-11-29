import TrackerPanel from './routes/tracking/+page.svelte';
import { trackingCopy } from './presentation';

// Tracking is configured in Settings, not a separate sidebar item.
// The direct route and backend ACLs remain available for existing links.
export const settingsPanel = {
  id: 'tracking',
  title: (locale: string) => trackingCopy(locale).title,
  probe: '/apibo/tracking',
  component: TrackerPanel
} as const;
