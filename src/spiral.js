// A regularized ribbon through the mean C4′ tracks of the four 1BNA motifs.
// One bounded segment is repeated with the model's measured rise and twist.
export function makeSpiral(model, count, lowDetail = false) {
  const turn = model.turn,
    rise = model.rise;
  const rails = [0, 1].map((side) =>
    [0, 1, 2].map(
      (k) =>
        model.motifs.reduce((v, m) => v + m.atoms[m.sugar[side]][k], 0) /
        model.motifs.length,
    ),
  );
  const vertices = [],
    normals = [],
    parts = [],
    shades = [],
    positions = [],
    stamps = [],
    faces = [];
  const sides = lowDetail ? 10 : 28,
    slices = lowDetail ? 4 : 14;
  const unit = (v) => {
    const l = Math.hypot(...v);
    return v.map((n) => n / l);
  };
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const put = (p, n, part, shade, along = 0, stamp = [0, 0]) => {
    vertices.push(p);
    normals.push(n);
    parts.push(part);
    shades.push(shade);
    positions.push(along);
    stamps.push(stamp);
  };
  function between(start) {
    for (let j = 0; j < sides; j++) {
      const a = start + j,
        b = start + ((j + 1) % sides);
      faces.push([a - sides, b - sides, b, a]);
    }
  }
  function section(j, u, v, power) {
    const phi = (j * 2 * Math.PI) / sides,
      c = Math.cos(phi),
      s = Math.sin(phi);
    const pow = (x, p) => Math.sign(x) * Math.abs(x) ** p;
    return [
      u * pow(c, power),
      v * pow(s, power),
      pow(c, 2 - power) / u,
      pow(s, 2 - power) / v,
    ];
  }
  function railAt(seed, t) {
    const c = Math.cos(t * turn),
      s = Math.sin(t * turn);
    return [
      c * seed[0] - s * seed[2],
      t * rise + seed[1] * 0.45,
      s * seed[0] + c * seed[2],
    ];
  }
  const railStarts = [];
  for (const seed of rails) {
    railStarts.push(vertices.length);
    for (let k = 0; k <= slices; k++) {
      const t = k / slices - 0.5,
        p = railAt(seed, t);
      const radial = unit([p[0], 0, p[2]]);
      const tangent = unit([-p[2] * turn, rise, p[0] * turn]);
      const lateral = unit(cross(tangent, radial));
      const start = vertices.length;
      for (let j = 0; j < sides; j++) {
        // A wide satin face and softly rolled edges, all with continuous normals.
        const [x, y, nx, ny] = section(j, 0.08, 0.183, 0.66);
        const inset = Math.abs(t) === 0.5 ? 0.955 : 1;
        put(
          p.map((v, l) => v + inset * (radial[l] * x + lateral[l] * y)),
          unit(radial.map((v, l) => v * nx + lateral[l] * ny)),
          0,
          1,
          t * rise,
        );
      }
      if (k) between(start);
    }
  }
  const ends = rails.map((p) => railAt(p, 0));
  const axis = unit(ends[1].map((v, k) => v - ends[0][k]));
  const broad = unit(cross(axis, [0, 1, 0])),
    up = unit(cross(broad, axis));
  for (let half = 0; half < 2; half++) {
    const begin = half === 0 ? 0.016 : 0.505,
      end = half === 0 ? 0.495 : 0.984;
    // The thin join separates paired bases. Round the perimeter and bevel the end faces.
    for (const [k, [t, size, cap]] of [
      [begin, 0.78, -1],
      [begin + 0.008, 0.96, -0.55],
      [begin + 0.019, 1, 0],
      [(begin + end) / 2, 1, 0],
      [end - 0.019, 1, 0],
      [end - 0.008, 0.96, 0.55],
      [end, 0.78, 1],
    ].entries()) {
      const p = ends[0].map((v, l) => v + (ends[1][l] - v) * t),
        start = vertices.length;
      for (let j = 0; j < sides; j++) {
        const local = (t - begin) / (end - begin);
        const inward = half ? 1 - local : local;
        const width = 0.115 + 0.106 * Math.sin(Math.PI * inward * 0.76);
        const [x, y, nx, ny] = section(j, width, 0.055, 0.62);
        const radial = unit(broad.map((v, l) => v * nx + up[l] * ny));
        const ao = 0.78 + 0.22 * Math.min(1, Math.min(t, 1 - t) / 0.23);
        put(
          p.map((v, l) => v + size * (broad[l] * x + up[l] * y)),
          unit(radial.map((v, l) => v * (1 - Math.abs(cap)) + axis[l] * cap)),
          half + 1,
          ao,
          0,
          [inward, x / width],
        );
      }
      if (k) between(start);
      if (k === 0 || k === 6)
        faces.push(Array.from({ length: sides }, (_, j) => start + j));
    }
  }
  // Estimate short-range ambient occlusion from the neighboring base pairs.
  // Samples and normals share the model frame, so the shading stays on the surface as it turns.
  const neighbors = [];
  for (let step = -2; step <= 2; step++) {
    const [a, b] = rails.map((seed) => railAt(seed, step));
    for (let k = 1; k < 7; k++)
      neighbors.push({
        p: a.map((v, j) => v + ((b[j] - v) * k) / 7),
        r: 0.105,
        part: 1,
        step,
      });
    for (const seed of rails)
      for (const t of [-0.35, 0, 0.35])
        neighbors.push({ p: railAt(seed, step + t), r: 0.12, part: 0, step });
  }
  vertices.forEach((v, i) => {
    let occlusion = 0;
    for (const o of neighbors) {
      if (o.step === 0 && (parts[i] === 0) === (o.part === 0)) continue;
      const delta = o.p.map((p, k) => p - v[k]),
        dd = delta.reduce((a, b) => a + b * b, 0);
      if (dd < 0.002 || dd > 1.15) continue;
      const cosine = Math.max(
        0,
        delta.reduce((a, b, k) => a + b * normals[i][k], 0) / Math.sqrt(dd),
      );
      occlusion += ((cosine * o.r * o.r) / (dd + 0.02)) * (1 - Math.min(1, dd));
    }
    shades[i] *= 1 - Math.min(0.25, occlusion * 0.24);
  });
  const packed = new Float32Array(
    vertices.flatMap((p, i) => [
      ...p,
      ...normals[i],
      parts[i],
      shades[i],
      positions[i],
      ...stamps[i],
    ]),
  );
  const indices = [];
  for (const face of faces)
    for (let k = 1; k + 1 < face.length; k++)
      indices.push(face[0], face[k], face[k + 1]);
  // Explicit, one-off end faces at each boundary of the published window.
  const bodyLength = indices.length,
    endCaps = [],
    boundaryFaces = [];
  for (const k of [0, slices]) {
    const off = indices.length;
    const caps = railStarts.map((start) =>
      Array.from({ length: sides }, (_, j) => start + k * sides + j),
    );
    for (const cap of caps)
      for (let j = 1; j + 1 < sides; j++)
        indices.push(cap[0], cap[j], cap[j + 1]);
    boundaryFaces.push(faces.concat(caps));
    endCaps.push([off, indices.length - off]);
  }
  const rotated = (p, c, s, y = 0) => [
    c * p[0] - s * p[2],
    p[1] + y,
    s * p[0] + c * p[2],
  ];
  const midpoint = ends[0].map((v, k) => (v + ends[1][k]) / 2);
  const centers = Array.from({ length: count }, (_, i) =>
    rotated(midpoint, Math.cos(i * turn), Math.sin(i * turn), i * rise),
  );
  function projectStep(i, project) {
    const c = Math.cos(i * turn),
      s = Math.sin(i * turn);
    // Orthographic projection is affine. Four points define all projected vertices.
    const o = project([0, i * rise, 0]);
    const axes = [
      [c, 0, s],
      [0, 1, 0],
      [-s, 0, c],
    ].map(([x, y, z]) => project([x, i * rise + y, z]).map((v, k) => v - o[k]));
    return vertices.map(([x, y, z]) =>
      [0, 1, 2].map(
        (k) => o[k] + axes[0][k] * x + axes[1][k] * y + axes[2][k] * z,
      ),
    );
  }
  function facesAt(i) {
    if (i === 0) return boundaryFaces[0];
    if (i === count - 1) return boundaryFaces[1];
    return faces;
  }
  function hit(i, x, y, project) {
    const points = projectStep(i, project);
    let depth = -Infinity,
      part = 0;
    for (const f of facesAt(i)) {
      const a = points[f[0]];
      for (let k = 1; k < f.length - 1; k++) {
        const b = points[f[k]],
          c = points[f[k + 1]];
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          ex = c[0] - a[0],
          ey = c[1] - a[1];
        const area = dx * ey - dy * ex;
        if (Math.abs(area) < 1e-5) continue;
        const u = ((x - a[0]) * ey - (y - a[1]) * ex) / area,
          v = (dx * (y - a[1]) - dy * (x - a[0])) / area;
        if (u >= 0 && v >= 0 && u + v <= 1) {
          const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
          if (z > depth) {
            depth = z;
            part = parts[f[0]];
          }
        }
      }
    }
    return { depth, part };
  }
  return {
    packed,
    indices: new Uint16Array(indices),
    bodyLength,
    endCaps,
    centers,
    projectStep,
    facesAt,
    parts,
    hit,
  };
}

