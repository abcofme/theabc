import { catalogue, restore, save, rememberOrder, received, unclaimed } from './collection.js'

const $ = (s) => document.querySelector(s)
const status = $('#status'),
  controls = $('#controls'),
  work = $('#work'),
  back = $('#back')
const wish = $('#wish'),
  input = $('input'),
  mail = $('#mail')
let game,
  mode = '',
  sound = true,
  audio,
  cam = false,
  pending,
  ready,
  activeItem,
  formMode,
  viewing
let timer, noticeTimer
function notice(text, timeout = 3200) {
  clearTimeout(noticeTimer)
  status.textContent = text
  status.hidden = !text
  if (text && timeout)
    noticeTimer = setTimeout(() => {
      status.hidden = true
    }, timeout)
}
function button(label, fn, kind = '', parent = controls) {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = label
  b.className = kind
  b.onclick = fn
  parent.append(b)
  return b
}
function symbol(el, path) {
  el.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    path +
    '"/></svg>'
}
symbol(back, 'M19 12H5m7-7-7 7 7 7')
symbol($('#full'), 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5')
function soundIcon() {
  symbol(
    $('#sound'),
    'M3 9v6h4l5 4V5L7 9Z ' + (sound ? 'M16 8c2 2 2 6 0 8m3-11c4 4 4 10 0 14' : 'M16 9l6 6m0-6-6 6'),
  )
  $('#sound').ariaLabel = sound ? 'Выключить звук' : 'Включить звук'
}
soundIcon()
function chirp(type = 'click') {
  if (!sound || !window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') audio.resume().catch(() => {})
  const bark = type === 'bark'
  for (let i = 0; i < (bark ? 2 : 1); i++) {
    const o = audio.createOscillator(),
      v = audio.createGain(),
      now = audio.currentTime + i * 0.27
    o.type = bark ? 'triangle' : 'sine'
    const len = bark ? 0.21 : 0.12
    o.frequency.setValueAtTime(bark ? 371 : 630, now)
    o.frequency.exponentialRampToValueAtTime(bark ? 556 : 970, now + 0.03)
    o.frequency.exponentialRampToValueAtTime(bark ? 155 : 1260, now + len)
    v.gain.setValueAtTime(0.0001, now)
    v.gain.exponentialRampToValueAtTime(bark ? 0.23 : 0.072, now + 0.014)
    v.gain.exponentialRampToValueAtTime(0.0001, now + len)
    o.connect(v).connect(audio.destination)
    o.start(now)
    o.stop(now + len + 0.01)
  }
}
document.addEventListener('click', (e) => {
  if (e.target.closest('button') && !e.target.closest('#sound')) chirp()
})
$('#sound').onclick = () => {
  sound = !sound
  soundIcon()
  chirp()
}
$('#full').hidden = !document.fullscreenEnabled
$('#full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notice('Этот браузер не поддерживает полный экран')
  }
}
document.onfullscreenchange = () => {
  $('#full').ariaLabel = document.fullscreenElement ? 'Выйти из полного экрана' : 'На весь экран'
}
function openLetter() {
  mail.showModal()
  for (const pane of mail.querySelectorAll('article, .message')) pane.scrollTop = 0
}
$('#envelope').onclick = openLetter
$('#enter').onclick = () => mail.close()
document.querySelectorAll('dialog').forEach((d) => {
  d.querySelector('.close').onclick = () => d.close()
  d.addEventListener('click', (e) => {
    if (e.target === d) d.close()
  })
})
openLetter()

for (let i = 0; i < 34; i++) {
  const dust = document.createElement('i')
  const s = Math.random() * 3 + 1
  Object.assign(dust.style, {
    left: Math.random() * 100 + '%',
    top: Math.random() * 96 + '%',
    width: s + 'px',
    height: s + 'px',
    animationDelay: -Math.random() * 7 + 's',
  })
  $('#dust').append(dust)
}

const chest = $('#chest')

function labelCount() {
  $('#shelf b').textContent = catalogue().length || ''
  if (chest.open) populateChest()
}

function populateChest() {
  const toys = catalogue()
  const grid = $('#toys')
  grid.replaceChildren()
  $('#emptyChest').hidden = $('#dragon').hidden = toys.length > 0
  for (const item of toys) {
    const card = document.createElement('section')
    const placed = !!item.position
    card.classList.toggle('placed', placed)
    const preview = button('', () => viewToy(item), 'toy-preview', card)
    preview.ariaLabel = 'Рассмотреть ' + item.label
    const picture = document.createElement('img')
    if (item.icon) picture.src = item.icon
    else picture.className = 'icon gift'
    picture.alt = ''
    picture.loading = 'lazy'
    const name = document.createElement('span')
    name.textContent = item.label
    preview.append(picture, name)
    button(
      placed ? 'Найти в комнате' : 'В комнату',
      () => placeToy(item),
      placed ? 'action' : 'action magic',
      card,
    )
    grid.append(card)
  }
}
function openChest() {
  if (!game) return
  populateChest()
  chest.showModal()
  chest.scrollTop = 0
}
function takeFromChest(item) {
  chest.close()
  if (ready?.item?.id === item.id) {
    ready = null
    work.hidden = true
  }
}
async function viewToy(item, fresh = false) {
  takeFromChest(item)
  try {
    await game.showToy(item, fresh && !item.temporary)
    viewing = item
    go('toy')
  } catch {
    if (mode === 'Making') go('Pup')
    notice('Не удалось достать игрушку. Попробуй ещё раз.')
  }
}
async function placeToy(item) {
  takeFromChest(item)
  try {
    await game.room.place(item)
    selectInRoom()
    notice(
      item.temporary
        ? 'Не удалось сохранить игрушку в браузере'
        : 'Перетащи игрушку или нажми, чтобы она подпрыгнула!',
    )
  } catch {
    notice('Не удалось поставить игрушку. Попробуй ещё раз.')
  }
}
function selectInRoom() {
  if (mode !== 'Play') go('Play')
  $('#surface').textContent = game.room.current.position?.desk ? 'На ковёр' : 'На столик'
}
$('#shelf').onclick = openChest
$('#dragon').onclick = () => {
  chest.close()
  if (pending || ready) return work.click()
  order('toy', 'Бирюзовый дракон')
}
$('#create').onclick = () => {
  chest.close()
  ask('toy')
}

const commands = {
  Сидеть: 'sit',
  Лежать: 'lie',
  'Дай лапу': 'paw',
  Прыгай: 'jump',
  Голос: 'bark',
  Танцуй: 'dance',
  Кружись: 'spin',
}
const names = {
  Mirror: 'Зеркало',
  Jewels: 'Украшения',
  Beauty: 'Косметичка',
  Pup: 'Робопёс',
  Making: 'Мастерская',
  toy: 'Твоя игрушка',
  Play: 'Моя комната',
  Plaque: 'Для подружек',
}
function go(next = '', requestCamera = false) {
  if (!game) return
  if (next !== 'Mirror') cam = false
  mode = next
  game.go(next)
  $('nav').hidden = !!next
  back.hidden = controls.hidden = !next
  $('h1').innerHTML = '<span>✦</span> ' + (names[next] || 'Дашина сказка') + ' <span>✦</span>'
  notice('')
  controls.replaceChildren()
  $('main').dataset.mode = mode
  if (mode === 'Beauty' || mode === 'Jewels') {
    for (const item of game.inventory[mode === 'Beauty' ? 0 : 1]) {
      button((item.effect ? '✦ ' : '') + item.name, () => choose(item), item.effect ? 'enchanted' : '')
    }
    button('К зеркалу', () => go('Mirror'), 'magic')
  }
  if (mode === 'Mirror') {
    mirrorTools()
    if (requestCamera) toggleCamera()
  }
  if (mode === 'Pup') {
    for (const [label, action] of Object.entries(commands)) button(label, () => game.play([action]))
    const group = document.createElement('div')
    group.className = 'group'
    controls.append(group)
    button('✦ Своя команда', () => ask('command'), 'magic', group)
    button('Создать 3D-предмет', () => ask('toy'), 'make', group)
    button('Мои игрушки', openChest, '', group)
  }
  if (mode === 'Making') {
    controls.append($('#making').content.cloneNode(true))
    $('#controls h2').textContent = pending.label
    $('#controls button').onclick = () => go()
    displayProgress()
  }
  if (mode === 'toy') {
    button('−', () => game.zoom(0.83)).ariaLabel = 'Уменьшить'
    button('Повернуть', game.spin)
    button('+', () => game.zoom(1.2)).ariaLabel = 'Увеличить'
    button(viewing.position ? 'Найти в комнате' : 'В комнату', () => placeToy(viewing), 'make')
    button('Мои игрушки', openChest)
    button('Ещё игрушку', () => ask('toy'), 'magic')
    button('К робопсу', () => go('Pup'))
    if (!game.assembling) game.burst()
    notice(
      game.assembling
        ? 'Собираю игрушку из деталей…'
        : viewing.temporary
          ? 'Нет места. Игрушка доступна только до закрытия страницы.'
          : 'Вращай игрушку пальцем',
    )
  }
  if (mode === 'Play') {
    const room = game.room
    button('−', () => room.resize(0.83)).ariaLabel = 'Уменьшить'
    button('Повернуть', room.turn)
    button('+', () => room.resize(1.2)).ariaLabel = 'Увеличить'
    button('Позвать пёсика', room.withDog, 'magic')
    button('На столик', room.surface).id = 'surface'
    button('В сундук', () => {
      room.store()
      go()
      notice('Игрушка в сундуке')
    })
    button('Игрушки', openChest)
    button('Готово', () => go(), 'make')
  }
  if (mode === 'Plaque') button('К столику', () => go())
}
function choose(item) {
  game.dress.select(item)
  activeItem = item
  go('Mirror')
  notice(item.r || item.stamp ? 'Рисуй пальцем на зеркале' : 'Передвинь украшение пальцем')
  if (item.effect) game.burst(item.effect)
}
function mirrorTools() {
  controls.replaceChildren()
  button(cam ? 'Выключить камеру' : 'Включить камеру', toggleCamera, 'magic')
  button('Косметичка', () => go('Beauty'))
  button('Украшения', () => go('Jewels'))
  button('Очистить', () => {
    activeItem = null
    game.dress.clear()
    mirrorTools()
    game.burst()
  })
  if (activeItem) controls.lastChild.title = activeItem.name
}
async function toggleCamera() {
  if (cam) {
    game.stopCamera()
    cam = false
    notice('')
  } else {
    notice('Камера работает только в этом окне', 3500)
    try {
      cam = await game.cameraOn()
    } catch {
      if (mode === 'Mirror') notice('Камера недоступна. Можно рисовать прямо на зеркале!', 5000)
    }
  }
  if (mode === 'Mirror') mirrorTools()
}
function shut() {
  game?.stopCamera()
  cam = false
  if (mode === 'Mirror') mirrorTools()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) shut()
})
window.addEventListener('pagehide', shut)
function pick(target) {
  if (!target) return
  chirp()
  if (typeof target === 'object') return choose(target)
  if (mode === 'Play' && target === 'Pup') return game.room.withDog()
  if (mode === 'Pup') return game.play(['paw'])
  if (mode) return
  go(target === 'Brushes' ? 'Beauty' : target, target === 'Mirror')
}
back.onclick = () => go()
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('dialog[open]')) go()
})
document.querySelectorAll('nav button[data-go]').forEach((b) => (b.onclick = () => pick(b.dataset.go)))

