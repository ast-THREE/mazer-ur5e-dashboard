import {
  isGuestServices, isOpenRequest, isOverdue, orderedRequests, requestChannels, requestCounts, requestTypes,
} from './requests.js';
import { requestFilters, requestsUrl, roleUrl } from './routes.js';
import {
  countLabel, escapeHtml as e, icon, lookupForm, metric, pageIntro, pageLink, pill, staffIntro, staffName,
  surfaceHeading, timeLabel, viewTabs,
} from './ui.js';

const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

function menuEntries(hotel, items) {
  return items.map(item => ({ ...hotel.menu.find(entry => entry.id === item.menuId), quantity: item.quantity }));
}

export function menuTotal(hotel, items) {
  return price.format(menuEntries(hotel, items).reduce((total, item) => total + item.price * item.quantity, 0));
}

function itemSummary(hotel, request) {
  return menuEntries(hotel, request.items).map(item => item.quantity + ' × ' + item.name).join(', ');
}

function requestPill(request) {
  if (request.status === 'completed') {
    return pill('done', { label: requestTypes[request.type].completion, icon: 'check2' });
  }
  if (request.status === 'in-progress') return pill('in-progress', { label: 'In progress', icon: 'hourglass-split' });
  return pill('assigned', { label: 'Awaiting start', icon: 'clock' });
}

function requestButton(request, label = request.id) {
  return `<button class="text-button request-reference" type="button" data-action="request-detail" data-request="${e(request.id)}"
    aria-label="View request ${e(request.id)}">${e(label)}</button>`;
}

function newRequestButton(primary = true) {
  return `<button class="btn ${primary ? 'accent-button' : 'quiet-button'} page-action" type="button" data-action="request-new">${icon('plus-lg')} New request</button>`;
}

export function serviceOverview(hotel, requests) {
  const snapshot = hotel.property.snapshot;
  const counts = requestCounts(requests, snapshot);
  const upcoming = orderedRequests(requests.filter(isOpenRequest)).slice(0, 3);
  return `<section class="surface service-overview" aria-labelledby="service-overview-title">
    ${surfaceHeading('service-overview-title', 'Guest requests', '', newRequestButton(false))}
    <div class="service-summary">
      <a href="${requestsUrl('open')}"><strong>${counts.open}</strong> open</a>
      <a href="${requestsUrl('overdue')}" class="${counts.overdue ? 'service-alert' : ''}"><strong>${counts.overdue}</strong> overdue</a>
      <a href="${requestsUrl('in-progress')}"><strong>${counts['in-progress']}</strong> in progress</a>
    </div>
    ${upcoming.length ? '<ul class="service-preview">' + upcoming.map(request => {
      const stay = hotel.stays.find(entry => entry.id === request.stayId);
      const type = requestTypes[request.type];
      return `<li>
        <span class="request-icon request-icon-${request.type}">${icon(type.graphic)}</span>
        <div>${requestButton(request, type.label)}<small>Room ${e(stay.room)} · ${e(stay.guest)}</small></div>
        <time class="${isOverdue(request, snapshot) ? 'service-alert' : ''}" datetime="${e(request.dueAt)}">${timeLabel(request.dueAt)}</time>
      </li>`;
    }).join('') + '</ul>' : '<p class="section-empty">All guest requests are complete.</p>'}
    <div class="service-footer">${pageLink(requestsUrl(), 'View all requests')}</div>
  </section>`;
}

function dueLabel(request, snapshot) {
  if (!isOverdue(request, snapshot)) return '';
  const minutes = Math.floor((Date.parse(snapshot) - Date.parse(request.dueAt)) / 60_000);
  return `<small class="service-alert">${minutes ? minutes + ' min overdue' : 'Overdue'}</small>`;
}

function staffAction(request) {
  if (!isOpenRequest(request)) return '';
  const started = request.status === 'in-progress';
  const label = started ? 'Mark ' + requestTypes[request.type].completion.toLowerCase() : 'Start request';
  return `<button type="button" class="btn ${started ? 'accent-button' : 'quiet-button'}" data-request="${e(request.id)}"
    data-action="${started ? 'request-complete' : 'request-start'}">${label}<span class="visually-hidden"> ${e(request.id)}</span></button>`;
}

function deskAction(request) {
  const label = isOpenRequest(request) && !request.staffId ? 'Assign' : 'View';
  return `<button class="btn quiet-button" type="button" data-action="request-detail" data-request="${e(request.id)}"
    aria-label="${label} request ${e(request.id)}">${label}</button>`;
}

