import { callApi, invitationToken } from './api.js';
import { preparePhoto } from './photo.js';

const $ = id => document.getElementById(id);
const token = invitationToken();
const request = (action, fields) => callApi(token, action, fields);
const rsvpForm = $('rsvp-form');
let countdownTimer;

// Navegadores sin animaciones por scroll: mismo movimiento con JavaScript.
if (!CSS.supports('animation-timeline: scroll()') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const picture = document.querySelector('.picture');
  addEventListener('scroll', () => {
    const height = picture.parentElement.offsetHeight;
    const progress = Math.min(1, Math.max(0, scrollY / height));
    picture.style.transform = `translateY(${progress * (height - picture.offsetHeight)}px)`;
  }, { passive: true });
}

// Las figuras quedan descargadas y decodificadas para la animación.
const dressImages = ['black', 'blue', 'burgundy'].map(color => {
  const image = new Image();
  image.src = `assets/${color}-dress.webp`;
  image.decode().catch(() => {});
  return image;
});

function element(tag, text) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  return item;
}

function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function formatDate(value, timeZone) {
  const options = { dateStyle: 'full', timeStyle: 'short' };
  try {
    return new Intl.DateTimeFormat('es-UY', { ...options, timeZone: timeZone || 'UTC' }).format(value);
  } catch {
    return new Intl.DateTimeFormat('es-UY', { ...options, timeZone: 'UTC' }).format(value) + ' UTC';
  }
}

function calendarUrl(event, date) {
  const stamp = value => value.toISOString().replace(/[-:]|\.\d{3}/g, '');
  // Config no tiene hora de cierre: se reservan ocho horas.
  const end = new Date(date.getTime() + 8 * 3600000);
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
    action: 'TEMPLATE',
    text: event.eventTitle || 'Cumpleaños',
    dates: stamp(date) + '/' + stamp(end),
    location: [event.venueName, event.venueAddress].filter(Boolean).join(', ')
  });
}

function renderCountdown(date) {
  clearInterval(countdownTimer);
  function update() {
    const remaining = date.getTime() - Date.now();
    $('countdown').hidden = remaining <= 0;
    $('countdown-ended').hidden = remaining > 0;
    if (remaining <= 0) {
      clearInterval(countdownTimer);
      return;
    }
    const minutes = Math.ceil(remaining / 60000);
    $('days').textContent = Math.floor(minutes / 1440);
    $('hours').textContent = Math.floor(minutes / 60) % 24;
    $('minutes').textContent = minutes % 60;
  }
  countdownTimer = setInterval(update, 1000);
  update();
}

function renderEvent(event, name) {
  const title = event.eventTitle || 'Invitación de cumpleaños';
  document.title = title;
  // La última palabra del título va en grande, como en el afiche.
  const split = title.lastIndexOf(' ') + 1;
  $('title-lead').textContent = title.slice(0, split).trim();
  $('title-name').textContent = title.slice(split);
  $('closing-title').textContent = title;
  $('greeting').textContent = `¡Hola, ${name}!`;
  $('intro').textContent = event.intro;
  $('intro').hidden = !event.intro;
  const date = new Date(event.dateTime);
  $('event-date').dateTime = event.dateTime;
  $('event-date').textContent = formatDate(date, event.timeZone);
  $('calendar').href = calendarUrl(event, date);
  renderCountdown(date);

  const map = httpsUrl(event.mapUrl);
  $('venue').hidden = !(event.venueName || event.venueAddress || map);
  $('venue-name').textContent = event.venueName;
  $('venue-name').hidden = !event.venueName;
  $('venue-address').textContent = event.venueAddress;
  $('venue-address').hidden = !event.venueAddress;
  $('map').hidden = !map;
  if (map) $('map').href = map;

  const localImage = /^assets\/[^/\\?#]+\.(?:jpe?g|png|webp)$/i.test(event.coverImage);
  const cover = localImage ? event.coverImage : httpsUrl(event.coverImage);
  $('cover').hidden = !cover;
  if (cover) {
    $('cover-image').alt = event.coverAlt;
    $('cover-image').onerror = () => { $('cover').hidden = true; };
    $('cover-image').src = cover;
  }
}

function toggleRsvpDetails() {
  $('rsvp-details').hidden = rsvpForm.elements.attendance.value !== 'yes';
}

function renderRsvp(guest) {
  for (const option of rsvpForm.elements.attendance) option.checked = option.value === guest.attendance;
  $('dietary').value = guest.dietary;
  $('share-name').checked = guest.shareName;
  toggleRsvpDetails();
}

function renderAttendees({ total, names }) {
  $('attendee-total').textContent = `${total} ${total === 1 ? 'persona confirmó' : 'personas confirmaron'}.`;
  $('attendee-names').replaceChildren(...names.map(name => element('li', name)));
  $('attendee-names').hidden = names.length === 0;
}

function renderSongs(songs) {
  $('song-history').hidden = songs.length === 0;
  $('song-list').replaceChildren(...songs.map(({ title, artist }) =>
    element('li', artist ? `${title} — ${artist}` : title)));
}

function renderWall(messages) {
  $('wall-empty').hidden = messages.length > 0;
  $('wall-list').replaceChildren(...messages.map(({ author, message }) => {
    const item = element('li');
    item.append(element('p', message), element('strong', author));
    return item;
  }));
}

let photoObserver;

function renderPhotos(photos) {
  photoObserver?.disconnect();
  const loaders = new Map();
  photoObserver = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting || !loaders.has(entry.target)) continue;
      observer.unobserve(entry.target);
      void loaders.get(entry.target)();
    }
  }, { rootMargin: '120px' });
  $('photo-empty').hidden = photos.length > 0;
  const items = photos.map(({ id, description, author }) => {
    const item = element('li');
    const figure = element('figure');
    const image = element('img');
    const button = element('button', 'Ver foto');
    const caption = element('figcaption', `${description} · ${author}`);
    const status = element('p');
    status.setAttribute('role', 'status');
    image.alt = description;
    image.hidden = true;
    button.type = 'button';
    button.setAttribute('aria-label', `Ver foto: ${description}`);

    async function load() {
      if (button.getAttribute('aria-disabled') === 'true' || !image.hidden) return;
      button.setAttribute('aria-disabled', 'true');
      status.textContent = 'Cargando foto…';
      try {
        const { image: encoded } = await request('photo', { photoId: id });
        image.src = 'data:image/jpeg;base64,' + encoded;
        await image.decode();
        image.hidden = false;
        status.textContent = '';
        if (document.activeElement === button) {
          image.tabIndex = -1;
          image.focus();
        }
        button.hidden = true;
      } catch (error) {
        status.textContent = error.code ? error.message : 'No pudimos mostrar esta foto.';
        if (error.code === 'TOKEN') showAccess(error.message);
      } finally {
        button.removeAttribute('aria-disabled');
      }
    }

    button.addEventListener('click', load);
    loaders.set(item, load);
    figure.append(image, button, status, caption);
    item.append(figure);
    return item;
  });
  $('photo-list').replaceChildren(...items);
  items.forEach(item => photoObserver.observe(item));
}