function ask(type) {
  if (pending || ready) {
    work.click()
    return
  }
  formMode = type
  const toy = type === 'toy'
  $('#wish h2').textContent = toy ? 'Что создать в 3D?' : 'Что мне сделать?'
  $('#wish [type=submit]').textContent = toy ? 'Сотворить ✦' : 'Выполнить ✦'
  $('#ideas').replaceChildren()
  input.value = ''
  input.placeholder = toy ? 'Например, розовый замок' : 'Например, сделай сальто'
  input.setCustomValidity('')
  const ideas = toy
    ? ['Бирюзовый дракон', 'Летучий корабль', 'Торт с вишней']
    : ['Прыгни три раза', 'Сделай сальто', 'Станцуй и дай лапу']
  for (const s of ideas)
    button(
      s,
      () => {
        input.value = s
        input.setCustomValidity('')
        input.focus()
      },
      '',
      $('#ideas'),
    )
  wish.showModal()
  input.focus()
}
input.oninput = () => input.setCustomValidity('')
$('form').onsubmit = (e) => {
  e.preventDefault()
  const text = input.value.trim()
  if (!/^[\p{L}\p{N} ,.!?«»'-]+$/u.test(text) || !/[\p{L}]/u.test(text) || /\d[\d -]{6,}/.test(text)) {
    input.setCustomValidity('Напиши словами, без телефонов и ссылок')
    return input.reportValidity()
  }
  wish.close()
  order(formMode, text)
}
function openResult() {
  if (!ready) return
  const { moves, model, item } = ready
  ready = null
  work.hidden = true
  if (model) {
    viewToy(item, true)
  } else {
    go('Pup')
    game.play(moves)
  }
}
work.onclick = () => {
  if (ready) openResult()
  else if (pending?.toy) go('Making')
  else if (pending) notice('Я позову, когда закончу. А пока можно поиграть!')
}

function displayProgress() {
  const sec = Math.max(0, Math.floor((Date.now() - pending.created) / 1000))
  const time = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
  work.textContent = (pending.toy ? '✦ Мастерская · ' : '✦ Думаю · ') + time
  if (mode !== 'Making') return
  const panel = $('#controls .order')
  panel.dataset.step = pending.step || 0
  const status = panel.querySelector('[role=status]')
  const text = pending.activity || 'Отправляю желание…'
  if (status.textContent !== text) status.textContent = text
  panel.querySelector('time').textContent = time
}

function progress(request, step, activity) {
  if (request !== pending) return
  pending.step = step
  pending.activity = activity
  displayProgress()
}

async function json(url, opts) {
  const response = await fetch('/magic/' + url, { ...opts, signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw Error(String(response.status))
  return response.json()
}

async function collect(order, url) {
  progress(order, 2, 'Достаю игрушку…')
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw Error(String(response.status))
  const bytes = await response.arrayBuffer()
  const icon = await game.thumbnail(bytes).catch(() => null)
  const item = { id: order.id, label: order.label, created: order.created, icon }
  const saved = await save(item, bytes)
  if (saved && order.remote) received(item.id, true)
  if (!saved) item.temporary = true
  labelCount()
  return item
}

async function waitForOrder(order) {
  // Always try once when returning, even if the worker has long since finished.
  do {
    try {
      const data = await json('status/' + order.id)
      if (data.ready) {
        if (data.model) data.item = await collect(order, '/magic/model/' + order.id)
        else received(order.id, false)
        if (!data.model && !data.moves.length) throw Error('empty')
        return data
      }
      if (data.queued) progress(order, 0, 'Жду своей очереди…')
      else progress(order, 1, 'Создаю игрушку…')
    } catch (err) {
      if (err.message === '404') received(order.id, false)
      if (!(err instanceof TypeError || err.name === 'TimeoutError' || /^5\d\d$/.test(err.message))) throw err
      progress(order, order.step, 'Восстанавливаю связь…')
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  } while (Date.now() - order.created < 245000)
  throw Error('timeout')
}

function restoreOrders() {
  for (const order of unclaimed().sort((a, b) => b.created - a.created)) {
    if (catalogue().some((item) => item.id === order.id)) {
      received(order.id, true)
      continue
    }
    if (!pending && order.toy) {
      runOrder(order)
      continue
    }
    waitForOrder(order)
      .then((result) => {
        if (result.item)
          notice(result.item.temporary ? 'Нет места для сохранения игрушки' : 'В сундуке новая игрушка!')
      })
      .catch((err) => {
        if (err.message === '404') received(order.id, false)
      })
  }
}

function order(type, text) {
  if (pending || ready) return
  const toy = type === 'toy'
  const simple = Object.entries(commands).find(
    ([key]) => key.toLowerCase() === text.toLowerCase().replace(/[.!]/g, ''),
  )
  if (!toy && simple) {
    go('Pup')
    game.play([simple[1]])
    return
  }
  runOrder({ created: Date.now(), toy, label: toy ? text : 'Подарок робопса' }, text)
}

async function runOrder(request, text) {
  const { toy, remote } = request
  pending = request
  if (!remote) {
    go(toy ? 'Making' : 'Pup')
    if (!toy) game.play(['nod', 'glow'])
  }
  work.hidden = false
  work.classList.remove('done')
  displayProgress()
  timer = setInterval(displayProgress, 1000)
  try {
    if (remote) {
      ready = await waitForOrder(request)
    } else if (toy && text.toLowerCase() === 'бирюзовый дракон') {
      request.id = crypto.randomUUID()
      ready = { model: true, item: await collect(request, '/dragon.glb') }
    } else {
      const { id } = await json('order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: toy ? 'toy' : 'command', text }),
      })
      request.id = id
      request.remote = true
      rememberOrder(request)
      ready = await waitForOrder(request)
    }
    if ((mode === 'Pup' || mode === 'Making') && !$('dialog[open]')) openResult()
    else {
      work.textContent = ready.model ? '✦ Игрушка готова! Открыть' : '✦ К робопсу'
      work.classList.add('done')
      chirp('bark')
    }
  } catch (err) {
    work.hidden = true
    if (mode === 'Making') go('Pup')
    const reason = {
      429: 'Много желаний! Попробуй чуть позже.',
      empty: 'Попробуй другое доброе желание.',
      422: 'Попробуй написать проще.',
    }[err.message]
    notice(reason || 'Мастерская пока недоступна. Попробуй позже.', 5700)
  } finally {
    pending = null
    clearInterval(timer)
  }
}

// Let Dasha read and close the letter while the 3D engine loads.
import('./world.js')
  .then(({ makeWorld }) => makeWorld($('#world'), pick, chirp, notice, selectInRoom))
  .then(async (world) => {
    let placed = []
    try {
      placed = await restore()
      notice('')
    } catch {
      notice('Браузер не разрешил сохранять игрушки. Они будут доступны до закрытия страницы.', 6500)
    }
    game = world
    labelCount()
    for (const item of placed) {
      try {
        await game.room.place(item, true)
      } catch {
        notice('Не все игрушки удалось достать из сундука')
      }
    }
    restoreOrders()
  })
  .catch((err) => {
    console.error(err)
    notice('Не удалось открыть 3D. Обнови страницу в браузере с WebGL 2.', 0)
  })