function requestCard(hotel, request, staff = false) {
  const stay = hotel.stays.find(entry => entry.id === request.stayId);
  const type = requestTypes[request.type];
  const summary = request.items.length ? itemSummary(hotel, request) : request.detail;
  return `<article class="request-card${isOverdue(request, hotel.property.snapshot) ? ' request-overdue' : ''}" data-ticket="${e(request.id)}">
    <span class="request-icon request-icon-${request.type}">${icon(type.graphic)}</span>
    <div class="request-card-main">
      <div class="request-card-heading"><h3>${staff ? requestButton(request, type.label) : type.label}</h3><span>${e(request.id)}</span></div>
      <p class="request-card-guest">Room ${e(stay.room)} · ${e(stay.guest)}${stay.checkedOutAt ? ' · Checked out' : ''}</p>
      <p class="request-card-summary">${e(summary)}</p>
      ${staff && request.items.length && request.detail ? '<p class="request-card-note">' + e(request.detail) + '</p>' : ''}
    </div>
    <div class="request-card-due"><span>Promised</span><time datetime="${e(request.dueAt)}">${timeLabel(request.dueAt)}</time>
      ${dueLabel(request, hotel.property.snapshot)}</div>
    <div class="request-card-status">${requestPill(request)}${staff ? '' : '<small>' + e(staffName(hotel, request.staffId)) + '</small>'}</div>
    ${staff ? staffAction(request) : deskAction(request)}
  </article>`;
}

export function requestListView(hotel, requests, route) {
  const snapshot = hotel.property.snapshot;
  const counts = requestCounts(requests, snapshot);
  const needle = route.search.toLowerCase();
  const filtered = orderedRequests(requests.filter(request => {
    if (route.type !== 'all' && request.type !== route.type) return false;
    if (route.filter === 'open' && !isOpenRequest(request)) return false;
    if (route.filter === 'overdue' && !isOverdue(request, snapshot)) return false;
    if (['in-progress', 'completed'].includes(route.filter) && request.status !== route.filter) return false;
    const stay = hotel.stays.find(entry => entry.id === request.stayId);
    return [request.id, stay.guest, 'Room ' + stay.room, stay.id].join(' ').toLowerCase().includes(needle);
  }));
  const filters = requestFilters.map(filter => ({
    ...filter, count: filter.id === 'all' ? requests.length : counts[filter.id],
    href: requestsUrl(filter.id, route.type, route.search), active: route.filter === filter.id,
  }));
  return `${pageIntro(hotel, 'Guest requests', 'Room service, transport and requests from in-house guests', newRequestButton())}
    <section class="surface" aria-labelledby="request-list-title">
      <h2 id="request-list-title" class="visually-hidden">Request queue</h2>
      ${viewTabs(filters, 'Request status')}
      <div class="section-toolbar request-toolbar">
        ${lookupForm('requests', route.search, 'Search requests by room or guest', requestsUrl(route.filter, route.type), 'Room, guest or request #')}
        <label class="floor-control"><span class="visually-hidden">Filter request type</span>
          <select class="form-select" id="request-type-filter"><option value="all">All types</option>${Object.entries(requestTypes).map(([id, type]) =>
            `<option value="${id}"${route.type === id ? ' selected' : ''}>${type.label}</option>`).join('')}</select></label>
        <p role="status">${countLabel(filtered.length, 'request')}</p>
      </div>
      <div class="request-list">${filtered.length
        ? filtered.map(request => requestCard(hotel, request)).join('')
        : '<p class="section-empty">No requests match these filters.</p>'}</div>
    </section>`;
}

export function serviceStaffView(hotel, requests, route) {
  const staff = hotel.staff.find(member => member.id === route.view);
  const assigned = orderedRequests(requests.filter(request => request.staffId === staff.id));
  const counts = requestCounts(assigned, hotel.property.snapshot);
  const completed = route.tab === 'completed';
  const showing = assigned.filter(request => isOpenRequest(request) !== completed);
  const tabs = [{ id: 'open', label: 'Open', count: counts.open }, { id: 'completed', label: 'Completed', count: counts.completed }]
    .map(tab => ({ ...tab, active: tab.id === route.tab, href: roleUrl(staff, tab.id) }));
  return `${staffIntro(staff, 'My requests')}
    <div class="metric-strip staff-metrics" aria-label="Guest Services summary">
      ${metric('Open requests', counts.open, 'bell', 'plum')}
      ${metric('In progress', counts['in-progress'], 'hourglass-split', 'rust')}
      ${metric('Completed', counts.completed, 'check2-circle', 'green')}
    </div>
    <section class="surface" aria-labelledby="service-tasks-title">
      ${viewTabs(tabs, 'Guest Services views')}
      <h2 id="service-tasks-title" class="visually-hidden">${completed ? 'Completed requests' : 'Assigned requests'}</h2>
      <div class="request-list">${showing.length ? showing.map(request => requestCard(hotel, request, true)).join('')
        : `<div class="resolved-state">${icon('check2-circle')}<strong>${completed ? 'No requests completed yet' : 'You’re all caught up'}</strong></div>`}</div>
    </section>`;
}

