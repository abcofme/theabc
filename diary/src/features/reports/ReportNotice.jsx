import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import values from '../../assets/reports/my-values.webp';
import reactions from '../../assets/bonuses/report_effective_reactions.webp';
import './report-notice.css';

export default function ReportNotice() {
  const [notice, show] = useState(null);
  useEffect(() => {
    const recorded = () => show({
      art: reactions, title: 'Запись сохранена',
      text: 'Она войдёт в отчёты «Мои реакции» и «Повторяющиеся события» за этот период.',
    });
    const appended = () => show({
      overlay: true, art: reactions, title: 'Дополнение сохранено', text: 'Оно добавлено к исходной записи.',
    });
    const priority = event => show(event.detail?.journey?.priority?.value
      ? { art: values, title: 'Приоритет сохранён', text: 'Он войдёт в следующий отчёт «Мои ценности» за этот период.' }
      : { art: values, title: 'Приоритет снят', text: 'Этот выбор больше не учитывается в «Моих ценностях».' });
    window.addEventListener('diary:recorded', recorded);
    window.addEventListener('diary:appended', appended);
    window.addEventListener('diary:priority', priority);
    return () => {
      window.removeEventListener('diary:recorded', recorded);
      window.removeEventListener('diary:appended', appended);
      window.removeEventListener('diary:priority', priority);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => show(null), 5200);
    return () => clearTimeout(timeout);
  }, [notice]);
  if (!notice) return null;
  const banner = <div className="report-notice" role="status">
    <img src={notice.art} alt="" />
    <div><strong>{notice.title}</strong>{notice.text}</div>
    <button type="button" aria-label="Закрыть подсказку об отчётах" onClick={() => show(null)}><X size={18}/></button>
  </div>;
  // Дополнение можно сохранить и поверх карты, открытого дня или игры.
  return notice.overlay ? createPortal(banner, document.body) : banner;
}
