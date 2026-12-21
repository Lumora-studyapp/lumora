const icons = {
  focus: ["#3C8B67", "M12 6v6l4 2", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"],
  board: ["#B17B27", "M8 3h8v7a4 4 0 0 1-8 0V3Z M8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4 M12 14v5m-4 2h8"],
  planner: ["#507EB7", "M5 6h14v15H5z M8 3v6m8-6v6M5 11h14 M8 15h2m3 0h3m-8 3h2"],
  stats: ["#8464B3", "M4 20h16M6 17v-5m6 5V7m6 10V4"],
  customise: ["#A66FA3", "M12 3a9 9 0 0 0 0 18h2a2.5 2.5 0 0 0 0-5h-1a2 2 0 0 1 0-4h6c3 0 3-9-7-9Z M7.5 9.5h.1m4-3h.1m4.5 2h.1"],
  character: ["#A66FA3", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"],
  skins: ["#5789A4", "m7 4-4 4 3 4 3-2v10h6V10l3 2 3-4-4-4-5 3Z"],
  achievements: ["#B17B27", "M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm-4 11-2 7 6-3 6 3-2-7"],
  sessions: ["#4D8E90", "M7 4h10a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 8h6m-6 4h6m-6 4h4"],
  account: ["#778294", "M12 4v3m0 10v3M4 12h3m10 0h3M6.3 6.3l2.1 2.1m7.2 7.2 2.1 2.1m0-11.4-2.1 2.1m-7.2 7.2-2.1 2.1 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"],
  sound: ["#6E7DBA", "M4 9h4l5-5v16l-5-5H4Z M17 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12"],
  notifications: ["#B17B27", "M5 16h14l-2-3V9a5 5 0 0 0-10 0v4l-2 3Zm5 3a2 2 0 0 0 4 0"],
  subscriptions: ["#A77727", "m12 3 2.6 5.6 6.1.7-4.5 4.2 1.3 6-5.5-3-5.5 3 1.3-6-4.5-4.2 6.1-.7Z"],
  privacy: ["#518E80", "m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6Z m-3 9 2 2 4-4"],
  feedback: ["#BE8B42", "M9 17h6m-5 4h4M8 14a6 6 0 1 1 8 0l-1 2H9Z"],
  onboarding: ["#687AB9", "M4 5h16v14H4Z M10 9l5 3-5 3Z"],
  admin: ["#778294", "M4 7h16M4 12h16M4 17h16 M8 4v6m8-1v6m-6 0v5"],
  signout: ["#B76559", "M5 20h11V4H5Z M12 12h1 M17 7h3v13h-3"],
};

export default function MenuIcon({ name }) {
  const [color, ...paths] = icons[name];
  return <svg className="lm-menu-icon" style={{"--lm-icon-color":color}} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths.map(path => <path key={path} d={path}/>)}</svg>;
}
