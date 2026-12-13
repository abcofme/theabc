import { createPortal } from 'react-dom';
import { useBackHandler } from '../navigation/backStack';
import ClayText from './ClayText';

// Возврат со страницы — через BackButton Telegram, обработчик находится в общем стеке.
export default function Page({ title, onBack, children, inline = false }) {
  useBackHandler(true, onBack);
  if (inline) return children;

  return createPortal(
    <div className="app-overlay fixed inset-0 z-[60] bg-rose-950 flex flex-col" role="dialog" aria-modal="true" aria-label={title}>
      <header className="page-header">
        <h2 className="page-title text-[var(--ui-text)] min-w-0 break-words"><ClayText text={title} /></h2>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="w-full max-w-2xl mx-auto px-4 pb-10 pt-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
