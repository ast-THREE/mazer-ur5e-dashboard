import Modal from 'bootstrap/js/dist/modal';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource-variable/dm-sans/wght.css';
import '../assets/scss/app.scss';
import './styles.css';
import { sidebar } from '../assets/static/js/components/sidebar.js';
import isDesktop from '../assets/static/js/helper/isDesktop.js';
import { FRONT_DESK, assignCleaning, isOnShift, restoreSession, staysForRoom, updateCleaning, validateHotel } from './model.js';
import { managerNavigation, resolveRoute, roleUrl, roomsUrl } from './routes.js';
import { escapeHtml as e, icon, managerView, roomDetails, staffName, staffView, timeLabel } from './views.js';

const STORAGE_KEY = 'morrow-house-front-desk-v1';
const $ = selector => document.querySelector(selector);
const dashboard = $('#dashboard');
const view = $('#view-as');
const modalElements = {
  assign: $('#assign-modal'),
  room: $('#room-modal'),
  reset: $('#reset-modal'),
};
const modals = Object.fromEntries(Object.entries(modalElements).map(([name, element]) =>
  [name, Modal.getOrCreateInstance(element)]));

let hotel;
let session;
let assigningRoom;
let dialogFocus;
let noticeTimer;
let route;

function renderNavigation() {
  const home = roleUrl(session.view);
  const items = session.view === FRONT_DESK ? managerNavigation
    : [{ page: 'my-tasks', label: 'My tasks', graphic: 'clipboard-check', href: home }];
  $('.hotel-brand').href = home;
  $('#section-nav').innerHTML = items.map(({ page, label, graphic, href }) =>
    `<li class="sidebar-item${route.page === page ? ' active' : ''}"><a class="sidebar-link" href="${href}"${route.page === page ? ' aria-current="page"' : ''}>
      ${icon(graphic)}<span>${label}</span></a></li>`).join('');
}

function render() {
  const desk = session.view === FRONT_DESK;
  $('#workspace-name').textContent = desk ? 'Front desk' : 'Housekeeping';
  view.value = session.view;
  renderNavigation();
  dashboard.innerHTML = desk ? managerView(hotel, session.tasks, route) : staffView(hotel, session.tasks, route);
  dashboard.hidden = false;
  document.title = $('#page-title').textContent + ' · ' + hotel.property.name;
}

function savedSession() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function saveSession() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: hotel.version, snapshot: hotel.property.snapshot, ...session }));
    return true;
  } catch {
    return false;
  }
}

function notify(message, warning = false) {
  const notice = $('#notification');
  notice.classList.toggle('notification-warning', warning);
  $('#notification-text').textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3800);
}

function saveAndRender(message) {
  const saved = saveSession();
  render();
  if (message) notify(saved ? message : message + ' This browser did not save the changes for a reload.', !saved);
}

function closeMobileNavigation() {
  if (!isDesktop(window) && $('#sidebar').classList.contains('active')) {
    sidebar?.hide();
    syncNavigation();
  }
}

function syncNavigation() {
  const narrow = !isDesktop(window);
  const open = !narrow || $('#sidebar').classList.contains('active');
  const toggle = $('#nav-toggle');
  const panel = $('#sidebar .sidebar-wrapper');
  const wasOpen = toggle.getAttribute('aria-expanded') === 'true';
  const restoreFocus = panel.contains(document.activeElement);
  panel.inert = !open;
  $('#main').inert = narrow && open;
  $('.skip-link').inert = narrow && open;
  toggle.setAttribute('aria-expanded', String(open));
  if (narrow && open && !wasOpen) $('.sidebar-hide').focus();
  if (narrow && !open && wasOpen && restoreFocus) toggle.focus();
}

