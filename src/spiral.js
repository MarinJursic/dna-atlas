// The ribbon is regularized across sequence changes. The sugar and base
// polygons use the ring atoms in each of the four deposited 1BNA motifs.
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
  const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  const delta = (a, b) => a.map((v, k) => v - b[k]);
  const unit = (a) => {
    const length = Math.hypot(...a) || 1;
    return a.map((x) => x / length);
  };
  const dot = (a, b) => a.reduce((v, x, i) => v + x * b[i], 0);
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const shift = (p, dir, t) => p.map((v, k) => v + dir[k] * t);
  const mean = (points) =>
    [0, 1, 2].map((k) => points.reduce((s, p) => s + p[k], 0) / points.length);
  const rotate = (p, c, s, y = 0) => [
    c * p[0] - s * p[2],
    p[1] + y,
    s * p[0] + c * p[2],
  ];
  const railAt = (seed, t) =>
    rotate(seed, Math.cos(t * turn), Math.sin(t * turn), t * rise);
  const slices = lowDetail ? 5 : 14;
  // Flat faces, clipped shoulders and a shallow crown catch light separately.
  const profile = [
    [1, 0],
    [0.9, 0.67],
    [0.65, 0.96],
    [0.3, 1],
    [-0.57, 0.96],
    [-0.92, 0.7],
    [-1, 0],
    [-0.92, -0.7],
    [-0.57, -0.96],
    [0.3, -1],
    [0.65, -0.96],
    [0.9, -0.67],
  ];
  const neighbors = [];
  for (let step = -2; step <= 2; step++) {
    const ends = rails.map((p) => railAt(p, step));
    for (let k = 1; k < 7; k++)
      neighbors.push({ p: mix(...ends, k / 7), r: 0.115, rail: false, step });
    for (const seed of rails)
      for (const t of [-0.32, 0, 0.32])
        neighbors.push({
          p: railAt(seed, step + t),
          r: 0.103,
          rail: true,
          step,
        });
  }

  function build(motif, known) {
    const vertices = [],
      normals = [],
      parts = [],
      shades = [],
      faces = [],
      triangles = [],
      caps = [[], []];
    function put(p, n, part, tone = 1) {
      vertices.push(p);
      normals.push(n);
      parts.push(part);
      shades.push(tone);
      return vertices.length - 1;
    }
    function join(a, b) {
      for (let j = 0; j < a.length; j++) {
        const k = (j + 1) % a.length;
        faces.push([a[j], a[k], b[k], b[j]]);
      }
    }
    for (const [side, seed] of rails.entries()) {
      let last;
      for (let k = 0; k <= slices; k++) {
        const t = k / slices - 0.5,
          p = railAt(seed, t),
          radial = unit([p[0], 0, p[2]]);
        const lateral = unit(cross([-p[2] * turn, rise, p[0] * turn], radial));
        const mount = 0.5 + 0.5 * Math.cos(t * 2 * Math.PI);
        const row = profile.map(([x, y], j) => {
          const u = 0.046 + 0.01 * mount,
            v = 0.071 + 0.019 * mount;
          const prev = profile[(j + profile.length - 1) % profile.length],
            next = profile[(j + 1) % profile.length];
          const n = unit(
            radial.map(
              (r, l) =>
                r * (next[1] - prev[1]) * v -
                lateral[l] * (next[0] - prev[0]) * u,
            ),
          );
          return put(
            shift(shift(p, radial, x * u), lateral, y * v),
            n,
            side ? 3 : 0,
          );
        });
        if (last) join(last, row);
        if (k === 0 || k === slices) caps[+(k !== 0)].push(row);
        last = row;
      }
    }
    // A ring plate has a chamfer around its perimeter. The recess in each
    // base makes fused purines recognizable even when their colors coincide.
    function plate(points, part, height, recess) {
      const center = mean(points);
      let axis = unit(
        cross(delta(points[1], points[0]), delta(points[2], points[0])),
      );
      if (axis[1] < 0) axis = axis.map((v) => -v);
      const rim = points.map((p) =>
        shift(p, axis, -dot(delta(p, center), axis)),
      );
      const radial = rim.map((p) => unit(delta(p, center)));
      function row(scale, h, face, edge, tone = 1) {
        return rim.map((p, j) =>
          put(
            shift(mix(center, p, scale), axis, h),
            unit(axis.map((v, k) => v * face + radial[j][k] * edge)),
            part,
            tone,
          ),
        );
      }
      const top = row(0.91, height, 1, 0),
        bottom = row(0.91, -height, -1, 0);
      const upper = row(1, height * 0.5, 0.28, 0.96),
        lower = row(1, -height * 0.5, -0.28, 0.96);
      join(top, upper);
      join(upper, lower);
      join(lower, bottom);
      for (const [sign, outer] of [
        [1, top],
        [-1, bottom],
      ]) {
        if (!recess) {
          faces.push(outer);
          continue;
        }
        const lip = row(0.51, sign * height, sign, 0);
        const well = row(0.41, sign * height * 0.42, sign * 0.67, -0.74, 0.72);
        join(outer, lip);
        join(lip, well);
        faces.push(well);
      }
    }
    function rod(a, b, r, part, tone = 1) {
      const axis = unit(delta(b, a));
      if (Math.hypot(...delta(b, a)) < 0.003) return;
      const ex = unit(
          cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]),
        ),
        ez = cross(axis, ex);
      const sides = lowDetail ? 6 : 10;
      let previous;
      for (const [p, size, slope] of [
        [a, 0.78, -0.55],
        [shift(a, axis, r * 0.24), 1, 0],
        [shift(b, axis, -r * 0.24), 1, 0],
        [b, 0.78, 0.55],
      ]) {
        const row = Array.from({ length: sides }, (_, j) => {
          const phi = (j / sides) * Math.PI * 2,
            n = ex.map((v, k) => v * Math.cos(phi) + ez[k] * Math.sin(phi));
          return put(
            shift(p, n, r * size),
            unit(shift(n, axis, slope)),
            part,
            tone,
          );
        });
        if (previous) join(previous, row);
        if (slope) faces.push(row);
        previous = row;
      }
    }
    // The second residue starts at its deposited phosphate.
    const split = motif.next[1];
    const residues = [new Map(), new Map()];
    motif.names.forEach((name, j) =>
      residues[+(j >= split)].set(name, motif.atoms[j].slice(0, 3)),
    );
    for (const [side, atoms] of residues.entries()) {
      const sugar = 4 + side,
        base = 1 + side;
      const palm = rails[side],
        inward = unit([palm[0], 0, palm[2]]);
      const seat = delta(shift(palm, inward, -0.073), atoms.get("C4'"));
      const at = (name) =>
        name.endsWith("'")
          ? atoms.get(name).map((v, k) => v + seat[k])
          : atoms.get(name);
      const ring = (names) => names.map(at);
      plate(ring(["C1'", "C2'", "C3'", "C4'", "O4'"]), sugar, 0.035, false);
      rod(rails[side], at("C4'"), 0.043, sugar);
      if (!known) continue;
      rod(at("C1'"), at(atoms.has("N9") ? "N9" : "N1"), 0.036, base);
      const six = ["N1", "C2", "N3", "C4", "C5", "C6"],
        five = ["C4", "C5", "N7", "C8", "N9"];
      const ringCenter = mean(
        ring(atoms.has("N9") ? [...new Set([...six, ...five])] : six),
      );
      const drawBase = (names) =>
        plate(
          ring(names).map((p) => mix(ringCenter, p, 1.08)),
          base,
          0.026,
          true,
        );
      drawBase(six);
      if (atoms.has("N9")) drawBase(five);
      // Extend the ring to its exocyclic Watson–Crick contact atom.
      for (const [name, parent] of [
        ["O6", "C6"],
        ["N6", "C6"],
        ["O4", "C4"],
        ["N4", "C4"],
        ["N2", "C2"],
        ["O2", "C2"],
      ])
        if (motif.contacts.some((pair) => motif.names[pair[side]] === name))
          rod(at(parent), at(name), 0.024, base);
    }
    if (known)
      for (const [i, [a, b]] of motif.contacts.entries()) {
        const start = motif.atoms[a].slice(0, 3),
          end = motif.atoms[b].slice(0, 3);
        // A broken contact is visually distinct from a covalent stem.
        for (const t of [0.1, 0.43, 0.76])
          rod(
            mix(start, end, t),
            mix(start, end, t + 0.16),
            0.009,
            6 + i,
            0.96,
          );
      }
    vertices.forEach((p, i) => {
      const rail = parts[i] === 0 || parts[i] === 3;
      let occlusion = 0;
      for (const o of neighbors) {
        if (!o.step && rail === o.rail) continue;
        const v = delta(o.p, p),
          d = dot(v, v);
        if (d < 0.003 || d > 1) continue;
        occlusion +=
          (Math.max(0, dot(v, normals[i])) * o.r * o.r * (1 - d)) /
          ((d + 0.015) * Math.sqrt(d));
      }
      shades[i] *= 1 - Math.min(0.31, occlusion * 0.36);
    });
    const packed = vertices.flatMap((p, i) => [
      ...p,
      ...normals[i],
      parts[i],
      shades[i],
    ]);
    function triangulate(f) {
      for (let j = 1; j < f.length - 1; j++)
        triangles.push(f[0], f[j], f[j + 1]);
    }
    faces.forEach(triangulate);
    const length = triangles.length;
    const ends = caps.map((cap) => {
      const start = triangles.length;
      cap.forEach(triangulate);
      return [start, triangles.length - start];
    });
    const edgeFaces = caps.map((cap) => faces.concat(cap));
    const anchors = [];
    for (let part = 0; part <= 8; part++) {
      const points = vertices.filter((_, i) => parts[i] === part);
      if (points.length) anchors[part] = mean(points);
    }
    return {
      vertices,
      anchors,
      parts,
      shades,
      packed,
      triangles,
      length,
      ends,
      facesAt(i) {
        return i === 0 ? edgeFaces[0] : i === count - 1 ? edgeFaces[1] : faces;
      },
    };
  }
  const packed = [],
    indices = [];
  const variants = [...model.motifs, model.motifs[0]].map((motif, index) => {
    const {
      packed: vertexData,
      triangles,
      ...shape
    } = build(motif, index < model.motifs.length);
    const firstVertex = packed.length / 8;
    shape.first = indices.length;
    packed.push(...vertexData);
    for (const vertex of triangles) indices.push(firstVertex + vertex);
    return shape;
  });
  const forBase = (letter) => {
    const index = "ACGT".indexOf(letter);
    return variants[index < 0 ? 4 : index];
  };
  const center = mean(rails);
  const centers = Array.from({ length: count }, (_, i) =>
    rotate(center, Math.cos(i * turn), Math.sin(i * turn), i * rise),
  );
  function pointAt(point, i) {
    return rotate(point, Math.cos(i * turn), Math.sin(i * turn), i * rise);
  }
  function projectStep(shape, i, project) {
    const c = Math.cos(i * turn),
      s = Math.sin(i * turn),
      o = project([0, i * rise, 0]);
    const axes = [
      [c, 0, s],
      [0, 1, 0],
      [-s, 0, c],
    ].map(([x, y, z]) => delta(project([x, i * rise + y, z]), o));
    return shape.vertices.map(([x, y, z]) => [
      o[0] + axes[0][0] * x + axes[1][0] * y + axes[2][0] * z,
      o[1] + axes[0][1] * x + axes[1][1] * y + axes[2][1] * z,
      o[2] + axes[0][2] * x + axes[1][2] * y + axes[2][2] * z,
    ]);
  }
  function hit(shape, i, x, y, project) {
    const points = projectStep(shape, i, project);
    let depth = -Infinity,
      part = -1,
      point;
    for (const face of shape.facesAt(i)) {
      const a = points[face[0]];
      for (let j = 1; j < face.length - 1; j++) {
        const b = points[face[j]],
          c = points[face[j + 1]];
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          ex = c[0] - a[0],
          ey = c[1] - a[1],
          det = dx * ey - dy * ex;
        if (Math.abs(det) < 1e-5) continue;
        const u = ((x - a[0]) * ey - (y - a[1]) * ex) / det,
          v = (dx * (y - a[1]) - dy * (x - a[0])) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
        if (z > depth) {
          depth = z;
          part = shape.parts[face[0]];
          const origin = shape.vertices[face[0]];
          point = origin.map(
            (p, k) =>
              p +
              u * (shape.vertices[face[j]][k] - p) +
              v * (shape.vertices[face[j + 1]][k] - p),
          );
        }
      }
    }
    return { depth, part, point: point && pointAt(point, i) };
  }
  return {
    packed: new Float32Array(packed),
    indices: new Uint16Array(indices),
    forBase,
    centers,
    pointAt,
    projectStep,
    hit,
  };
}

