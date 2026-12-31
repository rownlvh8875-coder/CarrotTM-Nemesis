// Light on the cars around: the sky in paint and glass, and shade towards the road.
// Three short terms in the shader that runs anyway: no texture, no second pass.

const finishes = {
  // Upright and low panels get less light than the roof. At a flat angle paint mirrors the sky.
  paint: `
	diffuseColor.rgb *= mix(.46, 1.0, smoothstep(.12, .95, vCarHeight)) * mix(.74, 1.0, smoothstep(.05, .85, vCarUp));`,
  glass: "",
};
const mirrors = {
  paint: `
	float carEdge = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
	totalEmissiveRadiance += carSky * vInstOpacity * carEdge * .34 * smoothstep(.3, .9, vCarHeight);`,
  glass: `
	vec3 carBounce = reflect(-normalize(vViewPosition), normal);
	float carBand = 1.0 - smoothstep(.03, .2, abs(carBounce.y - .15 * carBounce.x - .42));
	totalEmissiveRadiance += carSky * vInstOpacity * (.20 * smoothstep(-.15, .9, carBounce.y) + .16 * carBand);`,
};

export function carFinish(shader, kind, sky) {
  shader.uniforms.carSky = sky;
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vCarHeight;\nvarying float vCarUp;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCarHeight = position.y;\nvCarUp = normal.y;");
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vCarHeight;\nvarying float vCarUp;\nuniform vec3 carSky;")
    .replace("#include <color_fragment>", "#include <color_fragment>" + finishes[kind])
    .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>" + mirrors[kind]);
}
