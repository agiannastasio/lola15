import { callApi, invitationToken } from './api.js';
import { preparePhoto } from './photo.js';

const $ = id => document.getElementById(id);
const token = invitationToken();
const request = (action, fields) => callApi(token, action, fields);
const rsvpForm = $('rsvp-form');
let countdownTimer;
const music = $('music');
const musicToggle = $('music-toggle');
const defaultCover = $('cover-image').getAttribute('src');
const defaultCoverAlt = $('cover-image').alt;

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

function formatDate(value, timeZone, options) {
  try {
    return new Intl.DateTimeFormat('es-UY', { ...options, timeZone: timeZone || 'UTC' }).format(value);
  } catch {
    return new Intl.DateTimeFormat('es-UY', { ...options, timeZone: 'UTC' }).format(value);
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
    const seconds = Math.floor(remaining / 1000);
    const pad = value => String(value).padStart(2, '0');
    $('days').textContent = Math.floor(seconds / 86400);
    $('hours').textContent = pad(Math.floor(seconds / 3600) % 24);
    $('minutes').textContent = pad(Math.floor(seconds / 60) % 60);
    $('seconds').textContent = pad(seconds % 60);
  }
  countdownTimer = setInterval(update, 1000);
  update();
}

function renderEvent(event, name) {
  const title = event.eventTitle || 'Invitación de cumpleaños';
  document.title = title;
  const split = title.match(/^(.+?)\s+(de\s+.+)$/i) || title.match(/^(.+)\s+(\S+)$/) || ['', title, ''];
  const [, lead, namePart] = split;
  $('title-lead').textContent = lead;
  $('title-name').textContent = namePart;
  $('title-name').hidden = !namePart;
  $('event-title').classList.toggle('compact-lead', lead.length === 6 && !lead.includes(' '));
  $('event-title').classList.toggle('long-title', lead.length > 6 || namePart.length > 8);
  $('closing-title').textContent = title;
  $('intro').textContent = [`Hola, ${name}!`, event.intro].filter(Boolean).join(' ');
  const date = new Date(event.dateTime);
  $('event-date').dateTime = event.dateTime;
  $('event-date-full').textContent = formatDate(date, event.timeZone, { dateStyle: 'full', timeStyle: 'short' });
  $('event-day').textContent = formatDate(date, event.timeZone, { day: 'numeric' });
  const month = formatDate(date, event.timeZone, { month: 'long' });
  $('event-month').textContent = month.charAt(0).toUpperCase() + month.slice(1);
  const time = formatDate(date, event.timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  $('event-hour').textContent = time.replace(/:00$/, '') + 'h';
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
  const coverImage = $('cover-image');
  coverImage.alt = cover ? event.coverAlt : defaultCoverAlt;
  coverImage.onerror = cover ? () => {
    coverImage.onerror = null;
    coverImage.alt = defaultCoverAlt;
    coverImage.src = defaultCover;
  } : null;
  coverImage.src = cover || defaultCover;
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

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function showSlide(carousel, index = 0, step = 0) {
  const slides = [...carousel.querySelector('.slides').children];
  const previous = slides.find(slide => !slide.inert);
  carousel.querySelector('.carousel-controls').hidden = slides.length < 2;
  slides.forEach((slide, position) => { slide.inert = position !== index; });
  if (!step || reducedMotion.matches) return;
  const timing = { duration: 450, easing: 'ease-in-out' };
  const from = { transform: `translateX(${step * 100}%)`, visibility: 'visible' };
  const center = { transform: 'none', visibility: 'visible' };
  const to = { transform: `translateX(${step * -100}%)`, visibility: 'visible' };
  previous.animate([center, to], timing);
  slides[index].animate([from, center], timing);
}

function moveSlide(carousel, step) {
  const slides = [...carousel.querySelector('.slides').children];
  if (slides.length < 2) return;
  const index = slides.findIndex(slide => !slide.inert);
  showSlide(carousel, (index + step + slides.length) % slides.length, step);
}

for (const carousel of document.querySelectorAll('.carousel')) {
  // Avanza sola hasta que la persona usa las flechas; se detiene con el puntero o el foco encima.
  const autoplay = setInterval(() => {
    if (reducedMotion.matches || document.hidden || carousel.matches(':hover, :focus-within')) return;
    moveSlide(carousel, 1);
  }, 4000);
  carousel.querySelector('.carousel-controls').addEventListener('click', event => {
    const button = event.target.closest('[data-step]');
    if (!button) return;
    clearInterval(autoplay);
    carousel.querySelector('.slides').setAttribute('aria-live', 'polite');
    moveSlide(carousel, Number(button.dataset.step));
  });
}

function renderSongs(songs, topSongs) {
  $('song-history').hidden = songs.length === 0;
  $('song-list').replaceChildren(...songs.map(({ title, artist }) =>
    element('li', artist ? `${title} — ${artist}` : title)));

  const rankedSongs = topSongs ?? [];
  $('top-songs-empty').hidden = topSongs == null || rankedSongs.length > 0;
  $('top-songs-unavailable').hidden = topSongs != null;
  $('song-carousel').hidden = rankedSongs.length === 0;
  $('top-song-list').replaceChildren(...rankedSongs.map(({ title, count }) => {
    const slide = element('p', title);
    slide.className = 'slide song-slide';
    slide.append(element('small', count === 1 ? '1 pedido' : `${count} pedidos`));
    return slide;
  }));
  showSlide($('song-carousel'));
}

musicToggle.addEventListener('click', async () => {
  if (!music.paused) {
    music.pause();
    return;
  }
  $('music-status').textContent = '';
  try {
    await music.play();
  } catch (error) {
    if (error.name !== 'AbortError') $('music-status').textContent = 'No pudimos reproducir la música.';
  }
});
for (const event of ['play', 'pause', 'error']) {
  music.addEventListener(event, () => {
    musicToggle.setAttribute('aria-pressed', String(!music.paused && !music.error));
  });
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
  music.pause();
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
    renderSongs(state.songs, state.topSongs);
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
  read: data => ({ title: data.get('title') }),
  render: ({ songs, topSongs }) => renderSongs(songs, topSongs),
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
