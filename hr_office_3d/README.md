# Office 3D Map

Draws an office in 3D (floor, walls, desks and chairs) and shows who sits at each desk, with
their avatar, name and presence. HR officers drag desks around the floor and assign
employees to them. The module only depends on `hr`.

## Concepts

| Model | What it is |
|---|---|
| Office (`hr.work.location`) | A work location of type *Office* is one floor plan, with its width and depth in metres. |
| Desk (`hr.office.desk`) | A desk with its chair: position on the floor (x, y in metres from the back-left corner), rotation in degrees and the employee who sits there. An employee sits at one desk at most. |
| Wall (`hr.office.wall`) | A wall segment from one point of the floor to another. |

## Use

- **Employees › Office Map** opens the 3D view. Pick the office at the top if there are
  several.
  - Drag to rotate, right-drag or shift-drag to pan, scroll to zoom.
  - Type a name in *Find an employee…* to fly to their desk.
  - Click a seat or a label to open the employee.
- The chair and label dot show the employee's presence: green when present, amber when
  absent, grey outside working hours. Empty desks have a light grey chair.
- **Edit layout** (HR officers) turns on editing:
  - drag a desk to move it, snapped to 25 cm;
  - rotate the selected desk with Q / E or the buttons;
  - assign or remove its employee with the dropdown;
  - drag a wall to move it, or the blue dot on either end to stretch and turn it;
  - add or delete desks and walls (the Delete key removes the selected one).

  Every change is saved right away.
- **Employees › Configuration › Offices (3D)** lists the offices. Their form has a
  *Floor Plan* tab where desks and walls can be edited as numbers.

## Technical notes

- three.js 0.170.0 (MIT) is vendored in `static/lib/three/`. It is kept out of the asset
  bundles and loaded with a native `import()` the first time the view opens.
- The camera controls and labels are small hand-written pieces
  (`static/src/office_3d/camera_rig.js`, HTML labels projected each frame), because the
  three.js add-ons import the bare `three` module name, which Odoo can't resolve.
- Employee data shown in the view is read through `hr.employee.public`, so every internal
  user can open the map.