export function assigneeOptions(hotel, current, includeUnassigned) {
  return (includeUnassigned ? '<option value="">Unassigned</option>' : '')
    + hotel.staff.filter(isGuestServices).map(staff =>
      `<option value="${e(staff.id)}"${current === staff.id ? ' selected' : ''}>${e(staff.name)}</option>`).join('');
}

export function menuFields(hotel) {
  return hotel.menu.map(item => `<li><div><label for="menu-${e(item.id)}"><strong>${e(item.name)}</strong></label>
    <small id="price-${e(item.id)}">${price.format(item.price)}</small></div>
    <input class="form-control menu-quantity" type="number" id="menu-${e(item.id)}" min="0" max="9" step="1" value="0"
      name="menu:${e(item.id)}" aria-label="${e(item.name)} quantity" aria-describedby="price-${e(item.id)}" /></li>`).join('');
}

function eventLabel(hotel, event, request) {
  if (event.action === 'assigned') return 'Assigned to ' + staffName(hotel, event.staffId);
  if (event.action === 'unassigned') return 'Assignment cleared';
  if (event.action === 'completed') return requestTypes[request.type].completion;
  return event.action === 'started' ? 'Started' : 'Request received';
}

export function requestDetails(hotel, request, manager) {
  const stay = hotel.stays.find(entry => entry.id === request.stayId);
  const items = menuEntries(hotel, request.items);
  return `<div class="request-detail-head">
    <div><strong>Room ${e(stay.room)} · ${e(stay.guest)}</strong><small>${e(request.id)} · ${requestChannels[request.channel]}</small></div>
    ${requestPill(request)}
  </div>
  <dl class="room-details">
    <div><dt>Promised by</dt><dd>${timeLabel(request.dueAt)} ${dueLabel(request, hotel.property.snapshot)}</dd></div>
    <div><dt>Assigned to</dt><dd>${e(staffName(hotel, request.staffId))}</dd></div>
    ${request.detail ? '<div><dt>' + (items.length ? 'Order note' : 'Request details') + '</dt><dd>' + e(request.detail) + '</dd></div>' : ''}
  </dl>
  ${items.length ? `<section class="request-order" aria-label="Order items"><h3>Order items</h3>
    <ul>${items.map(item => `<li><span>${item.quantity} × ${e(item.name)}</span><span>${price.format(item.price * item.quantity)}</span></li>`).join('')}</ul>
    <p><strong>Menu total</strong><strong>${menuTotal(hotel, request.items)}</strong></p></section>` : ''}
  ${manager && isOpenRequest(request) ? `<form id="request-assignment" class="request-assignment">
    <label for="request-owner">Assign to</label><select class="form-select" id="request-owner" name="owner">
      ${assigneeOptions(hotel, request.staffId, request.status === 'open')}</select>
    <button class="btn quiet-button" type="submit">Save assignment</button>
    <p class="action-error" id="request-assignment-error" role="alert" hidden></p>
  </form>` : ''}
  <section class="request-history" aria-label="Request history"><h3>History</h3>
    <ol>${[...request.history].reverse().map(event => `<li><span><strong>${e(eventLabel(hotel, event, request))}</strong>
      <small>${event.by === 'front-desk' ? 'Front desk' : e(staffName(hotel, event.by))}</small></span>
      <time datetime="${e(event.at)}">${timeLabel(event.at)}</time></li>`).join('')}</ol>
  </section>`;
}

export function requestHistoryForStay(requests, stays) {
  const entries = orderedRequests(requests.filter(request => stays.some(stay => stay.id === request.stayId)));
  if (!entries.length) return '';
  return `<section class="stay-request-history" aria-label="Guest request history"><h3>Guest request history</h3>
    <ul>${entries.map(request => `<li>${requestButton(request, requestTypes[request.type].label)}${requestPill(request)}</li>`).join('')}</ul></section>`;
}
