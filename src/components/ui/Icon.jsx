// One outline family for the whole app. Color follows the surrounding text.
const PATHS = {
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8.5 3v4M15.5 3v4" /></>,
  chart: <path d="M6 20v-6M12 20V4M18 20V10" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  'chevron-left': <path d="m15 6-6 6 6 6" />,
  'chevron-right': <path d="m9 6 6 6-6 6" />,
  'chevron-up': <path d="m6 15 6-6 6 6" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  flame: <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.2 1 2 2 2.3C10.5 8.5 11 5.5 12 3Z" />,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.300 2.400 3.400 5.200 3.400 8.500S14.300 18.100 12 20.500C9.700 18.100 8.600 15.300 8.600 12S9.700 5.900 12 3.500Z" /></>,
  video: <><rect x="3" y="6" width="12.5" height="12" rx="2.5" /><path d="m15.5 10.5 5.5-3v9l-5.5-3" /></>,
  'video-off': <><path d="M8.5 6H13a2.5 2.5 0 0 1 2.5 2.5v2l5.5-3v9l-3-1.6M15.3 16.6A2.5 2.5 0 0 1 13 18H5.5A2.5 2.5 0 0 1 3 15.5v-7c0-.9.5-1.700 1.2-2.1M3 3l18 18" /></>,
  sound: <><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" /></>,
  'sound-off': <><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z" />,
  list: <path d="m4 6.5 1.5 1.5L8 5.5M4 13.5l1.5 1.5L8 12.5M12 7h8M12 14h8M12 19h5" />,
  lock: <><rect x="5.5" y="10.5" width="13" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  message: <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-7l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5Z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  sync: <path d="M19.5 9A8 8 0 0 0 5 8M4.5 4.5V8.5h4M4.5 15A8 8 0 0 0 19 16M19.5 19.5v-4h-4" />,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><path d="M12 12h.01" /></>,
  timer: <><circle cx="12" cy="13.5" r="7" /><path d="M12 10v3.5l2 1.5M9.5 3h5" /></>,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.400L17.5 7" />,
};

const Icon = ({ name, size = 18, filled = false }) => (
  <svg className="icon" aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24"
    fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {PATHS[name]}
  </svg>
);

export default Icon;
