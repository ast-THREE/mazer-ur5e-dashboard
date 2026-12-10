import {
  arrivalsAtDesk, departuresAtDesk, inHouseAtDesk, isHousekeeper, isOnShift, roomCounts, roomStatus, sameHotelDay,
  staysForRoom, tasksForStaff,
} from './model.js';
import { arrivalFilters, roleUrl, staysUrl, stayViews } from './routes.js';
import { requestHistoryForStay, serviceOverview } from './request-views.js';
import {
  countLabel, escapeHtml as e, icon, initials, lookupForm, metric, pageIntro, pageLink, pill, roomButton, shortDateLabel,
  staffIntro, staffName, stayTime, surfaceHeading, timeForShift, timeLabel, viewTabs,
} from './ui.js';

const rooms = {
  ready: { label: 'Ready', icon: 'check2-circle' },
  occupied: { label: 'Occupied', icon: 'person' },
  dirty: { label: 'Needs cleaning', icon: 'droplet' },
  cleaning: { label: 'Cleaning', icon: 'hourglass-split' },
  out: { label: 'Out of service', icon: 'tools' },
};
const tasks = {
  assigned: { label: 'Assigned', icon: 'clipboard-check' },
  'in-progress': { label: 'In progress', icon: 'hourglass-split' },
  done: { label: 'Completed', icon: 'check2-circle' },
};

function timeUntil(minutes) {
  const rounded = Math.round(minutes);
  if (rounded < 0) return Math.abs(rounded) + ' min overdue';
  if (rounded === 0) return 'Due now';
  return 'In ' + rounded + ' min';
}

function arrivalPill(arrival) {
  if (arrival.checkedInAt) return pill('checked-in', { label: 'Checked in', icon: 'check2' });
  if (arrival.atRisk) return pill('risk', { label: 'At risk', icon: 'exclamation-circle' });
  if (arrival.status === 'ready') return pill('ready', rooms.ready);
  if (arrival.status === 'occupied' || arrival.status === 'out') return pill(arrival.status, rooms[arrival.status]);
  return pill('preparing', { label: 'Preparing', icon: 'hourglass-split' });
}

function departurePill(stay) {
  if (stay.checkedOutAt) return pill('done', { label: 'Checked out', icon: 'check2' });
  if (stay.overdue) return pill('risk', { label: 'Overdue', icon: 'exclamation-circle' });
  return pill('assigned', { label: 'Due out', icon: 'clock' });
}

function arrivalSoon(arrival) {
  return !arrival.checkedInAt && arrival.minutes >= 0 && arrival.minutes < 90;
}

function scheduleWindow(hotel, upcoming) {
  const start = Date.parse(hotel.property.snapshot);
  const windows = [0, 1, 2].map(index => {
    const from = start + index * 30 * 60_000;
    const to = from + 30 * 60_000;
    const group = upcoming.filter(arrival => Date.parse(arrival.arrivalAt) >= from && Date.parse(arrival.arrivalAt) < to);
    return { from, to, count: group.length, risk: group.filter(arrival => arrival.atRisk).length };
  });
  const peak = Math.max(1, ...windows.map(window => window.count));
  return `<div class="schedule-window">
    <div class="schedule-caption"><span>${icon('clock')} Next 90 minutes</span><span>${timeLabel(start)} – ${timeLabel(windows[2].to)}</span></div>
    <div class="schedule-slots">${windows.map(window => `<div class="schedule-slot${window.risk ? ' slot-risk' : ''}">
      <span class="slot-time">${timeLabel(window.from)}</span>
      <span class="slot-caption">${countLabel(window.count, 'arrival')}</span>
      ${window.risk ? '<span class="slot-warning">' + window.risk + ' at risk</span>' : ''}
      <span class="slot-meter" aria-hidden="true">
        <i style="width: ${100 * (window.count - window.risk) / peak}%"></i>
        <i style="width: ${100 * window.risk / peak}%"></i>
      </span>
    </div>`).join('')}</div>
  </div>`;
}

