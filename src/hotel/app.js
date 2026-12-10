import Modal from 'bootstrap/js/dist/modal';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource-variable/dm-sans/wght.css';
import '../assets/scss/app.scss';
import './styles.css';
import { sidebar } from '../assets/static/js/components/sidebar.js';
import isDesktop from '../assets/static/js/helper/isDesktop.js';
import {
  FRONT_DESK, arrivalsAtDesk, assignCleaning, cleaningDeadline, hotelAfterCheckouts, inHouseAtDesk, isHousekeeper,
  isOnShift, recordCheckout, restoreSession, roomStatus, staysForRoom, updateCleaning, validateHotel,
} from './model.js';
import { advanceRequest, assignRequest, createRequest, dueTimeInput, isGuestServices, isOpenRequest, requestTypes } from './requests.js';
import { managerNavigation, requestsUrl, resolveRoute, rolePage, roleUrl, roomsUrl, staysUrl } from './routes.js';
import { assigneeOptions, menuFields, menuTotal, requestDetails, requestListView, serviceStaffView } from './request-views.js';
import { escapeHtml as e, icon, staffName, timeLabel } from './ui.js';
import { managerView, roomDetails, staffView, stayDetails } from './views.js';

const STORAGE_KEY = 'morrow-house-front-desk-v1';
const $ = selector => document.querySelector(selector);
const dashboard = $('#dashboard');
const view = $('#view-as');
const modalElements = {
  assign: $('#assign-modal'),
  room: $('#room-modal'),
  stay: $('#stay-modal'),
  checkout: $('#checkout-modal'),
  newRequest: $('#new-request-modal'),
  request: $('#request-modal'),
  reset: $('#reset-modal'),
};
const modals = Object.fromEntries(Object.entries(modalElements).map(([name, element]) =>
  [name, Modal.getOrCreateInstance(element)]));

let hotel;
let shift;
let session;
let assigningRoom;
let checkingOut;
let viewingRequest;
let noticeTimer;
let route;
const dialogStack = [];
let switchingDialogs = false;

function renderNavigation() {
  const staff = hotel.staff.find(member => member.id === session.view);
  const home = roleUrl(staff);
  const items = staff ? [{ page: rolePage(staff), label: isGuestServices(staff) ? 'My requests' : 'My tasks',
    graphic: isGuestServices(staff) ? 'bell' : 'clipboard-check', href: home }] : managerNavigation;
  $('.hotel-brand').href = home;
  $('#section-nav').innerHTML = items.map(({ page, label, graphic, href }) =>
    `<li class="sidebar-item${route.page === page ? ' active' : ''}"><a class="sidebar-link" href="${href}"${route.page === page ? ' aria-current="page"' : ''}>
      ${icon(graphic)}<span>${label}</span></a></li>`).join('');
}

