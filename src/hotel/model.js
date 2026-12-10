import { isGuestServices, validRequests } from './requests.js';

export const FRONT_DESK = 'front-desk';
export const isHousekeeper = staff => staff.role === 'Housekeeping';
const MINUTE = 60_000;
const WARNING_WINDOW_MINUTES = 60;
const ROOM_STATUSES = new Set(['ready', 'occupied', 'dirty', 'cleaning', 'out']);
const TASK_STATUSES = new Set(['assigned', 'in-progress', 'done']);
const hotelDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
const hotelClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const validShiftTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const isInHouse = stay => stay.checkedInAt !== null && stay.checkedOutAt === null;

export function sameHotelDay(first, second) {
  return hotelDay.format(new Date(first)) === hotelDay.format(new Date(second));
}

function require(condition, message) {
  if (!condition) throw new Error(message);
}

function validTasks(tasks, hotel) {
  return Array.isArray(tasks) && new Set(tasks.map(task => task?.room)).size === tasks.length
    && tasks.every(task => task
      && hotel.rooms.some(room => room.number === task.room
        && (['dirty', 'cleaning'].includes(room.status) || (room.status === 'ready' && task.status === 'done')))
      && hotel.staff.some(staff => staff.id === task.staffId && isHousekeeper(staff))
      && TASK_STATUSES.has(task.status) && typeof task.priority === 'boolean'
      && validTime(task.due));
}

function validStay(stay, hotel) {
  const snapshot = Date.parse(hotel.property.snapshot);
  return typeof stay?.id === 'string' && typeof stay.guest === 'string'
    && Number.isInteger(stay.guests) && stay.guests > 0 && hotel.rooms.some(room => room.number === stay.room)
    && validTime(stay.arrivalAt) && validTime(stay.checkoutAt) && Date.parse(stay.checkoutAt) > Date.parse(stay.arrivalAt)
    && (stay.checkedInAt === null || (validTime(stay.checkedInAt) && Date.parse(stay.checkedInAt) <= snapshot))
    && (stay.checkedOutAt === null || (validTime(stay.checkedOutAt) && stay.checkedInAt
      && Date.parse(stay.checkedOutAt) >= Date.parse(stay.checkedInAt) && Date.parse(stay.checkedOutAt) <= snapshot));
}

export function validateHotel(hotel) {
  require(hotel?.version === 3 && typeof hotel.property?.name === 'string'
    && typeof hotel.property.location === 'string'
    && validTime(hotel.property.snapshot) && hotel.property.timeZone === 'Asia/Kolkata',
  'Missing or invalid hotel and snapshot details.');
  require(Array.isArray(hotel.rooms) && hotel.rooms.length > 0
    && hotel.rooms.every(room => typeof room?.number === 'string' && ROOM_STATUSES.has(room.status)
      && typeof room.type === 'string' && Number.isInteger(room.floor) && (room.readyAt === null || validTime(room.readyAt))
      && (room.note === null || typeof room.note === 'string'))
    && new Set(hotel.rooms.map(room => room.number)).size === hotel.rooms.length,
  'Rooms need unique IDs and valid statuses.');
  require(Array.isArray(hotel.staff) && hotel.staff.length > 0
    && hotel.staff.every(staff => typeof staff?.id === 'string' && typeof staff.name === 'string'
      && typeof staff.initials === 'string' && validShiftTime(staff.shiftStart) && validShiftTime(staff.shiftEnd)
      && (isHousekeeper(staff) || isGuestServices(staff)))
    && new Set(hotel.staff.map(staff => staff.id)).size === hotel.staff.length,
  'The staff roster is invalid.');
  require(Array.isArray(hotel.stays) && hotel.stays.every(stay => validStay(stay, hotel))
    && new Set(hotel.stays.map(stay => stay.id)).size === hotel.stays.length,
  'Stays need a valid booking, assigned room, and arrival and checkout times.');

  const occupied = hotel.stays.filter(isInHouse).map(stay => stay.room);
  require(new Set(occupied).size === occupied.length
    && hotel.rooms.every(room => (room.status === 'occupied') === occupied.includes(room.number)),
  'Occupied rooms must each have one in-house stay.');
  require(Array.isArray(hotel.handover) && hotel.handover.every(note => validTime(note?.at)
    && typeof note.author === 'string' && typeof note.text === 'string' && hotel.rooms.some(room => room.number === note.room)),
  'Handover notes need a room, time, author, and message.');
  require(validTasks(hotel.tasks, hotel), 'The starting task list is invalid.');
  require(Array.isArray(hotel.menu) && hotel.menu.length > 0
    && hotel.menu.every(item => typeof item?.id === 'string' && typeof item.name === 'string'
      && Number.isInteger(item.price) && item.price >= 0)
    && new Set(hotel.menu.map(item => item.id)).size === hotel.menu.length,
  'The room-service menu is invalid.');
  require(validRequests(hotel.requests, hotel), 'The guest requests are invalid.');
  const hasStay = id => hotel.stays.some(stay => stay.id === id);
  require(Array.isArray(hotel.stayNotes) && hotel.stayNotes.every(entry => entry && hasStay(entry.stayId)
    && typeof entry.source === 'string' && typeof entry.note === 'string'), 'Stay notes need a reservation and a note.');
  require(Array.isArray(hotel.luggage) && hotel.luggage.every(entry => entry && hasStay(entry.stayId)
    && typeof entry.tag === 'string' && typeof entry.location === 'string' && validTime(entry.collectAt)
    && Number.isInteger(entry.pieces) && entry.pieces > 0), 'The luggage register is invalid.');
  require(Array.isArray(hotel.maintenance) && hotel.maintenance.every(entry => entry
    && hotel.rooms.some(room => room.number === entry.room) && typeof entry.work === 'string'
    && typeof entry.owner === 'string' && validTime(entry.reviewAt)), 'The maintenance log is invalid.');
  return hotel;
}

