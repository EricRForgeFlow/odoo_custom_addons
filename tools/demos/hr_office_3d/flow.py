"""The Office 3D Map video, for odoo-demo-recorder.

    odoo-demo validate --flow flow.py --size 1600x900
    odoo-demo record   --flow flow.py --size 1600x900 --tts kokoro --voice af_heart

Slides of the deck (deck/, built from slides.yaml) open and close the video;
between them, the live demo in Odoo on the database DEMO_DB, made from the
module's demo data (see README.md).
"""

import json
import math
import os
import pathlib

import yaml
from odoo_demo_recorder.browser import click, goto, type_text
from odoo_demo_recorder.pointer import aim

HERE = pathlib.Path(__file__).resolve().parent
URL = os.environ.get("DEMO_URL", "http://localhost:20069")
DB = os.environ.get("DEMO_DB", "office_demo")
DECK = (HERE / "deck" / "index.html").as_uri() + "?record"
SLIDES = yaml.safe_load((HERE / "slides.yaml").read_text())
ORDER = [slide["id"] for slide in SLIDES["slides"]]
SAY = {slide["id"]: slide["say"] if isinstance(slide["say"], list) else [slide["say"]] for slide in SLIDES["slides"]}

OFFICE = "HQ – Open Space"
FLOOR = (20.0, 12.0)
SEARCH = "Doris"
SEARCH_NAME = "Doris Cole"
NEWCOMER = "Paul Williams"
NEW_DESK_TO = (12.0, 9.5)

LIVE = {
    "map": "This is our office, in the Employees app. The floor, the walls, the meeting room, "
           "and every desk with its chair. Above each seat, the avatar and the name of who sits there.",
    "orbit": "Drag with the mouse to walk around the floor, and look at the office from any side.",
    "zoom": "And scroll to get closer.",
    "presence": "The colour of each chair is the presence of the employee: green when they are in, "
                "amber when they are absent, grey outside their working hours.",
    "search": "Looking for someone? Just type their name in the search box.",
    "fly": "The camera flies straight to their desk, and their label pulses.",
    "open": "Clicking a seat opens the employee.",
    "back": "One click on the breadcrumb, and we are back on the map.",
    "edit": "Now, a new colleague joins the team. HR switches to edit mode.",
    "add": "Adds a desk. It appears in the middle of the floor.",
    "drag": "And drags it to a free spot by the window. It snaps every twenty five centimetres, "
            "and is saved as soon as it is dropped.",
    "assign": "Then picks who sits there, from the list of employees.",
    "rotate": "And turns the desk a little, so that it faces the rest of the room.",
    "done": "Every change is already saved. Everyone sees the new layout.",
    "form": "Offices can also be set up as plain numbers: the size of the floor, "
            "and the position of every desk and wall.",
}

NARRATION = {}
for slide_id in SLIDES["video"]["intro"]:
    for k, line in enumerate(SAY[slide_id]):
        NARRATION[f"{slide_id}.{k}"] = line
NARRATION.update(LIVE)
for slide_id in SLIDES["video"]["outro"]:
    for k, line in enumerate(SAY[slide_id]):
        NARRATION[f"{slide_id}.{k}"] = line


def login(page):
    """Authenticate without showing the login page: the video opens on the deck.

    Tried a few times: after reset_db.sh, the server's first connection to the
    recreated database fails once.
    """
    for _attempt in range(10):
        response = page.request.post(
            f"{URL}/web/session/authenticate",
            data=json.dumps({"jsonrpc": "2.0", "params": {"db": DB, "login": "admin", "password": "admin"}}),
            headers={"Content-Type": "application/json"},
        )
        if response.ok and "error" not in response.json():
            break
        page.wait_for_timeout(1000)
    assert response.ok and "error" not in response.json(), response.text()
    page.goto(DECK, wait_until="domcontentloaded")
    page.wait_for_function("window.ForgeFlowDeck && Reveal.isReady()")
    page.wait_for_timeout(800)