function upcomingMovement(hotel, arrivals, departures) {
  const upcoming = arrivals.filter(arrivalSoon);
  const overdue = departures.filter(departure => departure.overdue).length;
  const nextCheckout = departures.find(departure => !departure.checkedOutAt && !departure.overdue);
  return `<section class="surface movement-preview" aria-labelledby="movement-title">
    ${surfaceHeading('movement-title', 'Coming up', 'Arrivals and checkouts', pageLink(staysUrl('arrivals', 'next'), 'Upcoming arrivals'))}
    ${scheduleWindow(hotel, upcoming)}
    ${upcoming.length ? '<ul class="upcoming-list" aria-label="Upcoming arrivals">' + upcoming.slice(0, 4).map(arrival => `<li>
      <time datetime="${e(arrival.arrivalAt)}">${timeLabel(arrival.arrivalAt)}</time>
      <strong>${e(arrival.guest)}</strong>
      ${roomButton(arrival.room.number)}
      ${arrivalPill(arrival)}
    </li>`).join('') + '</ul>' : '<p class="section-empty">No arrivals in the next 90 minutes.</p>'}
    <a class="movement-checkout" href="${staysUrl('departures')}">
      <span class="metric-icon">${icon('box-arrow-right')}</span>
      <div><strong>${nextCheckout ? 'Next checkout at ' + timeLabel(nextCheckout.checkoutAt) : 'Departures'}</strong>
        <small>${overdue ? countLabel(overdue, 'overdue checkout') : 'View today’s departures'}</small></div>
      ${icon('arrow-right')}
    </a>
  </section>`;
}

function priorityQueue(hotel, arrivals) {
  const urgent = arrivals.filter(arrival => arrival.atRisk);
  return `<section class="surface priority-panel" aria-labelledby="priority-title">
    ${surfaceHeading('priority-title', 'Needs attention', 'Upcoming guests with rooms at risk', '<span class="queue-count" aria-hidden="true">' + urgent.length + '</span>')}
    ${urgent.length ? '<div class="priority-list">' + urgent.slice(0, 3).map((arrival, index) => {
      const roomNumber = e(arrival.room.number);
      const canAssign = ['dirty', 'cleaning'].includes(arrival.status);
      const actionLabel = !canAssign ? 'View room' : arrival.task ? 'Change assignee' : 'Assign cleaning';
      return `<article class="priority-item${index === 0 ? ' priority-first' : ''}" data-priority-room="${roomNumber}">
        <div class="priority-meta"><span class="priority-time">${icon('clock')} ${timeUntil(arrival.minutes)}</span>
          <span>Room ${roomNumber}</span></div>
        <h3>${e(arrival.guest)}</h3>
        <p>${arrival.status === 'cleaning' && arrival.room.readyAt
          ? 'Cleaning estimated by ' + timeLabel(arrival.room.readyAt)
          : rooms[arrival.status].label}</p>
        <div class="priority-action">
          ${arrival.task ? `<span class="assigned-name">${icon('person-check')} ${e(staffName(hotel, arrival.task.staffId))}</span>` : ''}
          <button type="button" class="btn ${index === 0 && !arrival.task ? 'accent-button' : 'quiet-button'}"
            data-action="${canAssign ? 'assign' : 'room'}" data-room="${roomNumber}">${actionLabel}</button>
        </div>
      </article>`;
    }).join('') + '</div><div class="priority-footer">'
      + pageLink(staysUrl('arrivals', 'risk'), countLabel(urgent.length, 'arrival') + ' at risk') + '</div>'
      : `<div class="resolved-state">${icon('check2-circle')}<strong>Arrivals are on track</strong><p>Upcoming rooms have no urgent cleaning issues.</p></div>`}
  </section>`;
}

function statusSummary(hotel, activeTasks) {
  const counts = roomCounts(hotel, activeTasks);
  const entries = Object.entries(rooms);
  return `<div class="room-summary">
    <div class="inventory-meter" aria-hidden="true">${entries.filter(([key]) => counts[key]).map(([key]) =>
      `<span class="stock-${key}" style="flex-grow:${counts[key]}"></span>`).join('')}</div>
    <ul class="status-counts" aria-label="Room inventory totals">${entries.map(([key, info]) =>
      `<li><span class="room-count-mark room-${key}">${icon(info.icon)}</span><div>
        <strong data-room-count="${key}">${counts[key]}</strong><span>${info.label}</span>
      </div></li>`).join('')}</ul>
  </div>`;
}

function handoverNotes(hotel) {
  const notes = [...hotel.handover].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return `<section class="surface handover-panel" aria-labelledby="handover-title">
    ${surfaceHeading('handover-title', 'Shift handover', '', icon('journal-text'))}
    ${notes.length ? '<ul class="handover-list">' + notes.map(note => `<li>
      <div><time datetime="${e(note.at)}">${timeLabel(note.at)}</time>${roomButton(note.room)}</div>
      <p>${e(note.text)}</p><small>${e(note.author)}</small></li>`).join('') + '</ul>'
      : '<p class="section-empty">No handover notes for this shift.</p>'}
  </section>`;
}

