import { useErrorHandler } from '../../../navigation/appNav';
import { api } from '../../../utils/api';
import { friendName } from './friends';

export default function useRemoveFriend(onRemoved) {
  const handleError = useErrorHandler();
  return friend => {
    const message = `Удалить ${friendName(friend)} из друзей? Общие ответы в карточках тоже удалятся у вас обоих.`;
    window.Telegram.WebApp.showConfirm(message, async confirmed => {
      if (!confirmed) return;
      try {
        await api(`/api/friends/${friend.id}`, { method: 'DELETE' });
        onRemoved();
      } catch (err) {
        handleError(err, 'Не удалось удалить из друзей');
      }
    });
  };
}
