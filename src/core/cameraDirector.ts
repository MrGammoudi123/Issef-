/**
 * Orbital camera poses with eased transitions. Transitions interpolate the look-at point,
 * angles and distance (never a straight line through the flowers).
 */
import * as THREE from "three";

export interface Pose {
  target: THREE.Vector3;
  az: number;
  el: number;
  dist: number;
  /** moves the subject on screen, as a fraction of the viewport (+y = up, +x = right) */
  sx: number;
  sy: number;
}

export type Shot = (t: number) => Pose;

const clone = (p: Pose): Pose => ({ ...p, target: p.target.clone() });
const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export class CameraDirector {
  pose: Pose = { target: new THREE.Vector3(), az: 0, el: 0, dist: 20, sx: 0, sy: 0 };
  private from = clone(this.pose);
  private shot: Shot = () => this.from;
  private t = 0;
  private dur = 1;
  private lift = 0;
  /** user offsets (drag / pinch) */
  user = { az: 0, el: 0, zoom: 1 };
  private smooth = { az: 0, el: 0, zoom: 1 };
  /** 0..1 flash used instead of travel in reduced-motion mode */
  dim = 1;
  reduced = false;

  go(shot: Shot, duration = 3, lift = 0) {
    this.from = clone(this.pose);
    this.shot = shot;
    this.t = 0;
    this.dur = Math.max(0.001, duration);
    this.lift = lift;
    if (this.reduced) {
      this.dur = 0.001;
      this.dim = 0;
    }
  }

  resetUser() {
    this.user.az = this.user.el = 0;
    this.user.zoom = 1;
  }

  update(dt: number, storyDt: number, camera: THREE.PerspectiveCamera, time: number, width: number, height: number) {
    this.t += storyDt;
    this.dim = Math.min(1, this.dim + dt * 1.6);
    const k = ease(Math.min(1, this.t / this.dur));
    const to = this.shot(this.reduced ? 0 : this.t);
    const p = this.pose;
    const l = THREE.MathUtils.lerp;
    p.target.lerpVectors(this.from.target, to.target, k);
    p.az = l(this.from.az, to.az, k);
    p.el = l(this.from.el, to.el, k);
    p.dist = Math.exp(l(Math.log(this.from.dist), Math.log(to.dist), k)) + Math.sin(Math.PI * k) * this.lift;
    p.sx = l(this.from.sx, to.sx, k);
    p.sy = l(this.from.sy, to.sy, k);

    const s = this.smooth,
      a = 1 - Math.exp(-6 * dt);
    s.az += (this.user.az - s.az) * a;
    s.el += (this.user.el - s.el) * a;
    s.zoom += (this.user.zoom - s.zoom) * a;

    const breathe = this.reduced ? 0 : 1;
    const az = p.az + s.az + Math.sin(time * 0.17) * 0.014 * breathe;
    const el = THREE.MathUtils.clamp(p.el + s.el + Math.sin(time * 0.23) * 0.007 * breathe, -0.5, 1.25);
    const d = p.dist * s.zoom;
    camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d).add(p.target);
    camera.lookAt(p.target);
    camera.setViewOffset(width, height, -p.sx * width, p.sy * height, width, height);
    camera.updateMatrixWorld();
    return d;
  }
}
