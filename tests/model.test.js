import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  arrivalsAtDesk, assignCleaning, deskTotals, restoreSession, tasksForStaff, updateCleaning, validateHotel,
} from '../src/hotel/model.js';

const hotel = validateHotel(JSON.parse(readFileSync(new URL('../src/static/hotel.json', import.meta.url), 'utf8')));

test('the fictional snapshot has consistent rooms and actionable arrivals', () => {
  assert.equal(hotel.rooms.length, 40);
  assert.deepEqual(deskTotals(hotel, hotel.tasks), { expected: 9, ready: 5, risk: 3, preparing: 1, checkedIn: 3 });
  const risk = arrivalsAtDesk(hotel, hotel.tasks).filter(arrival => arrival.atRisk);
  assert.deepEqual(risk.map(arrival => arrival.room.number), ['204', '209', '303']);
});

test('assignment creates one urgent task and reassignment moves ownership', () => {
  const initial = hotel.tasks;
  const assigned = assignCleaning(hotel, initial, '204', 'asha', true);
  assert.deepEqual(tasksForStaff(assigned, 'asha').map(task => task.room), ['204', '405']);
  assert.equal(tasksForStaff(assigned, 'riya').some(task => task.room === '204'), false);
  assert.equal(initial.length, 2);

  const moved = assignCleaning(hotel, assigned, '204', 'riya', true);
  assert.deepEqual(tasksForStaff(moved, 'asha').map(task => task.room), ['405']);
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
  assert.equal(deskTotals(hotel, completed).risk, 2);
  assert.throws(() => assignCleaning(hotel, completed, '204', 'riya', true), /cannot|does not have/);
});

test('browser session restores the correct staff view and rejects stale task data', () => {
  const stored = { snapshot: hotel.property.snapshot, view: 'asha',
    tasks: assignCleaning(hotel, hotel.tasks, '204', 'asha', true) };
  assert.equal(restoreSession(hotel, stored).view, 'asha');
  assert.equal(restoreSession(hotel, stored).tasks.length, 3);
  assert.equal(restoreSession(hotel, { ...stored, snapshot: 'yesterday' }).tasks.length, 2);
  assert.equal(restoreSession(hotel, { ...stored, tasks: [...stored.tasks, stored.tasks[0]] }).view, 'front-desk');
});

test('invalid data fails with an actionable message', () => {
  assert.throws(() => validateHotel({ ...hotel, arrivals: [{ ...hotel.arrivals[0], room: '999' }] }), /assigned room/);
  assert.throws(() => validateHotel({ ...hotel, tasks: [{ ...hotel.tasks[0], staffId: 'unknown' }] }), /task list/);
});