function deskFollowUp(hotel) {
  const bags = hotel.luggage.reduce((total, entry) => total + entry.pieces, 0);
  return `<section class="surface desk-follow-up" aria-labelledby="desk-follow-up-title">
    ${surfaceHeading('desk-follow-up-title', 'Front desk follow-up', '', icon('journal-check'))}
    <div class="follow-up-groups">
      <section aria-label="Luggage storage"><h3>${icon('luggage')} Luggage held <span>${countLabel(bags, 'bag')}</span></h3>
        <ul>${hotel.luggage.map(entry => {
          const stay = hotel.stays.find(stay => stay.id === entry.stayId);
          return `<li><strong>${e(stay.guest)} · ${e(entry.tag)}</strong>
            <span>${countLabel(entry.pieces, 'bag')} · ${e(entry.location)} · Collect at ${timeLabel(entry.collectAt)}</span></li>`;
        }).join('') || '<li>No bags being held.</li>'}</ul>
      </section>
      <section aria-label="Maintenance watch"><h3>${icon('tools')} Maintenance watch</h3>
        <ul>${hotel.maintenance.map(entry => `<li><strong>${roomButton(entry.room)} · ${e(entry.work)}</strong>
          <span>${e(entry.owner)} · Review at ${timeLabel(entry.reviewAt)}</span></li>`).join('') || '<li>No maintenance follow-up.</li>'}</ul>
      </section>
    </div>
  </section>`;
}

function overview(hotel, activeTasks, requests) {
  const arrivals = arrivalsAtDesk(hotel, activeTasks);
  const departures = departuresAtDesk(hotel);
  const expected = arrivals.filter(arrival => !arrival.checkedInAt);
  const readyAssigned = expected.filter(arrival => arrival.status === 'ready').length;
  const remainingDepartures = departures.filter(departure => !departure.checkedOutAt).length;
  const counts = roomCounts(hotel, activeTasks);
  return `${pageIntro(hotel, 'Shift overview', expected.length ? 'Next arrival at ' + timeLabel(expected[0].arrivalAt) : 'Today’s arrivals have checked in.')}
    <div class="metric-strip" aria-label="Front desk summary">
      ${metric('Arrivals remaining', expected.length, 'suitcase-lg', 'plum', (arrivals.length - expected.length) + ' checked in', staysUrl('arrivals', 'remaining'))}
      ${metric('Departures remaining', remainingDepartures, 'box-arrow-right', 'taupe', (departures.length - remainingDepartures) + ' checked out', staysUrl('departures'))}
      ${metric('Rooms occupied now', counts.occupied, 'people', 'plum', 'Of ' + hotel.rooms.length + ' rooms', staysUrl('in-house'))}
      ${metric('Rooms ready now', counts.ready, 'door-open', 'green', readyAssigned + ' ready for today’s arrivals', '#/rooms')}
    </div>
    <div class="desk-grid">
      <div class="overview-rail">
        ${priorityQueue(hotel, arrivals)}
        ${handoverNotes(hotel)}
      </div>
      <div class="overview-main">
        ${upcomingMovement(hotel, arrivals, departures)}
        ${serviceOverview(hotel, requests)}
        <section class="surface" aria-labelledby="overview-rooms-title">
          ${surfaceHeading('overview-rooms-title', 'Room readiness', '', pageLink('#/rooms', 'Room board'))}
          ${statusSummary(hotel, activeTasks)}
        </section>
        ${deskFollowUp(hotel)}
      </div>
    </div>`;
}

function arrivalAction(hotel, arrival) {
  if (arrival.checkedInAt || !['dirty', 'cleaning'].includes(arrival.status)) return '';
  const room = e(arrival.room.number);
  const label = arrival.task ? 'Reassign' : 'Assign cleaning';
  return `${arrival.task ? '<small class="stay-owner">' + e(staffName(hotel, arrival.task.staffId)) + '</small>' : ''}
    <button class="btn quiet-button stay-row-action" type="button" data-action="assign" data-room="${room}"
      aria-label="${label} for room ${room}">${label}</button>`;
}

