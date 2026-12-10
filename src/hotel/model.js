export const FRONT_DESK = 'front-desk';
const MINUTE = 60_000;
const WARNING_WINDOW_MINUTES = 60;
const ROOM_STATUSES = new Set(['ready', 'occupied', 'dirty', 'cleaning', 'out']);
const TASK_STATUSES = new Set(['assigned', 'in-progress', 'done']);
const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const validShiftTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

function require(condition, message) {
  if (!condition) throw new Error(message);
}

function validTasks(tasks, hotel) {
  return Array.isArray(tasks) && new Set(tasks.map(task => task?.room)).size === tasks.length
    && tasks.every(task => task
      && hotel.rooms.some(room => room.number === task.room && ['dirty', 'cleaning'].includes(room.status))
      && hotel.staff.some(staff => staff.id === task.staffId)
      && TASK_STATUSES.has(task.status) && typeof task.priority === 'boolean'
      && validTime(task.due));
}

export function validateHotel(hotel) {
  require(hotel?.version === 1 && typeof hotel.property?.name === 'string'
    && typeof hotel.property.location === 'string'
    && validTime(hotel.property.snapshot) && hotel.property.timeZone === 'Asia/Kolkata',
  'Missing or invalid hotel and snapshot details.');
  require(Array.isArray(hotel.rooms) && hotel.rooms.length > 0
    && hotel.rooms.every(room => typeof room?.number === 'string' && ROOM_STATUSES.has(room.status)
      && typeof room.type === 'string' && Number.isInteger(room.floor) && (room.readyAt === null || validTime(room.readyAt)))
    && new Set(hotel.rooms.map(room => room.number)).size === hotel.rooms.length,
  'Rooms need unique IDs and valid statuses.');
  require(Array.isArray(hotel.staff) && hotel.staff.length > 0
    && hotel.staff.every(staff => typeof staff?.id === 'string' && typeof staff.name === 'string'
      && typeof staff.initials === 'string' && validShiftTime(staff.shiftStart) && validShiftTime(staff.shiftEnd)
      && staff.role === 'Housekeeping')
    && new Set(hotel.staff.map(staff => staff.id)).size === hotel.staff.length,
  'The housekeeping roster is invalid.');
  require(Array.isArray(hotel.arrivals)
    && hotel.arrivals.every(arrival => typeof arrival?.id === 'string' && typeof arrival.guest === 'string'
      && validTime(arrival.eta) && Number.isInteger(arrival.guests) && arrival.guests > 0
      && typeof arrival.checkedIn === 'boolean'
      && hotel.rooms.some(room => room.number === arrival.room))
    && new Set(hotel.arrivals.map(arrival => arrival.id)).size === hotel.arrivals.length
    && new Set(hotel.arrivals.map(arrival => arrival.room)).size === hotel.arrivals.length,
  'Arrivals need a valid booking, time, and unique assigned room.');
  require(validTasks(hotel.tasks, hotel), 'The starting task list is invalid.');
  return hotel;
}

export function restoreSession(hotel, saved) {
  if (saved?.snapshot === hotel.property.snapshot && validTasks(saved.tasks, hotel)) {
    const view = hotel.staff.some(staff => staff.id === saved.view) ? saved.view : FRONT_DESK;
    return { view, tasks: saved.tasks };
  }
  return { view: FRONT_DESK, tasks: hotel.tasks };
}

export function roomStatus(room, tasks) {
  const task = tasks.find(entry => entry.room === room.number);
  if (task?.status === 'done') return 'ready';
  if (task?.status === 'in-progress') return 'cleaning';
  return room.status;
}

export function arrivalsAtDesk(hotel, tasks) {
  const snapshot = Date.parse(hotel.property.snapshot);
  return hotel.arrivals.map(arrival => {
    const room = hotel.rooms.find(entry => entry.number === arrival.room);
    const minutes = Math.round((Date.parse(arrival.eta) - snapshot) / MINUTE);
    const status = roomStatus(room, tasks);
    const estimatedLate = !room.readyAt || Date.parse(room.readyAt) > Date.parse(arrival.eta);
    const atRisk = !arrival.checkedIn && status !== 'ready' && minutes <= WARNING_WINDOW_MINUTES && estimatedLate;
    return { ...arrival, room, status, minutes, atRisk, task: tasks.find(entry => entry.room === room.number) };
  }).sort((a, b) => Date.parse(a.eta) - Date.parse(b.eta));
}

export function deskTotals(hotel, tasks) {
  const arrivals = arrivalsAtDesk(hotel, tasks);
  const expected = arrivals.filter(arrival => !arrival.checkedIn);
  const ready = expected.filter(arrival => arrival.status === 'ready').length;
  return {
    expected: expected.length,
    ready,
    risk: expected.filter(arrival => arrival.atRisk).length,
    preparing: expected.filter(arrival => !arrival.atRisk && arrival.status !== 'ready').length,
    checkedIn: arrivals.length - expected.length,
  };
}

export function tasksForStaff(tasks, staffId) {
  return tasks.filter(task => task.staffId === staffId).sort((a, b) =>
    Number(a.status === 'done') - Number(b.status === 'done')
    || Number(b.priority) - Number(a.priority)
    || Date.parse(a.due) - Date.parse(b.due));
}

export function assignCleaning(hotel, tasks, roomNumber, staffId, priority) {
  const room = hotel.rooms.find(entry => entry.number === roomNumber);
  const arrival = hotel.arrivals.find(entry => entry.room === roomNumber && !entry.checkedIn);
  require(room && arrival && ['dirty', 'cleaning'].includes(roomStatus(room, tasks)),
    'This arrival does not have a room that can be assigned for cleaning.');
  require(hotel.staff.some(staff => staff.id === staffId), 'Choose a housekeeping staff member.');
  const existing = tasks.find(task => task.room === roomNumber);
  const assigned = { room: roomNumber, staffId, priority, due: existing?.due ?? arrival.eta,
    status: existing?.status ?? 'assigned' };
  return [...tasks.filter(task => task.room !== roomNumber), assigned];
}

export function updateCleaning(tasks, roomNumber, staffId, status) {
  const task = tasks.find(entry => entry.room === roomNumber);
  require(task?.staffId === staffId, 'The task is assigned to a different staff member.');
  const next = { assigned: 'in-progress', 'in-progress': 'done' };
  require(next[task.status] === status, 'This task already moved to another status.');
  return tasks.map(entry => entry === task ? { ...entry, status } : entry);
}
