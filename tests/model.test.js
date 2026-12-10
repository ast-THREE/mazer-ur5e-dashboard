import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  arrivalsAtDesk, assignCleaning, departuresAtDesk, hotelAfterCheckouts, inHouseAtDesk, recordCheckout, restoreSession, roomCounts,
  staysForRoom, tasksForStaff, updateCleaning, validateHotel,
} from '../src/hotel/model.js';
import { advanceRequest, assignRequest, createRequest, requestCounts } from '../src/hotel/requests.js';

const hotel = validateHotel(JSON.parse(readFileSync(new URL('../src/static/hotel.json', import.meta.url), 'utf8')));

test('the fictional snapshot has consistent rooms and actionable arrivals', () => {
  assert.equal(hotel.rooms.length, 40);
  const counts = roomCounts(hotel, hotel.tasks);
  assert.deepEqual(counts, { ready: 20, occupied: 12, dirty: 5, cleaning: 2, out: 1 });
  assert.equal(inHouseAtDesk(hotel).length, counts.occupied);
  const arrivals = arrivalsAtDesk(hotel, hotel.tasks);
  const remaining = arrivals.filter(arrival => !arrival.checkedInAt);
  assert.equal(arrivals.length, 12);
  assert.equal(remaining.length, 9);
  assert.equal(remaining.filter(arrival => arrival.status === 'ready').length, 5);
  const risk = arrivals.filter(arrival => arrival.atRisk);
  assert.deepEqual(risk.map(arrival => arrival.room.number), ['204', '209', '303']);
});

test('departures and arrivals tell one consistent room turnover story', () => {
  const departures = departuresAtDesk(hotel);
  assert.equal(departures.length, 8);
  assert.equal(departures.filter(stay => stay.checkedOutAt).length, 6);
  assert.deepEqual(departures.filter(stay => stay.overdue).map(stay => stay.room), ['310']);
  const { previous, current, next } = staysForRoom(hotel, '209');
  assert.equal(previous.checkedOutAt, '2026-12-11T14:15:00+05:30');
  assert.equal(current, undefined);
  assert.equal(next.arrivalAt, '2026-12-11T15:20:00+05:30');
  assert.equal(hotel.rooms.find(room => room.number === '209').readyAt, '2026-12-11T15:35:00+05:30');
});

test('assignment creates one urgent task and reassignment moves ownership', () => {
  const initial = hotel.tasks;
  const assigned = assignCleaning(hotel, initial, '204', 'asha', true);
  assert.deepEqual(tasksForStaff(assigned, 'asha').map(task => task.room), ['204', '405', '101']);
  assert.equal(tasksForStaff(assigned, 'riya').some(task => task.room === '204'), false);
  assert.equal(initial.length, 3);

  const moved = assignCleaning(hotel, assigned, '204', 'riya', true);
  assert.deepEqual(tasksForStaff(moved, 'asha').map(task => task.room), ['405', '101']);
  assert.equal(moved.filter(task => task.room === '204').length, 1);
  assert.equal(tasksForStaff(moved, 'riya').find(task => task.room === '204').status, 'assigned');

  const reassignUnderway = assignCleaning(hotel, initial, '209', 'asha', true);
  assert.equal(reassignUnderway.find(task => task.room === '209').status, 'in-progress');
  const reassignEarly = assignCleaning(hotel, initial, '405', 'riya', false);
  assert.equal(reassignEarly.find(task => task.room === '405').due, initial.find(task => task.room === '405').due);
});

test('finishing the assigned task changes the room and arrival status', () => {
  const assigned = assignCleaning(hotel, hotel.tasks, '204', 'asha', true);
  assert.throws(() => updateCleaning(assigned, '204', 'riya', 'in-progress'), /different staff member/);
  assert.throws(() => updateCleaning(assigned, '204', 'asha', 'done'), /another status/);
  const started = updateCleaning(assigned, '204', 'asha', 'in-progress');
  assert.equal(arrivalsAtDesk(hotel, started).find(arrival => arrival.room.number === '204').status, 'cleaning');
  const completed = updateCleaning(started, '204', 'asha', 'done');
  assert.equal(arrivalsAtDesk(hotel, completed).find(arrival => arrival.room.number === '204').status, 'ready');
  assert.equal(arrivalsAtDesk(hotel, completed).filter(arrival => arrival.atRisk).length, 2);
  assert.equal(roomCounts(hotel, completed).ready, 21);
  assert.throws(() => assignCleaning(hotel, completed, '204', 'riya', true), /does not need a cleaning assignment/);
});