function navigate(hash, { push = false, focusPage = false, focusSelector } = {}) {
  const destination = resolveRoute(hash, hotel, session.view);
  if (route?.href !== destination.href) {
    const openDialog = Object.values(modalElements).find(element => element.classList.contains('show'));
    if (openDialog) Modal.getInstance(openDialog).hide();
  }
  closeMobileNavigation();
  if (window.location.hash !== destination.href) {
    window.history[push ? 'pushState' : 'replaceState'](null, '', destination.href);
  }
  route = destination;
  if (session.view !== route.view) {
    session.view = route.view;
    saveSession();
  }
  render();
  if (focusSelector) $(focusSelector)?.focus({ preventScroll: true });
  if (focusPage) {
    window.scrollTo(0, 0);
    $('#page-title').focus({ preventScroll: true });
  }
}

const navigationObserver = new MutationObserver(syncNavigation);
navigationObserver.observe($('#sidebar'), { attributes: true, attributeFilter: ['class'] });
window.addEventListener('resize', syncNavigation);
syncNavigation();

function showDialog(name, trigger) {
  dialogFocus = trigger;
  closeMobileNavigation();
  modals[name].show(trigger);
}

for (const element of Object.values(modalElements)) {
  element.addEventListener('hidden.bs.modal', () => {
    if (dialogFocus?.isConnected && !dialogFocus.closest('[inert]') && dialogFocus.getClientRects().length) {
      dialogFocus.focus();
    } else if (dialogFocus?.dataset.room) {
      const room = CSS.escape(dialogFocus.dataset.room);
      const section = dialogFocus.closest('[data-manager-task]') ? '[data-manager-task]' : '[data-priority-room]';
      (dashboard.querySelector(`${section} [data-action="assign"][data-room="${room}"]`) ?? view).focus();
    } else if (dialogFocus?.closest('#sidebar')) $('#nav-toggle').focus();
    else view.focus();
    dialogFocus = null;
  });
}

function populateViewSelector() {
  view.innerHTML = '<option value="front-desk">Front Desk Manager</option>'
    + '<optgroup label="Housekeeping">'
    + hotel.staff.map(staff => `<option value="${e(staff.id)}">${e(staff.name)}</option>`).join('')
    + '</optgroup>';
  view.disabled = false;
}

async function loadHotel() {
  $('#load-error').hidden = true;
  $('#loading').hidden = false;
  try {
    const response = await fetch(import.meta.env.BASE_URL + 'hotel.json', { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error('The sample file could not be fetched.');
    hotel = validateHotel(await response.json());
    session = restoreSession(hotel, savedSession());
    $('#property-name').textContent = hotel.property.name;
    $('#property-location').textContent = hotel.property.location;
    $('#sidebar').setAttribute('aria-label', hotel.property.name);
    populateViewSelector();
    $('#reset-button').disabled = false;
    navigate(window.location.hash);
  } catch (error) {
    view.disabled = true;
    $('#reset-button').disabled = true;
    dashboard.hidden = true;
    $('#error-details').textContent = error.message;
    $('#load-error').hidden = false;
  } finally {
    $('#loading').hidden = true;
  }
}

function openAssignment(roomNumber, trigger) {
  const room = hotel.rooms.find(entry => entry.number === roomNumber);
  const arrival = staysForRoom(hotel, roomNumber).next;
  if (!room || !arrival) return;
  assigningRoom = roomNumber;
  const existing = session.tasks.find(task => task.room === roomNumber);
  const due = existing?.due ?? arrival.arrivalAt;
  const arrivalDetail = due === arrival.arrivalAt ? e(arrival.id) : 'Arrives ' + timeLabel(arrival.arrivalAt);
  $('#assign-title').textContent = existing ? 'Change housekeeper' : 'Assign housekeeping';
  $('#assign-room').textContent = `Room ${roomNumber} · ${room.type}`;
  $('#assign-submit').textContent = existing ? 'Save assignment' : 'Assign task';
  $('#assign-context').innerHTML = `<span class="assignment-clock">${icon('clock')}</span>
    <div><strong>Ready by ${timeLabel(due)}</strong><small>${e(arrival.guest)} · ${arrivalDetail}</small></div>`;
  $('#assignee-list').innerHTML = hotel.staff.map(staff => {
    const workload = session.tasks.filter(task => task.staffId === staff.id && task.status !== 'done').length;
    const shift = isOnShift(staff, hotel.property.snapshot) ? 'on shift until ' + e(staff.shiftEnd) : 'off shift';
    return `<label class="person-option">
      <input class="form-check-input" type="radio" name="assignee" value="${e(staff.id)}"
        ${existing?.staffId === staff.id ? 'checked' : ''} required />
      <span class="guest-initials" aria-hidden="true">${e(staff.initials)}</span>
      <span><strong>${e(staff.name)}</strong><small>${workload} open ${workload === 1 ? 'task' : 'tasks'} · ${shift}</small></span>
    </label>`;
  }).join('');
  $('#assign-priority').checked = existing?.priority ?? true;
  $('#assign-error').hidden = true;
  showDialog('assign', trigger);
}

function openRoom(roomNumber, trigger) {
  const room = hotel.rooms.find(entry => entry.number === roomNumber);
  if (!room) return;
  $('#room-title').textContent = 'Room ' + roomNumber;
  $('#room-details').innerHTML = roomDetails(hotel, room, session.tasks);
  showDialog('room', trigger);
}

$('#assign-form').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  try {
    const assignee = data.get('assignee');
    session.tasks = assignCleaning(hotel, session.tasks, assigningRoom, assignee, $('#assign-priority').checked);
    saveAndRender(`Room ${assigningRoom} assigned to ${staffName(hotel, assignee)}.`);
    modals.assign.hide();
  } catch (error) {
    $('#assign-error').textContent = error.message;
    $('#assign-error').hidden = false;
  }
});