function render() {
  shift = hotelAfterCheckouts(hotel, session.checkouts);
  const desk = session.view === FRONT_DESK;
  $('#workspace-name').textContent = desk ? 'Front desk' : hotel.staff.find(member => member.id === session.view).role;
  view.value = session.view;
  renderNavigation();
  if (route.page === 'requests') dashboard.innerHTML = requestListView(shift, session.requests, route);
  else if (route.page === 'my-requests') dashboard.innerHTML = serviceStaffView(shift, session.requests, route);
  else dashboard.innerHTML = desk ? managerView(shift, session.tasks, route, session.requests) : staffView(shift, session.tasks, route);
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
  if (route?.href !== destination.href && dialogStack.length) {
    const active = dialogStack.at(-1);
    dialogStack.length = 0;
    modals[active.name].hide();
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

function showDialog(name, trigger, refresh) {
  const parent = dialogStack.at(-1);
  if (parent) {
    switchingDialogs = true;
    modals[parent.name].hide();
    switchingDialogs = false;
  }
  dialogStack.push({ name, trigger, refresh });
  closeMobileNavigation();
  refresh?.();
  modals[name].show(trigger);
}

function replacementControl(trigger, scope) {
  const { action, room, stay, request } = trigger?.dataset ?? {};
  if (!action) return null;
  const key = room ? 'room' : stay ? 'stay' : request ? 'request' : '';
  const suffix = key ? `[data-${key}="${CSS.escape(trigger.dataset[key])}"]` : '';
  const container = action === 'assign' && trigger.closest('[data-manager-task]') ? '[data-manager-task] '
    : action === 'assign' && trigger.closest('[data-priority-room]') ? '[data-priority-room] ' : '';
  return scope.querySelector(`${container}[data-action="${CSS.escape(action)}"]${suffix}:not([hidden])`)
    ?? (stay ? scope.querySelector(`[data-action="stay"]${suffix}`) : null);
}

function visibleControl(control) {
  return control?.isConnected && !control.closest('[inert]') && control.getClientRects().length > 0;
}

for (const [name, element] of Object.entries(modalElements)) {
  element.addEventListener('hidden.bs.modal', () => {
    if (switchingDialogs || dialogStack.at(-1)?.name !== name) return;
    const { trigger } = dialogStack.pop();
    const parent = dialogStack.at(-1);
    if (parent) {
      parent.refresh?.();
      const dialog = modalElements[parent.name];
      modals[parent.name].show(parent.trigger);
      const target = visibleControl(trigger) ? trigger : replacementControl(trigger, dialog);
      target?.focus({ preventScroll: true });
    } else if (visibleControl(trigger)) trigger.focus({ preventScroll: true });
    else if (trigger?.dataset.action) (replacementControl(trigger, dashboard) ?? $('#page-title')).focus({ preventScroll: true });
    else if (trigger?.closest('#sidebar')) $('#nav-toggle').focus();
    else view.focus();
  });
}

function populateViewSelector() {
  view.innerHTML = '<option value="front-desk">Front Desk Manager</option>' + ['Housekeeping', 'Guest Services'].map(role =>
    `<optgroup label="${role}">${hotel.staff.filter(staff => staff.role === role).map(staff =>
      `<option value="${e(staff.id)}">${e(staff.name)}</option>`).join('')}</optgroup>`).join('');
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
  const room = shift.rooms.find(entry => entry.number === roomNumber);
  if (!room || !['dirty', 'cleaning'].includes(roomStatus(room, session.tasks))) return;
  const arrival = staysForRoom(shift, roomNumber).next;
  assigningRoom = roomNumber;
  const existing = session.tasks.find(task => task.room === roomNumber);
  const due = cleaningDeadline(shift, session.tasks, roomNumber);
  const arrivalDetail = arrival ? e(arrival.guest) + ' · ' + (due === arrival.arrivalAt
    ? e(arrival.id) : 'Arrives ' + timeLabel(arrival.arrivalAt)) : 'Routine room turnover';
  $('#assign-title').textContent = existing ? 'Change housekeeper' : 'Assign housekeeping';
  $('#assign-room').textContent = `Room ${roomNumber} · ${room.type}`;
  $('#assign-submit').textContent = existing ? 'Save assignment' : 'Assign task';
  $('#assign-context').innerHTML = `<span class="assignment-clock">${icon('clock')}</span>
    <div><strong>Ready by ${timeLabel(due)}</strong><small>${arrivalDetail}</small></div>`;
  $('#assignee-list').innerHTML = hotel.staff.filter(isHousekeeper).map(staff => {
    const workload = session.tasks.filter(task => task.staffId === staff.id && task.status !== 'done').length;
    const shiftLabel = isOnShift(staff, hotel.property.snapshot) ? 'on shift until ' + e(staff.shiftEnd) : 'off shift';
    return `<label class="person-option">
      <input class="form-check-input" type="radio" name="assignee" value="${e(staff.id)}"
        ${existing?.staffId === staff.id ? 'checked' : ''} required />
      <span class="guest-initials" aria-hidden="true">${e(staff.initials)}</span>
      <span><strong>${e(staff.name)}</strong><small>${workload} open ${workload === 1 ? 'task' : 'tasks'} · ${shiftLabel}</small></span>
    </label>`;
  }).join('');
  $('#assign-priority').checked = existing?.priority
    ?? Boolean(arrivalsAtDesk(shift, session.tasks).find(entry => entry.room.number === roomNumber)?.atRisk);
  $('#assign-error').hidden = true;
  showDialog('assign', trigger);
}

function openRoom(roomNumber, trigger) {
  if (!shift.rooms.some(room => room.number === roomNumber)) return;
  showDialog('room', trigger, () => {
    const room = shift.rooms.find(entry => entry.number === roomNumber);
    $('#room-title').textContent = 'Room ' + roomNumber;
    $('#room-details').innerHTML = roomDetails(shift, room, session.tasks, session.requests);
    const assign = $('#room-assign');
    assign.hidden = session.view !== FRONT_DESK || !['dirty', 'cleaning'].includes(roomStatus(room, session.tasks));
    assign.dataset.room = roomNumber;
    assign.textContent = session.tasks.some(task => task.room === roomNumber) ? 'Change assignee' : 'Assign cleaning';
  });
}

$('#assign-form').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  try {
    const assignee = data.get('assignee');
    session.tasks = assignCleaning(shift, session.tasks, assigningRoom, assignee, $('#assign-priority').checked);
    saveAndRender(`Room ${assigningRoom} assigned to ${staffName(hotel, assignee)}.`);
    modals.assign.hide();
  } catch (error) {
    $('#assign-error').textContent = error.message;
    $('#assign-error').hidden = false;
  }
});

