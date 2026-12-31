export function treeMode(search, startParam) {
  const params = new URLSearchParams(search);
  const target = startParam || params.get('tgWebAppStartParam') || params.get('page');
  if (target === 'tree2027') return '2027';
  if (target === 'tree2027_preview') return 'preview';
  return null;
}

export function opensTreePreview(search, startParam) {
  return Boolean(treeMode(search, startParam));
}

export async function inviteFriend(webApp, tree, prepare) {
  if (webApp.shareMessage && webApp.isVersionAtLeast?.('8.0')) {
    const card = await prepare().catch(() => null);
    if (card?.prepared_id) {
      // При отмене не открываем повторно выбор адресата другим способом.
      return new Promise(resolve => webApp.shareMessage(card.prepared_id, sent => resolve(sent ? 'sent' : 'cancelled')));
    }
  }
  const query = new URLSearchParams({ url: tree.link, text: tree.invitation });
  webApp.openTelegramLink('https://t.me/share/url?' + query.toString());
  return 'opened';
}