function departureAction(stay) {
  return stay.checkedInAt && !stay.checkedOutAt
    ? `<button class="btn quiet-button stay-row-action" type="button" data-action="checkout" data-stay="${e(stay.id)}"
        aria-label="Check out ${e(stay.guest)}">Check out</button>` : '';
}

function guestRows(rows) {
  return rows.map(stay => `<tr role="row">
    <td role="cell" class="arrival-time">${stay.when}${stay.timeNote ? '<small>' + stay.timeNote + '</small>' : ''}</td>
    <td role="cell" class="guest-cell"><span class="guest-initials" aria-hidden="true">${e(initials(stay.guest))}</span>
      <div><button class="text-button guest-name" type="button" data-action="stay" data-stay="${e(stay.id)}"
        aria-label="View stay for ${e(stay.guest)}">${e(stay.guest)}</button>
        <small>${e(stay.id)} · ${countLabel(stay.guests, 'guest')}</small></div></td>
    <td role="cell" class="arrival-room">${roomButton(stay.room, e(stay.room))}</td>
    <td role="cell" class="arrival-state"><div class="stay-state-stack">${stay.state}${stay.action ?? ''}</div></td>
  </tr>`).join('');
}

function staysPage(hotel, activeTasks, route) {
  const arrivals = arrivalsAtDesk(hotel, activeTasks);
  const departures = departuresAtDesk(hotel);
  const inHouse = inHouseAtDesk(hotel);
  const snapshot = hotel.property.snapshot;
  const counts = { arrivals: arrivals.length, departures: departures.length, 'in-house': inHouse.length };
  const tabs = stayViews.map(view => ({ ...view, href: staysUrl(view.id, 'all', route.search), active: route.tab === view.id, count: counts[view.id] }));
  const visibleArrivals = arrivals.filter(arrival =>
    route.filter === 'all' || (route.filter === 'risk' && arrival.atRisk)
    || (route.filter === 'next' && arrivalSoon(arrival)) || (route.filter === 'remaining' && !arrival.checkedInAt));
  const rowsByTab = {
    arrivals: visibleArrivals.map(arrival => ({ ...arrival, room: arrival.room.number,
      when: timeLabel(arrival.arrivalAt), state: arrivalPill(arrival), action: arrivalAction(hotel, arrival) })),
    departures: departures.map(stay => ({ ...stay, when: timeLabel(stay.checkoutAt),
      timeNote: stay.checkedOutAt ? 'Left ' + timeLabel(stay.checkedOutAt) : '', state: departurePill(stay),
      action: departureAction(stay) })),
    'in-house': inHouse.map(stay => {
      const dueToday = sameHotelDay(stay.checkoutAt, snapshot);
      return { ...stay, when: dueToday ? 'Today' : shortDateLabel(stay.checkoutAt), timeNote: timeLabel(stay.checkoutAt),
        state: dueToday ? departurePill({ ...stay, overdue: Date.parse(stay.checkoutAt) < Date.parse(snapshot) })
          : pill('occupied', { label: 'Staying', icon: 'person' }) };
    }),
  };
  const query = route.search.toLowerCase();
  const rows = rowsByTab[route.tab].filter(stay =>
    [stay.guest, stay.id, 'Room ' + stay.room].join(' ').toLowerCase().includes(query));
  const nouns = { arrivals: 'arrival', departures: 'departure', 'in-house': 'stay' };
  return `${pageIntro(hotel, 'Stays')}
    <section class="surface stay-panel" aria-labelledby="stay-list-title">
      <h2 class="visually-hidden" id="stay-list-title">${stayViews.find(tab => tab.id === route.tab).label}</h2>
      ${viewTabs(tabs, 'Stay views')}
      <div class="section-toolbar">
        ${route.tab === 'arrivals' ? `<nav class="filter-group" aria-label="Filter arrivals">${arrivalFilters.map(filter =>
          `<a class="filter-button" href="${staysUrl('arrivals', filter.id, route.search)}"
            ${route.filter === filter.id ? ' aria-current="page"' : ''}>${filter.label}</a>`).join('')}</nav>` : ''}
        ${lookupForm('stays', route.search, 'Find a guest, room or booking', staysUrl(route.tab, route.filter), 'Guest, room or booking')}
        <p role="status">${countLabel(rows.length, nouns[route.tab])}</p>
      </div>
      ${rows.length ? `<table class="table arrival-table" role="table" aria-labelledby="stay-list-title">
        <thead role="rowgroup"><tr role="row"><th scope="col">${route.tab === 'arrivals' ? 'Expected arrival' : 'Scheduled checkout'}</th>
          <th scope="col">Guest</th><th scope="col">Room</th><th scope="col">Status</th></tr></thead>
        <tbody role="rowgroup">${guestRows(rows)}</tbody>
      </table>` : `<p class="section-empty">No ${nouns[route.tab]}s match this view.</p>`}
    </section>`;
}