export function spiralGL(gl, mesh, model, camera, pigments, ribbonRGB) {
  if (!gl) return null;
  const shadowSize = Math.min(
    1536,
    gl.getParameter(gl.MAX_TEXTURE_SIZE),
    gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
  );
  // CSS swatches are sRGB. Light accumulation happens in linear RGB.
  const linear = (channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  const linearPigments = pigments.map((color) => color.map(linear));
  const linearRibbon = ribbonRGB
    .map((channel) => linear(channel).toFixed(5))
    .join(",");
  const light = `vec3 keyLight(){return normalize(vec3(-.60,-.81,.69));}`;
  const vs = `
  attribute vec3 p,n; attribute float part,shade;
  uniform vec2 center,view,phase; uniform float scale,yaw,lean,delta;
  varying vec3 normal; varying float kind,ao,depth;
  ${camera}
  ${light}
  uniform float lightPass,reach,offsetHeight;
  varying vec2 finishUV;
  varying vec3 grainDirection;
  varying vec3 shadowPoint;
  vec3 lightFrame(vec3 point){
    vec3 k=keyLight(), x=normalize(cross(vec3(0.,1.,0.),k));
    return vec3(dot(point,x),dot(point,cross(k,x)),-dot(point,k));
  }
  vec3 twist(vec3 v){return vec3(phase.x*v.x-phase.y*v.z,v.y,phase.y*v.x+phase.x*v.z);}
  void main(){
    vec3 local=twist(p);
    vec3 v=camera(local+vec3(0.,delta,0.));
    vec3 surface=local+vec3(0.,delta+offsetHeight,0.);
    finishUV=vec2(surface.x+.47*surface.z,surface.y+.31*surface.z);
    grainDirection=camera(vec3(-local.z,${(model.rise / model.turn).toFixed(6)},local.x));
    normal=camera(twist(n)); kind=part; ao=shade; depth=camera(twist(p)).z;
    vec2 xy=(center+scale*v.xy)/view;
    vec3 bounds=vec3(1.38)+abs(lightFrame(camera(vec3(0.,1.,0.))))*reach;
    vec3 lightPos=lightFrame(v)/bounds;
    shadowPoint=.5+.5*lightFrame(v+.010*normal)/bounds;
    gl_Position=lightPass>.5 ? vec4(lightPos,1.) : vec4(2.*xy.x-1.,1.-2.*xy.y,-v.z*.064,1.);
  }`;
  const fs = `precision highp float;
  varying vec3 normal; varying float kind,ao,depth;
  uniform vec3 toneA,toneB; uniform float focus,feature;
  varying vec3 shadowPoint;
  uniform sampler2D shadowMap,finishMap;
  varying vec2 finishUV;
  varying vec3 grainDirection;
  uniform float lightPass, hasShadow;
  ${light}
  float visibility(float facing){
    if(hasShadow<.5)return 1.;
    float lit=0., z=shadowPoint.z-(.0008+.0016*(1.-facing));
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 packedDepth=texture2D(shadowMap,shadowPoint.xy+vec2(float(x),float(y))*1.55/${shadowSize.toFixed(1)}).rg;
      lit+=step(z,packedDepth.x+packedDepth.y/255.);
    }
    return mix(.37,1.,lit/9.);
  }
  // Angular distance to a rectangular light, blurred by perceptual roughness.
  float panel(vec3 ray, vec3 axis, vec2 extent, float blur){
    vec3 right=normalize(cross(vec3(0.,1.,0.),axis));
    vec3 up=cross(axis,right);
    float facing=dot(ray,axis);
    vec2 gap=abs(vec2(dot(ray,right),dot(ray,up)) / max(facing,.01))-extent;
    return (1.-smoothstep(-blur,blur,max(gap.x,gap.y)))*step(.01,facing);
  }
  vec3 displayRGB(vec3 rgb){
    return mix(12.92*rgb,1.055*pow(max(rgb,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),rgb));
  }
  void main(){
    if(lightPass>.5){
      float z=gl_FragCoord.z;
      gl_FragColor=vec4(floor(z*255.)/255.,fract(z*255.),0.,1.);
      return;
    }
    bool rail=kind<.5 || abs(kind-3.)<.5;
    bool base=abs(kind-1.5)<.55;
    bool sugar=abs(kind-4.5)<.55;
    bool active=focus>1.5 && (feature<-.5 || abs(kind-feature)<.25);
    vec3 pigment=base?(kind<1.5?toneA:toneB)
        :(rail?vec3(${linearRibbon}):sugar?vec3(.57,.50,.36):vec3(.30,.295,.25));
    if(active && !base && feature>=0.)pigment=vec3(.5,.15,.058);
    vec3 n=normalize(normal), viewDir=vec3(0.,0.,1.);
    // Mip filtering removes subpixel surface detail as the helix moves away.
    vec3 finish=texture2D(finishMap,finishUV*(rail?vec2(4.2,.95):vec2(2.4))).rgb-.5;
    vec3 across=cross(n,normalize(grainDirection));
    n=normalize(n+(finish.x*across+finish.y*cross(across,n))*(rail?.024:.017));
    vec3 key=keyLight(), fill=normalize(vec3(.80,.12,.58));
    float noV=clamp(dot(n,viewDir),0.,1.);
    float keyCos=max(dot(n,key),0.), lit=visibility(keyCos);
    float ambient=mix(.14,.41,clamp(.5-.5*n.y,0.,1.));
    float front=clamp(.5+.5*depth,0.,1.);
    vec3 irradiance=vec3(.88,.94,1.)*ambient*ao
        +vec3(1.05,1.,.92)*(1.12*keyCos*lit)
        +vec3(.84,.92,1.)*(.24*max(dot(n,fill),0.));
    // A long softbox and a narrow kicker reveal the curvature as it turns.
    float roughness=(rail?.31:base?.30:.44)+finish.z*.025;
    vec3 ray=reflect(-viewDir,n);
    float broad=panel(ray,key,vec2(.55,.88),roughness);
    float strip=panel(ray,normalize(vec3(.80,-.12,.48)),vec2(.12,1.05),roughness*.68);
    vec3 environment=vec3(.10,.12,.14)+vec3(1.,.96,.89)*broad*3.1*lit
        +vec3(.86,.95,1.)*strip*2.7;
    vec3 f0=rail?vec3(.078,.084,.093):vec3(.043);
    vec3 fresnel=f0+(1.-f0)*pow(1.-noV,5.);
    vec3 radiance=((1.-fresnel)*pigment*irradiance + environment*fresnel*mix(.65,1.,ao))*mix(.78,1.05,front);
    // Compress only bright reflections to retain contrast across the base hues.
    float peak=max(max(radiance.r,radiance.g),radiance.b);
    if(peak>.72)radiance*= (.72+.28*(1.-exp(-((peak-.72)/.28))))/peak;
    vec3 col=displayRGB(radiance);
    if(focus>.5 && !active)col=vec3(mix(dot(col,vec3(.2126,.7152,.0722)),.94,.39));
    gl_FragColor=vec4(col,1.);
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
  // Render each molecule into a light-space depth map before its color pass.
  // RG depth packing also works on WebGL 1 devices without depth textures.
  const shadowMap = gl.createTexture(),
    shadowFrame = gl.createFramebuffer(),
    shadowDepth = gl.createRenderbuffer();
  gl.bindTexture(gl.TEXTURE_2D, shadowMap);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    shadowSize,
    shadowSize,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  );
  for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.NEAREST);
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
  gl.bindRenderbuffer(gl.RENDERBUFFER, shadowDepth);
  gl.renderbufferStorage(
    gl.RENDERBUFFER,
    gl.DEPTH_COMPONENT16,
    shadowSize,
    shadowSize,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFrame);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    shadowMap,
    0,
  );
  gl.framebufferRenderbuffer(
    gl.FRAMEBUFFER,
    gl.DEPTH_ATTACHMENT,
    gl.RENDERBUFFER,
    shadowDepth,
  );
  const shadowsReady =
    gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  // An original, tileable microfinish. The sampler averages it at smaller sizes.
  const finishSize = 128;
  const finishBytes = new Uint8Array(finishSize * finishSize * 4);
  let seed = 0xa57a5;
  for (let i = 0; i < finishBytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    finishBytes[i] = i % 4 === 3 ? 255 : seed >>> 24;
  }
  const finishMap = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, finishMap);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    finishSize,
    finishSize,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    finishBytes,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D, null);
  const attrs = [
    ["p", 3, 0],
    ["n", 3, 3],
    ["part", 1, 6],
    ["shade", 1, 7],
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
      "focus",
      "feature",
      "lightPass",
      "reach",
      "hasShadow",
      "finishMap",
      "offsetHeight",
      "shadowMap",
    ].map((k) => [k, gl.getUniformLocation(program, k)]),
  );
  return {
    clear(w, h, d) {
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertex);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, element);
      for (const [a, size, start] of attrs) {
        gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a, size, gl.FLOAT, false, 32, start * 4);
      }
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, finishMap);
      gl.uniform1i(u.finishMap, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(u.view, w, h);
      gl.uniform1f(u.lean, d.lean);
    },
    draw(d, side, offset, selected, yaw, lo, hi, letters, feature) {
      gl.uniform2f(u.center, d.centers[side], d.mid);
      gl.uniform1f(u.scale, d.scale);
      gl.uniform1f(u.yaw, yaw);
      gl.uniform1f(u.offsetHeight, offset * model.rise);
      gl.uniform1f(
        u.reach,
        Math.max(offset - lo, hi - offset) * model.rise + 0.25,
      );
      gl.uniform1f(u.feature, feature ?? -1);
      gl.uniform1f(u.hasShadow, shadowsReady ? 1 : 0);
      gl.uniform1i(u.shadowMap, 0);
      function renderSteps(lightPass) {
        gl.uniform1f(u.lightPass, lightPass ? 1 : 0);
        for (let i = lo; i <= hi; i++) {
          gl.uniform2f(
            u.phase,
            Math.cos(i * model.turn),
            Math.sin(i * model.turn),
          );
          gl.uniform1f(u.delta, (i - offset) * model.rise);
          const code = "ACGT".indexOf(letters[i]);
          const shape = mesh.forBase(letters[i]);
          if (!lightPass) {
            gl.uniform3fv(u.toneA, linearPigments[code] || linearPigments[4]);
            gl.uniform3fv(
              u.toneB,
              linearPigments[3 - code] || linearPigments[4],
            );
            gl.uniform1f(
              u.focus,
              feature === null ? 0 : i === selected ? 2 : 1,
            );
          }
          gl.drawElements(
            gl.TRIANGLES,
            shape.length,
            gl.UNSIGNED_SHORT,
            shape.first * 2,
          );
          if (i === 0 || i === mesh.centers.length - 1) {
            const [off, len] = shape.ends[+(i !== 0)];
            gl.drawElements(
              gl.TRIANGLES,
              len,
              gl.UNSIGNED_SHORT,
              (shape.first + off) * 2,
            );
          }
        }
      }
      if (shadowsReady) {
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFrame);
        gl.viewport(0, 0, shadowSize, shadowSize);
        gl.disable(gl.DITHER);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.3, 1);
        gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        renderSteps(true);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.enable(gl.DITHER);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(0, 0, 0, 0);
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.bindTexture(gl.TEXTURE_2D, shadowMap);
      }
      renderSteps(false);
    },
    dispose() {
      gl.deleteTexture(shadowMap);
      gl.deleteTexture(finishMap);
      gl.deleteFramebuffer(shadowFrame);
      gl.deleteRenderbuffer(shadowDepth);
      gl.deleteBuffer(vertex);
      gl.deleteBuffer(element);
      gl.deleteProgram(program);
    },
  };
}