def slides(page, beat, narrate, shot, ids):
    """The slides ``ids``: each step appears with its line."""
    if not page.url.startswith(DECK.split("?")[0]):
        page.goto(DECK, wait_until="domcontentloaded")
        page.wait_for_function("window.ForgeFlowDeck && Reveal.isReady()")
    for slide_id in ids:
        page.evaluate("i => ForgeFlowDeck.goTo(i)", ORDER.index(slide_id))
        page.wait_for_timeout(700)
        shot(f"slide_{slide_id}")
        beat(NARRATION[f"{slide_id}.0"])
        for k in range(1, len(SAY[slide_id])):
            with narrate(NARRATION[f"{slide_id}.{k}"]):
                page.evaluate("ForgeFlowDeck.step()")
                page.wait_for_timeout(600)
        if len(SAY[slide_id]) > 1:
            shot(f"slide_{slide_id}_done")


# ----------------------------------------------------------------------
# The 3D view: where a point of the floor is on screen, and dragging
# ----------------------------------------------------------------------

def floor_to_screen(page, x, y, height=0.0):
    """Viewport pixels of the floor point (x, y) at ``height``, with the view's initial camera.

    Mirrors camera_rig.js: target at the centre of the floor, radius 0.85 x the
    longest side, theta π/5, phi 0.9, field of view 45°. The camera is back there
    after every reload of the office (adding a desk, assigning an employee).
    """
    box = page.locator(".o_office_3d_canvas canvas").bounding_box()
    width, depth = FLOOR
    target = (width / 2, 0.0, depth / 2)
    radius, theta, phi = max(width, depth) * 0.85, math.pi / 5, 0.9
    cam = (
        target[0] + radius * math.sin(phi) * math.sin(theta),
        target[1] + radius * math.cos(phi),
        target[2] + radius * math.sin(phi) * math.cos(theta),
    )

    def sub(a, b):
        return tuple(i - j for i, j in zip(a, b))

    def dot(a, b):
        return sum(i * j for i, j in zip(a, b))

    def cross(a, b):
        return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])

    def norm(a):
        length = math.sqrt(dot(a, a))
        return tuple(i / length for i in a)

    forward = norm(sub(target, cam))
    right = norm(cross(forward, (0.0, 1.0, 0.0)))
    up = cross(right, forward)
    d = sub((x, height, y), cam)
    tan = math.tan(math.radians(45) / 2)
    ndc_x = dot(d, right) / (dot(d, forward) * tan * box["width"] / box["height"])
    ndc_y = dot(d, up) / (dot(d, forward) * tan)
    return {
        "x": box["x"] + (ndc_x + 1) / 2 * box["width"],
        "y": box["y"] + (1 - ndc_y) / 2 * box["height"],
    }


def drag(page, start, end, ms=1100, steps=16, button="left"):
    """Press at ``start`` and move to ``end``, the drawn pointer following the mouse."""
    aim(page, start)
    page.mouse.move(start["x"], start["y"])
    page.mouse.down(button=button)
    for i in range(1, steps + 1):
        t = i / steps
        e = 4 * t ** 3 if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2
        x = start["x"] + (end["x"] - start["x"]) * e
        y = start["y"] + (end["y"] - start["y"]) * e
        page.mouse.move(x, y)
        page.evaluate("([x, y]) => window.__odrptr && window.__odrptr.move(x, y)", [x, y])
        page.wait_for_timeout(ms / steps)
    page.mouse.up(button=button)


def wheel(page, at, delta, steps=8, ms=900):
    aim(page, at)
    for _ in range(steps):
        page.mouse.wheel(0, delta / steps)
        page.wait_for_timeout(ms / steps)


def canvas_point(page, fx, fy):
    box = page.locator(".o_office_3d_canvas canvas").bounding_box()
    return {"x": box["x"] + box["width"] * fx, "y": box["y"] + box["height"] * fy}


