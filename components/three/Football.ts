import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { animate } from "motion/react";

export const FOOTBALL = "football";

// Units are scene units (the monolith is ~10 tall) and seconds.
const GRAVITY = 9;
const KICK_LIFT = 3.2; // upward speed of a hop
const KICK_SPIN = 7; // rad/s of tumble while it's in the air
const BOUNCE = 0.5; // share of vertical speed kept on each ground bounce
const WALL_BOUNCE = 0.6; // share of speed into an obstacle kept when bouncing off it
const ROLL_FRICTION = 1.1; // per second, exponential
const AIR_DRAG = 0.15;
const REST_SPEED = 0.04;
const FALL_LIMIT = 6; // how far below its start it can fall before it respawns
const RESPAWN_DELAY = 0.6;
const MAX_STEP = 1 / 30;

/** A vertical cylinder in scene space; the ball passes if it's fully above `top` or below `bottom`. */
type Post = { x: number; z: number; radius: number; top: number; bottom: number };
/** The monolith footprint, axis aligned in scene space (it only rests at quarter turns). */
type Block = { min: THREE.Vector2; max: THREE.Vector2; top: number };

const OBSTACLE = /^(small-rock|Holder|Sideboard)/;

const toLocalBox = (scene: THREE.Object3D, obj: THREE.Object3D) => {
  const world = new THREE.Box3().setFromObject(obj);
  const inverse = scene.matrixWorld.clone().invert();
  return world.applyMatrix4(inverse);
};

const findObstacles = (scene: THREE.Object3D) => {
  scene.updateMatrixWorld(true);
  const posts: Post[] = [];
  let block: Block | null = null;
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.name === "Monolith") {
      const box = toLocalBox(scene, obj);
      block = {
        min: new THREE.Vector2(box.min.x, box.min.z),
        max: new THREE.Vector2(box.max.x, box.max.z),
        top: box.max.y,
      };
    } else if (OBSTACLE.test(obj.name)) {
      const box = toLocalBox(scene, obj);
      const size = box.getSize(new THREE.Vector3());
      posts.push({
        x: (box.min.x + box.max.x) / 2,
        z: (box.min.z + box.max.z) / 2,
        // Rocks are lumpy; a slightly tighter circle than their box feels right.
        radius: Math.max(size.x, size.z) * 0.42,
        top: box.max.y,
        bottom: box.min.y,
      });
    }
  });
  return { posts, block: block as Block | null };
};

type Ball = {
  velocity: THREE.Vector3;
  spin: THREE.Vector3; // angular velocity, rad/s, scene space
  awake: boolean;
  respawnAt: number | null;
};

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const tmp = new THREE.Vector3();
const dq = new THREE.Quaternion();

type Rig = {
  ball: THREE.Mesh;
  home: { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number };
  radius: number;
  landscape: THREE.Object3D | null;
  obstacles: ReturnType<typeof findObstacles> | null;
};

const raycaster = new THREE.Raycaster();

const groundAt = (scene: THREE.Object3D, rig: Rig, x: number, z: number) => {
  if (!rig.landscape) return rig.home.position.y - rig.radius;
  raycaster.set(scene.localToWorld(tmp.set(x, 50, z)), DOWN);
  const [hit] = raycaster.intersectObject(rig.landscape, false);
  return hit ? scene.worldToLocal(hit.point).y : -Infinity;
};

const respawn = (rig: Rig) => {
  const { ball, home } = rig;
  ball.position.copy(home.position);
  ball.quaternion.copy(home.quaternion);
  ball.visible = true;
  ball.scale.setScalar(0);
  animate(0, home.scale, {
    type: "spring",
    bounce: 0.4,
    duration: 0.6,
    onUpdate: (v) => ball.scale.setScalar(v),
  });
};

const settle = (s: Ball) => {
  s.awake = false;
  s.velocity.set(0, 0, 0);
  s.spin.set(0, 0, 0);
};