function validCheckouts(checkouts, hotel) {
  return Array.isArray(checkouts) && new Set(checkouts.map(entry => entry?.stayId)).size === checkouts.length
    && checkouts.every(entry => entry && validTime(entry.at)
      && hotel.stays.some(stay => stay.id === entry.stayId && isInHouse(stay)
        && Date.parse(entry.at) >= Date.parse(stay.checkedInAt) && Date.parse(entry.at) <= Date.parse(hotel.property.snapshot)));
}

export function hotelAfterCheckouts(hotel, checkouts) {
  if (!checkouts.length) return hotel;
  const departures = new Map(checkouts.map(entry => [entry.stayId, entry.at]));
  const vacated = new Set(hotel.stays.filter(stay => departures.has(stay.id)).map(stay => stay.room));
  return {
    ...hotel,
    stays: hotel.stays.map(stay => departures.has(stay.id) ? { ...stay, checkedOutAt: departures.get(stay.id) } : stay),
    rooms: hotel.rooms.map(room => vacated.has(room.number) ? { ...room, status: 'dirty', readyAt: null } : room),
  };
}

export function recordCheckout(hotel, checkouts, stayId) {
  const stay = hotel.stays.find(entry => entry.id === stayId);
  require(stay && isInHouse(stay) && !checkouts.some(entry => entry.stayId === stayId),
    'This guest is no longer in house.');
  return [...checkouts, { stayId, at: hotel.property.snapshot }];
}

export function restoreSession(hotel, saved) {
  if (saved?.snapshot === hotel.property.snapshot) {
    const checkouts = validCheckouts(saved.checkouts, hotel) ? saved.checkouts : [];
    const requests = validRequests(saved.requests, hotel) ? saved.requests : hotel.requests;
    const view = hotel.staff.some(staff => staff.id === saved.view) ? saved.view : FRONT_DESK;
    if (validTasks(saved.tasks, hotelAfterCheckouts(hotel, checkouts))) {
      const startingTasks = saved.version === hotel.version ? []
        : hotel.tasks.filter(task => !saved.tasks.some(entry => entry.room === task.room));
      return { view, tasks: [...saved.tasks, ...startingTasks], requests, checkouts };
    }
    return { view: FRONT_DESK, tasks: hotel.tasks, requests, checkouts };
  }
  return { view: FRONT_DESK, tasks: hotel.tasks, requests: hotel.requests, checkouts: [] };
}

