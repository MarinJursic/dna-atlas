// Orthographic view of two schematic DNA duplexes. A rung is one aligned position.
const dnaPitch = 0.34;
const dnaTurn = (Math.PI * 2) / 10.5;
const dnaPhases = [0, Math.PI + 0.34];
const dnaLean = -0.115;
const dnaTilt = 0.16;
function dnaDimensions(w, h) {
  const scale = Math.min(w * 0.135, h * 0.089, 110);
  const gap = Math.min(w * 0.247, scale * 2.35);
  return {
    scale,
    centers: [w / 2 - gap, w / 2 + gap],
    mid: h * 0.475,
    spacing: scale * dnaPitch * Math.cos(dnaTilt),
  };
}
function dnaMesh(count) {
  const verts = [],
    indices = [];
  const sides = 16,
    smooth = 12;
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const unit = (a) => {
    const d = Math.hypot(...a);
    return a.map((v) => v / d);
  };
  function ring(p, u, v, r, base, kind, step) {
    const first = verts.length / 8;
    for (let k = 0; k < sides; k++) {
      const angle = (k * 2 * Math.PI) / sides;
      const n = u.map(
        (value, i) => value * Math.cos(angle) + v[i] * Math.sin(angle),
      );
      verts.push(
        p[0] + r * n[0],
        p[1] + r * n[1],
        p[2] + r * n[2],
        ...n,
        base,
        kind,
      );
      if (step) {
        const a = first + k,
          b = first + ((k + 1) % sides);
        indices.push(a - sides, b - sides, a, a, b - sides, b);
      }
    }
  }
  for (const phase of dnaPhases) {
    for (let k = 0; k <= (count - 1) * smooth; k++) {
      const i = k / smooth,
        t = i * dnaTurn + phase;
      const radial = [Math.cos(t), 0, Math.sin(t)];
      const tangent = unit([
        -dnaTurn * Math.sin(t),
        dnaPitch,
        dnaTurn * Math.cos(t),
      ]);
      // Small collars suggest repeating units. No base identities are encoded.
      const r = 0.142 + 0.012 * Math.cos(i * 2 * Math.PI);
      ring(
        [radial[0], i * dnaPitch, radial[2]],
        radial,
        cross(tangent, radial),
        r,
        i,
        0,
        k,
      );
    }
  }
  for (let i = 0; i < count; i++) {
    const [a, b] = dnaPhases.map((phase) => [
      Math.cos(i * dnaTurn + phase),
      i * dnaPitch,
      Math.sin(i * dnaTurn + phase),
    ]);
    const axis = unit(b.map((v, k) => v - a[k])),
      up = [0, 1, 0],
      side = cross(axis, up);
    for (const half of [
      [0, 0.493],
      [0.507, 1],
    ]) {
      for (const [j, t] of half.entries()) {
        ring(
          a.map((x, k) => x + (b[k] - x) * t),
          up,
          side,
          0.084,
          i,
          1,
          j,
        );
      }
    }
  }
  const railStride = smooth * sides * 6;
  return {
    vertices: new Float32Array(verts),
    indices: new Uint16Array(indices),
    railStride,
    railLength: (count - 1) * railStride,
    rungStride: 2 * sides * 6,
  };
}