/** One physics step for an awake ball. Returns true if it fell off the island. */
const step = (scene: THREE.Object3D, rig: Rig, s: Ball, dt: number) => {
  const { ball, radius } = rig;
  const p = ball.position;
  const v = s.velocity;

  v.y -= GRAVITY * dt;
  v.multiplyScalar(Math.exp(-AIR_DRAG * dt));
  p.addScaledVector(v, dt);

  // Ground: bounce, then roll with friction once the bounces die out.
  const ground = groundAt(scene, rig, p.x, p.z);
  let grounded = false;
  if (p.y - radius <= ground) {
    p.y = ground + radius;
    if (v.y < 0) v.y = -v.y * BOUNCE;
    if (v.y < 0.5) v.y = 0;
    grounded = true;
    const keep = Math.exp(-ROLL_FRICTION * dt);
    v.x *= keep;
    v.z *= keep;
  }

  // Obstacles: push out of anything it's inside, and reflect the part of the velocity going in.
  const bottom = p.y - radius;
  const bounceOff = (nx: number, nz: number, depth: number) => {
    p.x += nx * depth;
    p.z += nz * depth;
    const into = v.x * nx + v.z * nz;
    if (into < 0) {
      v.x -= (1 + WALL_BOUNCE) * into * nx;
      v.z -= (1 + WALL_BOUNCE) * into * nz;
    }
  };
  const { posts = [], block = null } = rig.obstacles ?? {};
  posts.forEach((post) => {
    if (bottom > post.top || p.y + radius < post.bottom) return;
    const dx = p.x - post.x;
    const dz = p.z - post.z;
    const dist = Math.hypot(dx, dz);
    const reach = post.radius + radius;
    if (dist >= reach || dist === 0) return;
    bounceOff(dx / dist, dz / dist, reach - dist);
  });
  if (block && bottom < block.top) {
    const cx = THREE.MathUtils.clamp(p.x, block.min.x, block.max.x);
    const cz = THREE.MathUtils.clamp(p.z, block.min.y, block.max.y);
    const dx = p.x - cx;
    const dz = p.z - cz;
    const dist = Math.hypot(dx, dz);
    if (dist < radius && dist > 0) bounceOff(dx / dist, dz / dist, radius - dist);
  }

  // Spin: rolling on the ground matches its speed; in the air it keeps what it had.
  if (grounded) s.spin.crossVectors(UP, tmp.set(v.x, 0, v.z)).divideScalar(radius);
  const angle = s.spin.length() * dt;
  if (angle > 0) ball.quaternion.premultiply(dq.setFromAxisAngle(tmp.copy(s.spin).normalize(), angle));

  if (p.y < rig.home.position.y - FALL_LIMIT) return true;
  if (grounded && v.y === 0 && Math.hypot(v.x, v.z) < REST_SPEED) settle(s);
  return false;
};

/**
 * Football that hops on its spot: `kick` (given the click point, in scene space) bounces it straight up,
 * tumbling away from the click, and it bounces on the landscape until it settles back where it started.
 */
export const useFootball = (scene: THREE.Object3D, enabled: boolean) => {
  const rig = useRef<Rig | null>(null);
  const state = useRef<Ball>({
    velocity: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    awake: false,
    respawnAt: null,
  });

  // Start from its spot every time the view opens, and put it back when the view closes.
  useEffect(() => {
    const ball = scene.getObjectByName(FOOTBALL);
    if (!(ball instanceof THREE.Mesh)) return;
    ball.geometry.computeBoundingSphere();
    const home = {
      position: ball.position.clone(),
      quaternion: ball.quaternion.clone(),
      scale: ball.scale.x,
    };
    rig.current = {
      ball,
      home,
      radius: ball.geometry.boundingSphere!.radius * home.scale,
      landscape: scene.getObjectByName("Landscape") ?? null,
      obstacles: null,
    };
    const s = state.current;
    return () => {
      ball.position.copy(home.position);
      ball.quaternion.copy(home.quaternion);
      ball.visible = true;
      settle(s);
      s.respawnAt = null;
      rig.current = null;
    };
  }, [scene]);

  const kick = (from: THREE.Vector3) => {
    const r = rig.current;
    const s = state.current;
    if (!r || !enabled || s.respawnAt !== null) return;
    // Measured on the first kick, once the build has put everything in place.
    r.obstacles ??= findObstacles(scene);
    // It hops straight up on its spot (no sideways push, so it can't roll off the island), tumbling as
    // if flicked from where it was clicked, then bounces a few times and settles where it started.
    const dir = r.ball.position.clone().sub(from).setY(0);
    if (dir.lengthSq() < 1e-6) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    dir.normalize();
    s.velocity.set(0, Math.max(s.velocity.y, 0) + KICK_LIFT * (0.85 + Math.random() * 0.3), 0);
    s.spin.crossVectors(UP, dir).multiplyScalar(KICK_SPIN * (0.8 + Math.random() * 0.4));
    s.awake = true;
  };

  useFrame(({ clock }, delta) => {
    const r = rig.current;
    const s = state.current;
    if (!r) return;
    if (s.respawnAt !== null) {
      if (clock.elapsedTime < s.respawnAt) return;
      s.respawnAt = null;
      respawn(r);
      return;
    }
    if (!s.awake) return;
    if (step(scene, r, s, Math.min(delta, MAX_STEP))) {
      settle(s);
      r.ball.visible = false;
      s.respawnAt = clock.elapsedTime + RESPAWN_DELAY;
    }
  });

  return kick;
};
