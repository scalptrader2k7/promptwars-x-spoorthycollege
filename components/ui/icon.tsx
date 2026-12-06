import type { CSSProperties } from "react";

export type IconName = "shield" | "scan" | "chart" | "lock" | "arrow" | "check" | "file" | "globe" | "mail" | "image" | "fingerprint" | "alert" | "layers";
const paths: Record<IconName, React.ReactNode> = {
  shield: <><path d="M12 3 4.5 6v5.5c0 4.5 3.4 7.8 7.5 9.5 4.1-1.7 7.5-5 7.5-9.5V6L12 3Z" /><path d="m8.5 12 2.3 2.3 4.7-5" /></>,
  scan: <><path d="M8 3H4v4m12-4h4v4M4 17v4h4m12-4v4h-4M3 12h18" /><path d="M8 8h8v8H8z" /></>,
  chart: <><path d="M4 3v17h17M8 15v-4m5 4V6m5 9V9" /></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" /></>,
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  check: <path d="m5 12 4 4L19 6" />,
  file: <><path d="M14 3H6v18h12V7l-4-4Zm0 0v5h5M9 12h6m-6 4h6" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18m-9-9c-4 5-4 13 0 18 4-5 4-13 0-18Z" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 6 9 7 9-7" /></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8" cy="8" r="1" /><path d="m3 16 5-5 5 5 3-3 5 5" /></>,
  fingerprint: <><path d="M4 11a8 8 0 0 1 16 0m-13 1a5 5 0 0 1 10 0c0 4-1 7-2 9M10 12a2 2 0 0 1 4 0c0 3-.5 6-2 9M4 14c0 3-.5 5-1 6m4-5c0 3-1 5-2 6m14-7c0 3 0 5-1 7" /></>,
  alert: <><path d="m12 3 10 18H2L12 3Z" /><path d="M12 9v5m0 3h.01" /></>,
  layers: <><path d="m12 3 10 6-10 6L2 9l10-6Zm-9 11 9 5 9-5M3 18l9 5 9-5" /></>,
};
export function Icon({ name, className = "", style }: { name: IconName; className?: string; style?: CSSProperties }) {
  return <svg className={`ui-icon ${className}`} style={style} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[name]}</svg>;
}
