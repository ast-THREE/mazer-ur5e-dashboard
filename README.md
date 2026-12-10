# Morrow House Front Desk

A Mazer Bootstrap 5 customization for a fictional 40-room boutique hotel in
Pune. Front Desk sees the shift overview, arrivals, departures, in-house stays,
room inventory, and housekeeping workload. Housekeepers use the same app to
start and complete their assigned jobs.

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

## Try the full handoff

1. In the **Front Desk Manager** view, find Ananya Rao under **Needs attention**.
   She is due at 3:00 PM and room 204 needs cleaning.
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

## Design decisions

- **Each page answers one question.** Overview shows what needs attention now.
  Stays shows who is coming, leaving, or staying. Room board shows each room's
  condition and upcoming use. Housekeeping shows who owns each task and how far
  along it is. The overview links to the detailed screens and arrival filters.
- **Page URLs carry the view.** A link can open a specific page, tab, or floor.
  For example, `#/stays/arrivals?filter=risk` opens the at-risk arrivals. Browser
  Back and refresh restore the selected screen.
- **One stay list connects the shift.** Room 209's departure shows a 2:15 PM
  checkout, its next guest is expected at 3:20 PM, and its cleaning estimate
  is 3:35 PM. The room detail puts those times together and shows the expected
  15-minute delay. Stays and handover notes are read-only.
- **Warm boutique styling.** Deep plum gives the shell a clear identity. Warm
  white keeps dense information readable. Terracotta signals urgent work and
  primary assignment actions. Text labels and icons accompany status colours.
- **One role selector.** The front desk sees the property, while Asha and Riya
  each see their own Open and Completed tabs. The staff view puts priority work
  first and includes room preparation notes.
- **One complete interaction.** Choosing a housekeeper shows their open workload
  and shift hours. The same task moves through assigned, in progress, and complete.
  A completed cleaning task marks the room ready under the fictional hotel’s rule.
- **A fixed demo clock.** The fixture is a shift snapshot at 2:40 PM IST on
  11 December 2026. An expected arrival is at risk when it is within 60 minutes,
  its assigned room is unavailable, and there is no estimate that makes the room
  ready before the arrival. The schedule includes 30-minute arrival counts up to
  90 minutes ahead.

## Data and code

The browser fetches [hotel.json](src/static/hotel.json), a fictional snapshot of
40 rooms, 27 stays, two housekeepers, three starting tasks, and two handover
notes. On the selected day, those stays include 12 arrivals, 8 departures, and
12 rooms currently occupied. A stay can be part of more than one count.

The browser saves task changes and the last selected role in local storage.
Room status, room totals, and arrival risk are calculated from the same task
list across the app. The **View as** switch is a demo control.

| File | Responsibility |
|---|---|
| `src/index.html` | Mazer dashboard shell, view selector and Bootstrap dialogs |
| `src/hotel/styles.css` | Hotel visual identity and responsive layouts |
| `src/hotel/model.js` | Stay and room summaries, data checks, arrival risk, and the cleaning workflow |
| `src/hotel/routes.js` | Page URLs, role destinations, and filters |
| `src/hotel/views.js` | Front desk pages and the staff task screen |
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

The checks cover the sample data, room turnover, task ownership, assignment and
completion, browser history, persistence after reload, page filters, dialog
keyboard controls, data-load recovery, and desktop and mobile accessibility.
