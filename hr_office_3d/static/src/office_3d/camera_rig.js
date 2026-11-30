const MIN_RADIUS = 3;
const MAX_RADIUS = 80;
const MIN_PHI = 0.15;
const MAX_PHI = Math.PI / 2 - 0.05;

function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Orbit camera around a target on the floor: rotate, pan, zoom and fly to a point.
 */
export class CameraRig {
    constructor(THREE, camera, { target, radius }) {
        this.THREE = THREE;
        this.camera = camera;
        this.target = new THREE.Vector3(target.x, 0, target.z);
        this.radius = radius;
        this.theta = Math.PI / 5;
        this.phi = 0.9;
        this.flight = null;
        this.update();
    }

    rotate(dx, dy) {
        this.flight = null;
        this.theta -= dx * 0.008;
        this.phi = Math.min(MAX_PHI, Math.max(MIN_PHI, this.phi - dy * 0.008));
        this.update();
    }

    pan(dx, dy) {
        this.flight = null;
        const scale = this.radius * 0.0015;
        const right = new this.THREE.Vector3(Math.cos(this.theta), 0, -Math.sin(this.theta));
        const forward = new this.THREE.Vector3(Math.sin(this.theta), 0, Math.cos(this.theta));
        this.target.addScaledVector(right, -dx * scale);
        this.target.addScaledVector(forward, -dy * scale);
        this.update();
    }

    zoom(deltaY) {
        this.flight = null;
        this.radius = Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, this.radius * Math.exp(deltaY * 0.001)));
        this.update();
    }

    flyTo(point, radius = 6, duration = 700) {
        this.flight = {
            start: performance.now(),
            duration,
            fromTarget: this.target.clone(),
            toTarget: new this.THREE.Vector3(point.x, 0, point.z),
            fromRadius: this.radius,
            toRadius: radius,
        };
    }

    tick(now) {
        if (!this.flight) {
            return;
        }
        const { start, duration, fromTarget, toTarget, fromRadius, toRadius } = this.flight;
        const t = Math.min(1, (now - start) / duration);
        const k = easeInOut(t);
        this.target.lerpVectors(fromTarget, toTarget, k);
        this.radius = fromRadius + (toRadius - fromRadius) * k;
        if (t === 1) {
            this.flight = null;
        }
        this.update();
    }

    update() {
        const { target, radius, phi, theta } = this;
        this.camera.position.set(
            target.x + radius * Math.sin(phi) * Math.sin(theta),
            target.y + radius * Math.cos(phi),
            target.z + radius * Math.sin(phi) * Math.cos(theta)
        );
        this.camera.lookAt(target);
    }
}