function roomBoard(hotel, activeTasks, floor) {
  const floors = [...new Set(hotel.rooms.map(room => room.floor))].sort((a, b) => a - b);
  const shown = floor === 'all' ? floors : floors.filter(number => String(number) === floor);
  const groups = shown.map(number => `<div class="floor-group"><h3>Floor ${number}</h3>
    <ul class="room-grid">${hotel.rooms.filter(room => room.floor === number).map(room => {
      const status = roomStatus(room, activeTasks);
      return `<li><button class="room-chip room-${status}" type="button" data-action="room" data-room="${e(room.number)}"
        aria-label="Room ${e(room.number)}, ${rooms[status].label}"
        title="Room ${e(room.number)} · ${rooms[status].label}"><strong>${e(room.number)}</strong>${icon(rooms[status].icon)}</button></li>`;
    }).join('')}</ul></div>`);
  return `${pageIntro(hotel, 'Room board', countLabel(hotel.rooms.length, 'room') + ' across ' + countLabel(floors.length, 'floor'))}
    <div class="page-stack">
      <section class="surface" aria-labelledby="room-inventory-title">
        ${surfaceHeading('room-inventory-title', 'Property totals', '', icon('bar-chart'))}
        ${statusSummary(hotel, activeTasks)}
      </section>
      <section class="surface room-panel" aria-labelledby="room-board-title">
        <div class="surface-heading"><div><h2 id="room-board-title">Rooms by floor</h2><p>Select a room to see its status and stay details.</p></div>
          <label class="floor-control"><span class="visually-hidden">Filter room floor</span><select class="form-select" id="floor-filter">
            ${[['all', 'All floors'], ...floors.map(number => [String(number), 'Floor ' + number])].map(([value, label]) =>
              '<option value="' + value + '"' + (floor === value ? ' selected' : '') + '>' + label + '</option>').join('')}
          </select></label>
        </div>
        <div class="floor-groups">${groups.join('')}</div>
      </section>
    </div>`;
}

export function roomDetails(hotel, room, activeTasks, requests) {
  const snapshot = hotel.property.snapshot;
  const status = roomStatus(room, activeTasks);
  const { previous, current, next } = staysForRoom(hotel, room.number);
  const task = activeTasks.find(entry => entry.room === room.number);
  const estimate = status === 'cleaning' ? room.readyAt : null;
  const maintenance = hotel.maintenance.find(entry => entry.room === room.number);
  const delay = estimate && next ? Math.ceil((Date.parse(estimate) - Date.parse(next.arrivalAt)) / 60_000) : 0;
  return `<dl class="room-details">
    <div><dt>Room type</dt><dd>${e(room.type)} · Floor ${room.floor}</dd></div>
    <div><dt>Room status</dt><dd>${pill(status, rooms[status])}</dd></div>
    ${previous ? `<div><dt>Last checkout</dt><dd>${stayTime(previous.checkedOutAt, snapshot)} · ${e(previous.guest)}</dd></div>` : ''}
    ${current ? `<div><dt>In house</dt><dd>${e(current.guest)}</dd></div>
      <div><dt>Checkout due</dt><dd>${stayTime(current.checkoutAt, snapshot)}</dd></div>` : ''}
    ${next ? `<div><dt>Next arrival</dt><dd>${e(next.guest)} · ${stayTime(next.arrivalAt, snapshot)}</dd></div>` : ''}
    ${estimate ? `<div><dt>Cleaning estimate</dt><dd>${stayTime(estimate, snapshot)}</dd></div>` : ''}
    ${task ? `<div><dt>Housekeeper</dt><dd>${e(staffName(hotel, task.staffId))}</dd></div>` : ''}
    ${maintenance ? `<div><dt>Maintenance</dt><dd>${e(maintenance.work)} · ${e(maintenance.owner)}<br />Review at ${timeLabel(maintenance.reviewAt)}</dd></div>` : ''}
    ${room.note ? `<div><dt>Room note</dt><dd>${e(room.note)}</dd></div>` : ''}
  </dl>${delay > 0 ? `<p class="room-delay">${icon('exclamation-circle')} Cleaning is estimated to finish ${delay} min after arrival.</p>` : ''}
  ${requestHistoryForStay(requests, [previous, current, next].filter(Boolean))}`;
}

