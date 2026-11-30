export const PRESENCE_COLORS = {
    present: 0x2fa36b,
    absent: 0xe6a23c,
    out_of_working_hour: 0x9aa0a6,
};
const EMPTY_CHAIR_COLOR = 0xd5d8dc;
const DESK_TOP_COLOR = 0xc8a27a;
const SELECTED_COLOR = 0x3b82f6;
const WALL_HEIGHT = 2.6;
const WALL_THICKNESS = 0.15;
const WALL_COLOR = 0xfafafa;
const HANDLE_RADIUS = 0.22;
const DESK_WIDTH = 1.4;
const DESK_DEPTH = 0.75;
const DESK_HEIGHT = 0.74;
export const CHAIR_OFFSET = 0.6;
export const LABEL_HEIGHT = 1.45;

/**
 * Builds and updates the three.js scene of an office. Odoo's x/y on the floor are three's x/z.
 */
export class OfficeScene {
    constructor(THREE, office) {
        this.THREE = THREE;
        this.office = office;
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xeef1f5);
        this.deskGroups = new Map();
        this.wallMeshes = new Map();
        this.wallHandles = new Map();
        this.handlesVisible = false;
        this.disposables = [];
        this.geometries = {
            top: this._keep(new THREE.BoxGeometry(DESK_WIDTH, 0.05, DESK_DEPTH)),
            leg: this._keep(new THREE.BoxGeometry(0.05, DESK_HEIGHT, 0.05)),
            seat: this._keep(new THREE.BoxGeometry(0.48, 0.08, 0.48)),
            back: this._keep(new THREE.BoxGeometry(0.48, 0.5, 0.06)),
            post: this._keep(new THREE.CylinderGeometry(0.03, 0.03, 0.42)),
            wall: this._keep(new THREE.BoxGeometry(1, WALL_HEIGHT, WALL_THICKNESS)),
            handle: this._keep(new THREE.SphereGeometry(HANDLE_RADIUS, 20, 12)),
        };
        this.materials = {
            top: this._keep(new THREE.MeshStandardMaterial({ color: DESK_TOP_COLOR, roughness: 0.7 })),
            metal: this._keep(new THREE.MeshStandardMaterial({ color: 0x55595f, metalness: 0.6, roughness: 0.4 })),
            handle: this._keep(new THREE.MeshStandardMaterial({ color: SELECTED_COLOR, roughness: 0.4 })),
        };
        this._buildLights();
        this._buildFloor();
        for (const wall of office.walls) {
            this.addWall(wall);
        }
        for (const desk of office.desks) {
            this.addDesk(desk);
        }
    }

    _keep(resource) {
        this.disposables.push(resource);
        return resource;
    }

    _buildLights() {
        const THREE = this.THREE;
        this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb0b4ba, 1.6));
        const sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(this.office.width * 0.3, 18, this.office.depth * 1.2);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        const span = Math.max(this.office.width, this.office.depth);
        Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
        sun.target.position.set(this.office.width / 2, 0, this.office.depth / 2);
        this.scene.add(sun, sun.target);
    }

    _buildFloor() {
        const THREE = this.THREE;
        const { width, depth } = this.office;
        const floor = new THREE.Mesh(
            this._keep(new THREE.PlaneGeometry(width, depth)),
            this._keep(new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 1 }))
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(width / 2, 0, depth / 2);
        floor.receiveShadow = true;
        this.floor = floor;
        this.scene.add(floor);
        this.scene.add(this._lines(this._gridPoints(width, depth), 0xc3c9d1));
        const corners = [[0, 0], [width, 0], [width, depth], [0, depth], [0, 0]];
        const outline = corners.slice(1).flatMap(([x, z], i) => [...corners[i], x, z]);
        this.scene.add(this._lines(outline, 0x8a9099));
    }

    /**
     * Segments of a 1 m grid covering exactly the floor, as flat [x1, z1, x2, z2, ...].
     */
    _gridPoints(width, depth) {
        const points = [];
        for (let x = 1; x < width; x++) {
            points.push(x, 0, x, depth);
        }
        for (let z = 1; z < depth; z++) {
            points.push(0, z, width, z);
        }
        return points;
    }

    _lines(points, color) {
        const THREE = this.THREE;
        const positions = [];
        for (let i = 0; i < points.length; i += 2) {
            positions.push(points[i], 0.003, points[i + 1]);
        }
        const geometry = this._keep(new THREE.BufferGeometry());
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        return new THREE.LineSegments(geometry, this._keep(new THREE.LineBasicMaterial({ color })));
    }

    addWall(wall) {
        const THREE = this.THREE;
        const material = this._keep(new THREE.MeshStandardMaterial({ color: WALL_COLOR, roughness: 0.9 }));
        const mesh = new THREE.Mesh(this.geometries.wall, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.wallId = wall.id;
        const handles = [1, 2].map((end) => {
            const handle = new THREE.Mesh(this.geometries.handle, this.materials.handle);
            handle.userData = { wallId: wall.id, end };
            handle.visible = this.handlesVisible;
            this.scene.add(handle);
            return handle;
        });
        this.scene.add(mesh);
        this.wallMeshes.set(wall.id, mesh);
        this.wallHandles.set(wall.id, handles);
        this.updateWall(wall);
        return mesh;
    }

    updateWall({ id, x1, y1, x2, y2 }, { selected = false } = {}) {
        const mesh = this.wallMeshes.get(id);
        const length = Math.hypot(x2 - x1, y2 - y1);
        mesh.visible = length > 0;
        mesh.scale.x = length + WALL_THICKNESS;
        mesh.position.set((x1 + x2) / 2, WALL_HEIGHT / 2, (y1 + y2) / 2);
        mesh.rotation.y = -Math.atan2(y2 - y1, x2 - x1);
        mesh.material.color.setHex(selected ? SELECTED_COLOR : WALL_COLOR);
        const [start, end] = this.wallHandles.get(id);
        start.position.set(x1, WALL_HEIGHT + HANDLE_RADIUS, y1);
        end.position.set(x2, WALL_HEIGHT + HANDLE_RADIUS, y2);
    }

    removeWall(wallId) {
        this.scene.remove(this.wallMeshes.get(wallId), ...this.wallHandles.get(wallId));
        this.wallMeshes.delete(wallId);
        this.wallHandles.delete(wallId);
    }

    setHandlesVisible(visible) {
        this.handlesVisible = visible;
        for (const handles of this.wallHandles.values()) {
            for (const handle of handles) {
                handle.visible = visible;
            }
        }
    }

    wallHitObjects() {
        return [...this.wallMeshes.values()];
    }

    handleHitObjects() {
        return this.handlesVisible ? [...this.wallHandles.values()].flat() : [];
    }

    addDesk(desk) {
        const THREE = this.THREE;
        const group = new THREE.Group();
        group.userData.deskId = desk.id;
        const top = new THREE.Mesh(this.geometries.top, this.materials.top);
        top.position.y = DESK_HEIGHT;
        group.add(top);
        for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const leg = new THREE.Mesh(this.geometries.leg, this.materials.metal);
            leg.position.set(lx * (DESK_WIDTH / 2 - 0.06), DESK_HEIGHT / 2, lz * (DESK_DEPTH / 2 - 0.06));
            group.add(leg);
        }
        const chairMaterial = this._keep(new THREE.MeshStandardMaterial({ roughness: 0.6 }));
        const seat = new THREE.Mesh(this.geometries.seat, chairMaterial);
        seat.position.set(0, 0.46, CHAIR_OFFSET);
        const back = new THREE.Mesh(this.geometries.back, chairMaterial);
        back.position.set(0, 0.75, CHAIR_OFFSET + 0.22);
        const post = new THREE.Mesh(this.geometries.post, this.materials.metal);
        post.position.set(0, 0.21, CHAIR_OFFSET);
        group.add(seat, back, post);
        group.traverse((mesh) => {
            mesh.castShadow = true;
            mesh.userData.deskId = desk.id;
        });
        group.userData.chairMaterial = chairMaterial;
        this.scene.add(group);
        this.deskGroups.set(desk.id, group);
        this.updateDesk(desk);
        return group;
    }

    updateDesk(desk, { selected = false } = {}) {
        const group = this.deskGroups.get(desk.id);
        group.position.set(desk.x, 0, desk.y);
        group.rotation.y = -this.THREE.MathUtils.degToRad(desk.rotation);
        const presence = desk.employee && desk.employee.presence;
        const color = selected ? SELECTED_COLOR : PRESENCE_COLORS[presence] ?? EMPTY_CHAIR_COLOR;
        group.userData.chairMaterial.color.setHex(color);
    }

    removeDesk(deskId) {
        const group = this.deskGroups.get(deskId);
        if (group) {
            this.scene.remove(group);
            this.deskGroups.delete(deskId);
        }
    }

    labelAnchor(deskId, target) {
        const group = this.deskGroups.get(deskId);
        target.set(0, LABEL_HEIGHT, CHAIR_OFFSET);
        return group.localToWorld(target);
    }

    deskMeshes() {
        return [...this.deskGroups.values()];
    }

    dispose() {
        for (const resource of this.disposables) {
            resource.dispose();
        }
        this.disposables = [];
        this.deskGroups.clear();
        this.wallMeshes.clear();
        this.wallHandles.clear();
    }
}
