// Preserve the horizontal resolution and the image origin used by the
// radar projection. Only the bottom padding changes. All output levels
// need an integral grid after the detector's largest stride (32).
export function detectorHeight(width,height,light,targets) {
  const ratio=width/height;
  // Keep the original context for low light, near vehicles and saved video.
  // A short tensor is only used for full daylight road frames.
  return ratio>=1.48 && ratio<=1.82 && light>=60 && targets?.length &&
    targets.every(t=>t.xf>=5) ? 320 : 416;
}

export function detectionLevels(rows) {
  if (rows!==320 && rows!==416) throw RangeError("detector rows");
  let start=0;
  return [8,16,32].map(step=>{
    const columns=416/step, lines=rows/step, offset=start;
    start+=columns*lines;
    return {step,columns,lines,offset};
  });
}
