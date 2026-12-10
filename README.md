# Morrow House Front Desk

A Mazer Bootstrap 5 customization for a fictional 40-room boutique hotel in
Pune. Front Desk manages guest requests, checkouts, room readiness, and
housekeeping assignments. Housekeeping and Guest Services each have a work
queue in the same app.

[Open the live Morrow House demo](https://ast-three.github.io/mazer-ur5e-dashboard/)

## Start

Use Node.js 22.12+ in the 22.x line or Node.js 24+, with npm.

```sh
git clone --branch codex/hotel-front-desk https://github.com/ast-THREE/mazer-ur5e-dashboard.git morrow-house
cd morrow-house
npm ci
npm run dev
```

Open the local URL Vite prints. To serve the production build, run
`npm run build` followed by `npm run preview`.

## Try the housekeeping handoff

1. In the **Front Desk Manager** view, find Ananya Rao under **Needs attention**
   or follow **3 arrivals at risk** to the arrivals list. She is due at
   3:00 PM and room 204 needs cleaning.
2. Choose **Assign cleaning**, select Asha Menon, and confirm the priority task.
   Front Desk shows the assignee immediately.
3. Change **View as** to **Asha Menon** under Housekeeping. Start cleaning room 204
   and then choose **Mark room ready**. The task moves to the **Completed** tab.
4. Return to **Front Desk Manager**. The ready-room count increases and the
   arrival leaves **Needs attention**. On **Room board**, room 204 shows as
   ready. On **Housekeeping**, its task appears under **Completed**.
5. Use **Reset demo data** in the sidebar to replay the original shift.

A different assignee can be selected before the task is complete. The assignment
moves between staff lists and keeps its due time and progress.

## Try room service

1. Open **Guest requests**, choose **New request**, and select Ishan Shah in room
   103. Add two masala chais and a grilled paneer sandwich, and keep the promised
   time at 3:10 PM IST.
2. Choose Neha Joshi in **Assign to** and select **Create request**. The request
   appears on **Guest requests** with its items, promised time, and owner.
3. Change **View as** to **Neha Joshi** under Guest Services. Start the request
   and select **Mark delivered**. The request moves to her **Completed** tab.
4. Return to Front Desk and open room 103. Its request history shows the
   delivery. Request details also show who received, assigned, started, and
   completed the request.

The guest request queue also covers room amenities, transport, and room
issues. Use the status and type filters or search by room, guest, booking, or
request number.

## Try checkout

On **Stays**, open **Departures** and check out Vikram Sethi from room 310.
In-house occupancy drops from 12 to 11, and room 310 moves to **Needs cleaning**.
Open the room to assign a routine turnover. That assignment can be completed
from the selected housekeeper’s queue.

## Design decisions

- **Each page answers one question.** Overview shows what needs attention now.
  Stays shows who is coming, leaving, or staying. Guest requests tracks orders
  and follow-ups. Room board shows each room's condition and upcoming use.
  Housekeeping shows who owns each cleaning task and how far along it is.
- **Page URLs carry the view.** A link can open a specific page, tab, or floor.
  For example, `#/stays/arrivals?filter=risk` opens the at-risk arrivals. Browser
  Back and refresh restore the selected screen.
- **One stay list connects the shift.** Room 209's departure shows a 2:15 PM
  checkout, its next guest is expected at 3:20 PM, and its cleaning estimate
  is 3:35 PM. The room detail puts those times together and shows the expected
  15-minute delay. Handover notes, luggage tags, and maintenance follow-ups
  give the next shift context as read-only records.
- **Warm boutique styling.** Deep plum gives the shell a clear identity. Warm
  white keeps dense information readable. Terracotta signals urgent work and
  primary assignment actions. Text labels and icons accompany status colours.
- **One role selector.** The front desk sees the property. Asha and Riya see
  their own cleaning tasks, and Neha sees her assigned guest requests. Their
  queues put open work and completed work in separate tabs.
- **Updates follow the work.** A completed cleaning task marks the room ready.
  A delivered order remains in that stay’s request history. Checkout updates
  departures, the live room board, and in-house occupancy together.
- **A fixed demo clock.** The fixture is a shift snapshot at 2:40 PM IST on
  11 December 2026. An expected arrival is at risk when it is within 60 minutes,
  its assigned room is unavailable, and there is no estimate that makes the room
  ready before the arrival. The schedule includes 30-minute arrival counts up to
  90 minutes ahead. Checkout and request history use the same demo clock.

## Data and code

The browser fetches [hotel.json](src/static/hotel.json), a fictional snapshot of
40 rooms, 27 stays, two housekeepers, one Guest Services team member, three
cleaning tasks, six guest requests, and a six-item room-service menu. At the
start of the shift, the snapshot has 12 arrivals, 8 departures, and 12 occupied
rooms. A stay can be part of more than one count.

The browser saves checkouts, task changes, requests, and the last selected role
in local storage. Views use those same records to calculate their counts and
statuses. The **View as** switch is a demo control.

| File | Responsibility |
|---|---|
| `src/index.html` | Mazer dashboard shell, view selector and Bootstrap dialogs |
| `src/hotel/styles.css` | Hotel visual identity and responsive layouts |
| `src/hotel/model.js` | Stay and room summaries, checkout, arrival risk, and the cleaning workflow |
| `src/hotel/routes.js` | Page URLs, role destinations, and filters |
| `src/hotel/views.js` | Front desk pages and the staff task screen |
| `src/hotel/requests.js` | Guest request validation, assignment, and status changes |
| `src/hotel/request-views.js` | Guest request screens, order details, and request history |
| `src/hotel/app.js` | Fetch, shared browser state, navigation, controls and focus handling |

The fork retains Mazer’s MIT [license](LICENSE), Bootstrap styles, Sass foundation,
icon font, and sidebar controller. This dashboard started from
[upstream commit 6ea47abb](https://github.com/zuramai/mazer/commit/6ea47abbd5bd60e28b98164e52ada52776e36aca).
See the [original Mazer README](https://github.com/zuramai/mazer/blob/6ea47abbd5bd60e28b98164e52ada52776e36aca/README.md)
for upstream attribution and documentation. Instrument Serif and DM Sans are
bundled through their Fontsource packages.

## Verification

```sh
npm test
npx playwright install chromium
npm run check
```

The checks cover the sample data, room-service handoff, checkout and turnover,
task and request ownership, guest lookup, persistence after reload, keyboard
focus when returning from a detail dialog, data-load recovery, and desktop and
mobile accessibility.
