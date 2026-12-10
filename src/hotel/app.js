import Modal from 'bootstrap/js/dist/modal';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource-variable/dm-sans/wght.css';
import '../assets/scss/app.scss';
import './styles.css';
import { sidebar } from '../assets/static/js/components/sidebar.js';
import isDesktop from '../assets/static/js/helper/isDesktop.js';
import { FRONT_DESK, assignCleaning, restoreSession, roomStatus, updateCleaning, validateHotel } from './model.js';
import { escapeHtml as e, frontDeskView, icon, roomStatusLabel, staffName, staffView, timeLabel } from './views.js';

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
let section = 'overview';
const filters = { arrivals: 'next', floor: 'all' };

const navigation = {
  desk: [['overview', 'Overview', 'grid-1x2'], ['arrivals', 'Arrivals', 'calendar3'],
    ['rooms', 'Room board', 'door-open'], ['tasks', 'Housekeeping', 'clipboard-check']],
  staff: [['overview', 'My tasks', 'clipboard-check'], ['completed', 'Completed', 'check2-circle']],
};

function renderNavigation() {
  const items = session.view === FRONT_DESK ? navigation.desk : navigation.staff;
  $('#section-nav').innerHTML = items.map(([id, label, graphic]) =>
    `<li class="sidebar-item${section === id ? ' active' : ''}"><a class="sidebar-link" href="#${id}"${section === id ? ' aria-current="location"' : ''}>
      ${icon(graphic)}<span>${label}</span></a></li>`).join('');
}

function render() {
  const desk = session.view === FRONT_DESK;
  $('#workspace-name').textContent = desk ? 'Front desk' : 'Housekeeping';
  document.title = (desk ? 'Front desk' : 'My tasks') + ' · ' + hotel.property.name;
  view.value = session.view;
  renderNavigation();
  dashboard.innerHTML = desk ? frontDeskView(hotel, session, filters) : staffView(hotel, session);
  dashboard.hidden = false;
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ snapshot: hotel.property.snapshot, ...session }));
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
    section = 'overview';
    render();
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
  const arrival = hotel.arrivals.find(entry => entry.room === roomNumber && !entry.checkedIn);
  if (!room || !arrival) return;
  assigningRoom = roomNumber;
  const existing = session.tasks.find(task => task.room === roomNumber);
  const due = existing?.due ?? arrival.eta;
  const arrivalDetail = due === arrival.eta ? e(arrival.id) : 'Arrives ' + timeLabel(arrival.eta);
  $('#assign-title').textContent = existing ? 'Change housekeeper' : 'Assign housekeeping';
  $('#assign-room').textContent = `Room ${roomNumber} · ${room.type}`;
  $('#assign-submit').textContent = existing ? 'Save assignment' : 'Assign task';
  $('#assign-context').innerHTML = `<span class="assignment-clock">${icon('clock')}</span>
    <div><strong>Ready by ${timeLabel(due)}</strong><small>${e(arrival.guest)} · ${arrivalDetail}</small></div>`;
  $('#assignee-list').innerHTML = hotel.staff.map(staff => {
    const workload = session.tasks.filter(task => task.staffId === staff.id && task.status !== 'done').length;
    return `<label class="person-option">
      <input class="form-check-input" type="radio" name="assignee" value="${e(staff.id)}"
        ${existing?.staffId === staff.id ? 'checked' : ''} required />
      <span class="guest-initials" aria-hidden="true">${e(staff.initials)}</span>
      <span><strong>${e(staff.name)}</strong><small>${workload} open ${workload === 1 ? 'task' : 'tasks'} · on shift until ${e(staff.shiftEnd)}</small></span>
    </label>`;
  }).join('');
  $('#assign-priority').checked = existing?.priority ?? true;
  $('#assign-error').hidden = true;
  showDialog('assign', trigger);
}

function openRoom(roomNumber, trigger) {
  const room = hotel.rooms.find(entry => entry.number === roomNumber);
  if (!room) return;
  const status = roomStatus(room, session.tasks);
  const arrival = hotel.arrivals.find(entry => entry.room === roomNumber && !entry.checkedIn);
  const task = session.tasks.find(entry => entry.room === roomNumber);
  $('#room-title').textContent = 'Room ' + roomNumber;
  $('#room-details').innerHTML = `<dl class="room-details">
    <div><dt>Room type</dt><dd>${e(room.type)} · Floor ${room.floor}</dd></div>
    <div><dt>Room status</dt><dd>${e(roomStatusLabel(status))}</dd></div>
    ${arrival ? `<div><dt>Next arrival</dt><dd>${e(arrival.guest)} · ${timeLabel(arrival.eta)}</dd></div>` : ''}
    ${room.readyAt && status === 'cleaning' ? `<div><dt>Cleaning estimate</dt><dd>${timeLabel(room.readyAt)}</dd></div>` : ''}
    ${task ? `<div><dt>Housekeeper</dt><dd>${e(staffName(hotel, task.staffId))}</dd></div>` : ''}
    ${room.note && ['dirty', 'cleaning', 'out'].includes(status) ? `<div><dt>Room note</dt><dd>${e(room.note)}</dd></div>` : ''}
    </dl>`;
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
  const { action, room, filter } = control.dataset;
  if (action === 'arrivals') {
    filters.arrivals = filter;
    render();
    dashboard.querySelector(`[data-filter="${CSS.escape(filter)}"]`).focus({ preventScroll: true });
  } else if (action === 'room') {
    openRoom(room, control);
  } else if (action === 'assign') {
    openAssignment(room, control);
  } else if (action === 'start' || action === 'finish') {
    try {
      session.tasks = updateCleaning(session.tasks, room, session.view, action === 'start' ? 'in-progress' : 'done');
      saveAndRender(action === 'start' ? `Cleaning started for room ${room}.` : `Room ${room} is ready.`);
      const nextControl = dashboard.querySelector(`[data-action="finish"][data-room="${CSS.escape(room)}"]`);
      if (nextControl) nextControl.focus({ preventScroll: true });
      else {
        const completedTitle = $('#completed-title');
        completedTitle.tabIndex = -1;
        completedTitle.focus({ preventScroll: true });
      }
    } catch (error) {
      notify(error.message, true);
    }
  }
});

dashboard.addEventListener('change', event => {
  if (event.target.id !== 'floor-filter') return;
  filters.floor = event.target.value;
  render();
  $('#floor-filter').focus({ preventScroll: true });
});

view.addEventListener('change', () => {
  session.view = view.value;
  section = 'overview';
  saveAndRender();
  window.scrollTo(0, 0);
});

$('#section-nav').addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link) return;
  event.preventDefault();
  section = link.hash.slice(1);
  renderNavigation();
  closeMobileNavigation();
  const target = document.getElementById(section);
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView();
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
  filters.arrivals = 'next';
  filters.floor = 'all';
  section = 'overview';
  modals.reset.hide();
  saveAndRender('The original shift has been restored.');
  window.scrollTo(0, 0);
});
$('#retry-button').addEventListener('click', loadHotel);

loadHotel();
