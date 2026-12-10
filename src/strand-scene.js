import { makeSpiral, spiralGL } from "./spiral.js";
import { dnaModel } from "./strand-model.js";
import { referenceIndex } from "./reference.js";

// Coordinates use 10 Å per scene unit. Only the displayed addresses are genomic.
export const sceneColors = ["#4b9886", "#466595", "#d5ae60", "#944744"];
// Element colors follow CPK hue families. Base colors are specific to Spiral.
export const elementColors = ["#a6aaa6", "#608db7", "#c66f59", "#cb9758"];
const elementIndex = { C: 0, N: 1, O: 2, P: 3 };
const toRGB = (hex) =>
  [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
const rgb = elementColors.map(toRGB);
const spiralPigments = [...sceneColors, "#a9a591"].map(toRGB);
const quietTone = (tone) => {
  const gray =
    0.61 * (tone[0] * 0.2126 + tone[1] * 0.7152 + tone[2] * 0.0722) +
    0.39 * 0.94;
  return [gray, gray, gray];
};
const quietElements = rgb.map(quietTone);
const ribbonRGB = toRGB("#b2b8be");
const tilt = 0.365,
  pitch = dnaModel.rise;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function dnaDimensions(w, h, size) {
  const lane = w / size;
  const scale = Math.min(lane * (size === 2 ? 0.362 : 0.344), h * 0.211);
  const gap =
    size === 2 ? Math.min(w * 0.476, scale * 3.1) : Math.min(lane, scale * 2.9);
  return {
    scale,
    centers: Array.from(
      { length: size },
      (_, i) => w / 2 + (i - (size - 1) / 2) * gap,
    ),
    mid: h * 0.5,
    lean: Math.min(
      0.0873,
      (w / h) * 0.079,
      size > 2 ? (lane / h) * 0.24 : Infinity,
    ),
    spacing: scale * pitch * Math.cos(tilt),
  };
}
function molecularGeometry(letters, pack) {
  const count = letters.length;
  const groups = [],
    centers = [],
    ranges = [0];
  const maxShapes = Math.max(...dnaModel.motifs.map(
    (motif) => motif.atoms.length + 2 * (motif.bonds.length + motif.next.length),
  ));
  const packed = pack ? new Float32Array(count * maxShapes * 6 * 15) : null;
  let written = 0;
  // Each analytic capsule has a screen-facing rectangle; ends coincide for atoms.
  const quad = [
    [0, 0],
    [1, 0],
    [0, 1],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  const steps = Array.from(letters, (letter, i) => {
    const code = "ACGT".indexOf(letter);
    const m = dnaModel.motifs[Math.max(0, code)],
      c = Math.cos(i * dnaModel.turn),
      s = Math.sin(i * dnaModel.turn);
    return {
      m,
      code,
      points: m.atoms.map(([x, y, z]) => [
        c * x - s * z,
        y + i * pitch,
        s * x + c * z,
      ]),
    };
  });
  const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  steps.forEach(({ m, code, points }, i) => {
    const shapes = [];
    const adj = points.map(() => [0, 0, 0]);
    const partAt = (atom) => {
      const part = m.atoms[atom][3];
      return part < 3
        ? part
        : code < 0
          ? 7
          : 3 + (part === 3 ? code : 3 - code);
    };
    function capsule(
      a,
      b,
      r,
      material,
      part,
      occlusion = [0, 0, 0],
      atomName = "",
      half = 0,
      bondKey = "",
    ) {
      const feature = shapes.length;
      shapes.push({
        a,
        b,
        r,
        material,
        part,
        atomName,
        half,
        bondKey,
        feature,
      });
      if (packed) {
        const vertex = [...a, ...b, r, material, i, 0, 0, ...occlusion, feature];
        for (const [u, v] of quad) {
          vertex[9] = u;
          vertex[10] = v;
          packed.set(vertex, written);
          written += vertex.length;
        }
      }
    }
    const halfOf = (j) => Number(j >= m.next[1]);
    function bond(a, b, ma, mb, pa, pb, r, half, names = []) {
      const key = names.slice().sort().join("/");
      if (ma === mb && pa === pb)
        capsule(a, b, r, ma, pa, undefined, "", half, key);
      else {
        const mid = mix(a, b, 0.5);
        capsule(
          a,
          mid,
          r,
          ma,
          pa,
          undefined,
          "",
          half,
          key && key + "/" + names[0],
        );
        capsule(
          mid,
          b,
          r,
          mb,
          pb,
          undefined,
          "",
          half,
          key && key + "/" + names[1],
        );
      }
    }
    for (const [j, k] of m.bonds) {
      if (code < 0 && (m.atoms[j][3] >= 3 || m.atoms[k][3] >= 3)) continue;
      const a = points[j],
        b = points[k],
        length = Math.hypot(...a.map((v, l) => v - b[l]));
      for (let l = 0; l < 3; l++) {
        const dir = (b[l] - a[l]) / length;
        adj[j][l] += dir * 0.5;
        adj[k][l] -= dir * 0.5;
      }
      bond(
        a,
        b,
        elementIndex[m.names[j][0]],
        elementIndex[m.names[k][0]],
        partAt(j),
        partAt(k),
        m.atoms[j][3] < 3 && m.atoms[k][3] < 3 ? 0.025 : 0.015,
        halfOf(j),
        [m.names[j], m.names[k]],
      );
    }
    for (let j = 0; j < points.length; j++) {
      if (code < 0 && m.atoms[j][3] >= 3) continue;
      const material = elementIndex[m.names[j][0]];
      // Keep space between neighboring atoms so the two covalent rails read
      // clearly through the base pairs. Phosphates retain a larger landmark.
      const radius = [0.047, 0.047, 0.043, 0.071][material];
      capsule(
        points[j],
        points[j],
        radius,
        material,
        partAt(j),
        adj[j],
        m.names[j],
        halfOf(j),
      );
    }
    const contactCenters = [];
    for (const [j, k] of m.contacts) {
      const a = points[j],
        b = points[k];
      contactCenters.push(mix(a, b, 0.5));
    }
    centers.push(
      [0, 1, 2].map(
        (k) =>
          contactCenters.reduce((sum, p) => sum + p[k], 0) /
          contactCenters.length,
      ),
    );
    const next = steps[i + 1];
    if (i < count - 1)
      for (const [side, j] of m.next.entries()) {
        const k = next.m.previous[side],
          a = points[j],
          b = next.points[k];
        bond(
          a,
          b,
          elementIndex[m.names[j][0]],
          elementIndex[next.m.names[k][0]],
          partAt(j),
          next.m.atoms[k][3],
          0.030,
          side,
        );
      }
    groups.push(shapes);
    ranges.push(written / 15);
  });
  return { groups, centers, ranges, vertices: packed?.subarray(0, written) };
}
const cameraShader = `
vec3 camera(vec3 p){
 float c=cos(yaw),s=sin(yaw);vec3 a=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
 float cy=cos(${tilt}),sy=sin(${tilt});vec3 b=vec3(a.x,cy*a.y-sy*a.z,sy*a.y+cy*a.z);
 return vec3(cos(lean)*b.x-sin(lean)*b.y,sin(lean)*b.x+cos(lean)*b.y,b.z);
}`;
const vertexShader = `
attribute vec3 p,q,occlusion;attribute float radius,material,base,feature;attribute vec2 corner;
uniform vec2 viewport,center;uniform float scale,yaw,lean,offset,selected,element;
varying vec3 a,b,nearby;varying vec2 xy;varying float r,kind,marked,axialDepth;
${cameraShader}
void main(){
 vec3 anchor=vec3(0.,offset*${pitch},0.);a=camera(p-anchor);b=camera(q-anchor);
 r=radius;kind=material;marked=(1.-step(.4,abs(base-selected)))*max(1.-step(.4,abs(feature-element)),1.-step(-.5,element));nearby=camera(occlusion);
 xy=mix(min(a.xy,b.xy)-vec2(r),max(a.xy,b.xy)+vec2(r),corner);
 vec2 pt=(center+scale*xy)/viewport;gl_Position=vec4(pt.x*2.-1.,1.-pt.y*2.,0.,1.);
 axialDepth=(base-offset)*${pitch}*sin(${tilt});
}`;
const fragmentShader = `
#extension GL_EXT_frag_depth : require
precision highp float;
uniform float inspection;
varying vec3 a,b,nearby;varying vec2 xy;varying float r,kind,marked,axialDepth;
void main(){
 vec3 d=b-a;vec2 v=xy-a.xy;float l=dot(d.xy,d.xy);float t=0.;
 if(l>.0000001){
  float t0=dot(v,d.xy)/l;vec2 perp=v-t0*d.xy;
  float inner=r*r-dot(perp,perp);if(inner<0.) discard;
  t=clamp(t0+d.z*sqrt(inner/(l*dot(d,d))),0.,1.);
 }else if(d.z>0.) t=1.;
 vec3 spine=a+t*d;vec2 delta=xy-spine.xy;
 float surface=r*r-dot(delta,delta);if(surface<0.) discard;
 float dz=sqrt(surface),z=spine.z+dz;vec3 n=vec3(delta,dz)/r;
 vec3 tint=${"vec3(" + rgb[0].join(",") + ")"};
 ${rgb
   .slice(1)
   .map((v, i) => "if(kind>" + (i + 0.5) + ") tint=vec3(" + v.join(",") + ");")
   .join("\n")}

 vec3 key=normalize(vec3(-.44,-.69,.75)), fill=normalize(vec3(.82,.18,.4));
 float light=max(dot(n,key),0.), side=max(dot(n,fill),0.);
 float spec=pow(max(dot(n,normalize(key+vec3(0.,0.,1.))),0.),30.);
 float ao=clamp(dot(n,nearby),0.,1.);
 float depth=clamp((z-axialDepth+.9)*.54,0.,1.);
 vec3 color=tint*(.53+.37*light+.13*side+.065*depth-.16*ao)+vec3(.18*spec+.034*light);
 color=mix(vec3(.87,.86,.81),color,.84+.16*depth);
 if(inspection>.5 && marked<.5) color=vec3(mix(dot(color,vec3(.2126,.7152,.0722)),.94,.39));
 gl_FragColor=vec4(color,1.);gl_FragDepthEXT=.5-z*.032;
}`;
function molecularGL(gl) {
  if (!gl || !gl.getExtension("EXT_frag_depth")) return null;
  const program = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertexShader],
    [gl.FRAGMENT_SHADER, fragmentShader],
  ]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program, sh);
    gl.deleteShader(sh);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffers = new Map();
  let bound = null;
  const attrs = [
    ["p", 3, 0],
    ["q", 3, 3],
    ["radius", 1, 6],
    ["material", 1, 7],
    ["base", 1, 8],
    ["corner", 2, 9],
    ["occlusion", 3, 11],
    ["feature", 1, 14],
  ].map(([name, n, start]) => [gl.getAttribLocation(program, name), n, start]);
  const u = Object.fromEntries(
    [
      "viewport",
      "center",
      "scale",
      "yaw",
      "lean",
      "offset",
      "selected",
      "element",
      "inspection",
    ].map((k) => [k, gl.getUniformLocation(program, k)]),
  );
  gl.enable(gl.DEPTH_TEST);
  return {
    clear(w, h, d) {
      gl.useProgram(program);
      bound = null;
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(u.viewport, w, h);
      gl.uniform1f(u.lean, d.lean);
    },
    draw(d, side, offset, selected, yaw, lo, hi, letters, feature, model) {
      if (bound !== model) {
        let buffer = buffers.get(model);
        if (!buffer) {
          buffer = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferData(gl.ARRAY_BUFFER, model.vertices, gl.STATIC_DRAW);
          buffers.set(model, buffer);
        } else {
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        }
        for (const [a, size, start] of attrs) {
          gl.enableVertexAttribArray(a);
          gl.vertexAttribPointer(a, size, gl.FLOAT, false, 60, start * 4);
        }
        bound = model;
      }
      gl.uniform2f(u.center, d.centers[side], d.mid);
      gl.uniform1f(u.scale, d.scale);
      gl.uniform1f(u.offset, offset);
      gl.uniform1f(u.selected, feature === null ? -1 : selected);
      gl.uniform1f(u.element, feature ?? -1);
      gl.uniform1f(u.inspection, feature === null ? 0 : 1);
      gl.uniform1f(u.yaw, yaw);
      gl.drawArrays(
        gl.TRIANGLES,
        model.ranges[lo],
        model.ranges[hi + 1] - model.ranges[lo],
      );
    },
    forget(model) {
      if (buffers.has(model)) gl.deleteBuffer(buffers.get(model));
      buffers.delete(model);
    },
    dispose() {
      for (const buffer of buffers.values()) gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
export function makeStrandScene(stage, count, letters) {
  const canvas = stage.querySelector(".strand-canvas"),
    guide = stage.querySelector(".strand-guide");
  const ctx = guide.getContext("2d");
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
  });
  // Query device limits once. The two canvases share CSS space for picking,
  // but the thin guide only needs the screen's native density.
  const viewportLimit = gl
    ? gl.getParameter(gl.MAX_VIEWPORT_DIMS)
    : [8192, 8192];
  const bufferLimit = gl ? gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) : 8192;
  const modes = new Map();
  const atomCache = new Map();
  let model, gpu, mode;
  function setMode(name) {
    if (mode === name) return;
    mode = name;
    if (!modes.has(name)) {
      const geometry =
        name === "spiral"
          ? makeSpiral(dnaModel, count, !gl)
          : null;
      let renderer;
      try {
        renderer =
          name === "spiral"
            ? spiralGL(
                gl,
                geometry,
                dnaModel,
                cameraShader,
                spiralPigments,
                ribbonRGB,
              )
            : molecularGL(gl);
      } catch (e) {
        console.warn("Using the 2D strand renderer", e);
      }
      modes.set(name, { geometry, renderer });
    }
    ({ geometry: model, renderer: gpu } = modes.get(name));
    if (gl && !gl.isContextLost()) {
      for (let k = 0; k < gl.getParameter(gl.MAX_VERTEX_ATTRIBS); k++)
        gl.disableVertexAttribArray(k);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }
    stage.dataset.representation = name;
  }
  function setLetters(pair) {
    letters = pair;
  }
  function atomGeometry(sequence) {
    if (!atomCache.has(sequence))
      atomCache.set(sequence, molecularGeometry(sequence, Boolean(gpu)));
    return atomCache.get(sequence);
  }
  setMode("spiral");
  const dimensions = () =>
    dnaDimensions(stage.clientWidth, stage.clientHeight, letters.length);
  let frame, d, w, h;
  const sprites = new Map();
  function sprite(color) {
    if (sprites.has(color)) return sprites.get(color);
    const sheet = document.createElement("canvas");
    sheet.width = sheet.height = 48;
    const c = sheet.getContext("2d"),
      grad = c.createRadialGradient(17, 14, 1, 24, 24, 23);
    const css = (factor, white) =>
      "rgb(" +
      color.map((v) => Math.round((v * factor + white) * 255)).join(",") +
      ")";
    grad.addColorStop(0, css(0.95, 0.12));
    grad.addColorStop(0.4, css(0.97, 0.015));
    grad.addColorStop(0.82, css(0.78, 0.02));
    grad.addColorStop(1, css(0.65, 0.025));
    c.fillStyle = grad;
    c.beginPath();
    c.arc(24, 24, 23, 0, Math.PI * 2);
    c.fill();
    sprites.set(color, sheet);
    return sheet;
  }
  const copper = [0.69, 0.42, 0.29];
  function camera(side, offset, yaw, scale) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      ct = Math.cos(tilt),
      st = Math.sin(tilt),
      cl = Math.cos(d.lean),
      sl = Math.sin(d.lean);
    return (p) => {
      const x = p[0] * c + p[2] * s,
        z = -p[0] * s + p[2] * c,
        y = p[1] - offset * pitch,
        v = y * ct - z * st;
      return [
        d.centers[side] + scale * (x * cl - v * sl),
        d.mid + scale * (x * sl + v * cl),
        scale * (y * st + z * ct),
      ];
    };
  }
  function software(geometry, scale, selected, project, lo, hi, feature) {
    const items = [];
    for (let i = lo; i <= hi; i++)
      for (const g of geometry.groups[i]) {
        const a = project(g.a),
          b = g.a === g.b ? a : project(g.b),
          atom = a === b;
        items.push({
          a,
          b,
          r: g.r * scale,
          material: g.material,
          quiet: feature !== null && (i !== selected || feature !== g.feature),
          atom,
          z: (a[2] + b[2]) / 2 + (atom ? g.r * scale * 0.35 : 0),
        });
      }
    ctx.lineCap = "round";
    for (const o of items.sort((a, b) => a.z - b.z)) {
      if (o.atom) {
        const r = (o.r * 48) / 46;
        ctx.drawImage(
          sprite(o.quiet ? quietElements[o.material] : rgb[o.material]),
          o.a[0] - r,
          o.a[1] - r,
          2 * r,
          2 * r,
        );
      } else {
        ctx.strokeStyle = o.quiet
          ? "rgb(" +
            quietElements[o.material]
              .map((v) => Math.round(v * 255))
              .join(",") +
            ")"
          : elementColors[o.material];
        ctx.lineWidth = 2 * o.r;
        ctx.beginPath();
        ctx.moveTo(o.a[0], o.a[1]);
        ctx.lineTo(o.b[0], o.b[1]);
        ctx.stroke();
      }
    }
  }
  function drawSpiral2D(sequence, selected, project, lo, hi, feature) {
    const tiles = [];
    for (let i = lo; i <= hi; i++) {
      const shape = model.forBase(sequence[i]);
      const points = model.projectStep(shape, i, project);
      for (const f of shape.facesAt(i)) {
        const poly = f.map((j) => points[j]),
          [a, b, c] = poly;
        const u = b.map((v, k) => v - a[k]),
          v = c.map((n, k) => n - a[k]);
        const n = [
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        ];
        const len = Math.hypot(...n);
        if (len < 0.01) continue;
        const sign = n[2] >= 0 ? 1 : -1;
        const lambert = Math.max(
          0,
          (sign * (-0.5 * n[0] - 0.62 * n[1] + 0.6 * n[2])) / len,
        );
        const code = "ACGT".indexOf(sequence[i]);
        const part = shape.parts[f[0]];
        const isBase = part === 1 || part === 2;
        const active = i === selected && feature === part;
        let base = isBase
          ? spiralPigments[code < 0 ? 4 : part === 1 ? code : 3 - code]
          : part === 0 || part === 3
            ? ribbonRGB
            : part < 6
              ? [0.8, 0.77, 0.68]
              : [0.55, 0.54, 0.49];
        if (active && !isBase) base = copper;
        // Approximate the studio reflections when WebGL is unavailable.
        const nx = (sign * n[0]) / len,
          ny = (sign * n[1]) / len,
          nz = (sign * n[2]) / len;
        const rx = 2 * nz * nx,
          ry = 2 * nz * ny;
        const reflectedZ = 2 * nz * nz - 1;
        const rail = part === 0 || part === 3;
        const strip = Math.exp(
          -((rx - 0.64) ** 2) / 0.025 - (ry + 0.22) ** 2 / 0.88,
        );
        const box = Math.exp(
          -((rx + 0.44) ** 2) / 0.18 - (ry + 0.57) ** 2 / 0.32,
        );
        const glow =
          (rail ? 0.35 : 0.14) * (box + strip) * Math.max(0, reflectedZ);
        const tone = base.map((v) =>
          Math.min(
            1,
            v * (0.44 + 0.55 * lambert + 0.09 * (1 - ny)) * shape.shades[f[0]] +
              glow,
          ),
        );

        const color =
          "rgb(" +
          (feature !== null && !active ? quietTone(tone) : tone)
            .map((v) => Math.round(v * 255))
            .join(",") +
          ")";
        tiles.push({
          poly,
          color,
          z: poly.reduce((sum, p) => sum + p[2], 0) / poly.length,
        });
      }
    }
    ctx.lineWidth = 0.7;
    ctx.lineJoin = "round";
    for (const { poly, color } of tiles.sort((a, b) => a.z - b.z)) {
      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let k = 1; k < poly.length; k++) ctx.lineTo(poly[k][0], poly[k][1]);
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.fill();
      ctx.stroke();
    }
  }
  function alignedFeatures(probe, indices, reverse, atoms) {
    const own = probe.side;
    if (mode === "spiral") {
      const picked = probe.feature ?? (reverse[own] ? 2 : 1);
      const oppositeHalf = [3, 2, 1, 0, 5, 4];
      // The order of Watson–Crick contacts can differ between pairs.
      return indices.map((index, side) => {
        let linked = picked;
        if (side !== own && picked >= 6) linked = reverse[side] ? 2 : 1;
        else if (reverse[side] !== reverse[own]) linked = oppositeHalf[picked];
        const shape = model.forBase(letters[side][index]);
        return shape.anchors[linked] ? linked : linked === 2 ? 3 : 0;
      });
    }
    const picked = atoms[own].groups[indices[own]][probe.feature];
    const half = picked?.half ?? Number(reverse[own]);
    return indices.map((index, side) => {
      if (side === own && picked) return picked.feature;
      const group = atoms[side].groups[index];
      const linkedHalf = reverse[side] === reverse[own] ? half : 1 - half;
      const atom = (name) =>
        group.find((g) => g.half === linkedHalf && g.atomName === name);
      const matching = picked?.atomName
        ? atom(picked.atomName)
        : picked?.bondKey &&
          group.find(
            (g) => g.half === linkedHalf && g.bondKey === picked.bondKey,
          );
      // Base changes can remove the picked atom or bond. Use a shared landmark.
      const landmark = picked && picked.part < 3 ? "C4'" : "N1";
      return (matching || atom(landmark) || atom("C4'")).feature;
    });
  }
  function render(offset, reverse, angle, inspection = null, layout = null) {
    w = stage.clientWidth;
    h = stage.clientHeight;
    if (!w || !h) return;
    d = layout ?? dimensions();
    const leaving = layout?.leaving ?? [];
    const sequences = [...letters, ...leaving.map((row) => row.bases)];
    const atoms = mode === "atoms" ? sequences.map(atomGeometry) : [];
    if (atomCache.size > 8) {
      for (const [sequence, geometry] of atomCache) {
        if (atomCache.size <= 8) break;
        if (!sequences.includes(sequence)) {
          modes.get("atoms")?.renderer?.forget(geometry);
          atomCache.delete(sequence);
        }
      }
    }
    const screenDensity = devicePixelRatio || 1;
    const maxDensity = Math.min(
      Math.sqrt((3840 * 2160) / (w * h)),
      Math.min(viewportLimit[0], bufferLimit) / w,
      Math.min(viewportLimit[1], bufferLimit) / h,
    );
    const guideDensity = Math.min(screenDensity, maxDensity);
    const renderDensity = Math.min(
      screenDensity <= 1 && gpu ? 1.5 : screenDensity,
      maxDensity,
    );
    for (const c of [canvas, guide]) {
      const density = c === guide ? guideDensity : renderDensity;
      const cx = Math.max(1, Math.round(w * density)),
        cy = Math.max(1, Math.round(h * density));
      if (c.width !== cx || c.height !== cy) {
        c.width = cx;
        c.height = cy;
      }
    }
    const n = inspection?.index ?? Math.round(offset);
    const offsets = [
      ...reverse.map((flipped) => referenceIndex(offset, count, flipped)),
      ...leaving.map((row) => referenceIndex(row.offset, count, row.reverse)),
    ];
    const selected = reverse.map((flipped) =>
      referenceIndex(n, count, flipped),
    );
    const yaws = offsets.map((_, side) => angle + 0.55 * side);
    const scaleAt = (side) => leaving[side - letters.length]?.scale ?? d.scale;
    const cameras = offsets.map((o, i) => camera(i, o, yaws[i], scaleAt(i)));
    const features = inspection
      ? alignedFeatures(inspection, selected, reverse, atoms)
      : selected.map(() => null);
    const points = selected.map((index, side) => {
      let point = mode === "atoms" ? atoms[side].centers[index] : model.centers[index];
      if (inspection) {
        if (mode === "spiral") {
          const anchor = model.forBase(letters[side][index]).anchors[
            features[side]
          ];
          if (anchor) point = model.pointAt(anchor, index);
        } else {
          const shape = atoms[side].groups[index][features[side]];
          if (shape) point = shape.a.map((v, k) => (v + shape.b[k]) / 2);
        }
        if (side === inspection.side && inspection.point)
          point = inspection.point;
      }
      return cameras[side](point);
    });
    frame = { offset, reverse, angle, inspection, layout, offsets, cameras, atoms };
    ctx.setTransform(guide.width / w, 0, 0, guide.height / h, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (inspection) {
      ctx.strokeStyle = "rgba(15, 23, 42, .29)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      points.forEach(([x, y], side) => {
        if (side === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    const active = gpu && !canvas.classList.contains("lost");
    if (active) gpu.clear(w, h, d);
    const tiltReach = d.mid * Math.tan(d.lean);
    offsets.forEach((v, side) => {
      const scale = scaleAt(side);
      if (d.centers[side] - 2 * scale - tiltReach > w) return;
      const spacing = d.spacing * scale / d.scale;
      const reach = Math.ceil(h / (2 * spacing * Math.cos(d.lean))) + 4;
      const lo = Math.max(0, Math.floor(v - reach)),
        hi = Math.min(count - 1, Math.ceil(v + reach));
      const mark = selected[side];
      const feature = features[side] ?? null;
      if (active)
        gpu.draw(
          scale === d.scale ? d : { ...d, scale },
          side,
          v,
          mark,
          yaws[side],
          lo,
          hi,
          sequences[side],
          feature,
          atoms[side],
        );
      else if (mode === "spiral")
        drawSpiral2D(sequences[side], mark, cameras[side], lo, hi, feature);
      else software(atoms[side], scale, mark, cameras[side], lo, hi, feature);
    });
    return points;
  }
  function pick(x, y, touch = false) {
    if (!frame) return null;
    let nearest = Infinity,
      front = -Infinity,
      best = null;
    for (const [side, offset] of frame.offsets.slice(0, letters.length).entries()) {
      if (
        Math.abs(x - d.centers[side] + (y - d.mid) * Math.tan(d.lean)) >
        d.scale * 1.35 + 10
      )
        continue;
      const row = offset + (y - d.mid) / (d.spacing * Math.cos(d.lean));
      const lo = Math.max(0, Math.floor(row) - 3),
        hi = Math.min(count - 1, Math.ceil(row) + 3);
      const project = frame.cameras[side];
      if (mode === "spiral") {
        const offsets = touch
          ? [
              [0, 0],
              [0, -5],
              [0, 5],
              [-5, 0],
              [5, 0],
            ]
          : [[0, 0]];
        for (const [dx, dy] of offsets) {
          const distance = Math.hypot(dx, dy);
          if (distance > nearest) continue;
          for (let i = lo; i <= hi; i++) {
            const {
              depth: z,
              part,
              point,
            } = model.hit(
              model.forBase(letters[side][i]),
              i,
              x + dx,
              y + dy,
              project,
            );
            if (z !== -Infinity && (distance < nearest || z > front)) {
              nearest = distance;
              front = z;
              best = {
                side,
                index: referenceIndex(i, count, frame.reverse[side]),
                feature: part,
                half: part === 1 || part === 2 ? part - 1 : undefined,
                point,
                component:
                  part === 0 || part === 3
                    ? "Backbone"
                    : part === 4 || part === 5
                      ? "Sugar"
                      : part >= 6
                        ? "Base-pair contact"
                        : "ACGT"[
                            part === 1
                              ? "ACGT".indexOf(letters[side][i])
                              : 3 - "ACGT".indexOf(letters[side][i])
                          ] || "Unresolved base",
              };
            }
          }
          if (nearest === 0) break;
        }
        continue;
      }
      for (let i = lo; i <= hi; i++)
        for (const g of frame.atoms[side].groups[i]) {
          const a = project(g.a),
            b = g.a === g.b ? a : project(g.b),
            r = g.r * d.scale;
          const vx = x - a[0],
            vy = y - a[1],
            dx = b[0] - a[0],
            dy = b[1] - a[1],
            dz = b[2] - a[2],
            l = dx * dx + dy * dy;
          const t0 = l ? (vx * dx + vy * dy) / l : 0,
            tc = clamp(t0, 0, 1);
          const outer = Math.max(0, Math.hypot(vx - tc * dx, vy - tc * dy) - r);
          if (outer > (touch ? 9 : 3) || outer > nearest) continue;
          // Front intersection of the same swept sphere drawn by the fragment shader.
          const perp = (vx - t0 * dx) ** 2 + (vy - t0 * dy) ** 2;
          const t =
            l > 1e-8
              ? clamp(
                  t0 +
                    dz *
                      Math.sqrt(
                        Math.max(0, r * r - perp) / (l * (l + dz * dz)),
                      ),
                  0,
                  1,
                )
              : Number(dz > 0);
          const depth =
            a[2] +
            t * dz +
            Math.sqrt(
              Math.max(0, r * r - (vx - t * dx) ** 2 - (vy - t * dy) ** 2),
            );
          if (outer === nearest && depth <= front) continue;
          nearest = outer;
          front = depth;
          best = {
            side,
            index: referenceIndex(i, count, frame.reverse[side]),
            feature: g.feature,
            half: g.part >= 3 ? g.half : undefined,
            point: g.a.map((v, k) => v + t * (g.b[k] - v)),
            atom: g.atomName,
            component:
              g.part < 3 ? "Backbone" : "ACGT"[g.part - 3] || "Unresolved base",
          };
        }
    }
    return best;
  }
  function lost(e) {
    e.preventDefault();
    canvas.classList.add("lost");
    if (frame)
      render(frame.offset, frame.reverse, frame.angle, frame.inspection, frame.layout);
  }
  canvas.addEventListener("webglcontextlost", lost);
  return {
    render,
    dimensions,
    setMode,
    setLetters,
    pick,
    dispose() {
      canvas.removeEventListener("webglcontextlost", lost);
      for (const entry of modes.values()) entry.renderer?.dispose();
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
