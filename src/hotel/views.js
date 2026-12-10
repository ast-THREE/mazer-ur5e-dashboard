import { arrivalsAtDesk, deskTotals, roomStatus, tasksForStaff } from './model.js';

const zone = 'Asia/Kolkata';
const clock = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' });

export const timeLabel = value => clock.format(new Date(value));
export const dateLabel = value => day.format(new Date(value));
export const icon = name => '<i class="bi bi-' + name + '" aria-hidden="true"></i>';
export const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const e = escapeHtml;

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
  done: { label: 'Complete', icon: 'check2-circle' },
};

export function roomStatusLabel(status) {
  return rooms[status].label;
}

export function staffName(hotel, id) {
  return hotel.staff.find(staff => staff.id === id)?.name ?? 'Unassigned';
}

function pill(status, info) {
  return '<span class="status-pill status-' + status + '">' + icon(info.icon) + e(info.label) + '</span>';
}

function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('');
}

function timeUntil(minutes) {
  if (minutes < 0) return Math.abs(minutes) + ' min overdue';
  if (minutes === 0) return 'Due now';
  if (minutes < 60) return 'In ' + minutes + ' min';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return 'In ' + hours + 'h' + (rest ? ' ' + rest + 'm' : '');
}

function metric(label, value, graphic, tone, note) {
  return `<article class="metric-tile metric-${tone}">
    <span class="metric-icon">${icon(graphic)}</span>
    <div><h2>${label}</h2><strong>${value}</strong>${note ? '<p>' + note + '</p>' : ''}</div>
  </article>`;
}

function arrivalPill(arrival) {
  if (arrival.checkedIn) return pill('checked-in', { label: 'Checked in', icon: 'check2' });
  if (arrival.atRisk) return pill('risk', { label: 'At risk', icon: 'exclamation-circle' });
  if (arrival.status === 'ready') return pill('ready', rooms.ready);
  return pill('cleaning', { label: 'Preparing', icon: 'hourglass-split' });
}

function scheduleWindow(hotel, arrivals) {
  const start = Date.parse(hotel.property.snapshot);
  const windows = [0, 1, 2].map(index => {
    const from = start + index * 30 * 60_000;
    const to = from + 30 * 60_000;
    const group = arrivals.filter(arrival => !arrival.checkedIn && Date.parse(arrival.eta) >= from && Date.parse(arrival.eta) < to);
    return { from, to, count: group.length, risk: group.filter(arrival => arrival.atRisk).length };
  });
  const peak = Math.max(1, ...windows.map(window => window.count));
  return `<div class="schedule-window">
    <div class="schedule-caption"><span>${icon('clock')} Next 90 minutes</span><span>${timeLabel(start)} – ${timeLabel(windows[2].to)}</span></div>
    <div class="schedule-slots">${windows.map(window => `<div class="schedule-slot${window.risk ? ' slot-risk' : ''}">
      <span class="slot-time">${timeLabel(window.from)}</span>
      <span class="slot-caption"><b>${window.count}</b> ${window.count === 1 ? 'arrival' : 'arrivals'}</span>
      ${window.risk ? '<span class="slot-warning">' + window.risk + ' at risk</span>' : ''}
      <span class="slot-meter" aria-hidden="true">
        <i style="width: ${100 * (window.count - window.risk) / peak}%"></i>
        <i style="width: ${100 * window.risk / peak}%"></i>
      </span>
    </div>`).join('')}</div>
  </div>`;
}

function arrivalRows(arrivals) {
  if (!arrivals.length) return '<tr role="row"><td role="cell" colspan="4" class="empty-cell">No arrivals match this view.</td></tr>';
  return arrivals.map(arrival => `<tr role="row">
    <td role="cell" class="arrival-time">${timeLabel(arrival.eta)}</td>
    <td role="cell" class="guest-cell"><span class="guest-initials" aria-hidden="true">${e(initials(arrival.guest))}</span><div><strong>${e(arrival.guest)}</strong><small>${e(arrival.id)} · ${arrival.guests} ${arrival.guests === 1 ? 'guest' : 'guests'}</small></div></td>
    <td role="cell" class="arrival-room"><button class="text-button" type="button" data-action="room" data-room="${e(arrival.room.number)}" aria-label="Room ${e(arrival.room.number)} details">${e(arrival.room.number)}</button></td>
    <td role="cell" class="arrival-state">${arrivalPill(arrival)}</td>
  </tr>`).join('');
}

