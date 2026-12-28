import rusalovManifest from './rusalovIllustrations.json' with { type: 'json' };
import manifest from './questionIllustrations.json' with { type: 'json' };

// Публичные формулировки и иллюстрации. Ключей подсчёта результатов здесь нет.
export const questionCatalog = [...manifest, {
  testId: 27,
  testName: 'Опросник структуры темперамента (ОСТ) В.М. Русалова',
  questions: rusalovManifest.map(entry => ({ ...entry, file: `rusalov/${entry.file}` })),
}];