export function stayDetails(hotel, stay, requests) {
  const { snapshot } = hotel.property;
  const note = hotel.stayNotes.find(entry => entry.stayId === stay.id);
  const luggage = hotel.luggage.filter(entry => entry.stayId === stay.id);
  const state = stay.checkedOutAt ? departurePill(stay) : stay.checkedInAt
    ? pill('checked-in', { label: 'In house', icon: 'person' }) : pill('assigned', { label: 'Expected', icon: 'clock' });
  return `<div class="request-detail-head"><div><strong>Room ${e(stay.room)} · ${countLabel(stay.guests, 'guest')}</strong>
    <small>${e(stay.id)}${note ? ' · ' + e(note.source) : ''}</small></div>${state}</div>
    <dl class="room-details">
      <div><dt>${stay.checkedInAt ? 'Checked in' : 'Expected arrival'}</dt><dd>${stayTime(stay.checkedInAt ?? stay.arrivalAt, snapshot)}</dd></div>
      <div><dt>${stay.checkedOutAt ? 'Checked out' : 'Checkout due'}</dt><dd>${stayTime(stay.checkedOutAt ?? stay.checkoutAt, snapshot)}</dd></div>
      ${note ? '<div><dt>Stay note</dt><dd>' + e(note.note) + '</dd></div>' : ''}
      ${luggage.map(entry => `<div><dt>Luggage held</dt><dd>${e(entry.tag)} · ${countLabel(entry.pieces, 'bag')} · Collect at ${timeLabel(entry.collectAt)}</dd></div>`).join('')}
    </dl>${requestHistoryForStay(requests, [stay])}`;
}

function housekeeping(hotel, activeTasks) {
  const snapshot = hotel.property.snapshot;
  const housekeepers = hotel.staff.filter(isHousekeeper);
  const onShift = housekeepers.filter(staff => isOnShift(staff, snapshot)).length;
  const ordered = [...activeTasks].sort((a, b) => Number(b.priority) - Number(a.priority) || Date.parse(a.due) - Date.parse(b.due));
  return `${pageIntro(hotel, 'Housekeeping')}
    <div class="page-stack">
      <section class="surface" aria-labelledby="roster-title">
        ${surfaceHeading('roster-title', 'Staff roster', countLabel(onShift, 'housekeeper') + ' on shift', icon('people'))}
        <div class="staff-roster">${housekeepers.map(staff => {
          const assigned = tasksForStaff(activeTasks, staff.id);
          const active = assigned.filter(task => task.status === 'in-progress').length;
          const done = assigned.filter(task => task.status === 'done').length;
          const working = isOnShift(staff, snapshot);
          return `<article class="roster-person"><div class="roster-identity">
            <span class="guest-initials" aria-hidden="true">${e(staff.initials)}</span>
            <div><h3>${e(staff.name)}</h3><p>${timeForShift(staff.shiftStart)} – ${timeForShift(staff.shiftEnd)}</p></div>
            ${pill(working ? 'ready' : 'assigned', { label: working ? 'On shift' : 'Off shift', icon: 'clock' })}
          </div>
            <dl class="roster-counts">
              <div><dt>Assigned</dt><dd>${assigned.length - active - done}</dd></div>
              <div><dt>In progress</dt><dd>${active}</dd></div>
              <div><dt>Completed</dt><dd>${done}</dd></div>
            </dl></article>`;
        }).join('')}</div>
      </section>
      <section class="surface" aria-labelledby="tasks-title">
        ${surfaceHeading('tasks-title', 'Housekeeping tasks', countLabel(ordered.length, 'task') + ' this shift', icon('clipboard-check'))}
        <div class="task-columns">${Object.entries(tasks).map(([status, info]) => {
          const stage = ordered.filter(task => task.status === status);
          return `<section class="task-column" data-stage="${status}" aria-labelledby="stage-${status}">
            <div class="task-column-title"><h3 id="stage-${status}">${icon(info.icon)} ${info.label}</h3><span class="queue-count">${stage.length}</span></div>
            ${stage.length ? stage.map(task => `<article class="manager-task" data-manager-task="${e(task.room)}">
              <h4>${roomButton(task.room)}</h4>
              <p>${e(staffName(hotel, task.staffId))}${status !== 'done' ? ' · Due ' + timeLabel(task.due) : ''}</p>
              ${status !== 'done' ? `<div class="manager-task-actions">
                ${task.priority ? '<span class="priority-flare">' + icon('exclamation-circle') + ' Priority</span>' : ''}
                <button class="btn quiet-button" type="button" data-action="assign" data-room="${e(task.room)}">Reassign<span class="visually-hidden"> room ${e(task.room)}</span></button>
              </div>` : ''}
            </article>`).join('') : '<p class="stage-empty">No tasks at this stage.</p>'}
          </section>`;
        }).join('')}</div>
      </section>
    </div>`;
}

