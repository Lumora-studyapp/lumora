import { useEffect, useId, useRef, useState } from "react";
import { POMODORO_PRESETS } from "./pomodoro.js";

const MODES = [
  { id: "timer", label: "Countdown", description: "Save when your selected time ends" },
  { id: "stopwatch", label: "Stopwatch", description: "Count up until you end the session" },
  { id: "pomodoro", label: "Pomodoro", description: "Focus in timed rounds with short breaks" },
];

function Disclosure({ open, label, icon, value, onToggle, onClose, triggerRef, className, children }) {
  const panelId = useId();
  return <section className={`lm-disclosure ${className}`} data-open={open}
    onKeyDown={event => {
      if (event.key !== "Escape" || !open) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
      triggerRef.current?.focus();
    }}>
    <button type="button" ref={triggerRef} className="lm-disclosure-trigger"
      aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
      {icon&&<span className="lm-disclosure-icon">{icon}</span>}
      <span className="lm-disclosure-copy">
        <span className="lm-disclosure-caption">{label}</span>
        <span className="lm-disclosure-value">{value}</span>
      </span>
    </button>
    <div id={panelId} className="lm-disclosure-reveal" aria-hidden={!open}
      inert={open ? undefined : ""}>
      <div className="lm-disclosure-clip">
        <div className="lm-disclosure-content" role="group" aria-label={`${label} options`}>
          {children}
        </div>
      </div>
    </div>
  </section>;
}

