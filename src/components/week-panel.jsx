const GentleCalendar = React.lazy(() => import("./gentle-calendar.jsx").then((module) => ({ default: module.GentleCalendar })));
import { CalendarHistory } from "./week-panel-existing.jsx";
import { PurposeCalendarViews } from "./week-panel-purpose.jsx";

export function WeekPanel(props) {
  const [toolsOpened, setToolsOpened] = React.useState(false);
  if (!props.open) return null;

  return (
    <div className="pl-calendar-cozy">

      <style>{`
        .pl-calendar-cozy{display:grid;gap:8px;padding-bottom:calc(116px + var(--pl-safe-bottom,0px))}
        .pl-calendar-gentle-tools{font-size:13px;color:var(--pl-theme-ink)}
        .pl-calendar-gentle-tools :is(button,input,select,summary){min-height:44px}
        .pl-calendar-gentle-tools .schedule-btn,.pl-calendar-gentle-tools .schedule-remove-link{padding:6px 10px;border:1px solid var(--pl-theme-line);background:var(--pl-theme-surface-2);color:var(--pl-theme-ink);cursor:pointer}
        .pl-calendar-gentle-tools .schedule-btn.primary{background:var(--pl-theme-accent);color:var(--pl-theme-on-accent)}
        .pl-calendar-gentle-tools .schedule-helper{color:var(--pl-theme-ink);font-size:12px}
        .pl-calendar-cozy>button{min-height:44px!important;border-radius:14px!important;border:1px solid var(--pl-theme-line)!important;background:var(--pl-theme-surface)!important;color:var(--pl-theme-ink)!important;box-shadow:none!important}
        .pl-calendar-cozy [role="tablist"]{background:var(--pl-theme-surface-2)!important;border:1px solid var(--pl-theme-line)!important;border-radius:13px!important;padding:3px!important}
        .pl-calendar-cozy [role="tab"]{border-radius:10px!important;min-height:44px!important;color:var(--pl-theme-ink)!important}
        .pl-calendar-cozy [role="tab"][aria-selected="true"]{background:var(--pl-theme-surface)!important;border-color:var(--pl-theme-line)!important;color:var(--pl-theme-ink)!important;box-shadow:0 4px 14px rgba(154,80,189,.08)!important}
        .pl-calendar-cozy>section,.pl-calendar-cozy details{border-color:var(--pl-theme-line)!important;border-radius:15px!important;background:var(--pl-theme-surface)!important;box-shadow:0 8px 22px rgba(101,63,115,.05),inset 0 1px 0 var(--pl-theme-line)!important}
        .pl-calendar-cozy input,.pl-calendar-cozy select,.pl-calendar-cozy textarea{border-color:var(--pl-theme-line)!important;border-radius:10px!important;background:var(--pl-theme-surface)!important;color:var(--pl-theme-ink)!important}.pl-calendar-cozy input[type="date"]{min-width:0;flex:1}.pl-calendar-cozy .pl-day-task-row{display:grid!important;grid-template-columns:minmax(0,1fr) auto!important;align-items:center!important;gap:10px!important}.pl-calendar-cozy .pl-day-task-main{display:flex!important;align-items:center!important;gap:6px!important;min-width:0!important}.pl-calendar-cozy .pl-day-task-label{min-width:0!important;overflow-wrap:break-word!important;word-break:normal!important;line-height:1.35!important}.pl-calendar-cozy .pl-day-task-status{white-space:nowrap!important;justify-self:end!important;align-self:center!important}.pl-calendar-cozy .pl-calendar-day-number{display:block!important;white-space:nowrap!important;line-height:1.05!important}
        .pl-calendar-history>summary{min-height:44px;display:list-item;align-content:center;padding:0 10px;cursor:pointer;font-weight:800}
        .pl-calendar-plan-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:9px}.pl-calendar-marker{display:block;font-size:13px;line-height:1.05;height:13px}
        .pl-calendar-date-controls :is(button,input){min-height:44px}.pl-calendar-date-controls button{min-width:44px}.pl-calendar-cozy .pl-calendar-reset{min-height:44px;margin-top:8px;padding:0 10px;border:1px solid var(--pl-theme-line);background:var(--pl-theme-surface);color:var(--pl-theme-ink);font-weight:800;cursor:pointer}
        .pl-calendar-cozy button{border-radius:10px!important}@media(max-width:520px){.pl-calendar-cozy{gap:8px}.pl-calendar-cozy>section,.pl-calendar-cozy details{padding:11px!important}.pl-calendar-cozy [role="tab"]{font-size:12px!important}.pl-calendar-cozy .pl-calendar-day{min-height:62px!important;padding:5px 2px!important}.pl-calendar-cozy .pl-day-task-row{min-height:50px!important;padding:8px 10px!important}}
      `}</style>
      <PurposeCalendarViews {...props} />
      {props.weekCardIndex===2&&props.dayViewDate<=props.period.date&&
        <button type="button" className="pl-calendar-journal-link" onClick={()=>props.openJournalOnDate?.(props.dayViewDate)}>{props.dayViewDate===props.period.date?"Open today’s journal":"Open this day’s journal"}</button>}
      <button type="button" onClick={props.onOpenProgress}>See history in Progress</button>
      <CalendarHistory {...props} />
      <details className="pl-calendar-gentle-tools" onToggle={(event) => { if (event.currentTarget.open) setToolsOpened(true); }}>
        <summary style={{display:"list-item",alignContent:"center",minHeight:44,padding:"0 10px",cursor:"pointer",fontWeight:800}}>Calendar reminders &amp; tools</summary>
        {toolsOpened && <React.Suspense fallback={<p>Opening calendar tools…</p>}>
          <GentleCalendar key={props.userId} userId={props.userId} client={props.client}/>
        </React.Suspense>}
      </details>
    </div>
  );
}
