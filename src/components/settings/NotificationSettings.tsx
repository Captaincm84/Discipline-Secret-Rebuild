import {Bell} from 'lucide-react';
import {useDemo} from '@/lib/demo';
import {useJournalReport} from '@/lib/journal-report';
import {supabaseAuth} from '@/lib/supabase';
import {noticeAccountScope} from '@/lib/account-notices';
import {useEventReminderPreference} from '@/lib/notification-preferences';
export function NotificationSettings() {
 const {demo}=useDemo(),report=useJournalReport();
 const account=report.source==='mt5'?(report.selectedAccountId||report.mt5Account?.id||''):'';
 const scope=noticeAccountScope(supabaseAuth.readSession()?.user.id||'local',report.source,account,demo);
 const {enabled,setEnabled}=useEventReminderPreference(scope);
 const ready=report.source==='manual'||Boolean(report.mt5Account&&(!report.selectedAccountId||report.selectedAccountId===report.mt5Account.id));
 return <section className="rounded-lg border border-border bg-card p-4 sm:p-5"><h2 className="flex items-center gap-2 text-base font-semibold"><Bell className="size-5 text-info"/>Notifications</h2><p className="mt-2 text-xs text-muted-foreground">For {demo?'Demo preview':report.source==='manual'?'your Manual Journal':report.mt5Account?`${report.mt5Account.mt5_login} · ${report.mt5Account.mt5_server}`:'the selected broker account'}.</p><div className="mt-5 flex items-start justify-between gap-4 rounded-lg border border-border bg-background p-4"><div><h3 className="text-sm font-semibold">Important event reminders</h3><p className="mt-1 max-w-lg text-xs leading-5 text-muted-foreground">Remind me 15 minutes before an important market event I have saved. Keep this website open to receive reminders.</p></div><button type="button" role="switch" aria-label="Important event reminders" aria-checked={enabled} disabled={demo||!ready} onClick={()=>setEnabled(!enabled)} className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${enabled?'bg-primary':'bg-muted-foreground/40'}`}><span className={`absolute top-1 size-4 rounded-full bg-white transition-all ${enabled?'left-6':'left-1'}`}/></button></div><p className="mt-3 text-xs text-muted-foreground">{!ready?'Select a broker account in Journal first.':demo?'Demo is read only.':`${enabled?'On':'Off'} · Saved automatically for this account in this browser.`}</p><p className="mt-5 text-xs leading-5 text-muted-foreground">The bell shows your 5 latest trading alerts and tasks due right now. Overtrading and quantity warnings can open the alert popup and play a sound.</p></section>;
}
