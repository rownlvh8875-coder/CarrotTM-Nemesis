// Cars drive with their lights on at night: a weak red shine behind those ahead, a warm one before
// those that come towards us. Only on cars that are seen; it says nothing about their brakes.
import { Ts as Instances, bl as Plane, Vo as Basic, q as Matrix, ui as Quaternion, W as Vector, J as Color } from "./three-runtime.js";

import {gradeSlices} from "./live-depth.mjs";
const most = 16;

/** Light on the road beside one car: colour and strength, or null. */
export function carLight(car) {
  if (car.rangeOnly || car.handoff || car.observation?.lost || !(car.opacity > .02)) return null;
  const coming = car.oncoming ?? car.vAbs < -2;
  // A parked car is dark.
  if (!coming && !car.lead && !(Math.abs(car.vAbs) > 1)) return null;
  return { coming, strength: car.opacity * (coming ? .34 : .2) };
}

export class NightLights {
  constructor(scene, map, place) {
    const plane = new Plane(1, 1, 1, gradeSlices(11*1.58));
    plane.rotateX(-Math.PI / 2);
    this.mesh = new Instances(plane, new Basic({ map, color: 0xffffff, blending: 2, transparent: true, depthWrite: false }), most);
    this.wet = {value:0};
    this.mesh.material.onBeforeCompile = shader=>{
      shader.uniforms.reflectionWet=this.wet;
      shader.fragmentShader=shader.fragmentShader
        .replace("#include <common>","#include <common>\nuniform float reflectionWet;")
        .replace("#include <map_fragment>","#include <map_fragment>\n#ifdef USE_MAP\nfloat side=abs(vMapUv.x-.5); float strip=1.-smoothstep(.018,.17,abs(side-.17)); float pairLight = smoothstep(.25,.7,vColor.g/max(.001,vColor.r)); float soft=1.-smoothstep(.015,.085,fwidth(vMapUv.y)); float streak=1.-smoothstep(.012,.14,abs(side-.16)+.035*abs(vMapUv.y-.52)); diffuseColor.a *= mix(mix(1.,.56+.76*strip,pairLight),.38+.98*strip+soft*.17*streak,reflectionWet);\n#endif");
    };
    this.mesh.setColorAt(0, new Color(0, 0, 0));
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2.5;
    scene.add(this.mesh);
    this.place = place;
    this.level = 0;
    this.parts = [new Matrix(), new Vector(), new Quaternion(), new Vector(), new Vector(0, 1, 0), new Color()];
  }

  update(cars, night, dt, wet=0) {
    wet=Number.isFinite(wet) ? Math.max(0,Math.min(1,wet)) : 0;
    this.level += ((night ? 1 : 0) - this.level) * Math.min(1, dt * 3);
    let n = 0;
    this.wet.value=Math.max(0,Math.min(1,wet || 0));
    if (this.level > .02) for (const car of cars) {
      const light = n < most && carLight(car);
      if (!light) continue;
      const [matrix, at, turn, size, up, colour] = this.parts;
      const span=car.vehicleType==="bike"?.46:
        car.vehicleType==="bus" || car.vehicleType==="heavy"?1.16:1;
      const length=(light.coming ? 11 : 5.5)*(1+.58*wet);
      // Clip the pool before it washes over the viewer in a short queue.
      const long=car.lead && !light.coming && Number.isFinite(car.xf) ?
        Math.min(length,Math.max(.9,car.xf*1.05)) : length;
      turn.setFromAxisAngle(up, car.lightYaw ?? car.yaw ?? 0);
      // On our side of the near bumper.
      at.set(0, 0, long * .36).applyQuaternion(turn);
      const x = at.x, z = at.z;
      this.place(car.xf, car.yl, at);
      at.x += x; at.z += z; at.y = .033;
      this.mesh.setMatrixAt(n, matrix.compose(at, turn, size.set(span*(light.coming ? 4.6 : 3.4)*(1-.24*wet), 1, long)));
      colour.setRGB(1, light.coming ? .86 : .07, light.coming ? .62 : .04).multiplyScalar(light.strength * this.level * (1+.16*wet));
      this.mesh.setColorAt(n++, colour);
    }
    this.mesh.visible = n > 0;
    this.mesh.count = n;
    if (!n) return;
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
  }
}
