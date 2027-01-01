import DialogCloseButton from './DialogCloseButton.jsx';
import SlideOut from './SlideOut.jsx';
import {androidNotifications} from './nativeNotifications.js';
import {NOTIFICATION_KINDS, PLANNER_REMINDER_DAYS} from './notificationSchedule.js';
import './soundSettings.css';
import './notificationSettings.css';

export default function NotificationSettings({notifications, onClose}) {
  const {preferences, permission, status, change, enablePermission, requestExact, refresh} = notifications;
  return <div className="lumora-sound-overlay" onClick={onClose}>
    <SlideOut iosFixedHeader className="lumora-sound-panel lumora-notification-panel" aria-labelledby="notification-settings-title" onDismiss={onClose}>
      <header className="lumora-sheet-header">
        <div><h2 id="notification-settings-title">Notifications</h2><p>Choose which reminders this device delivers.</p></div>
        <DialogCloseButton onClick={onClose} aria-label="Close notification settings"/>
      </header>
      {permission.display === 'denied' ? <p>Notifications are blocked. Allow them in your device’s Lumora settings.</p> :
        permission.display !== 'granted' && <button type="button" onClick={enablePermission}>Allow notifications</button>}
      {androidNotifications && permission.display === 'granted' && preferences.timer && !permission.exact &&
        <div className="lumora-notification-access">
          <p>Android may delay timer alerts. Allow alarms and reminders for more precise timing.</p>
          <button type="button" onClick={requestExact}>Open alarm settings</button>
        </div>}
      <div className="lumora-sound-row">
        <label><input type="checkbox" checked={preferences.liveTimer}
          onChange={e=>void (androidNotifications?change({liveTimer:e.target.checked}):notifications.saveLiveTimer(e.target.checked))}/>
          <strong>Show study timer on Lock Screen</strong></label>
      </div>
      {NOTIFICATION_KINDS.map(([kind, label]) => {
        const offsets = PLANNER_REMINDER_DAYS[kind];
        const offsetKey = kind + 'ReminderDays';
        return <div key={kind}>
          <div className="lumora-sound-row">
            <label><input type="checkbox" checked={preferences[kind]} onChange={e=>void change({[kind]:e.target.checked})}/><strong>{label}</strong></label>
            {['daily','streak'].includes(kind) && <input type="time" aria-label={label + ' time'} required
              value={preferences[kind + 'Time']} disabled={!preferences[kind]}
              onChange={e=>{if(e.target.value)void change({[kind + 'Time']:e.target.value});}}/>}
          </div>
          {offsets && preferences[kind] && <fieldset className="lumora-notification-offsets">
            <legend>{kind === 'exams' ? 'Assessment reminders' : 'Task reminders'}</legend>
            <div>
              {offsets.map(day => <label key={day}>
                <input type="checkbox" checked={preferences[offsetKey].includes(day)} onChange={event => {
                  const selected = preferences[offsetKey];
                  void change({[offsetKey]: event.target.checked ? [...selected, day] : selected.filter(value => value !== day)});
                }}/>
                <span>{day === 0 ? 'Due day' : day === 1 ? '1 day before' : `${day} days before`}</span>
              </label>)}
            </div>
          </fieldset>}
        </div>;
      })}
      {status && <div role="status"><p>{status}</p><button type="button" onClick={refresh}>Retry</button></div>}
    </SlideOut>
  </div>;
}