test('checkout updates the stay, inventory, and routine cleaning after a reload', () => {
  const checkouts = recordCheckout(hotel, [], 'MH-4401');
  const shift = hotelAfterCheckouts(hotel, checkouts);
  assert.equal(departuresAtDesk(shift).find(stay => stay.id === 'MH-4401').checkedOutAt, hotel.property.snapshot);
  assert.equal(inHouseAtDesk(shift).length, 11);
  assert.equal(roomCounts(shift, hotel.tasks).dirty, 6);
  assert.equal(staysForRoom(shift, '310').previous.guest, 'Vikram Sethi');
  assert.throws(() => recordCheckout(hotel, checkouts, 'MH-4401'), /no longer in house/);
  const tasks = assignCleaning(shift, hotel.tasks, '310', 'asha', false);
  assert.equal(tasks.find(task => task.room === '310').due, '2026-12-11T10:10:00.000Z');
  assert.throws(() => assignCleaning(shift, hotel.tasks, '310', 'neha', false), /housekeeping staff/);
  const restored = restoreSession(hotel, { snapshot: hotel.property.snapshot, version: hotel.version, view: 'asha', checkouts, tasks });
  assert.deepEqual(restored.checkouts, checkouts);
  assert.deepEqual(restored.tasks, tasks);
});

test('room service validates orders and records an assigned delivery against the stay', () => {
  const input = { stayId: 'MH-4421', type: 'room-service', channel: 'phone', clock: '15:10', detail: 'Sugar on the side.',
    items: [{ menuId: 'masala-chai', quantity: 2 }], staffId: null };
  assert.throws(() => createRequest(hotel, hotel.requests, { ...input, items: [] }), /at least one menu item/);
  assert.throws(() => createRequest(hotel, hotel.requests, { ...input, stayId: 'MH-4425' }), /currently in house/);
  assert.throws(() => createRequest(hotel, hotel.requests, { ...input, clock: '14:39' }), /current shift time/);
  const request = createRequest(hotel, hotel.requests, input);
  const pending = [...hotel.requests, request];
  assert.throws(() => advanceRequest(hotel, pending, request.id, 'neha', 'started'), /assigned to another/);
  const assigned = assignRequest(hotel, pending, request.id, 'neha');
  const started = advanceRequest(hotel, assigned, request.id, 'neha', 'started');
  const delivered = advanceRequest(hotel, started, request.id, 'neha', 'completed');
  assert.equal(requestCounts(delivered, hotel.property.snapshot).open, 4);
  const restored = restoreSession(hotel, { snapshot: hotel.property.snapshot, version: hotel.version, view: 'neha', requests: delivered, tasks: hotel.tasks });
  const result = restored.requests.find(entry => entry.id === request.id);
  assert.equal(result.stayId, 'MH-4421');
  assert.equal(result.status, 'completed');
  assert.deepEqual(result.history.map(event => event.action), ['created', 'assigned', 'started', 'completed']);
});

test('browser session restores the correct staff view and rejects stale task data', () => {
  const stored = { snapshot: hotel.property.snapshot, view: 'asha',
    tasks: assignCleaning(hotel, hotel.tasks, '204', 'asha', true) };
  assert.equal(restoreSession(hotel, stored).view, 'asha');
  assert.equal(restoreSession(hotel, stored).tasks.length, 4);
  assert.equal(restoreSession(hotel, { ...stored, snapshot: 'yesterday' }).tasks.length, 3);
  assert.equal(restoreSession(hotel, { ...stored, tasks: [...stored.tasks, stored.tasks[0]] }).view, 'front-desk');

  const beforeUpgrade = { ...stored, tasks: stored.tasks.filter(task => task.room !== '101') };
  const restored = restoreSession(hotel, beforeUpgrade);
  assert.equal(restored.tasks.find(task => task.room === '101').status, 'done');
  assert.equal(restored.tasks.find(task => task.room === '204').staffId, 'asha');
});

test('invalid data fails with an actionable message', () => {
  assert.throws(() => validateHotel({ ...hotel, stays: [{ ...hotel.stays[0], room: '999' }] }), /assigned room/);
  assert.throws(() => validateHotel({ ...hotel, tasks: [{ ...hotel.tasks[0], staffId: 'unknown' }] }), /task list/);
});