export default function FocusSelectors({
  mode, subjects, subject, onModeChange, onSubjectChange, onAddSubject,
  onEditSubject, onRemoveSubject, onWeeklyTargets,
}) {
  const [openPanel, setOpenPanel] = useState(null);
  const [subjectActions, setSubjectActions] = useState(null);
  const actionsTrigger = useRef(null);
  const actionsId = useId();
  const selectorsRef = useRef(null);
  const modeTrigger = useRef(null);
  const subjectTrigger = useRef(null);
  const selectedMode = MODES.find(option => option.id === mode) || MODES[1];
  const selectedSubject = subjects.find(item => item.id === subject) || subjects[0];

  useEffect(() => {
    if (openPanel !== "subject") setSubjectActions(null);
    if (!openPanel) return;
    const inDialog = target => target.closest?.('dialog,[role="dialog"],[role="alertdialog"]');
    const closeOutside = event => {
      if (selectorsRef.current?.contains(event.target) || inDialog(event.target)) return;
      setOpenPanel(null);
    };
    const closeOnEscape=event=>{
      if(event.key!=="Escape" || inDialog(event.target))return;
      setOpenPanel(null);
      (openPanel==="mode"?modeTrigger:subjectTrigger).current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openPanel]);

  const toggle = panel => setOpenPanel(current => current === panel ? null : panel);
  const select = (callback, id, trigger) => {
    callback(id);
    setOpenPanel(null);
    trigger.current?.focus();
  };

  return <div ref={selectorsRef} className="lm-focus-selectors">
    <Disclosure className="lumora-mode-picker" open={openPanel === "mode"}
      label="Study mode"
      value={<span key={selectedMode.id} className="lm-mode-value">{selectedMode.label}</span>}
      triggerRef={modeTrigger} onToggle={() => toggle("mode")} onClose={() => setOpenPanel(null)}>
      {MODES.map(option => <button key={option.id} type="button"
        className="lm-picker-option" aria-pressed={mode === option.id}
        aria-label={`${option.label} ${option.description}`}
        onClick={() => select(onModeChange, option.id, modeTrigger)}>
        <span className="lm-picker-copy"><strong>{option.label}</strong><small>{option.description}</small></span>
      </button>)}
    </Disclosure>
    <Disclosure className="lumora-subject-picker" open={openPanel === "subject"}
      label="Subject" icon={<span key={selectedSubject?.id} className="lm-subject-dot lm-swap-icon" style={{backgroundColor:selectedSubject?.color}} aria-hidden="true"/>}
      value={selectedSubject?.label || "Choose a subject"}
      triggerRef={subjectTrigger} onToggle={() => toggle("subject")} onClose={() => setOpenPanel(null)}>
      <div className="lm-subject-options" onKeyDown={event => {
        if (event.key !== "Escape" || !subjectActions || !event.target.closest("[data-subject-actions]")) return;
        event.stopPropagation();
        setSubjectActions(null);
        actionsTrigger.current?.focus();
      }}>
        {subjects.map(item => <div className="lm-subject-row" key={item.id}>
          <button type="button" className="lm-picker-option lm-subject-select"
            aria-pressed={selectedSubject?.id === item.id}
            onClick={() => select(onSubjectChange, item.id, subjectTrigger)}>
            <span className="lm-subject-dot" style={{ backgroundColor: item.color }} aria-hidden="true"/>
            <span className="lm-picker-copy"><strong>{item.label}</strong></span>
          </button>
          <button type="button" className="lm-picker-action" aria-label={`Options for ${item.label}`}
            data-subject-actions aria-expanded={subjectActions === item.id}
            aria-controls={subjectActions === item.id ? actionsId : undefined}
            onClick={event => {
              actionsTrigger.current = event.currentTarget;
              setSubjectActions(current => current === item.id ? null : item.id);
            }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>
            </svg>
          </button>
          {subjectActions === item.id && <div id={actionsId} className="lm-subject-actions" data-subject-actions
            role="group" aria-label={`Actions for ${item.label}`}>
            <button type="button" className="lm-picker-tool" aria-label={`Edit ${item.label}`} onClick={() => {
              actionsTrigger.current?.focus({preventScroll:true});
              onEditSubject(item);
            }}>Edit</button>
            <button type="button" className="lm-picker-tool lm-picker-delete" aria-label={`Remove ${item.label}`}
              disabled={subjects.length <= 1} onClick={() => {
                actionsTrigger.current?.focus({preventScroll:true});
                onRemoveSubject(item);
              }}>Remove</button>
          </div>}
        </div>)}
      </div>
      <div className="lm-subject-tools">
        <button type="button" className="lm-picker-tool" onClick={onAddSubject}>Add subject</button>
        <button type="button" className="lm-picker-tool" onClick={onWeeklyTargets}>Weekly targets</button>
      </div>
    </Disclosure>
  </div>;
}

export function PomodoroSettings({ pomodoro, onChange, premium }) {
  const openEnded=premium&&pomodoro.openEnded;
  return <details className="lm-pomodoro-setup">
    <summary aria-label={`Pomodoro settings: ${openEnded ? "open-ended" : pomodoro.plannedRounds + " focus rounds"}, ${pomodoro.breakLengthMinutes} minute breaks`}>
      {openEnded?"Open-ended rounds":`${pomodoro.plannedRounds} focus ${pomodoro.plannedRounds===1?"round":"rounds"}`} · {pomodoro.breakLengthMinutes} min breaks
      <span className="lm-pomodoro-edit">Edit</span>
    </summary>
    <div className="lm-pomodoro-fields">
      <div className="sg-pomodoro-presets" role="group" aria-label="Pomodoro preset">
        {POMODORO_PRESETS.map(preset => <button type="button" key={preset.id}
          aria-pressed={pomodoro.preset === preset.id}
          onClick={() => onChange(preset.id === "custom"
            ? { preset: "custom" }
            : { preset: preset.id, focusLengthMinutes: preset.focusMinutes, breakLengthMinutes: preset.breakMinutes })}>
          {preset.label}
        </button>)}
      </div>
      <div className="sg-pomo-grid">
        <div className="sg-pomo-field">
          <label htmlFor="sg-pomo-focus">Focus</label>
          <input id="sg-pomo-focus" inputMode="numeric" type="number" min="5" max="180" disabled={pomodoro.preset !== "custom"}
            value={pomodoro.focusLengthMinutes} aria-label="Focus interval in minutes"
            onChange={event => onChange({ preset: "custom", focusLengthMinutes: event.target.value })}/>
        </div>
        <div className="sg-pomo-field">
          <label htmlFor="sg-pomo-break">Break</label>
          <input id="sg-pomo-break" inputMode="numeric" type="number" min="1" max="60" disabled={pomodoro.preset !== "custom"}
            value={pomodoro.breakLengthMinutes} aria-label="Break interval in minutes"
            onChange={event => onChange({ preset: "custom", breakLengthMinutes: event.target.value })}/>
        </div>
        <div className="sg-pomo-field">
          <label htmlFor="sg-pomo-rounds">Rounds</label>
          <select id="sg-pomo-rounds" value={openEnded?"open":pomodoro.plannedRounds} aria-label="Number of focus rounds"
            onChange={event => onChange(event.target.value==="open" ? {openEnded:true} : {openEnded:false,plannedRounds:event.target.value})}>
            {premium&&<option value="open">Until I stop</option>}
            {[1, 2, 3, 4, 5, 6, 7, 8].map(round => <option key={round} value={round}>{round}</option>)}
          </select>
        </div>
      </div>
      <div className="lm-pomodoro-options">
        <label><input type="checkbox" checked={pomodoro.autoStartNext} onChange={event => onChange({ autoStartNext: event.target.checked })}/> Auto-start next focus</label>
        <label><input type="checkbox" checked={pomodoro.intervalCues} onChange={event => onChange({ intervalCues: event.target.checked })}/> Vibrate at intervals</label>
      </div>
    </div>
  </details>;
}
