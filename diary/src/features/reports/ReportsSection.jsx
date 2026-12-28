import { useCallback, useEffect, useRef, useState } from 'react';
import ReportsCatalog from './ReportsCatalog';
import ReportTypePage from './ReportTypePage';
import { REPORT_TYPES, reportTypeOf } from './reportTypes';
import { useErrorHandler } from '../../navigation/appNav';
import { api } from '../../utils/api';
import Page from '../../components/Page';
import ScreenState from '../../components/ScreenState';
import { lazyScreen } from '../../components/lazyScreen';
import { useGuide } from '../guide/context';

const WebApp = window.Telegram.WebApp;
const ReportViewPage = lazyScreen(() => import('./ReportViewPage'));

// Оставляем состояние заданий и готовых отчётов при переходах в «Друзья» и «Настройки».
export default function ReportsSection({ request, active, onBack, children }) {
  const guide = useGuide();
  const handleError = useErrorHandler();
  const [reports, setReports] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [jobs, setJobs] = useState({});
  const [openType, setOpenType] = useState(null);
  const [viewReport, setViewReport] = useState(null);
  const [pendingReportId, setPendingReportId] = useState(null);
  const [handledRequest, setHandledRequest] = useState(null);

  const activeRef = useRef(active);
  const openTypeRef = useRef(openType);
  useEffect(() => { activeRef.current = active; }, [active]);
  useEffect(() => { openTypeRef.current = openType; }, [openType]);
  const loadReports = useCallback(() => {
    return api('/api/reports')
      .then(data => { setReports(Array.isArray(data) ? data : []); setLoadError(false); })
      .catch(() => setLoadError(true));
  }, []);
  useEffect(() => {
    if (active && !reports && !loadError) loadReports();
  }, [active, reports, loadError, loadReports]);

  if (active && request?.id != null && request.id !== handledRequest) {
    setHandledRequest(request.id);
    setPendingReportId(request.report ? Number(request.report) : null);
    if (request.type) setOpenType(REPORT_TYPES.find(t => t.id === request.type) || null);
  }

  useEffect(() => {
    if (active && request?.section === 'career') document.getElementById('reports-group-career')?.scrollIntoView({ block: 'start', behavior: 'auto' });
  }, [active, request?.id, request?.section, reports]);

  const openReport = (report) => {
    setViewReport(report);
    if (report.is_read) return;
    setReports(prev => (prev || []).map(r => (r.id === report.id ? { ...r, is_read: true } : r)));
    api(`/api/reports/${report.id}/read`, { method: 'POST' }).catch(console.error);
  };

  // Если во время загрузки уже ушли в другой раздел, не открываем и не отмечаем отчёт прочитанным.
  if (pendingReportId && (!active || reports)) {
    const report = active && reports.find(r => r.id === pendingReportId);
    setPendingReportId(null);
    if (report) openReport(report);
  }

  const deleteReport = (report) => {
    WebApp.showConfirm('Удалить этот отчет?', async (confirmed) => {
      if (!confirmed) return;
      try {
        await api(`/api/reports/${report.id}`, { method: 'DELETE' });
        guide?.reportDeleted(report.id);
        setReports(prev => prev.filter(r => r.id !== report.id));
        setViewReport(current => (current?.id === report.id ? null : current));
      } catch (err) {
        handleError(err, 'Не удалось удалить отчет');
      }
    });
  };

  // «Обновить отчет» ведет к форме нового отчета того же вида
  const updateReport = (report) => {
    setViewReport(null);
    setOpenType(reportTypeOf(report));
  };

  const onCreated = (report, typeId) => {
    guide?.reportCreated(report.id);
    const unread = { ...report, is_read: false };
    setReports(prev => [unread, ...(prev || []).filter(r => r.id !== report.id)]);
    if (activeRef.current && openTypeRef.current?.id === typeId) openReport(unread);
  };

  if (!active) {
    if (openType) setOpenType(null);
    if (viewReport) setViewReport(null);
    return null;
  }
  return (
    <>
      {guide && !viewReport && !openType && (
        <Page title="Мои реакции" onBack={onBack}>
          {loadError ? <ScreenState error title="Не удалось загрузить отчёт" onRetry={loadReports} />
            : reports ? <ScreenState error title="Отчёт больше недоступен" onRetry={() => { guide.reportDeleted(request.report); onBack(); }} />
              : <ScreenState loading />}
        </Page>
      )}
      {!guide && <Page title="Отчёты" onBack={onBack}>
        <div className="app-screen ui-stack">
          {children}
          {loadError ? (
            <ScreenState error title="Не удалось загрузить отчеты" onRetry={loadReports} />
          ) : (
            <ReportsCatalog
              reports={reports}
              jobs={jobs}
              active={active}
              onOpenType={setOpenType}
              onOpenReport={openReport}
            />
          )}
        </div>
      </Page>}

      {openType && (!guide || (!viewReport && guide.route.kind === 'report')) && (
        <ReportTypePage
          type={openType}
          reports={guide ? [] : (reports || []).filter(r => reportTypeOf(r)?.id === openType.id)}
          onOpenReport={openReport}
          isGenerating={!!jobs[openType.id]}
          onGeneratingChange={(generating) => setJobs(prev => ({ ...prev, [openType.id]: generating }))}
          onCreated={(report) => onCreated(report, openType.id)}
          onBack={guide ? onBack : () => setOpenType(null)}
        />
      )}
      {viewReport && (
        <ReportViewPage
          report={viewReport}
          onBack={guide ? onBack : () => setViewReport(null)}
          onUpdate={() => updateReport(viewReport)}
          onDelete={() => deleteReport(viewReport)}
        />
      )}
    </>
  );
}
