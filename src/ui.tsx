import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Icon } from './store.ts';
import { S, getImage, useLook } from './store.ts';

export function Ask() {
  const q = S.ask!, [v, setV] = useState(q.value ?? '');
  return <Dialog title={q.title} close={() => q.done(null)}><form onSubmit={e => { e.preventDefault(); q.done(v); }}>{q.body && <p>{q.body}</p>}{q.value !== undefined && <input autoFocus aria-label={q.title} value={v} onChange={e => setV(e.target.value)} />}<footer><button type="button" onClick={() => q.done(null)}>Cancel</button><button className={q.danger ? 'danger solid' : 'primary'} disabled={q.value !== undefined && !v.trim()}>{q.ok}</button></footer></form></Dialog>;
}

export const IconPic = memo(function IconPic({ icon, size }: { icon: Icon | null; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null); useLook();
  useEffect(() => {
    const c = ref.current!, r = devicePixelRatio || 1; c.width = size * r; c.height = size * r; const src = icon && getImage(icon.texture); if (!src || !icon) return;
    const g = c.getContext('2d')!, k = Math.min(c.width / icon.w, c.height / icon.h); g.imageSmoothingEnabled = false;
    g.drawImage(src, icon.x, icon.y, icon.w, icon.h, (c.width - icon.w * k) / 2, (c.height - icon.h * k) / 2, icon.w * k, icon.h * k);
  });
  return <canvas ref={ref} aria-hidden style={{ width: size, height: size, flex: 'none' }} />;
}, (a, b) => a.size === b.size && a.icon?.texture === b.icon?.texture && a.icon?.x === b.icon?.x && a.icon?.y === b.icon?.y && a.icon?.w === b.icon?.w && a.icon?.h === b.icon?.h);
export const Search = ({ value, onChange, placeholder }: { value: string; onChange: (s: string) => void; placeholder: string }) =>
  <input className="search" type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />;
export function Dialog({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current!.showModal(); }, []);
  return <dialog ref={ref} className={wide ? 'wide' : ''} onCancel={e => { e.preventDefault(); close(); }} onKeyDown={e => { const t = e.target as HTMLElement; if (e.key === 'Enter' && t.matches('input:not([type=checkbox])') && !t.closest('form, .adder')) ref.current!.querySelector<HTMLButtonElement>('footer .primary:not(:disabled)')?.click(); }}><h2>{title}</h2>{children}</dialog>;
}