function schedule(hotel, arrivals, filter) {
  const rows = arrivals.filter(arrival =>
    filter === 'all' || (filter === 'risk' && arrival.atRisk)
    || (filter === 'next' && !arrival.checkedIn && arrival.minutes >= 0 && arrival.minutes < 90));
  const filters = [['next', 'Next 90 min'], ['risk', 'At risk'], ['all', 'All arrivals']];
  return `<section class="surface schedule-panel" id="arrivals" aria-labelledby="arrivals-title">
    <div class="surface-heading">
      <div><h2 id="arrivals-title">Arrival schedule</h2><p>${dateLabel(hotel.property.snapshot)}</p></div>
      ${icon('calendar3')}
    </div>
    ${scheduleWindow(hotel, arrivals)}
    <div class="section-toolbar">
      <div class="filter-group" role="group" aria-label="Filter arrivals">${filters.map(([key, label]) =>
        `<button type="button" class="filter-button" data-action="arrivals" data-filter="${key}" aria-pressed="${filter === key}">${label}</button>`).join('')}</div>
      <p role="status">${rows.length} ${rows.length === 1 ? 'arrival' : 'arrivals'}</p>
    </div>
    <table class="table arrival-table" role="table">
      <caption class="visually-hidden">Hotel arrivals with expected time, guest, room and status</caption>
      <thead role="rowgroup"><tr role="row"><th scope="col">Arrival</th><th scope="col">Guest</th><th scope="col">Room</th><th scope="col">Status</th></tr></thead>
      <tbody role="rowgroup">${arrivalRows(rows)}</tbody>
    </table>
  </section>`;
}

function priorityQueue(hotel, arrivals) {
  const urgent = arrivals.filter(arrival => arrival.atRisk);
  return `<section class="surface priority-panel" aria-labelledby="priority-title">
    <div class="surface-heading">
      <div><h2 id="priority-title">Needs attention</h2><p>Upcoming guests with rooms at risk</p></div>
      <span class="queue-count" aria-label="${urgent.length} at risk">${urgent.length}</span>
    </div>
    ${urgent.length ? '<div class="priority-list">' + urgent.map((arrival, index) => {
      const roomNumber = e(arrival.room.number);
      const canAssign = ['dirty', 'cleaning'].includes(arrival.status);
      return `<article class="priority-item${index === 0 ? ' priority-first' : ''}" data-priority-room="${roomNumber}">
        <div class="priority-meta"><span class="priority-time">${icon('clock')} ${e(timeUntil(arrival.minutes))}</span>
          <span>Room ${roomNumber}</span></div>
        <h3>${e(arrival.guest)}</h3>
        <p>${arrival.status === 'cleaning' && arrival.room.readyAt
          ? 'Cleaning estimated by ' + timeLabel(arrival.room.readyAt)
          : e(roomStatusLabel(arrival.status))}</p>
        <div class="priority-action">
          ${arrival.task ? `<span class="assigned-name">${icon('person-check')} ${e(staffName(hotel, arrival.task.staffId))}</span>` : ''}
          <button type="button" class="btn ${index === 0 && !arrival.task ? 'accent-button' : 'quiet-button'}"
            data-action="${canAssign ? 'assign' : 'room'}" data-room="${roomNumber}">${canAssign ? arrival.task ? 'Change assignee' : 'Assign cleaning' : 'View room'}</button>
        </div>
      </article>`;
    }).join('') + '</div>' : `<div class="resolved-state">${icon('check2-circle')}<strong>Arrivals are on track</strong><p>Upcoming rooms have no urgent cleaning issues.</p></div>`}
  </section>`;
}

