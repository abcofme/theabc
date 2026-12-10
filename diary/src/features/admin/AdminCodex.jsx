import { useEffect, useRef } from 'react';
import { renderCodex, disposeCodex } from './codex/client';
import './codex/client.css';
import './codex/theme.css';

export default function AdminCodex() {
  const root = useRef(null);
  useEffect(() => {
    void renderCodex(root.current);
    root.current.closest('.admin-content')?.querySelector('.admin-tabs [aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return disposeCodex;
  }, []);
  return <div ref={root} className="abc-codex-root" role="tabpanel" aria-label="Codex" />;
}
