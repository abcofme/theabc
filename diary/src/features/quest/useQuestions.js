import { useEffect, useState } from 'react';
import { api } from '../../utils/api';

// Не блокируем результат и не меняем вопросы под пальцем. Если сервис
// занят, используем проверенный набор соответствующей шкалы теста.
export default function useQuestions(id, questions, concern = null, hint = 0) {
  const [answer, setAnswer] = useState(null);
  const enabled = import.meta.env.BASE_URL === '/test/' && !!id && !!questions?.length;
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const show = data => { if (live) setAnswer({ id, concern, hint, data }); };
    api('/api/guide/questions', { method:'POST', body:{ test_id:id, concern, topic:hint } })
      .then(show).catch(() => show({}));
    return () => { live = false; };
  }, [enabled, id, concern, hint]);
  const data = answer?.id === id && answer?.hint === hint && answer?.concern === concern ? answer.data : null;
  return { rows:data?.questions?.length === 4 ? data.questions : questions, loading:enabled && !data, guideKey:data?.guide_key };
}