const dnaVertexShader = `
attribute vec3 p,n; attribute float base,kind;
uniform vec2 viewport,center; uniform float scale,offset,angle,selected,origin;
varying vec3 normal; varying float depth, distanceFromRead,unitKind, mark, seam;
vec3 camera(vec3 v){
 float c=cos(angle),s=sin(angle); vec3 a=vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);
 float cy=cos(.16),sy=sin(.16);vec3 b=vec3(a.x,cy*a.y-sy*a.z,sy*a.y+cy*a.z);
 float ct=cos(-.115),st=sin(-.115);return vec3(ct*b.x-st*b.y,st*b.x+ct*b.y,b.z);
}
void main(){
 vec3 v=camera(p-vec3(0.,offset*.34,0.));normal=camera(n);
 vec2 pt=center+scale*v.xy;gl_Position=vec4(pt.x/viewport.x*2.-1.,1.-pt.y/viewport.y*2.,-v.z*.15,1.);
 depth=v.z; distanceFromRead=base-offset; unitKind=kind;
 mark=abs(base-selected); seam=base-origin;
}`;
const dnaFragmentShader = `
precision mediump float;
varying vec3 normal; varying float depth,distanceFromRead,unitKind,mark,seam;
void main(){
 if(abs(distanceFromRead)>11.05) discard;
 vec3 n=normalize(normal), light=normalize(vec3(-.48,-.68,1.));
 float l=max(dot(n,light),0.), rim=pow(1.-abs(n.z),2.);
 float gloss=pow(max(dot(n,normalize(vec3(-.26,-.36,1.))),0.),30.);
 vec3 clay=mix(vec3(.71,.74,.77),vec3(.85,.87,.88),unitKind);
 float accent=(1.-smoothstep(.15,.43,mark))*(.80+.20*unitKind);
 vec3 tint=mix(clay,vec3(.73,.38,.26),accent);
 float shade=.68+.28*l+.055*clamp(depth,-1.,1.)+.035*rim;
 vec3 color=tint*shade+vec3(.12*l+.065*gloss);
 if(unitKind>.5 && abs(seam)<.1) color*=.95;
 float fade=smoothstep(9.7,11.05,abs(distanceFromRead));
 gl_FragColor=vec4(color,1.-fade);
}`;

