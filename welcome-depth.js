const hero = document.querySelector('.welcome-image');
const welcome = hero.closest('section');
const scene = hero.querySelector('.welcome-scene');
const photo = scene.querySelector('img');
const canvas = scene.querySelector('canvas');
const header = document.querySelector('.site-header');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const mobilePan = matchMedia('(max-width: 1023px), (hover: none)');

const vertex = `
attribute vec2 position;
varying vec2 viewUV;
void main() {
  viewUV = position * vec2(.5, -.5) + .5;
  gl_Position = vec4(position, 0., 1.);
}`;

const fragment = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 viewUV;
uniform sampler2D photo;
uniform sampler2D depth;
uniform vec2 crop;
uniform vec2 anchor;
uniform vec2 motion;
uniform float scrollProgress;
void main() {
  vec2 uv = viewUV * crop + (1. - crop) * anchor;
  float near = texture2D(depth, uv).r;
  vec2 photoUV = uv - motion * (near - .4);
  vec3 color = texture2D(photo, photoUV).rgb;
  near = texture2D(depth, photoUV).r;
  float shadowFront = mix(-.26, 1.26, min(scrollProgress / .94, 1.));
  float shadow = 1. - smoothstep(shadowFront - .24, shadowFront + .24, near);
  float finale = smoothstep(.55, .94, scrollProgress);
  float darkness = mix(.88, .97, finale);
  vec3 brown = mix(vec3(.060, .028, .013), vec3(.022, .010, .005), finale);
  gl_FragColor = vec4(mix(color, brown, darkness * shadow), 1.);
}`;

function createRenderer(depthMap) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(position);

  for (const [unit, name, image] of [[0, 'photo', photo], [1, 'depth', depthMap]]) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  }

  const crop = gl.getUniformLocation(program, 'crop');
  const anchor = gl.getUniformLocation(program, 'anchor');
  const motion = gl.getUniformLocation(program, 'motion');
  const scrollProgress = gl.getUniformLocation(program, 'scrollProgress');
  return (width, height, x, y, scroll, anchorOffsetX = 0) => {
    const pixelRatio = Math.min(devicePixelRatio, 1.5, 1600 / Math.max(width, height));
    const bufferWidth = Math.round(width * pixelRatio);
    const bufferHeight = Math.round(height * pixelRatio);
    if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
      canvas.width = bufferWidth;
      canvas.height = bufferHeight;
      gl.viewport(0, 0, bufferWidth, bufferHeight);
    }

    const scale = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
    const imageWidth = scale * photo.naturalWidth;
    const imageHeight = scale * photo.naturalHeight;
    const [anchorX, anchorY] = getComputedStyle(photo).objectPosition.split(' ').map(value => parseFloat(value) / 100);
    const panAnchorX = clamp(anchorX + anchorOffsetX, 0.05, 0.95);
    gl.uniform2f(crop, width / imageWidth, height / imageHeight);
    gl.uniform2f(anchor, panAnchorX, anchorY);
    gl.uniform2f(motion, x / imageWidth, y / imageHeight);
    gl.uniform1f(scrollProgress, scroll);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

let renderer;
let loading = false;
let pointer = null;
let frame = 0;
let shadeProgress = null;
let lastShadeFrame = 0;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function update(time) {
  frame = 0;
  if (!renderer || reducedMotion.matches) return;
  const bounds = hero.getBoundingClientRect();
  if (bounds.bottom <= 0 || bounds.top >= innerHeight) {
    shadeProgress = null;
    return;
  }
  const headerBottom = header ? header.getBoundingClientRect().bottom : 0;
  const scroll = clamp((headerBottom - bounds.top) / bounds.height, 0, 1);
  const elapsed = Math.min(time - lastShadeFrame, 32);
  lastShadeFrame = time;
  shadeProgress ??= scroll;
  shadeProgress += (scroll - shadeProgress) * (1 - Math.exp(-elapsed / 52));
  if (Math.abs(scroll - shadeProgress) < .001) shadeProgress = scroll;
  const isMobilePan = mobilePan.matches;
  const sway = isMobilePan ? Math.sin(time * 0.00045) : 0;
  const x = isMobilePan
    ? sway * 1.15
    : (pointer ? clamp((pointer.clientX - bounds.left) / bounds.width * 2 - 1, -1, 1) : 0);
  const y = isMobilePan
    ? Math.cos(time * 0.0003) * 0.25
    : (pointer ? clamp((pointer.clientY - bounds.top) / bounds.height * 2 - 1, -1, 1) : 0);
  const anchorOffsetX = isMobilePan ? sway * 0.16 : 0;
  renderer(scene.clientWidth, scene.clientHeight, x * 8, y * 4 - scroll * 12, shadeProgress, anchorOffsetX);
  canvas.hidden = false;
  if (shadeProgress !== scroll || isMobilePan) scheduleUpdate();
}

function scheduleUpdate() {
  if (renderer && !reducedMotion.matches && !frame) frame = requestAnimationFrame(update);
}

async function updateMotionPreference() {
  if (reducedMotion.matches) {
    canvas.hidden = true;
    pointer = null;
    shadeProgress = null;
  } else if (!loading) {
    loading = true;
    try {
      const depthMap = new Image();
      depthMap.src = photo.dataset.depth;
      await Promise.all([photo.decode(), depthMap.decode()]);
      renderer = createRenderer(depthMap);
    } catch (error) {
      console.warn('Depth parallax could not start:', error);
    }
  }
  scheduleUpdate();
}

function clearPointer() {
  pointer = null;
  scheduleUpdate();
}

canvas.addEventListener('webglcontextlost', () => {
  renderer = null;
  canvas.hidden = true;
});
welcome.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse') return;
  pointer = event;
  scheduleUpdate();
}, { passive: true });
welcome.addEventListener('pointerleave', clearPointer);
window.addEventListener('blur', clearPointer);
window.addEventListener('scroll', scheduleUpdate, { passive: true });
new ResizeObserver(scheduleUpdate).observe(scene);
reducedMotion.addEventListener('change', updateMotionPreference);
mobilePan.addEventListener('change', scheduleUpdate);
updateMotionPreference();
