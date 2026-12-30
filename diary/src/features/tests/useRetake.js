import { useProfile } from '../../context/profile';
import { useErrorHandler } from '../../navigation/appNav';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';
import { clearTestProgress } from './testProgress';

// Сбрасываем прошлый результат только после явного подтверждения, как в каталоге.
export default function useRetake(start) {
  const { refreshProfile } = useProfile();
  const handleError = useErrorHandler();
  const ownerId = currentUser()?.id;
  return test => {
    window.Telegram.WebApp.showConfirm('Пройти тест заново? Текущий результат удалится. Если портрет уже сформирован, его можно будет обновить.', async confirmed => {
      if (!confirmed || ownerId !== currentUser()?.id) return;
      try {
        await api(`/api/tests/${test.id}/progress`, { method: 'DELETE' });
        clearTestProgress(ownerId, test.id);
        if (ownerId !== currentUser()?.id) return;
        refreshProfile();
        start({ ...test, passed: false });
      } catch (err) { handleError(err, 'Не удалось сбросить результат теста'); }
    });
  };
}