function dnaGL(canvas, count) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: false,
  });
  if (!gl) return null;
  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, dnaVertexShader],
    [gl.FRAGMENT_SHADER, dnaFragmentShader],
  ].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const mesh = dnaMesh(count);
  const vertex = gl.createBuffer(),
    element = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertex);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, element);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  for (const [name, size, offset] of [
    ["p", 3, 0],
    ["n", 3, 3],
    ["base", 1, 6],
    ["kind", 1, 7],
  ]) {
    const a = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, size, gl.FLOAT, false, 32, offset * 4);
  }
  const u = Object.fromEntries(
    [
      "viewport",
      "center",
      "scale",
      "offset",
      "angle",
      "selected",
      "origin",
    ].map((n) => [n, gl.getUniformLocation(program, n)]),
  );
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  return {
    render(w, h, d, offsets, selected, angle) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(u.viewport, w, h);
      gl.uniform1f(u.scale, d.scale);
      gl.uniform1f(u.origin, (count - 1) / 2);
      offsets.forEach((v, s) => {
        gl.uniform2f(u.center, d.centers[s], d.mid);
        gl.uniform1f(u.offset, v);
        gl.uniform1f(u.selected, selected[s]);
        gl.uniform1f(u.angle, angle + (s ? 0.55 : 0));
        const lo = Math.max(0, Math.floor(v - 12)),
          hi = Math.min(count - 1, Math.ceil(v + 12));
        for (const start of [0, mesh.railLength]) {
          gl.drawElements(
            gl.TRIANGLES,
            (hi - lo) * mesh.railStride,
            gl.UNSIGNED_SHORT,
            2 * (start + lo * mesh.railStride),
          );
        }
        gl.drawElements(
          gl.TRIANGLES,
          (hi - lo + 1) * mesh.rungStride,
          gl.UNSIGNED_SHORT,
          2 * (2 * mesh.railLength + lo * mesh.rungStride),
        );
      });
    },
    dispose() {
      gl.deleteBuffer(vertex);
      gl.deleteBuffer(element);
      gl.deleteProgram(program);
      shaders.forEach((s) => gl.deleteShader(s));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

export function makeStrandScene(stage, count) {
  const canvas = stage.querySelector(".strand-canvas"),
    guide = stage.querySelector(".strand-guide");
  let gpu;
  try {
    gpu = dnaGL(canvas, count);
  } catch (e) {
    console.warn("Using the schematic renderer", e);
  }
  const ctx = guide.getContext("2d");
  let w, h, d, frame;
  const dimensions = () => dnaDimensions(stage.clientWidth, stage.clientHeight);
  function project(side, offset, i, x, z, angle) {
    const a = angle + (side ? 0.55 : 0);
    const horizontal = x * Math.cos(a) + z * Math.sin(a),
      depth = -x * Math.sin(a) + z * Math.cos(a);
    const vertical =
      (i - offset) * dnaPitch * Math.cos(dnaTilt) - depth * Math.sin(dnaTilt);
    return [
      d.centers[side] +
        d.scale *
          (horizontal * Math.cos(dnaLean) - vertical * Math.sin(dnaLean)),
      d.mid +
        d.scale *
          (horizontal * Math.sin(dnaLean) + vertical * Math.cos(dnaLean)),
      depth,
    ];
  }
  function line(a, b, color, width, dots = []) {
    ctx.beginPath();
    ctx.setLineDash(dots);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function fallback(s, o, selected, angle) {
    const strokes = [];
    const lo = Math.max(0, o - 11),
      hi = Math.min(count - 1, o + 11);
    function point(i, phase) {
      return project(
        s,
        o,
        i,
        Math.cos(i * dnaTurn + phase),
        Math.sin(i * dnaTurn + phase),
        angle,
      );
    }
    for (const phase of dnaPhases) {
      let p = point(lo, phase);
      for (let i = lo; i < hi; i += 0.1) {
        const q = point(Math.min(i + 0.1, hi), phase),
          depth = (p[2] + q[2]) / 2;
        const shade = Math.round(175 + depth * 18);
        strokes.push([
          depth,
          p,
          q,
          Math.abs(i - selected) < 0.28
            ? "#b4765d"
            : `rgb(${shade},${shade + 4},${shade + 8})`,
          d.scale * 0.265,
        ]);
        p = q;
      }
    }
    for (let i = Math.ceil(lo); i <= hi; i++)
      strokes.push([
        0,
        point(i, dnaPhases[0]),
        point(i, dnaPhases[1]),
        i === selected ? "#ab654a" : "#b9bfc4",
        d.scale * 0.14,
      ]);
    ctx.lineCap = "round";
    strokes
      .sort((a, b) => a[0] - b[0])
      .forEach(([, p, q, c, r]) => line(p, q, c, r));
  }
  function render(offset, reverse, angle) {
    w = stage.clientWidth;
    h = stage.clientHeight;
    if (!w || !h) return;
    d = dimensions();
    const dpi = Math.min(devicePixelRatio || 1, 2);
    for (const c of [canvas, guide]) {
      const x = Math.round(w * dpi),
        y = Math.round(h * dpi);
      if (c.width !== x || c.height !== y) {
        c.width = x;
        c.height = y;
      }
    }
    const offsets = [offset, reverse ? count - 1 - offset : offset],
      n = Math.round(offset),
      selected = [n, reverse ? count - 1 - n : n];
    frame = { offsets, angle, reverse };
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
    ctx.clearRect(0, 0, w, h);
    function rungCenter(index, side) {
      const theta = index * dnaTurn;
      const x = (Math.cos(theta) + Math.cos(theta + dnaPhases[1])) / 2;
      const z = (Math.sin(theta) + Math.sin(theta + dnaPhases[1])) / 2;
      return project(side, offsets[side], index, x, z, angle);
    }
    const points = selected.map(rungCenter);
    line(...points, "#b56e52", 1.3);
    const delta = Math.abs(offset - (count - 1) / 2);
    if (delta > 0.5 && delta < 10) {
      const o = offsets.map((v, s) => rungCenter((count - 1) / 2, s));
      line(...o, "#8d9297", 1, [2, 4]);
    }
    if (gpu && !canvas.classList.contains("lost"))
      gpu.render(w, h, d, offsets, selected, angle);
    else offsets.forEach((v, s) => fallback(s, v, selected[s], angle));
  }
  const lost = (e) => {
    e.preventDefault();
    canvas.classList.add("lost");
    if (frame) render(frame.offsets[0], frame.reverse, frame.angle);
  };
  canvas.addEventListener("webglcontextlost", lost);
  return {
    render,
    dimensions,
    dispose() {
      canvas.removeEventListener("webglcontextlost", lost);
      gpu?.dispose();
    },
  };
}
