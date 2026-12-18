export const NOTIFICATION_TONES = [
  {id:'confirm', label:'Ready', file:'confirm.wav'},
  {id:'water', label:'Water drop', file:'water-drop.wav'},
  {id:'sparkle', label:'Sparkle', file:'sparkle.wav'},
  {id:'achievement', label:'Achievement', file:'achievement.wav'},
  {id:'silent', label:'Silent', file:null},
];

export function normalizeNotificationTones(tones) {
  const valid = id => NOTIFICATION_TONES.some(tone => tone.id === id);
  return {
    timer: valid(tones?.timer) ? tones.timer : 'sparkle',
    reminder: valid(tones?.reminder) ? tones.reminder : 'water',
  };
}
