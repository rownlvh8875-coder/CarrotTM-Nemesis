// A wet road mirrors the car in front. The detector then draws its box down
// into the reflection, so the box no longer stands where the radar says the
// wheels are, and the stretched crop looks like a lorry. Display only.
const contact = 1.55;   // metres from the camera's horizon line down to the tyres
const slack = .16;      // ordinary error of a dry box, in metres

/** Cuts the mirrored part off boxes that fit one radar target in width and place. */
export function trimReflections(boxes, targets, width, height) {
  if (!Array.isArray(targets)) return boxes;
  for (const box of boxes) {
    if (box.id===3) continue;
    const fits = [];
    for (const car of targets) {
      if (!(car.xf>=2 && car.xf<=27) || car.weak) continue;
      const scale = width*.77/(car.xf+1.5), middle = width*.51-car.yl*scale, wide = (box.r-box.x)/scale;
      if (wide>=1.45 && wide<=2.9 && Math.abs((box.x+box.r)/2-middle)<=.55*scale) fits.push(scale);
    }
    if (fits.length!==1) continue;
    const scale = fits[0], wheels = height*.445+contact*scale, bottom = Math.round(wheels);
    // What is left must still be a whole vehicle, never a sliver of roof.
    if (box.b>wheels+slack*scale && bottom-box.y>=1.15*scale) box.b = bottom;
  }
  return boxes;
}