dashboard.addEventListener('click', event => {
  const control = event.target.closest('button[data-action]');
  if (!control) return;
  const { action, room } = control.dataset;
  if (action === 'room') {
    openRoom(room, control);
  } else if (action === 'assign') {
    openAssignment(room, control);
  } else if (action === 'start' || action === 'finish') {
    try {
      session.tasks = updateCleaning(session.tasks, room, session.view, action === 'start' ? 'in-progress' : 'done');
      saveAndRender(action === 'start' ? `Cleaning started for room ${room}.` : `Room ${room} is ready.`);
      const nextControl = dashboard.querySelector(`[data-action="finish"][data-room="${CSS.escape(room)}"]`);
      (nextControl ?? $('.view-tabs [aria-current="page"]')).focus({ preventScroll: true });
    } catch (error) {
      notify(error.message, true);
    }
  }
});

dashboard.addEventListener('change', event => {
  if (event.target.id !== 'floor-filter') return;
  navigate(roomsUrl(event.target.value), { push: true, focusSelector: '#floor-filter' });
});

view.addEventListener('change', () => {
  navigate(roleUrl(view.value), { push: true, focusPage: true });
});

document.addEventListener('click', event => {
  if (!hotel || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href^="#/"]');
  if (!link) return;
  event.preventDefault();
  const controls = link.closest('.view-tabs, .filter-group');
  const focusSelector = controls ? `.${controls.classList[0]} a[href="${CSS.escape(link.hash)}"]` : undefined;
  navigate(link.hash, { push: true, focusPage: !controls, focusSelector });
});

$('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  $('#workspace').focus();
});

window.addEventListener('hashchange', () => {
  if (hotel && session) navigate(window.location.hash, { focusPage: true });
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !isDesktop(window) && $('#sidebar').classList.contains('active')) {
    closeMobileNavigation();
    $('#nav-toggle').focus();
  }
});

$('#reset-button').addEventListener('click', event => { if (hotel) showDialog('reset', event.currentTarget); });
$('#confirm-reset').addEventListener('click', () => {
  session = restoreSession(hotel);
  modals.reset.hide();
  const saved = saveSession();
  navigate(roleUrl(session.view), { push: true, focusPage: true });
  notify(saved ? 'The original shift has been restored.' : 'The shift was reset in this tab.', !saved);
});
$('#retry-button').addEventListener('click', loadHotel);

loadHotel();
