// Vehicle visual rig helpers. Wheel meshes are kept in their original car-local positions.
import * as THREE from "three/webgpu";

export function logCarHierarchy(root) {
  console.groupCollapsed("[Vehicle] Imported GLB hierarchy");
  root.traverse(object => {
    const depth = (() => { let n=0, p=object.parent; while(p && p!==root){n++;p=p.parent;} return n; })();
    console.log("  ".repeat(depth) + (object.name || "(unnamed)") + " [" + object.type + "]", {
      position: object.position.toArray(),
      scale: object.scale.toArray(),
      children: object.children.length,
      geometry: object.isMesh ? object.geometry?.type : undefined
    });
  });
  console.groupEnd();
}

export function createWheelRig({ mesh, center, front, parent }) {
  const steeringPivot = front ? new THREE.Group() : null;
  const spinPivot = new THREE.Group();
  const anchor = steeringPivot || spinPivot;
  anchor.position.copy(center);
  if (steeringPivot) {
    steeringPivot.name = front ? "FrontWheelSteeringPivot" : "WheelSpinPivot";
    parent.add(steeringPivot);
    steeringPivot.add(spinPivot);
    spinPivot.position.set(0,0,0);
  } else {
    spinPivot.name = "RearWheelSpinPivot";
    parent.add(spinPivot);
  }
  spinPivot.add(mesh);
  mesh.position.set(0,0,0);
  mesh.updateMatrixWorld(true);

  const p = mesh.geometry?.attributes?.position;
  let radius = 0;
  if (p) {
    const rotated = new THREE.Vector3();
    for (let i=0; i<p.count; i++) {
      rotated.set(p.getX(i),p.getY(i),p.getZ(i)).applyQuaternion(mesh.quaternion);
      radius=Math.max(radius,Math.hypot(rotated.y,rotated.z));
    }
  }
  if (!(radius > 0.05 && radius < 1.5)) {
    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3());
    radius = Math.max(size.y,size.z)*0.5;
  }
  return { steeringPivot, spinPivot, pivot: anchor, front, radius, steerAngle: 0 };
}

export function updateWheelRigs(wheels, signedSpeed, delta, steeringInput, brakeInput, slipIntensity, maxSteerAngle, gasInput=false) {
  const speedAbs = Math.abs(signedSpeed);
  const speedSteerScale = THREE.MathUtils.clamp(1 - speedAbs / 105, 0.48, 1);
  const targetSteer = steeringInput * Math.min(maxSteerAngle, Math.PI/6) * speedSteerScale;
  const brakeLock = brakeInput && speedAbs > 7 ? THREE.MathUtils.clamp((speedAbs-7)/22,0,0.82) : 0;
  const slipSpin = gasInput ? 1 + slipIntensity * 0.12 : 1;
  const rollingSpeed = signedSpeed * slipSpin * (1-brakeLock);
  for (const wheel of wheels) {
    if (wheel.front && wheel.steeringPivot) {
      wheel.steerAngle = THREE.MathUtils.damp(wheel.steerAngle,targetSteer,11,delta);
      wheel.steeringPivot.rotation.y = wheel.steerAngle;
    }
    const spinPivot=wheel.spinPivot || wheel.pivot;
    if (spinPivot && wheel.radius > 0.05) spinPivot.rotation.x -= rollingSpeed * delta / wheel.radius;
  }
}
