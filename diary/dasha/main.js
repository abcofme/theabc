import { makeWorld } from './world.js'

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
  pending = false,
  ready,
  activeItem,
  formMode,
  latest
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
$('#envelope').onclick = () => {
  $('#envelope b').hidden = true
  mail.showModal()
  mail.scrollTop = 0
}
document.querySelectorAll('dialog').forEach((d) => {
  d.querySelector('.close').onclick = () => d.close()
  d.addEventListener('click', (e) => {
    if (e.target === d) d.close()
  })
})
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
  toy: 'Твоя игрушка',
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
    if (latest) button('Моя игрушка', () => go('toy'), '', group)
  }
  if (mode === 'toy') {
    button('−', () => game.zoom(0.83)).ariaLabel = 'Уменьшить'
    button('Повернуть', game.spin)
    button('+', () => game.zoom(1.2)).ariaLabel = 'Увеличить'
    button('Ещё игрушку', () => ask('toy'), 'make')
    button('К робопсу', () => go('Pup'))
    game.burst()
    notice('Вращай игрушку пальцем')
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
  if (mode === 'Pup') return game.play(['paw'])
  if (mode) return
  go(target === 'Brushes' ? 'Beauty' : target, target === 'Mirror')
}
back.onclick = () => go()
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('dialog[open]')) go()
})
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => pick(b.dataset.go)))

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
  const { moves, model } = ready
  ready = null
  work.hidden = true
  if (model) {
    latest = true
    go('toy')
  } else {
    go('Pup')
    game.play(moves)
  }
}
work.onclick = () => {
  if (ready) openResult()
  else if (pending) notice('Я позову, когда закончу. А пока можно поиграть!')
}
async function order(type, text) {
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
  pending = true
  go('Pup')
  game.play(['nod', 'glow'])
  work.hidden = false
  const t = Date.now()
  work.textContent = toy ? '✦ Создаю игрушку…' : '✦ Думаю…'
  timer = setInterval(() => {
    const sec = Math.floor((Date.now() - t) / 1000)
    work.textContent = (toy ? '✦ Создаю игрушку · ' : '✦ Думаю · ') + sec + ' с'
  }, 1000)
  async function json(url, opts) {
    const res = await fetch('/magic/' + url, { ...opts, signal: AbortSignal.timeout(12000) })
    if (!res.ok) throw Error(String(res.status))
    return res.json()
  }
  try {
    if (toy && text.toLowerCase() === 'бирюзовый дракон') {
      await game.showToy('/dragon.glb')
      ready = { model: true }
    } else {
      const { id } = await json('order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: type, text }),
      })
      while (Date.now() - t < 238000) {
        await new Promise((resolve) => setTimeout(resolve, 2000))
        const data = await json('status/' + id)
        if (!data.ready) continue
        if (!data.model && !data.moves.length) throw Error('empty')
        if (data.model) await game.showToy('/magic/model/' + id)
        ready = data
        break
      }
    }
    if (!ready) throw Error('timeout')
    if (mode === 'Pup' && !$('dialog[open]')) openResult()
    else work.textContent = ready.model ? '✦ Открыть игрушку' : '✦ К робопсу'
  } catch (err) {
    work.hidden = true
    const reason = {
      429: 'Много желаний! Попробуй чуть позже.',
      empty: 'Попробуй другое доброе желание.',
      422: 'Попробуй написать проще.',
    }[err.message]
    notice(reason || 'Мастерская пока недоступна. Попробуй позже.', 5700)
  } finally {
    pending = false
    clearInterval(timer)
  }
}
makeWorld($('#world'), pick, chirp)
  .then((world) => {
    game = world
    notice('')
  })
  .catch((err) => {
    console.error(err)
    notice('Не удалось открыть 3D. Обнови страницу в браузере с WebGL 2.', 0)
  })
