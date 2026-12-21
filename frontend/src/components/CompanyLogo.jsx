import { useState } from 'react';
import { cx } from './ui';

const PALETTE = ['bg-brand/20 text-brand', 'bg-info/20 text-info', 'bg-violet/20 text-violet', 'bg-ok/20 text-ok', 'bg-warn/20 text-warn'];

export default function CompanyLogo({ name, src, size = 'md' }) {
  const [failed, setFailed] = useState(false);
  const dims = size === 'lg' ? 'w-12 h-12 text-lg' : size === 'sm' ? 'w-6 h-6 text-[10px]' : 'w-9 h-9 text-sm';
  const hue = PALETTE[[...(name || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length];

  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        onError={() => setFailed(true)}
        className={cx(dims, 'rounded-lg object-contain bg-white p-1 shrink-0')}
      />
    );
  }
  return (
    <div className={cx(dims, hue, 'rounded-lg grid place-items-center font-bold shrink-0')} aria-hidden>
      {(name || '?').trim().charAt(0).toUpperCase()}
    </div>
  );
}
