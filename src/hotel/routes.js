import { FRONT_DESK } from './model.js';
import { isGuestServices, requestTypes } from './requests.js';

export const managerNavigation = [
  { page: 'overview', label: 'Overview', graphic: 'grid-1x2', href: '#/overview' },
  { page: 'stays', label: 'Stays', graphic: 'calendar3', href: '#/stays/arrivals' },
  { page: 'requests', label: 'Guest requests', graphic: 'bell', href: '#/requests' },
  { page: 'rooms', label: 'Room board', graphic: 'door-open', href: '#/rooms' },
  { page: 'housekeeping', label: 'Housekeeping', graphic: 'clipboard-check', href: '#/housekeeping' },
];

export const stayViews = [
  { id: 'arrivals', label: 'Arrivals' },
  { id: 'departures', label: 'Departures' },
  { id: 'in-house', label: 'In house' },
];

export const arrivalFilters = [
  { id: 'all', label: 'All arrivals' },
  { id: 'remaining', label: 'Remaining' },
  { id: 'next', label: 'Next 90 min' },
  { id: 'risk', label: 'At risk' },
];

export const requestFilters = [
  { id: 'all', label: 'All requests' },
  { id: 'open', label: 'Outstanding' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'completed', label: 'Completed' },
];

function withQuery(path, entries) {
  const search = new URLSearchParams(entries.filter(([, value]) => value)).toString();
  return path + (search ? '?' + search : '');
}

export function staysUrl(tab, filter = 'all', query = '') {
  return withQuery('#/stays/' + tab, [['filter', filter === 'all' ? '' : filter], ['q', query]]);
}

export function requestsUrl(filter = 'all', type = 'all', query = '') {
  return withQuery('#/requests', [['filter', filter === 'all' ? '' : filter], ['type', type === 'all' ? '' : type], ['q', query]]);
}

export function roomsUrl(floor) {
  return '#/rooms' + (floor === 'all' ? '' : '?floor=' + encodeURIComponent(floor));
}

export function rolePage(staff) {
  return isGuestServices(staff) ? 'my-requests' : 'my-tasks';
}

export function roleUrl(staff, tab = 'open') {
  return staff ? '#/' + rolePage(staff) + '/' + encodeURIComponent(staff.id)
    + (tab === 'completed' ? '/completed' : '') : '#/overview';
}

export function resolveRoute(hash, hotel, savedView) {
  const [path, query] = (hash || roleUrl(hotel.staff.find(staff => staff.id === savedView))).replace(/^#\/?/, '').split('?');
  const [page, segment, staffTab] = path.split('/');
  const params = new URLSearchParams(query);
  const search = (params.get('q') ?? '').trim().slice(0, 80);

  if (page === 'my-tasks' || page === 'my-requests' || (page === 'completed' && savedView !== FRONT_DESK)) {
    const staff = hotel.staff.find(member => page === 'completed' ? member.id === savedView : encodeURIComponent(member.id) === segment);
    if (staff) {
      const tab = staffTab === 'completed' || page === 'completed' ? 'completed' : 'open';
      return { page: rolePage(staff), view: staff.id, tab, href: roleUrl(staff, tab) };
    }
  }
  if (page === 'stays' || page === 'arrivals') {
    const tab = stayViews.find(entry => entry.id === segment)?.id ?? 'arrivals';
    const filter = tab === 'arrivals' ? arrivalFilters.find(entry => entry.id === params.get('filter'))?.id ?? 'all' : 'all';
    return { page: 'stays', view: FRONT_DESK, tab, filter, search, href: staysUrl(tab, filter, search) };
  }
  if (page === 'requests') {
    const filter = requestFilters.find(entry => entry.id === params.get('filter'))?.id ?? 'all';
    const type = Object.hasOwn(requestTypes, params.get('type')) ? params.get('type') : 'all';
    return { page: 'requests', view: FRONT_DESK, filter, type, search, href: requestsUrl(filter, type, search) };
  }
  if (page === 'rooms') {
    const requestedFloor = params.get('floor');
    const floor = hotel.rooms.some(room => String(room.floor) === requestedFloor) ? requestedFloor : 'all';
    return { page: 'rooms', view: FRONT_DESK, floor, href: roomsUrl(floor) };
  }
  if (page === 'housekeeping' || page === 'tasks') {
    return { page: 'housekeeping', view: FRONT_DESK, href: '#/housekeeping' };
  }
  return { page: 'overview', view: FRONT_DESK, href: '#/overview' };
}