function showAccess(message, allowRetry = false) {
  const hadFocus = $('invitation').contains(document.activeElement);
  photoObserver?.disconnect();
  clearInterval(countdownTimer);
  $('invitation').hidden = true;
  $('access').hidden = false;
  $('access-status').textContent = message;
  $('retry').hidden = !allowRetry;
  if (hadFocus) $('contenido').focus();
}

async function loadInvitation() {
  if (!token) {
    showAccess('Abrí el enlace personal que te mandaron para ver la invitación.');
    return;
  }
  $('access-status').textContent = 'Cargando tu invitación…';
  $('retry').setAttribute('aria-disabled', 'true');
  try {
    const state = await request('state');
    renderEvent(state.event, state.guest.name);
    renderRsvp(state.guest);
    renderAttendees(state.attendees);
    renderSongs(state.songs);
    renderWall(state.messages);
    renderPhotos(state.photos);
    const wasRetry = document.activeElement === $('retry');
    $('access').hidden = true;
    $('invitation').hidden = false;
    if (wasRetry) $('contenido').focus();
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch (error) {
    showAccess(error.message, !['TOKEN', 'CONFIG'].includes(error.code));
  } finally {
    $('retry').removeAttribute('aria-disabled');
  }
}

function connectForm(id, { action, read, render, success, reset = true }) {
  const form = $(id);
  const button = form.querySelector('button[type=submit]');
  const status = form.querySelector('.form-status');
  let busy = false;
  let requestId;
  const onEdit = () => {
    requestId = undefined;
    status.textContent = '';
  };
  form.addEventListener('input', onEdit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    button.setAttribute('aria-disabled', 'true');
    status.textContent = 'Guardando…';
    const data = new FormData(form);
    const controls = [...form.elements].filter(control => control !== button && !control.disabled);
    controls.forEach(control => { control.disabled = true; });
    try {
      const fields = await read(data);
      requestId ??= crypto.randomUUID();
      const response = await request(action, { ...fields, requestId });
      render(response);
      if (reset) form.reset();
      requestId = undefined;
      status.textContent = success;
    } catch (error) {
      status.textContent = error.message;
      if (error.code === 'TOKEN') showAccess(error.message);
    } finally {
      busy = false;
      controls.forEach(control => { control.disabled = false; });
      button.removeAttribute('aria-disabled');
    }
  });
}

rsvpForm.addEventListener('change', toggleRsvpDetails);
connectForm('rsvp-form', {
  action: 'rsvp',
  read: data => ({
    attendance: data.get('attendance'),
    dietary: data.get('dietary'),
    shareName: data.has('shareName')
  }),
  render: ({ guest, attendees }) => {
    renderRsvp(guest);
    renderAttendees(attendees);
  },
  success: 'Guardamos tu respuesta. Podés cambiarla desde este enlace.',
  reset: false
});
connectForm('song-form', {
  action: 'song',
  read: data => ({ title: data.get('title'), artist: data.get('artist') }),
  render: ({ songs }) => renderSongs(songs),
  success: '¡Gracias por la sugerencia!'
});
connectForm('wall-form', {
  action: 'message',
  read: data => ({ message: data.get('message') }),
  render: ({ messages }) => renderWall(messages),
  success: 'Publicamos tu mensaje.'
});
connectForm('photo-form', {
  action: 'upload',
  read: async data => ({ description: data.get('description'), image: await preparePhoto(data.get('photo')) }),
  render: ({ photos }) => renderPhotos(photos),
  success: 'Agregamos tu foto al álbum.'
});

$('retry').addEventListener('click', () => {
  if ($('retry').getAttribute('aria-disabled') !== 'true') void loadInvitation();
});
void loadInvitation();