def office_map(page):
    goto(page, f"{URL}/odoo/action-hr_office_3d.action_office_3d_map", wait_selector=".o_office_3d_label")
    page.wait_for_selector(".o_office_3d_canvas canvas")
    page.wait_for_timeout(1500)


def run(page, beat, shot, narrate, pause):
    slides(page, beat, narrate, shot, SLIDES["video"]["intro"])

    # Looking around
    office_map(page)
    shot("map")
    beat(NARRATION["map"])
    with narrate(NARRATION["orbit"]):
        drag(page, canvas_point(page, 0.58, 0.50), canvas_point(page, 0.50, 0.55), ms=1800)
        page.wait_for_timeout(300)
    shot("orbit")
    with narrate(NARRATION["zoom"]):
        wheel(page, canvas_point(page, 0.5, 0.5), -250)
    shot("zoom")
    beat(NARRATION["presence"], focus=".o_office_3d_legend", label="Presence")

    # Finding someone
    with narrate(NARRATION["search"], focus=".o_office_3d_search"):
        type_text(page, ".o_office_3d_search input", SEARCH, delay=90)
        page.wait_for_selector(".o_office_3d_search_result")
    with narrate(NARRATION["fly"]):
        click(page, page.locator(".o_office_3d_search_result", has_text=SEARCH_NAME))
        page.wait_for_timeout(1500)
    shot("fly")
    with narrate(NARRATION["open"]):
        click(page, page.locator(".o_office_3d_label", has_text=SEARCH_NAME))
        page.wait_for_selector(".o_form_view")
        page.wait_for_timeout(800)
    shot("employee")
    with narrate(NARRATION["back"]):
        click(page, ".o_breadcrumb .o_back_button, .o_breadcrumb li a")
        page.wait_for_selector(".o_office_3d_label")
        page.wait_for_timeout(1200)

    # Rearranging: a desk for a newcomer
    with narrate(NARRATION["edit"], focus=".o_office_3d_edit", label="Edit layout"):
        click(page, ".o_office_3d_edit")
        page.wait_for_selector(".o_office_3d_add")
    with narrate(NARRATION["add"], focus=".o_office_3d_add", label="Add desk"):
        click(page, ".o_office_3d_add")
        page.wait_for_selector(".o_office_3d_assign")
        page.wait_for_timeout(1200)
    shot("added")
    with narrate(NARRATION["drag"]):
        start = floor_to_screen(page, FLOOR[0] / 2, FLOOR[1] / 2, height=0.74)
        end = floor_to_screen(page, *NEW_DESK_TO, height=0.74)
        drag(page, start, end, ms=1500)
        page.wait_for_timeout(800)
    shot("dragged")
    with narrate(NARRATION["assign"], focus=".o_office_3d_assign"):
        aim(page, ".o_office_3d_assign")
        page.select_option(".o_office_3d_assign", label=NEWCOMER)
        page.locator(".o_office_3d_label", has_text=NEWCOMER).wait_for()
        page.wait_for_timeout(1000)
    shot("assigned")
    with narrate(NARRATION["rotate"]):
        for _ in range(2):
            click(page, "button[title='Rotate left (Q)']", before=50, after=250)
        page.wait_for_timeout(600)
    shot("rotated")
    with narrate(NARRATION["done"], focus=".o_office_3d_edit", label="Done"):
        click(page, ".o_office_3d_edit")
        page.wait_for_timeout(1500)
    shot("done")

    # The same office as numbers
    goto(page, f"{URL}/odoo/action-hr_office_3d.hr_work_location_action_office_3d", wait_selector=".o_data_row")
    click(page, page.locator(".o_data_row", has_text=OFFICE).locator("td[name='name']"))
    page.wait_for_selector(".o_form_view div[name='desk_ids']")
    page.wait_for_timeout(800)
    shot("form")
    beat(NARRATION["form"], focus=".o_notebook")

    slides(page, beat, narrate, shot, SLIDES["video"]["outro"])
    pause(1.5)
    return {"slides": len(ORDER), "lines": len(NARRATION)}