export function managerView(hotel, activeTasks, route, requests) {
  if (route.page === 'stays') return staysPage(hotel, activeTasks, route);
  if (route.page === 'rooms') return roomBoard(hotel, activeTasks, route.floor);
  if (route.page === 'housekeeping') return housekeeping(hotel, activeTasks);
  return overview(hotel, activeTasks, requests);
}

function staffCard(hotel, task) {
  const room = hotel.rooms.find(entry => entry.number === task.room);
  const completed = task.status === 'done';
  const title = completed ? 'Room ' + e(room.number) + ' is ready' : 'Clean room ' + e(room.number);
  const arrival = staysForRoom(hotel, room.number).next;
  const deadlineLabel = task.priority && arrival?.arrivalAt === task.due ? 'Guest due ' : 'Due ';
  const action = completed ? '' :
    `<button class="btn ${task.priority ? 'accent-button' : 'quiet-button'}" type="button"
      data-action="${task.status === 'assigned' ? 'start' : 'finish'}" data-room="${e(task.room)}">
      ${task.status === 'assigned' ? 'Start cleaning' : 'Mark room ready'}<span class="visually-hidden"> · room ${e(task.room)}</span>
    </button>`;
  return `<article class="staff-task${task.priority && !completed ? ' staff-priority' : ''}" data-staff-task="${e(task.room)}">
    <span class="task-room-marker">${icon('door-closed')}</span>
    <div><div class="staff-task-meta">${task.priority && !completed ? '<span class="priority-flare">' + icon('exclamation-circle') + ' Priority</span>' : ''}
      ${pill(task.status, tasks[task.status])}</div><h3>${title}</h3>
      <p>${e(room.type)} · Floor ${room.floor}${completed ? '' : ' · ' + deadlineLabel + timeLabel(task.due)}</p>
      ${!completed && room.note ? '<p class="staff-prep-note">' + e(room.note) + '</p>' : ''}</div>
    ${action}
  </article>`;
}

export function staffView(hotel, activeTasks, route) {
  const staff = hotel.staff.find(member => member.id === route.view);
  const assigned = tasksForStaff(activeTasks, staff.id);
  const open = assigned.filter(task => task.status !== 'done');
  const done = assigned.filter(task => task.status === 'done');
  const completed = route.tab === 'completed';
  const showing = completed ? done : open;
  const tabs = [{ id: 'open', label: 'Open', count: open.length }, { id: 'completed', label: 'Completed', count: done.length }]
    .map(tab => ({ ...tab, active: tab.id === route.tab, href: roleUrl(staff, tab.id) }));
  return `${staffIntro(staff, 'My tasks')}
    <div class="metric-strip staff-metrics" aria-label="Housekeeping summary">
      ${metric('Open tasks', open.length, 'clipboard-check', 'plum')}
      ${metric('Priority tasks', open.filter(task => task.priority).length, 'exclamation-circle', 'rust')}
      ${metric('Rooms ready', done.length, 'door-open', 'green')}
    </div>
    <section class="surface staff-panel" aria-labelledby="my-tasks-title">
      ${viewTabs(tabs, 'Task views')}
      <h2 id="my-tasks-title" class="visually-hidden">${completed ? 'Completed this shift' : 'Assigned to you'}</h2>
      <div class="staff-list">${showing.length ? showing.map(task => staffCard(hotel, task)).join('') :
        `<div class="resolved-state">${icon('check2-circle')}<strong>${completed ? 'No rooms completed yet' : 'You’re all caught up'}</strong></div>`}</div>
    </section>`;
}