export function roomStatus(room, tasks) {
  const task = tasks.find(entry => entry.room === room.number);
  if (task?.status === 'done') return 'ready';
  if (task?.status === 'in-progress') return 'cleaning';
  return room.status;
}

export function roomCounts(hotel, tasks) {
  const counts = Object.fromEntries([...ROOM_STATUSES].map(status => [status, 0]));
  for (const room of hotel.rooms) counts[roomStatus(room, tasks)]++;
  return counts;
}

export function arrivalsAtDesk(hotel, tasks) {
  const snapshot = hotel.property.snapshot;
  return hotel.stays.filter(stay => sameHotelDay(stay.arrivalAt, snapshot)).map(stay => {
    const room = hotel.rooms.find(entry => entry.number === stay.room);
    const minutes = (Date.parse(stay.arrivalAt) - Date.parse(snapshot)) / MINUTE;
    const status = roomStatus(room, tasks);
    const estimatedLate = !room.readyAt || Date.parse(room.readyAt) > Date.parse(stay.arrivalAt);
    const atRisk = !stay.checkedInAt && status !== 'ready' && minutes <= WARNING_WINDOW_MINUTES && estimatedLate;
    return { ...stay, room, status, minutes, atRisk, task: tasks.find(entry => entry.room === room.number) };
  }).sort((a, b) => Date.parse(a.arrivalAt) - Date.parse(b.arrivalAt));
}

export function departuresAtDesk(hotel) {
  const snapshot = hotel.property.snapshot;
  return hotel.stays.filter(stay => sameHotelDay(stay.checkedOutAt ?? stay.checkoutAt, snapshot)).map(stay => ({
    ...stay, overdue: !stay.checkedOutAt && Date.parse(stay.checkoutAt) < Date.parse(snapshot),
  })).sort((a, b) => Number(Boolean(a.checkedOutAt)) - Number(Boolean(b.checkedOutAt))
    || Date.parse(a.checkoutAt) - Date.parse(b.checkoutAt));
}

export function inHouseAtDesk(hotel) {
  return hotel.stays.filter(isInHouse).sort((a, b) => Date.parse(a.checkoutAt) - Date.parse(b.checkoutAt));
}

export function staysForRoom(hotel, roomNumber) {
  const stays = hotel.stays.filter(stay => stay.room === roomNumber);
  return {
    previous: stays.filter(stay => stay.checkedOutAt)
      .sort((a, b) => Date.parse(b.checkedOutAt) - Date.parse(a.checkedOutAt))[0],
    current: stays.find(isInHouse),
    next: stays.filter(stay => !stay.checkedInAt)
      .sort((a, b) => Date.parse(a.arrivalAt) - Date.parse(b.arrivalAt))[0],
  };
}

export function isOnShift(staff, snapshot) {
  const clock = hotelClock.format(new Date(snapshot));
  const { shiftStart: start, shiftEnd: end } = staff;
  return start <= end ? start <= clock && clock < end : start <= clock || clock < end;
}

export function tasksForStaff(tasks, staffId) {
  return tasks.filter(task => task.staffId === staffId).sort((a, b) =>
    Number(a.status === 'done') - Number(b.status === 'done')
    || Number(b.priority) - Number(a.priority)
    || Date.parse(a.due) - Date.parse(b.due));
}

export function cleaningDeadline(hotel, tasks, roomNumber) {
  return tasks.find(task => task.room === roomNumber)?.due ?? staysForRoom(hotel, roomNumber).next?.arrivalAt
    ?? new Date(Date.parse(hotel.property.snapshot) + 60 * MINUTE).toISOString();
}

export function assignCleaning(hotel, tasks, roomNumber, staffId, priority) {
  const room = hotel.rooms.find(entry => entry.number === roomNumber);
  require(room && ['dirty', 'cleaning'].includes(roomStatus(room, tasks)), 'This room does not need a cleaning assignment.');
  require(hotel.staff.some(staff => staff.id === staffId && isHousekeeper(staff)), 'Choose a housekeeping staff member.');
  const existing = tasks.find(task => task.room === roomNumber);
  const assigned = { room: roomNumber, staffId, priority, due: cleaningDeadline(hotel, tasks, roomNumber),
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
