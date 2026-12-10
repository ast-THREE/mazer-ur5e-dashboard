import { FRONT_DESK } from './model.js';

export const managerNavigation = [
  { page: 'overview', label: 'Overview', graphic: 'grid-1x2', href: '#/overview' },
  { page: 'stays', label: 'Stays', graphic: 'calendar3', href: '#/stays/arrivals' },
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

export function staysUrl(tab, filter = 'all') {
  return '#/stays/' + tab + (filter === 'all' ? '' : '?filter=' + filter);
}

export function roomsUrl(floor) {
  return '#/rooms' + (floor === 'all' ? '' : '?floor=' + encodeURIComponent(floor));
}

export function roleUrl(view, tab = 'open') {
  return view === FRONT_DESK ? '#/overview' : '#/my-tasks/' + encodeURIComponent(view)
    + (tab === 'completed' ? '/completed' : '');
}

export function resolveRoute(hash, hotel, savedView) {
  const [path, query] = (hash || roleUrl(savedView)).replace(/^#\/?/, '').split('?');
  const [page, segment, staffTab] = path.split('/');
  const params = new URLSearchParams(query);

  if (page === 'my-tasks' || (page === 'completed' && savedView !== FRONT_DESK)) {
    const staff = hotel.staff.find(member => page === 'completed' ? member.id === savedView : encodeURIComponent(member.id) === segment);
    if (staff) {
      const tab = staffTab === 'completed' || page === 'completed' ? 'completed' : 'open';
      return { page: 'my-tasks', view: staff.id, tab, href: roleUrl(staff.id, tab) };
    }
  }
  if (page === 'stays' || page === 'arrivals') {
    const tab = stayViews.find(entry => entry.id === segment)?.id ?? 'arrivals';
    const filter = tab === 'arrivals' ? arrivalFilters.find(entry => entry.id === params.get('filter'))?.id ?? 'all' : 'all';
    return { page: 'stays', view: FRONT_DESK, tab, filter, href: staysUrl(tab, filter) };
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