function openStay(stayId, trigger) {
  if (!shift.stays.some(stay => stay.id === stayId)) return;
  showDialog('stay', trigger, () => {
    const stay = shift.stays.find(entry => entry.id === stayId);
    $('#stay-title').textContent = stay.guest;
    $('#stay-details').innerHTML = stayDetails(shift, stay, session.requests);
    const inHouse = Boolean(stay.checkedInAt && !stay.checkedOutAt);
    for (const button of [$('#stay-checkout'), $('#stay-new-request')]) {
      button.hidden = !inHouse;
      button.dataset.stay = stayId;
    }
  });
}

function openCheckout(stayId, trigger) {
  const stay = inHouseAtDesk(shift).find(entry => entry.id === stayId);
  if (!stay) return;
  checkingOut = stayId;
  $('#checkout-guest').textContent = stay.guest + ' · Room ' + stay.room;
  const open = session.requests.filter(request => request.stayId === stayId && isOpenRequest(request)).length;
  const pending = $('#checkout-open-requests');
  pending.hidden = !open;
  pending.textContent = open + (open === 1 ? ' open request remains' : ' open requests remain') + ' in Guest Services.';
  $('#checkout-error').hidden = true;
  showDialog('checkout', trigger);
}

$('#checkout-form').addEventListener('submit', event => {
  event.preventDefault();
  if (session.view !== FRONT_DESK) return;
  try {
    session.checkouts = recordCheckout(hotel, session.checkouts, checkingOut);
    const stay = hotel.stays.find(entry => entry.id === checkingOut);
    saveAndRender(`${stay.guest} checked out. Room ${stay.room} needs cleaning.`);
    modals.checkout.hide();
  } catch (error) {
    $('#checkout-error').textContent = error.message;
    $('#checkout-error').hidden = false;
  }
});

const newRequestForm = $('#request-form');

function selectedMenuItems(values) {
  return hotel.menu.map(item => ({ menuId: item.id, quantity: Number(values.get('menu:' + item.id)) }))
    .filter(item => item.quantity !== 0);
}

function updateMenuTotal() {
  const items = selectedMenuItems(new FormData(newRequestForm)).filter(item => item.quantity > 0);
  $('#request-menu-total').value = menuTotal(hotel, items);
}

function updateRequestFields() {
  const isOrder = $('#request-type').value === 'room-service';
  $('#request-menu').hidden = !isOrder;
  $('#request-menu').disabled = !isOrder;
  $('#request-notes').required = !isOrder;
  $('#request-notes-label').textContent = isOrder ? 'Order note (optional)' : 'Request details';
  $('#request-notes').placeholder = isOrder ? 'For example, sugar on the side' : 'What does the guest need?';
  $('#new-request-error').hidden = true;
  updateMenuTotal();
}

function openNewRequest(stayId, trigger) {
  if (session.view !== FRONT_DESK) return;
  const guests = inHouseAtDesk(shift).sort((a, b) => a.room.localeCompare(b.room, 'en', { numeric: true }));
  if (!guests.length) {
    notify('A guest must be in house to create a request.', true);
    return;
  }
  newRequestForm.reset();
  $('#request-stay').innerHTML = '<option value="">Select a room</option>' + guests.map(stay =>
    `<option value="${e(stay.id)}">Room ${e(stay.room)} · ${e(stay.guest)}</option>`).join('');
  $('#request-stay').value = guests.some(stay => stay.id === stayId) ? stayId : '';
  $('#request-type').innerHTML = Object.entries(requestTypes).map(([id, type]) =>
    `<option value="${id}">${type.label}</option>`).join('');
  $('#request-assignee').innerHTML = assigneeOptions(hotel, null, true);
  $('#request-clock').min = dueTimeInput(hotel.property.snapshot);
  $('#request-clock').value = dueTimeInput(Date.parse(hotel.property.snapshot) + 30 * 60_000);
  $('#request-menu-choices').innerHTML = menuFields(hotel);
  updateRequestFields();
  showDialog('newRequest', trigger);
}

$('#request-type').addEventListener('change', updateRequestFields);
$('#request-menu').addEventListener('input', updateMenuTotal);

newRequestForm.addEventListener('submit', event => {
  event.preventDefault();
  if (session.view !== FRONT_DESK) return;
  const values = new FormData(newRequestForm);
  try {
    const request = createRequest(shift, session.requests, {
      stayId: values.get('stay'), type: values.get('type'), channel: values.get('channel'),
      clock: values.get('clock'), detail: values.get('detail'), staffId: values.get('owner'), items: selectedMenuItems(values),
    });
    session.requests = [...session.requests, request];
    saveAndRender(`Request ${request.id} created.`);
    modals.newRequest.hide();
  } catch (error) {
    const message = $('#new-request-error');
    message.textContent = error.message;
    message.hidden = false;
    message.focus();
  }
});

