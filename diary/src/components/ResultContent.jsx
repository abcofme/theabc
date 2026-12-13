import { useEffect, useState } from 'react';

// Разбор Markdown (react-markdown с плагинами) — самая тяжелая часть сборки, поэтому он в отдельном файле.
// Грузим его сразу при запуске, параллельно с запросами к API: к приходу записей он обычно уже готов.
// Пока он загружается, не разворачиваем весь ответ дневника даже на один кадр.
let Markdown = null;
let loading = null;

function loadMarkdown() {
  loading ??= import('./ResultMarkdown')
    .then((module) => { Markdown = module.default; })
    .catch(() => { loading = null; });
  return loading;
}

loadMarkdown();

export default function ResultContent(props) {
  const [Loaded, setLoaded] = useState(() => Markdown);

  useEffect(() => {
    if (Loaded !== null) return;
    let isActive = true;
    loadMarkdown().then(() => { if (isActive) setLoaded(() => Markdown ?? false); });
    return () => { isActive = false; };
  }, [Loaded]);

  if (Loaded) return <Loaded {...props} />;
  if (props.foldReply && Loaded === null) return <p role="status" className="ui-muted">Загружаем ответ…</p>;
  return <div className="whitespace-pre-line">{props.content}</div>;
}
