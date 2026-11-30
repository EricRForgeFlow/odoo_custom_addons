import { Component, onMounted, onWillStart, onWillUnmount, proxy, signal, useProps } from "@odoo/owl";
import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { standardActionServiceProps } from "@web/webclient/actions/action_plugin";
import { CameraRig } from "./camera_rig";
import { OfficeScene } from "./office_scene";

const THREE_URL = "/hr_office_3d/static/lib/three/three.module.min.js";
const SNAP = 0.25;
const ROTATE_STEP = 15;
const CLICK_TOLERANCE = 4;
const INITIAL_DISTANCE = 0.85;
const LABEL_FULL_SIZE_DISTANCE = 12;
const NEW_WALL_LENGTH = 4;

export class Office3D extends Component {
    static template = "hr_office_3d.Office3D";

    props = useProps(standardActionServiceProps);
    viewportRef = signal.ref();
    labelsRef = signal.ref();

    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        this.notification = useService("notification");
        this.state = proxy({
            offices: [],
            office: null,
            employees: [],
            editMode: false,
            selected: null,
            search: "",
            focusedDeskId: null,
            webglError: false,
        });
        onWillStart(async () => {
            const [THREE, offices] = await Promise.all([
                import(THREE_URL),
                this.orm.call("hr.work.location", "get_office_3d_offices", []),
            ]);
            this.THREE = THREE;
            this.state.offices = offices;
            const officeId =
                this.props.action.params?.work_location_id ||
                this.props.resId ||
                (offices.find((office) => office.desk_count) || offices[0])?.id;
            if (officeId) {
                this.state.office = await this.fetchOffice(officeId);
            }
        });
        onMounted(() => {
            if (this.state.office) {
                this.initRenderer();
            }
        });
        onWillUnmount(() => this.destroyRenderer());
    }

    get desks() {
        return this.state.office?.desks || [];
    }

    get seatedDesks() {
        return this.desks.filter((desk) => desk.employee);
    }

    get walls() {
        return this.state.office?.walls || [];
    }

    get selectedDesk() {
        const selected = this.state.selected;
        return selected?.type === "desk" ? this.desks.find((desk) => desk.id === selected.id) : undefined;
    }

    get selectedWall() {
        const selected = this.state.selected;
        return selected?.type === "wall" ? this.walls.find((wall) => wall.id === selected.id) : undefined;
    }

    get searchResults() {
        const term = this.state.search.trim().toLowerCase();
        if (!term) {
            return [];
        }
        return this.seatedDesks
            .filter((desk) => desk.employee.name.toLowerCase().includes(term))
            .slice(0, 8);
    }

    async fetchOffice(officeId) {
        return this.orm.call("hr.work.location", "get_office_3d_data", [[officeId]]);
    }

    // ------------------------------------------------------------------
    // Renderer lifecycle
    // ------------------------------------------------------------------

    initRenderer() {
        const THREE = this.THREE;
        const viewport = this.viewportRef();
        const office = this.state.office;
        try {
            this.renderer = new THREE.WebGLRenderer({ antialias: true });
        } catch {
            this.state.webglError = true;
            return;
        }
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        viewport.append(this.renderer.domElement);
        this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
        this.officeScene = new OfficeScene(THREE, office);
        this.officeScene.setHandlesVisible(this.state.editMode);
        this.rig = new CameraRig(THREE, this.camera, {
            target: { x: office.width / 2, z: office.depth / 2 },
            radius: Math.max(office.width, office.depth) * INITIAL_DISTANCE,
        });
        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();
        this.floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        this.anchor = new THREE.Vector3();
        this.projected = new THREE.Vector3();
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(viewport);
        this.resize();
        this.bindEvents();
        this.renderer.setAnimationLoop((now) => this.renderFrame(now));
    }

    destroyRenderer() {
        if (!this.renderer) {
            return;
        }
        this.renderer.setAnimationLoop(null);
        this.resizeObserver.disconnect();
        this.unbindEvents();
        this.officeScene.dispose();
        this.renderer.dispose();
        this.renderer.domElement.remove();
        this.renderer = null;
    }

    async reloadOffice(officeId = this.state.office.id) {
        const office = await this.fetchOffice(officeId);
        this.destroyRenderer();
        this.state.selected = null;
        this.state.office = office;
        this.initRenderer();
    }

    resize() {
        const { clientWidth, clientHeight } = this.viewportRef();
        if (!clientWidth || !clientHeight) {
            return;
        }
        this.renderer.setSize(clientWidth, clientHeight);
        this.camera.aspect = clientWidth / clientHeight;
        this.camera.updateProjectionMatrix();
    }

    renderFrame(now) {
        this.rig.tick(now);
        this.renderer.render(this.officeScene.scene, this.camera);
        this.placeLabels();
    }

    placeLabels() {
        const labels = this.labelsRef();
        if (!labels) {
            return;
        }
        const { clientWidth, clientHeight } = this.viewportRef();
        for (const label of labels.children) {
            const deskId = Number(label.dataset.deskId);
            if (!this.officeScene.deskGroups.has(deskId)) {
                continue;
            }
            const anchor = this.officeScene.labelAnchor(deskId, this.anchor);
            const distance = this.camera.position.distanceTo(anchor);
            const point = this.projected.copy(anchor).project(this.camera);
            const visible = point.z < 1 && Math.abs(point.x) <= 1.1 && Math.abs(point.y) <= 1.1;
            label.style.display = visible ? "" : "none";
            if (visible) {
                const x = ((point.x + 1) / 2) * clientWidth;
                const y = ((1 - point.y) / 2) * clientHeight;
                const scale = Math.min(1, Math.max(0.75, LABEL_FULL_SIZE_DISTANCE / distance));
                label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${scale})`;
                label.style.zIndex = String(Math.round((1 - point.z) * 100000));
            }
        }
    }

    // ------------------------------------------------------------------
    // Pointer and keyboard
    // ------------------------------------------------------------------

    bindEvents() {
        const canvas = this.renderer.domElement;
        this.handlers = {
            pointerdown: (ev) => this.onPointerDown(ev),
            pointermove: (ev) => this.onPointerMove(ev),
            pointerup: (ev) => this.onPointerUp(ev),
            wheel: (ev) => {
                ev.preventDefault();
                this.rig.zoom(ev.deltaY);
            },
            contextmenu: (ev) => ev.preventDefault(),
        };
        for (const [name, handler] of Object.entries(this.handlers)) {
            canvas.addEventListener(name, handler, { passive: name !== "wheel" });
        }
        this.onKeyDown = (ev) => this.handleKeyDown(ev);
        window.addEventListener("keydown", this.onKeyDown);
    }

    unbindEvents() {
        const canvas = this.renderer.domElement;
        for (const [name, handler] of Object.entries(this.handlers)) {
            canvas.removeEventListener(name, handler);
        }
        window.removeEventListener("keydown", this.onKeyDown);
    }

    setPointer(ev) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.pointer.set(
            ((ev.clientX - rect.left) / rect.width) * 2 - 1,
            -((ev.clientY - rect.top) / rect.height) * 2 + 1
        );
        this.raycaster.setFromCamera(this.pointer, this.camera);
    }

    deskHitAtPointer(ev) {
        this.setPointer(ev);
        return this.raycaster.intersectObjects(this.officeScene.deskMeshes(), true)[0];
    }

    deskAtPointer(ev) {
        const hit = this.deskHitAtPointer(ev);
        return hit ? this.desks.find((desk) => desk.id === hit.object.userData.deskId) : null;
    }

    /**
     * What a press in edit mode grabs: a wall end, else a desk, else a wall. ``height``
     * is where it was grabbed, so the drag follows the pointer at that height.
     */
    editTargetAtPointer(ev) {
        this.setPointer(ev);
        const handle = this.raycaster.intersectObjects(this.officeScene.handleHitObjects())[0];
        if (handle) {
            const { wallId, end } = handle.object.userData;
            return { wall: this.walls.find((wall) => wall.id === wallId), end, height: handle.point.y };
        }
        const deskHit = this.deskHitAtPointer(ev);
        if (deskHit) {
            const desk = this.desks.find((desk) => desk.id === deskHit.object.userData.deskId);
            return { desk, height: deskHit.point.y };
        }
        const hit = this.raycaster.intersectObjects(this.officeScene.wallHitObjects())[0];
        if (hit) {
            return { wall: this.walls.find((wall) => wall.id === hit.object.userData.wallId), height: hit.point.y };
        }
        return {};
    }

    floorAtPointer(ev, height = 0) {
        this.setPointer(ev);
        this.floorPlane.constant = -height;
        return this.raycaster.ray.intersectPlane(this.floorPlane, new this.THREE.Vector3());
    }

    onPointerDown(ev) {
        const target = this.state.editMode ? this.editTargetAtPointer(ev) : { desk: this.deskAtPointer(ev) };
        this.drag = { x: ev.clientX, y: ev.clientY, moved: false, button: ev.button, ...target };
        if (this.state.editMode && ev.button === 0 && (target.desk || target.wall)) {
            this.drag.start = this.floorAtPointer(ev, target.height);
            if (target.desk) {
                this.drag.origin = { x: target.desk.x, y: target.desk.y };
                this.select("desk", target.desk.id);
            } else {
                const { x1, y1, x2, y2 } = target.wall;
                this.drag.origin = { x1, y1, x2, y2 };
                this.select("wall", target.wall.id);
            }
        }
        this.renderer.domElement.setPointerCapture(ev.pointerId);
    }

    get editDragging() {
        return this.state.editMode && this.drag.button === 0 && this.drag.start && (this.drag.desk || this.drag.wall);
    }

    snap(value, max) {
        return Math.min(max, Math.max(0, Math.round(value / SNAP) * SNAP));
    }

    dragObject(ev) {
        const floor = this.floorAtPointer(ev, this.drag.height);
        if (!floor) {
            return;
        }
        const { width, depth } = this.state.office;
        const { desk, wall, end, start, origin } = this.drag;
        const dx = floor.x - start.x;
        const dy = floor.z - start.z;
        if (desk) {
            desk.x = this.snap(origin.x + dx, width);
            desk.y = this.snap(origin.y + dy, depth);
            this.officeScene.updateDesk(desk, { selected: true });
            return;
        }
        if (end) {
            wall[`x${end}`] = this.snap(origin[`x${end}`] + dx, width);
            wall[`y${end}`] = this.snap(origin[`y${end}`] + dy, depth);
        } else {
            const shiftX = Math.round(dx / SNAP) * SNAP;
            const shiftY = Math.round(dy / SNAP) * SNAP;
            const clampedX = Math.min(width - Math.max(origin.x1, origin.x2), Math.max(-Math.min(origin.x1, origin.x2), shiftX));
            const clampedY = Math.min(depth - Math.max(origin.y1, origin.y2), Math.max(-Math.min(origin.y1, origin.y2), shiftY));
            Object.assign(wall, {
                x1: origin.x1 + clampedX,
                y1: origin.y1 + clampedY,
                x2: origin.x2 + clampedX,
                y2: origin.y2 + clampedY,
            });
        }
        this.officeScene.updateWall(wall, { selected: true });
    }

    onPointerMove(ev) {
        if (!this.drag) {
            return;
        }
        const dx = ev.clientX - this.drag.x;
        const dy = ev.clientY - this.drag.y;
        if (!this.drag.moved && Math.hypot(dx, dy) < CLICK_TOLERANCE) {
            return;
        }
        this.drag.moved = true;
        if (this.editDragging) {
            this.dragObject(ev);
            return;
        }
        this.drag.x = ev.clientX;
        this.drag.y = ev.clientY;
        if (this.drag.button === 2 || ev.shiftKey) {
            this.rig.pan(dx, dy);
        } else {
            this.rig.rotate(dx, dy);
        }
    }

    onPointerUp(ev) {
        const drag = this.drag;
        this.drag = null;
        if (!drag) {
            return;
        }
        if (drag.moved) {
            if (this.state.editMode && drag.button === 0 && drag.start) {
                if (drag.desk) {
                    this.saveDesk(drag.desk, { pos_x: drag.desk.x, pos_y: drag.desk.y });
                } else if (drag.wall) {
                    const { x1, y1, x2, y2 } = drag.wall;
                    this.saveWall(drag.wall, { x1, y1, x2, y2 });
                }
            }
            return;
        }
        if (this.state.editMode) {
            if (drag.desk) {
                this.select("desk", drag.desk.id);
            } else if (drag.wall) {
                this.select("wall", drag.wall.id);
            } else {
                this.select(null);
            }
        } else if (drag.desk?.employee) {
            this.openEmployee(drag.desk.employee.id);
        }
    }

    handleKeyDown(ev) {
        if (!this.state.editMode || !this.state.selected || ev.target.closest("input, select, textarea")) {
            return;
        }
        const key = ev.key.toLowerCase();
        if ((key === "q" || key === "e") && this.selectedDesk) {
            this.rotateSelected(key === "q" ? -ROTATE_STEP : ROTATE_STEP);
        } else if (key === "delete") {
            this.deleteSelected();
        }
    }

    // ------------------------------------------------------------------
    // Actions
    // ------------------------------------------------------------------

    async onOfficeChange(ev) {
        await this.reloadOffice(Number(ev.target.value));
    }

    openEmployee(employeeId) {
        this.action.doAction({
            type: "ir.actions.act_window",
            res_model: "hr.employee.public",
            res_id: employeeId,
            views: [[false, "form"]],
        });
    }

    onSearchInput(ev) {
        this.state.search = ev.target.value;
    }

    focusDesk(desk) {
        this.state.search = "";
        this.state.focusedDeskId = desk.id;
        this.rig.flyTo({ x: desk.x, z: desk.y });
        clearTimeout(this.focusTimeout);
        this.focusTimeout = setTimeout(() => (this.state.focusedDeskId = null), 2500);
    }

    onSearchKeydown(ev) {
        if (ev.key === "Enter" && this.searchResults.length) {
            this.focusDesk(this.searchResults[0]);
        }
    }

    async toggleEditMode() {
        this.state.editMode = !this.state.editMode;
        if (this.state.editMode && !this.state.employees.length) {
            this.state.employees = await this.orm.searchRead("hr.employee", [], ["id", "name"], {
                order: "name",
            });
        }
        this.officeScene?.setHandlesVisible(this.state.editMode);
        if (!this.state.editMode) {
            this.select(null);
        }
    }

    select(type, id = null) {
        const [previousDesk, previousWall] = [this.selectedDesk, this.selectedWall];
        this.state.selected = type ? { type, id } : null;
        if (previousDesk) {
            this.officeScene.updateDesk(previousDesk);
        }
        if (previousWall) {
            this.officeScene.updateWall(previousWall);
        }
        if (this.selectedDesk) {
            this.officeScene.updateDesk(this.selectedDesk, { selected: true });
        }
        if (this.selectedWall) {
            this.officeScene.updateWall(this.selectedWall, { selected: true });
        }
    }

    rotateSelected(step) {
        const desk = this.selectedDesk;
        desk.rotation = (((desk.rotation + step) % 360) + 360) % 360;
        this.officeScene.updateDesk(desk, { selected: true });
        this.saveDesk(desk, { rotation: desk.rotation });
    }

    async saveDesk(desk, values) {
        try {
            await this.orm.write("hr.office.desk", [desk.id], values);
        } catch (error) {
            this.notifyError(error);
            await this.reloadOffice();
        }
    }

    async saveWall(wall, values) {
        try {
            await this.orm.write("hr.office.wall", [wall.id], values);
        } catch (error) {
            this.notifyError(error);
            await this.reloadOffice();
        }
    }

    async addDesk() {
        const { width, depth } = this.state.office;
        try {
            const [deskId] = await this.orm.create("hr.office.desk", [
                {
                    work_location_id: this.state.office.id,
                    name: _t("Desk %s", this.desks.length + 1),
                    pos_x: Math.round(width / 2 / SNAP) * SNAP,
                    pos_y: Math.round(depth / 2 / SNAP) * SNAP,
                },
            ]);
            await this.reloadOffice();
            this.select("desk", deskId);
        } catch (error) {
            this.notifyError(error);
        }
    }

    async addWall() {
        const { width, depth } = this.state.office;
        const length = Math.min(NEW_WALL_LENGTH, width);
        const x1 = Math.round((width - length) / 2 / SNAP) * SNAP;
        const y = Math.round(depth / 2 / SNAP) * SNAP;
        try {
            const [wallId] = await this.orm.create("hr.office.wall", [
                { work_location_id: this.state.office.id, x1, y1: y, x2: x1 + length, y2: y },
            ]);
            await this.reloadOffice();
            this.select("wall", wallId);
        } catch (error) {
            this.notifyError(error);
        }
    }

    async deleteSelected() {
        const { type, id } = this.state.selected;
        try {
            await this.orm.unlink(type === "desk" ? "hr.office.desk" : "hr.office.wall", [id]);
        } catch (error) {
            this.notifyError(error);
        }
        await this.reloadOffice();
    }

    async onAssignEmployee(ev) {
        const desk = this.selectedDesk;
        const employeeId = Number(ev.target.value) || false;
        try {
            await this.orm.write("hr.office.desk", [desk.id], { employee_id: employeeId });
        } catch (error) {
            this.notifyError(error);
        }
        await this.reloadOffice();
        this.select("desk", desk.id);
    }

    notifyError(error) {
        this.notification.add(error.data?.message || error.message || String(error), {
            type: "danger",
            title: _t("The change could not be saved"),
        });
    }
}

registry.category("actions").add("hr_office_3d.office_view", Office3D);