export function spiralGL(gl, mesh, model, camera, pigments) {
  if (!gl) return null;
  const vs = `
  attribute vec3 p,n;attribute float part,shade,position;attribute vec2 stamp;
  uniform vec2 center,view,phase;uniform float scale,yaw,lean,delta;
  varying vec3 normal;varying float kind,ao,depth,along;varying vec2 engraving;
  ${camera}
  vec3 twist(vec3 v){return vec3(phase.x*v.x-phase.y*v.z,v.y,phase.y*v.x+phase.x*v.z);}
  void main(){vec3 v=camera(twist(p)+vec3(0.,delta,0.));normal=camera(twist(n));
   kind=part;ao=shade;engraving=stamp;depth=v.z-delta*sin(.205);along=position;
   vec2 xy=(center+scale*v.xy)/view;gl_Position=vec4(2.*xy.x-1.,1.-2.*xy.y,-v.z*.064,1.);}
  `;
  const fs = `precision highp float;varying vec3 normal;varying float kind,ao,depth,along;varying vec2 engraving;
  uniform vec3 toneA,toneB;uniform float selected,baseCode;
  float ring(vec2 p,float sides,float radius){
    float sector=6.2831853/sides, a=atan(p.y,p.x);
    return abs(cos(floor(.5+a/sector)*sector-a)*length(p)-radius);
  }
  void main(){
    vec3 n=normalize(normal),v=vec3(0.,0.,1.);float rail=1.-step(.5,kind);
    vec3 clay=kind<.5?vec3(.785,.790,.755):(kind<1.5?toneA:toneB);
    float focus=step(1.5,selected);
    float band=min(1.,selected)*(1.-.7*focus)*(1.-smoothstep(.027,.032,abs(along)))*rail;
    float seam=rail*smoothstep(.153,.168,abs(along));
    clay*=1.-.17*seam;
    clay=mix(clay,vec3(.72,.41,.27),band);
    clay=mix(clay,vec3(.77,.52,.36),focus*rail*.56);
    if(rail<.5 && baseCode>=0.){
      float code=kind<1.5?baseCode:3.-baseCode;
      bool purine=code<.5||(code>1.5&&code<2.5);
      vec2 uv=vec2((engraving.x-.62)*2.7,engraving.y*.66);
      float outline=ring(uv-vec2(purine?.14:0.,0.),6.,.265);
      if(purine) outline=min(outline,ring(uv+vec2(.34,0.),5.,.215));
      clay*=1.-.26*(1.-smoothstep(.012,.036,outline));
    }
    vec3 key=normalize(vec3(-.57,-.72,.88)),fill=normalize(vec3(.84,.24,.46));
    float l=max(dot(n,key),0.),f=max(dot(n,fill),0.);
    vec3 reflected=reflect(-v,n);
    float strip=exp(-pow((reflected.x+.43)/.23,2.))*smoothstep(-.8,.55,reflected.z);
    float softbox=pow(max(dot(n,normalize(key+v)),0.),19.);
    float edge=pow(1.-clamp(n.z,0.,1.),3.);
    vec3 col=clay*(.51+.39*l+.11*f+.06*clamp(depth,-1.,1.))*ao;
    col+=vec3(.93,.97,1.)*(.105*softbox+rail*.085*strip+.03*edge);
    gl_FragColor=vec4(mix(vec3(.92,.916,.885),col,.94+.06*clamp(depth,-1.,1.)),1.);
  }`;
  const program = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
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
  const vertex = gl.createBuffer(),
    element = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertex);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.packed, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, element);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  const attrs = [
    ["p", 3, 0],
    ["n", 3, 3],
    ["part", 1, 6],
    ["shade", 1, 7],
    ["position", 1, 8],
    ["stamp", 2, 9],
  ].map(([name, size, start]) => [
    gl.getAttribLocation(program, name),
    size,
    start,
  ]);
  const u = Object.fromEntries(
    [
      "center",
      "view",
      "phase",
      "scale",
      "yaw",
      "lean",
      "delta",
      "toneA",
      "toneB",
      "baseCode",
      "selected",
    ].map((k) => [k, gl.getUniformLocation(program, k)]),
  );
  return {
    clear(w, h, d) {
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertex);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, element);
      for (const [a, size, start] of attrs) {
        gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a, size, gl.FLOAT, false, 44, start * 4);
      }
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(u.view, w, h);
      gl.uniform1f(u.scale, d.scale);
      gl.uniform1f(u.lean, d.lean);
    },
    draw(d, side, offset, selected, yaw, lo, hi, letters, inspecting) {
      gl.uniform2f(u.center, d.centers[side], d.mid);
      gl.uniform1f(u.yaw, yaw);
      for (let i = lo; i <= hi; i++) {
        gl.uniform2f(
          u.phase,
          Math.cos(i * model.turn),
          Math.sin(i * model.turn),
        );
        gl.uniform1f(u.delta, (i - offset) * model.rise);
        const code = "ACGT".indexOf(letters[i]);
        gl.uniform1f(u.baseCode, code);
        gl.uniform3fv(u.toneA, pigments[code] || pigments[4]);
        gl.uniform3fv(u.toneB, pigments[3 - code] || pigments[4]);
        gl.uniform1f(u.selected, i === selected ? (inspecting ? 2 : 1) : 0);
        gl.drawElements(gl.TRIANGLES, mesh.bodyLength, gl.UNSIGNED_SHORT, 0);
        if (i === 0 || i === mesh.centers.length - 1) {
          const [off, len] = mesh.endCaps[+(i !== 0)];
          gl.drawElements(gl.TRIANGLES, len, gl.UNSIGNED_SHORT, off * 2);
        }
      }
    },
    dispose() {
      gl.deleteBuffer(vertex);
      gl.deleteBuffer(element);
      gl.deleteProgram(program);
    },
  };
}
