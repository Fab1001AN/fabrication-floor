# Fabrication floor

Workshop dashboard for the fabrication stage of custom HVAC units and roof curbs. This is a test version: sample projects only, saved in each person's own browser.

## Try it
1. The page opens straight on the supervisor's view, with no account to pick. First-time setup asks which units are already on the floor.
2. Open a unit and mark each part **Done**, **WIP** or **N/A**. The drawing and the progress bar fill in.
3. Open **Job board** to add a project. It appears on the floor as Not started.

**Reset test data** starts again.

## Rules
| Unit part | Weight | Processes |
|---|---|---|
| Internal parts | 25 | Cutting, bending |
| Panels | 20 | Cutting, bending, foaming |
| Roof | 12 | Cutting, bending, foaming |
| Base | 10 | Cutting, bending |
| Chamber | 10 | Cutting, bending |
| Hood | 8 | Cutting, bending |
| Floor panels | 5 | Cutting, bending, foaming |
| Outer roof | 5 | Cutting, bending |
| Misc. | 5 | Cutting, bending |

Roof curb: Side panels 50, Joints 50 (cutting, bending).

- WIP counts half. Done means every process of that part is finished. N/A parts are left out.
- Unit + roof curb: the curb is 15% of the combined figure.
- One user, the supervisor, has full access, including the job board and **Part weights**. There is no login in this test version; that comes with the main software.

## Files
- `js/model.js`: parts, weights, progress and status. No page code, so the main software can use it. `Fab.summary()` returns the record for one unit.
- `js/ui.js`: screens.
- `styles.css`: shared with Dispatch Check. `fab.css`: additions.

There is no build step. Open `index.html` or serve the folder.
