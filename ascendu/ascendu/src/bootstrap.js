import {Capacitor} from '@capacitor/core'
import {analytics,studyEvent} from './analytics.js'
const events=window.smokeEvents=[]
analytics.allow()
analytics.step(1)
analytics.allow('lumora_12345678-1234-4234-8234-123456789abc')
studyEvent('study_session_completed',{sessionId:'private',secs:300,mode:'timer'})
const platform=Capacitor.getPlatform()
setTimeout(()=>{
  analytics.reset()
  studyEvent('study_session_started',{sessionId:'private',mode:'timer'})
  const pass=events.length===4 && events[3].properties.platform===platform && events[3].properties.minutes===5 && events[2].properties.$anon_distinct_id===events[0].properties.distinct_id && !JSON.stringify(events).includes('private')
  window.lumoraStartupReady()
  document.getElementById('root').innerHTML=pass?'<button id="onboarding-next" style="margin:110px 5px;height:70px">LUMORA_ANALYTICS_PASS_'+platform+'</button>':'FAILED '+events.map(e=>e.event).join(' ')
},3500)