function roomBoard(hotel, activeTasks, floor) {
  const floors = [...new Set(hotel.rooms.map(room => room.floor))].sort((a, b) => a - b);
  const shown = floor === 'all' ? floors : floors.filter(number => String(number) === floor);
  const groups = shown.map(number => `<div class="floor-group"><h3>Floor ${number}</h3>
    <ul class="room-grid">${hotel.rooms.filter(room => room.floor === number).map(room => {
      const status = roomStatus(room, activeTasks);
      return `<li><button class="room-chip room-${status}" type="button" data-action="room" data-room="${e(room.number)}"
        aria-label="Room ${e(room.number)}, ${e(rooms[status].label)}"
        title="Room ${e(room.number)} · ${e(rooms[status].label)}"><strong>${e(room.number)}</strong>${icon(rooms[status].icon)}</button></li>`;
    }).join('')}</ul></div>`);
  return `<section class="surface room-panel" id="rooms" aria-labelledby="room-board-title">
    <div class="surface-heading"><div><h2 id="room-board-title">Room board</h2><p>Select a room for its status and assignment.</p></div>
      <label class="floor-control"><span class="visually-hidden">Filter room floor</span><select class="form-select" id="floor-filter">
        ${[['all', 'All floors'], ...floors.map(number => [String(number), 'Floor ' + number])].map(([value, label]) =>
          '<option value="' + value + '"' + (floor === value ? ' selected' : '') + '>' + label + '</option>').join('')}
      </select></label>
    </div>
    <div class="board-legend" aria-label="Room status legend">${Object.entries(rooms).map(([key, info]) =>
      '<span class="legend-' + key + '">' + icon(info.icon) + e(info.label) + '</span>').join('')}</div>
    <div class="floor-groups">${groups.join('')}</div>
  </section>`;
}

function taskLog(hotel, activeTasks) {
  const ordered = [...activeTasks].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || Date.parse(a.due) - Date.parse(b.due));
  return `<section class="surface tasks-panel" id="tasks" aria-labelledby="tasks-title">
    <div class="surface-heading"><div><h2 id="tasks-title">Housekeeping tasks</h2><p>Assignments and progress for this shift</p></div>${icon('clipboard-check')}</div>
    ${ordered.length ? `<div class="task-log">${ordered.map(task => `<article class="manager-task" data-manager-task="${e(task.room)}">
      <div class="task-room-marker">${icon('door-closed')}</div><div><h3>Room ${e(task.room)}</h3>
      <p>${e(staffName(hotel, task.staffId))} · Due ${timeLabel(task.due)}</p></div>
      ${pill(task.status, tasks[task.status])}
      ${task.status === 'done' ? '' : `<button class="btn quiet-button" type="button" data-action="assign" data-room="${e(task.room)}">Reassign<span class="visually-hidden"> room ${e(task.room)}</span></button>`}
    </article>`).join('')}</div>` : '<p class="section-empty">No housekeeping tasks have been assigned.</p>'}
  </section>`;
}

export function frontDeskView(hotel, session, filters) {
  const arrivals = arrivalsAtDesk(hotel, session.tasks);
  const totals = deskTotals(hotel, session.tasks);
  const next = arrivals.find(arrival => !arrival.checkedIn);
  return `<div class="page-intro">
      <div><p class="shift-date">${icon('calendar3')} ${dateLabel(hotel.property.snapshot)} <span>·</span> ${timeLabel(hotel.property.snapshot)} IST</p>
      <h1>Today’s arrivals</h1>
      <p class="intro-note">${next ? 'Next expected guest at ' + timeLabel(next.eta) : 'Today’s arrivals have checked in.'}</p></div>
    </div>
    <div class="metric-strip" aria-label="Front desk summary">
      ${metric('Expected arrivals', totals.expected, 'suitcase-lg', 'plum', 'Still to check in')}
      ${metric('Rooms ready', totals.ready, 'door-open', 'green', 'For expected guests')}
      ${metric('Need attention', totals.risk, 'exclamation-circle', 'rust', 'Within 60 minutes')}
      ${metric('Checked in', totals.checkedIn, 'person-check', 'taupe', 'Today’s guests')}
    </div>
    <div class="desk-grid">
      ${priorityQueue(hotel, arrivals)}
      ${schedule(hotel, arrivals, filters.arrivals)}
    </div>
    ${roomBoard(hotel, session.tasks, filters.floor)}
    ${taskLog(hotel, session.tasks)}`;
}

