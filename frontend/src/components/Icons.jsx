const S = ({ size = 20, children, ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>{children}</svg>
);

export const RouterIcon = p => <S {...p}><rect x="3" y="13" width="18" height="7" rx="2" /><path d="M7 16.5h.01M11 16.5h.01" /><path d="M8 9a5.5 5.5 0 0 1 8 0" /><path d="M5.5 6.5a9 9 0 0 1 13 0" /></S>;
export const SwitchIcon = p => <S {...p}><rect x="2" y="7" width="20" height="10" rx="2" /><path d="M6 12h2M10 12h2M14 12h2M18 12h.01" /></S>;
export const ApIcon = p => <S {...p}><circle cx="12" cy="16" r="1.5" /><path d="M8.5 12.5a5 5 0 0 1 7 0" /><path d="M5.5 9.5a9 9 0 0 1 13 0" /></S>;
export const Plus = p => <S {...p}><path d="M12 5v14M5 12h14" /></S>;
export const Back = p => <S {...p}><path d="M15 18l-6-6 6-6" /></S>;
export const Reboot = p => <S {...p}><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 4v5h-5" /></S>;
export const Refresh = p => <S {...p}><path d="M3 12a9 9 0 0 1 15.5-6.3L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16" /><path d="M3 21v-5h5" /></S>;
export const Edit = p => <S {...p}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></S>;
export const Trash = p => <S {...p}><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" /></S>;
export const Spinner = p => <S className="spin" {...p}><path d="M21 12a9 9 0 1 1-9-9" /></S>;
export const Check = p => <S {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></S>;
export const Moon = p => <S {...p}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></S>;
export const Sun = p => <S {...p}><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></S>;
export const Chat = p => <S {...p}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></S>;
export const Close = p => <S {...p}><path d="M6 6l12 12M18 6L6 18" /></S>;
export const Send = p => <S {...p}><path d="M22 2L11 13" /><path d="M22 2l-7 20-4-9-9-4z" /></S>;

export function DeviceIcon({ type, size }) {
  if (type === 'Switch') return <SwitchIcon size={size} />;
  if (type === 'Dostopna točka') return <ApIcon size={size} />;
  return <RouterIcon size={size} />;
}
