import { sameHotelDay } from './model.js';

const zone = 'Asia/Kolkata';
const clock = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' });
const shortDay = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short' });

export const timeLabel = value => clock.format(new Date(value));
export const shortDateLabel = value => shortDay.format(new Date(value));
export const dateLabel = value => day.format(new Date(value));
export const icon = name => '<i class="bi bi-' + name + '" aria-hidden="true"></i>';
export const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const e = escapeHtml;

export function staffName(hotel, id) {
  return hotel.staff.find(staff => staff.id === id)?.name ?? 'Unassigned';
}

export function pill(status, info) {
  return '<span class="status-pill status-' + status + '">' + icon(info.icon) + e(info.label) + '</span>';
}

export function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('');
}

export function countLabel(count, singular, plural = singular + 's') {
  return count + ' ' + (count === 1 ? singular : plural);
}

export function stayTime(value, snapshot) {
  return sameHotelDay(value, snapshot) ? timeLabel(value) : shortDay.format(new Date(value)) + ' · ' + timeLabel(value);
}

export function timeForShift(value) {
  return timeLabel('2000-01-01T' + value + ':00+05:30');
}

export function pageIntro(hotel, title, note = '', action = '') {
  const { snapshot } = hotel.property;
  return `<div class="page-intro"><div>
    <p class="shift-date">${icon('calendar3')} ${dateLabel(snapshot)} <span>·</span> ${timeLabel(snapshot)} IST</p>
    <h1 id="page-title" tabindex="-1">${title}</h1>${note ? '<p class="intro-note">' + note + '</p>' : ''}
  </div>${action}</div>`;
}

export function staffIntro(staff, title) {
  return `<div class="page-intro staff-intro"><div>
    <p class="shift-date">${icon('clock')} Shift ${timeForShift(staff.shiftStart)} – ${timeForShift(staff.shiftEnd)} IST</p>
    <h1 id="page-title" tabindex="-1">${title}</h1><p class="intro-note">${e(staff.name)} · ${e(staff.role)}</p>
    </div><span class="staff-avatar" aria-hidden="true">${e(staff.initials)}</span></div>`;
}

export function metric(label, value, graphic, tone, note = '', href = '') {
  const content = `<span class="metric-icon">${icon(graphic)}</span>
    <div><h2>${label}</h2><strong>${value}</strong>${note ? '<p>' + note + '</p>' : ''}</div>`;
  return href
    ? `<a class="metric-tile metric-link metric-${tone}" href="${href}">${content}${icon('arrow-up-right')}</a>`
    : `<article class="metric-tile metric-${tone}">${content}</article>`;
}

export function surfaceHeading(id, title, detail = '', end = '') {
  return `<div class="surface-heading"><div><h2 id="${id}">${title}</h2>${detail ? '<p>' + detail + '</p>' : ''}</div>${end}</div>`;
}

export function pageLink(href, label) {
  return `<a class="page-link-inline" href="${href}">${label}${icon('arrow-right')}</a>`;
}

export function roomButton(room, label) {
  return `<button class="text-button room-reference" type="button" data-action="room" data-room="${e(room)}"
    aria-label="Room ${e(room)} details">${label ?? 'Room ' + e(room)}</button>`;
}

export function viewTabs(items, label) {
  return `<nav class="view-tabs" aria-label="${label}">${items.map(item =>
    `<a href="${item.href}"${item.active ? ' aria-current="page"' : ''}>
      ${item.label} <span>${item.count}</span></a>`).join('')}</nav>`;
}

export function lookupForm(scope, query, label, clearUrl, placeholder) {
  return `<form id="${scope}-lookup" class="table-search" role="search" aria-label="${e(label)}">
    <label for="${scope}-query" class="visually-hidden">${e(label)}</label>
    <div class="search-field">${icon('search')}<input class="form-control" type="search" id="${scope}-query"
      name="query" maxlength="80" value="${e(query)}" placeholder="${e(placeholder)}" /></div>
    <button class="btn quiet-button" type="submit">Search</button>
    ${query ? '<a class="clear-search" href="' + clearUrl + '">Clear</a>' : ''}
  </form>`;
}