function staffCard(hotel, task) {
  const room = hotel.rooms.find(entry => entry.number === task.room);
  const title = task.status === 'done' ? 'Room ' + e(room.number) + ' is ready' : 'Clean room ' + e(room.number);
  const action = task.status === 'done' ? '' :
    `<button class="btn ${task.priority ? 'accent-button' : 'quiet-button'}" type="button"
      data-action="${task.status === 'assigned' ? 'start' : 'finish'}" data-room="${e(task.room)}">
      ${task.status === 'assigned' ? 'Start cleaning' : 'Mark room ready'}<span class="visually-hidden"> · room ${e(task.room)}</span>
    </button>`;
  return `<article class="staff-task${task.priority && task.status !== 'done' ? ' staff-priority' : ''}" data-staff-task="${e(task.room)}">
    <span class="task-room-marker">${icon('door-closed')}</span>
    <div><div class="staff-task-meta">${task.priority && task.status !== 'done' ? '<span class="priority-flare">' + icon('exclamation-circle') + ' Priority</span>' : ''}
      ${pill(task.status, tasks[task.status])}</div><h3>${title}</h3>
      <p>${e(room.type)} · Floor ${room.floor} · Due ${timeLabel(task.due)}</p></div>
    ${action}
  </article>`;
}

export function staffView(hotel, session) {
  const staff = hotel.staff.find(member => member.id === session.view);
  const assigned = tasksForStaff(session.tasks, staff.id);
  const open = assigned.filter(task => task.status !== 'done');
  const done = assigned.filter(task => task.status === 'done');
  return `<div class="page-intro staff-intro"><div>
    <p class="shift-date">${icon('clock')} Shift ${e(staff.shiftStart)}–${e(staff.shiftEnd)} IST</p>
    <h1>My tasks</h1><p class="intro-note">${e(staff.name)} · ${e(staff.role)}</p>
    </div><span class="staff-avatar" aria-hidden="true">${e(staff.initials)}</span></div>
    <div class="metric-strip staff-metrics" aria-label="Housekeeping summary">
      ${metric('Open tasks', open.length, 'clipboard-check', 'plum')}
      ${metric('Priority tasks', open.filter(task => task.priority).length, 'exclamation-circle', 'rust')}
      ${metric('Rooms ready', done.length, 'door-open', 'green')}
    </div>
    <section class="surface staff-panel" id="my-tasks" aria-labelledby="my-tasks-title">
      <div class="surface-heading"><div><h2 id="my-tasks-title">Assigned to you</h2><p>Priority jobs appear first.</p></div>${icon('clipboard2-check')}</div>
      <div class="staff-list">${open.length ? open.map(task => staffCard(hotel, task)).join('') :
        `<div class="resolved-state">${icon('check2-circle')}<strong>You’re all caught up</strong><p>New front-desk assignments will appear here.</p></div>`}</div>
    </section>
    <section class="surface completed-panel" id="completed" aria-labelledby="completed-title">
      <div class="surface-heading"><div><h2 id="completed-title">Completed this shift</h2></div><span class="queue-count">${done.length}</span></div>
      <div class="staff-list">${done.length ? done.map(task => staffCard(hotel, task)).join('') : '<p class="section-empty">Room completions will appear here.</p>'}</div>
    </section>`;
}
