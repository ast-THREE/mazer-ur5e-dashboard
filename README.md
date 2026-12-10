# Morrow House Front Desk

A Mazer Bootstrap 5 customization for a fictional 40-room boutique hotel in
Pune. Front Desk uses the arrival schedule and room board to spot guests whose
rooms need attention. Housekeepers use the same app to start and complete
their assigned jobs.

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
   and then choose **Mark room ready**.
4. Return to **Front Desk Manager**. Room 204 is ready, the cleaning task appears
   as complete, and the arrival is clear of the at-risk list.
5. Use **Reset demo data** in the sidebar to replay the original shift.

A different assignee can be selected before the task is complete. The assignment
moves between staff lists and keeps its due time and progress.

## Design decisions

- **Front desk starts with arrival timing.** The top of the page shows the status
  of expected arrivals, current risk, and the next 90 minutes. The room board and
  full housekeeping list support decisions further down the page.
- **Warm boutique styling.** Deep plum gives the shell a clear identity. Warm
  white keeps dense information readable. Terracotta signals urgent work and
  primary assignment actions. Text labels and icons accompany status colours.
- **One role selector.** The front desk sees the property, while Asha and Riya
  each see their own work queue. The staff view puts priority work first. On
  narrow screens, the desk’s urgent queue moves above the arrival list, and room
  boards stack by floor.
- **One complete interaction.** Choosing a housekeeper shows their open workload
  and shift hours. The same task moves through assigned, in progress, and complete.
  A completed cleaning task marks the room ready under the fictional hotel’s rule.
- **A fixed demo clock.** The fixture is a shift snapshot at 2:40 PM IST on
  11 December 2026. An expected arrival is at risk when it is within 60 minutes,
  its assigned room is unavailable, and there is no estimate that makes the room
  ready before the arrival. The schedule includes 30-minute arrival counts up to
  90 minutes ahead.

## Data and code

The browser fetches [hotel.json](src/static/hotel.json), a fictional set of
40 rooms, 12 arrivals, two housekeepers, and two starting tasks. It saves the
selected view and task updates in browser storage. All three views read that one
task list. The **View as** switch is a demo control.

| File | Responsibility |
|---|---|
| `src/index.html` | Mazer dashboard shell, view selector and Bootstrap dialogs |
| `src/hotel/styles.css` | Hotel visual identity and responsive layouts |
| `src/hotel/model.js` | Data checks, arrival risk, assignment and cleaning workflow |
| `src/hotel/views.js` | Front desk, room board and housekeeping screens |
| `src/hotel/app.js` | Fetch, shared browser state, controls and focus handling |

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

The checks cover the sample data, urgency and task ownership, assignment and
reassignment, progress and completion, persistence after reload, room and arrival
filters, dialog keyboard controls, data-load recovery, and accessible desktop
and mobile browser layouts.