function openRequest(requestId, trigger) {
  const request = session.requests.find(entry => entry.id === requestId);
  const manager = session.view === FRONT_DESK;
  if (!request || (!manager && request.staffId !== session.view)) return;
  viewingRequest = request.id;
  $('#request-detail-title').textContent = requestTypes[request.type].label;
  $('#request-details').innerHTML = requestDetails(shift, request, manager);
  showDialog('request', trigger);
}

$('#request-details').addEventListener('submit', event => {
  if (event.target.id !== 'request-assignment') return;
  event.preventDefault();
  if (session.view !== FRONT_DESK) return;
  const staffId = new FormData(event.target).get('owner') || null;
  try {
    session.requests = assignRequest(hotel, session.requests, viewingRequest, staffId);
    saveAndRender(staffId ? `Request assigned to ${staffName(hotel, staffId)}.` : 'Request assignment cleared.');
    $('#request-details').innerHTML = requestDetails(shift, session.requests.find(request => request.id === viewingRequest), true);
    $('#request-owner').focus();
  } catch (error) {
    $('#request-assignment-error').textContent = error.message;
    $('#request-assignment-error').hidden = false;
  }
});

function progressRequest(control, action) {
  const id = control.dataset.request;
  try {
    session.requests = advanceRequest(hotel, session.requests, id, session.view, action);
    const label = requestTypes[session.requests.find(request => request.id === id).type].completion;
    saveAndRender(action === 'started' ? `Request ${id} started.` : `Request ${id} marked ${label.toLowerCase()}.`);
    const next = dashboard.querySelector(`[data-action="request-complete"][data-request="${CSS.escape(id)}"]`);
    (next ?? $('.view-tabs [aria-current="page"]')).focus({ preventScroll: true });
  } catch (error) {
    notify(error.message, true);
  }
}

function progressCleaning(control, action) {
  const room = control.dataset.room;
  try {
    session.tasks = updateCleaning(session.tasks, room, session.view, action === 'start' ? 'in-progress' : 'done');
    saveAndRender(action === 'start' ? `Cleaning started for room ${room}.` : `Room ${room} is ready.`);
    const next = dashboard.querySelector(`[data-action="finish"][data-room="${CSS.escape(room)}"]`);
    (next ?? $('.view-tabs [aria-current="page"]')).focus({ preventScroll: true });
  } catch (error) {
    notify(error.message, true);
  }
}

const actions = {
  room: control => openRoom(control.dataset.room, control),
  assign: control => openAssignment(control.dataset.room, control),
  stay: control => openStay(control.dataset.stay, control),
  checkout: control => openCheckout(control.dataset.stay, control),
  start: control => progressCleaning(control, 'start'),
  finish: control => progressCleaning(control, 'finish'),
  'request-new': control => openNewRequest(control.dataset.stay, control),
  'request-detail': control => openRequest(control.dataset.request, control),
  'request-start': control => progressRequest(control, 'started'),
  'request-complete': control => progressRequest(control, 'completed'),
};

document.addEventListener('click', event => {
  const control = event.target.closest('button[data-action]');
  if (shift && control && Object.hasOwn(actions, control.dataset.action)) actions[control.dataset.action](control);
});

dashboard.addEventListener('change', event => {
  if (event.target.id === 'floor-filter') {
    navigate(roomsUrl(event.target.value), { push: true, focusSelector: '#floor-filter' });
  } else if (event.target.id === 'request-type-filter') {
    navigate(requestsUrl(route.filter, event.target.value, route.search), { push: true, focusSelector: '#request-type-filter' });
  }
});

dashboard.addEventListener('submit', event => {
  const scope = event.target.id;
  if (scope !== 'stays-lookup' && scope !== 'requests-lookup') return;
  event.preventDefault();
  const query = new FormData(event.target).get('query').trim();
  const href = scope === 'stays-lookup' ? staysUrl(route.tab, route.filter, query) : requestsUrl(route.filter, route.type, query);
  navigate(href, { push: true, focusSelector: '#' + scope.replace('lookup', 'query') });
});

view.addEventListener('change', () => {
  navigate(roleUrl(hotel.staff.find(staff => staff.id === view.value)), { push: true, focusPage: true });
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
  navigate(roleUrl(), { push: true, focusPage: true });
  notify(saved ? 'The original shift has been restored.' : 'The shift was reset in this tab.', !saved);
});
$('#retry-button').addEventListener('click', loadHotel);

loadHotel();
