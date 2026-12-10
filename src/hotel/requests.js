export const GUEST_SERVICES = 'Guest Services';

export const requestTypes = {
  'room-service': { label: 'Room service', graphic: 'cup-hot', completion: 'Delivered' },
  amenities: { label: 'Room amenities', graphic: 'basket', completion: 'Delivered' },
  transport: { label: 'Transport', graphic: 'car-front', completion: 'Confirmed' },
  maintenance: { label: 'Room issue', graphic: 'tools', completion: 'Resolved' },
};

export const requestChannels = { phone: 'Room phone', 'front-desk': 'Front desk' };
export const isGuestServices = staff => staff.role === GUEST_SERVICES;
export const isOpenRequest = request => request.status !== 'completed';
export const isOverdue = (request, snapshot) => isOpenRequest(request) && Date.parse(request.dueAt) < Date.parse(snapshot);

const statuses = new Set(['open', 'in-progress', 'completed']);
const actions = new Set(['created', 'assigned', 'unassigned', 'started', 'completed']);
const dayInPune = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
const minuteInPune = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const isServiceStaff = (hotel, id) => hotel.staff.some(staff => staff.id === id && isGuestServices(staff));

function validItems(items, hotel) {
  return Array.isArray(items) && new Set(items.map(item => item?.menuId)).size === items.length
    && items.every(item => item && hotel.menu.some(entry => entry.id === item.menuId)
      && Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 9);
}

function validRequest(request, hotel) {
  return typeof request?.id === 'string' && /^GR-\d+$/.test(request.id)
    && hotel.stays.some(stay => stay.id === request.stayId && stay.checkedInAt)
    && typeof request.type === 'string' && Object.hasOwn(requestTypes, request.type)
    && typeof request.channel === 'string' && Object.hasOwn(requestChannels, request.channel)
    && validTime(request.dueAt) && statuses.has(request.status)
    && typeof request.detail === 'string' && request.detail.length <= 240
    && validItems(request.items, hotel)
    && (request.type === 'room-service' ? request.items.length > 0 : request.items.length === 0 && request.detail.trim())
    && (request.staffId === null ? request.status === 'open' : isServiceStaff(hotel, request.staffId))
    && Array.isArray(request.history) && request.history[0]?.action === 'created'
    && request.history.every(event => event && actions.has(event.action) && validTime(event.at)
      && (event.by === 'front-desk' || isServiceStaff(hotel, event.by))
      && (event.action !== 'assigned' || isServiceStaff(hotel, event.staffId)));
}

export function validRequests(requests, hotel) {
  return Array.isArray(requests) && new Set(requests.map(request => request?.id)).size === requests.length
    && requests.every(request => validRequest(request, hotel));
}

export function dueTimeInput(timestamp) {
  return minuteInPune.format(new Date(timestamp));
}

function dueOnShift(clock, snapshot) {
  if (typeof clock !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock)) {
    throw new Error('Choose a promised time for this shift.');
  }
  const time = dayInPune.format(new Date(snapshot)) + 'T' + clock + ':00+05:30';
  if (Date.parse(time) < Date.parse(snapshot)) throw new Error('Choose a promised time at or after the current shift time.');
  return time;
}

export function createRequest(hotel, requests, input) {
  const stay = hotel.stays.find(entry => entry.id === input.stayId);
  if (!stay?.checkedInAt || stay.checkedOutAt) throw new Error('Choose a guest who is currently in house.');
  const { snapshot } = hotel.property;
  const nextId = Math.max(100, ...requests.map(request => Number(request.id.slice(3)))) + 1;
  const history = [{ action: 'created', by: 'front-desk', at: snapshot }];
  if (input.staffId) history.push({ action: 'assigned', by: 'front-desk', staffId: input.staffId, at: snapshot });
  const detail = typeof input.detail === 'string' ? input.detail.trim() : '';
  const request = {
    id: 'GR-' + nextId, stayId: stay.id, type: input.type, channel: input.channel,
    dueAt: dueOnShift(input.clock, snapshot), detail, items: input.items, staffId: input.staffId || null,
    status: 'open', history,
  };
  if (!validRequest(request, hotel)) {
    throw new Error(request.type === 'room-service' && request.items?.length === 0
      ? 'Add at least one menu item.' : 'Check the request details, quantities, and assignee.');
  }
  return request;
}

export function assignRequest(hotel, requests, id, staffId) {
  const request = requests.find(entry => entry.id === id);
  if (!request || !isOpenRequest(request)) throw new Error('Choose an open request.');
  if (staffId ? !isServiceStaff(hotel, staffId) : request.status === 'in-progress') {
    throw new Error('Choose a Guest Services staff member.');
  }
  if (request.staffId === staffId) return requests;
  const history = [...request.history, {
    action: staffId ? 'assigned' : 'unassigned', by: 'front-desk', staffId, at: hotel.property.snapshot,
  }];
  return requests.map(entry => entry === request ? { ...request, staffId, history } : entry);
}

export function advanceRequest(hotel, requests, id, staffId, action) {
  const request = requests.find(entry => entry.id === id);
  if (!request || request.staffId !== staffId || !isServiceStaff(hotel, staffId)) {
    throw new Error('This request is assigned to another staff member.');
  }
  const next = { open: { action: 'started', status: 'in-progress' }, 'in-progress': { action: 'completed', status: 'completed' } };
  const transition = next[request.status];
  if (transition?.action !== action) throw new Error('The request has already moved to another stage.');
  const history = [...request.history, { action, by: staffId, at: hotel.property.snapshot }];
  return requests.map(entry => entry === request ? { ...request, status: transition.status, history } : entry);
}

export function requestCounts(requests, snapshot) {
  return {
    open: requests.filter(isOpenRequest).length,
    'in-progress': requests.filter(request => request.status === 'in-progress').length,
    overdue: requests.filter(request => isOverdue(request, snapshot)).length,
    completed: requests.filter(request => !isOpenRequest(request)).length,
  };
}

export function orderedRequests(requests) {
  return [...requests].sort((a, b) => Number(!isOpenRequest(a)) - Number(!isOpenRequest(b))
    || Date.parse(a.dueAt) - Date.parse(b.dueAt));
}
