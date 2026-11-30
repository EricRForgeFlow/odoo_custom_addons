# Office 3D Map video

A narrated video of `hr_office_3d`: ForgeFlow slides (`slides.yaml`, made with
[`../../forgeflow_reveal`](../../forgeflow_reveal)) open and close it, and the live demo in
Odoo sits between them. It is recorded with
[odoo-demo-recorder](https://gitlab.forgeflow.io/forgeflow/odoo-demo-recorder) and
narrated offline by Kokoro.

| File | |
| --- | --- |
| `slides.yaml` | the slides, their narration (`say`) and which open and close the video (`video`) |
| `flow.py` | the recorder's flow: slides, then the live demo in Odoo, then the closing slides |
| `setup_db.py` | gives a few seated employees an online user, so some chairs show as present |
| `reset_db.sh` | recreates `office_demo` from `office_demo_base` before each run |

The live part looks around the module's demo office (orbit, zoom, presence), finds Doris
Cole with the search and opens her, then adds a desk, drags it, gives it to Paul Williams
and rotates it, and ends on the office's *Floor Plan* tab.

## Requirements

- The slide template `tools/forgeflow_reveal/`, which lives on `master` (it doesn't depend on
  the Odoo version). On a version branch, extract it from the repository root, untracked and
  ignored there: `git archive master tools/forgeflow_reveal | tar -x`.
- The `odoo-sandbox-20` sandbox running, with `hr_office_3d` mounted (`http://localhost:20069`).
- odoo-demo-recorder installed in its own checkout (`uv venv && uv pip install -e . pyyaml`),
  and Chromium for Playwright. Its headless Chromium draws the 3D view with SwiftShader
  (software WebGL), so no GPU is needed.
- The recorder narrates with Kokoro, built in. `DEMO_KOKORO_DIR` reuses a model already
  downloaded elsewhere (e.g. `~/.cache/aps-demo-media/kokoro`).

## Prepare the database (once)

From the sandbox:

```bash
docker compose run --rm odoo click-odoo-initdb -n office_demo_base --demo --no-cache -m hr_office_3d
docker compose run --rm -T odoo odoo shell -d office_demo_base --no-http --stop-after-init \
    < ../odoo_custom_addons/tools/demos/hr_office_3d/setup_db.py
```

Presence follows the clock: during working hours the employees without an online user show
as absent (amber), outside them as off-hours (grey). Record during working hours to get all
three colours.

## Record

From this folder:

```bash
uv run --no-project --with pyyaml python ../../forgeflow_reveal/deck.py slides.yaml deck/
./reset_db.sh
RECORDER=../../../../odoo-demo-recorder/.venv/bin/odoo-demo
$RECORDER validate --flow flow.py --size 1600x900                               # shots/
./reset_db.sh
$RECORDER record --flow flow.py --size 1600x900 --tts kokoro --voice af_heart   # out/demo.mp4
```

Validating adds and moves a desk, so reset the database before recording. The narration of
the slides is their `say` in `slides.yaml`; that of the live demo is `LIVE` in `flow.py`.

`flow.py` drags desks at screen points it computes from the floor coordinates
(`floor_to_screen`), mirroring the view's initial camera in
`hr_office_3d/static/src/office_3d/camera_rig.js` and `office_3d.js`. If the camera's start
position changes there, change it in `floor_to_screen` too.
