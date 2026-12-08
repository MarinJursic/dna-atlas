// Film coordinates use a 1280 × 720 frame. Each rail has its own forward genomic axis.
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const blend = (a, b, t) => a + t * (b - a);
const tau = Math.PI * 2;

function line(ctx, points, color, width = 1) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function dot(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}
function ring(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, tau);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}
function photo(ctx, img, zoom, cx, cy) {
  const scale = Math.max(1280 / img.width, 720 / img.height) * zoom;
  const w = img.width * scale,
    h = img.height * scale;
  ctx.drawImage(img, (1280 - w) * cx, (720 - h) * cy, w, h);
}
function eyePlate(ctx, image, t) {
  photo(ctx, image, 1 + 0.055 * t, 0.54, 0.52);
  ctx.fillStyle = "rgba(11,14,16," + 0.51 * ease((t - 0.12) / 0.77) + ")";
  ctx.fillRect(0, 0, 1280, 720);
}
function retinaPlate(ctx, image, t) {
  ctx.save();
  ctx.translate(855, 350);
  ctx.scale(1 + 0.08 * t, 1 + 0.08 * t);
  ctx.translate(-855, -350);
  photo(ctx, image, 1, 0.5, 0.5);
  // Light enters at the cornea on the left. The warm arc marks the posterior lining.
  ctx.save();
  ctx.globalAlpha = 0.65 * ease(t * 6) * (1 - ease((t - 0.52) * 4));
  for (let i = -1; i <= 1; i++) {
    const ray = ctx.createLinearGradient(98, 0, 858, 0);
    ray.addColorStop(0, "transparent");
    ray.addColorStop(0.4, "#e8d9b6");
    ray.addColorStop(1, "#ffe4a8");
    line(
      ctx,
      [
        [98, 354 + i * 19],
        [468, 354 + i * 19],
        [856, 335],
      ],
      ray,
      1.8,
    );
  }
  ctx.restore();
  const arc = ease((t - 0.27) * 3);
  ctx.beginPath();
  ctx.moveTo(820, 214);
  ctx.quadraticCurveTo(888, 308, 865, 407);
  ctx.strokeStyle = "rgba(245,174,108," + 0.8 * arc + ")";
  ctx.lineWidth = 4;
  ctx.shadowColor = "#e88e50";
  ctx.shadowBlur = 12;
  ctx.stroke();
  ctx.shadowBlur = 0;
  if (arc > 0) {
    dot(ctx, 870, 337, 3.8, "#f4c18b");
    ring(ctx, 870, 337, 7 + 7 * ease(t), "rgba(254,209,152," + arc * 0.8 + ")");
  }
  ctx.restore();
  // A magnified cycle symbol explains reuse without implying molecular geometry.
  const cycle = ease((t - 0.36) / 0.3);
  if (cycle > 0) {
    ctx.save();
    ctx.globalAlpha = cycle;
    const cx = 1084,
      cy = 291,
      radius = 46;
    line(
      ctx,
      [
        [877, 335],
        [945, 291],
        [1018, 291],
      ],
      "#c79672",
      1.3,
    );
    const arcs = [
      [-0.42 * Math.PI, 0.46 * Math.PI, "#f1bc86"],
      [0.58 * Math.PI, 1.46 * Math.PI, "#92998c"],
    ];
    for (const [a, b, color] of arcs) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, a, b);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      const xx = cx + radius * Math.cos(b),
        yy = cy + radius * Math.sin(b);
      line(
        ctx,
        [
          [
            xx + 8 * Math.sin(b) + 4 * Math.cos(b),
            yy - 8 * Math.cos(b) + 4 * Math.sin(b),
          ],
          [xx, yy],
          [
            xx + 8 * Math.sin(b) - 4 * Math.cos(b),
            yy - 8 * Math.cos(b) - 4 * Math.sin(b),
          ],
        ],
        color,
        2,
      );
    }
    const phase = (t - 0.36) * tau * 2.7;
    const xx = cx + radius * Math.cos(phase),
      yy = cy + radius * Math.sin(phase);
    dot(ctx, xx, yy, 5, Math.cos(phase) > 0 ? "#ffe2b3" : "#b8c2b1");
    ctx.restore();
  }
}
function chromosomeScene(ctx, total, pair, data) {
  const { block, group, gene } = data;
  ctx.fillStyle = "#171d1c";
  ctx.fillRect(0, 0, 1280, 720);
  const glow = ctx.createRadialGradient(660, 310, 25, 640, 370, 750);
  glow.addColorStop(0, "#2a3530");
  glow.addColorStop(1, "#111615");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1280, 720);
  const yH = blend(356, 209, pair),
    yA = 502;
  const zoom =
    0.45 * ease((total - 0.04) / 0.28) + 0.55 * ease((pair - 0.2) / 0.63);
  const x = (bp, axis) => {
    const spans = group.map((row) => row[axis]);
    const size = axis === "h" ? block.hSize : block.aSize;
    const min = Math.min(...spans.map((s) => s[0])),
      max = Math.max(...spans.map((s) => s[1]));
    const pad = (max - min) * 0.1;
    return (
      125 +
      1030 *
        ((bp - blend(0, min - pad, zoom)) /
          (blend(size, max + pad, zoom) - blend(0, min - pad, zoom)))
    );
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(92, 75, 1096, 570);
  ctx.clip();
  const rail = (axis, y, opacity) => {
    ctx.save();
    ctx.globalAlpha = opacity;
    const size = axis === "h" ? block.hSize : block.aSize;
    const ends = [Math.max(98, x(0, axis)), Math.min(1182, x(size, axis))];
    ctx.lineCap = "round";
    line(
      ctx,
      [
        [ends[0], y],
        [ends[1], y],
      ],
      "#5a6860",
      11,
    );
    line(
      ctx,
      [
        [ends[0], y - 3],
        [ends[1], y - 3],
      ],
      "#a7afa0",
      2,
    );
    ctx.lineCap = "butt";
    for (let bp = 0; bp <= size; bp += 1e6) {
      const px = x(bp, axis);
      if (px < ends[0] || px > ends[1]) continue;
      const len = bp % 10e6 === 0 ? 13 : bp % 5e6 === 0 ? 8 : 3;
      line(
        ctx,
        [
          [px, y + 10],
          [px, y + 10 + len],
        ],
        "#89958b",
        1,
      );
    }
    for (const row of group) {
      const pos = row[axis],
        active = row.id === block.id;
      const color = active ? "#e5a078" : "#9aab9e";
      line(
        ctx,
        [
          [x(pos[0], axis), y],
          [x(pos[1], axis), y],
        ],
        color,
        active ? 14 : 9,
      );
    }
    ctx.restore();
  };
  // Project a ruled, half-twisted surface between the published endpoints.
  const reveal = ease((pair - 0.1) / 0.55);
  const twist = block.strand === "-" ? Math.PI * ease((pair - 0.58) / 0.4) : 0;
  if (reveal > 0) {
    const left = block.h.map((p) => x(p, "h")),
      right = block.a.map((p) => x(p, "a"));
    const orbit = -0.2 + 0.39 * total;
    const ribbons = [];
    for (let i = 0; i <= 68; i++) {
      const f = i / 68 - 0.5,
        pts = [];
      for (let j = 0; j <= 64; j++) {
        const s = (j / 64) * reveal,
          centre = ease(s),
          theta = twist * s;
        const radius = blend(left[1] - left[0], right[1] - right[0], centre);
        const z = radius * f * Math.sin(theta) * 0.67;
        const px =
          blend((left[0] + left[1]) / 2, (right[0] + right[1]) / 2, centre) +
          radius * f * Math.cos(theta);
        const py = blend(yH + 1, yA - 1, s);
        const perspective = 1250 / (1250 - z);
        pts.push([
          640 + (px - 640 + Math.sin(orbit) * z) * perspective,
          355 + (py - 355 - z * 0.22) * perspective,
        ]);
      }
      ribbons.push({ pts, depth: f * Math.sin(twist / 2) });
    }
    ribbons.sort((a, b) => a.depth - b.depth);
    ribbons.forEach(({ pts }, idx) =>
      line(
        ctx,
        pts,
        "rgba(239,168,122," + (idx % 4 === 0 ? 0.73 : 0.41) + ")",
        1.45,
      ),
    );
  }
  rail("h", yH, 1);
  if (pair > 0) rail("a", yA, ease(pair * 4));
  function pin(axis, y, span, alpha, dir) {
    ctx.save();
    ctx.globalAlpha = alpha;
    const px = x((span[0] + span[1]) / 2, axis),
      end = y + dir * 56;
    line(
      ctx,
      [
        [px, y],
        [px, end],
      ],
      "#f7e6cc",
      1.4,
    );
    dot(ctx, px, y, 4.4, "#fff0cf");
    dot(ctx, px, end, 4.5, "#ffb683");
    ring(ctx, px, end, 10, "#bb8669");
    ctx.restore();
  }
  pin("h", yH, gene.human, ease(total * 10 + 0.08), -1);
  pin("a", yA, gene.bonoboEnvelope, ease((pair - 0.72) * 4), 1);
  ctx.restore();
}

window.paintSight = function (canvas, time, data, images) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0);
  const timeline = data.timeline,
    end = timeline.at(-1).end;
  const eyeEnd = timeline[0].end,
    retinaEnd = timeline[2].end,
    pairStart = timeline[3].end;
  ctx.fillStyle = "#141817";
  ctx.fillRect(0, 0, 1280, 720);
  if (time < eyeEnd) eyePlate(ctx, images[0], clamp(time / eyeEnd));
  else if (time < retinaEnd)
    retinaPlate(ctx, images[1], clamp((time - eyeEnd) / (retinaEnd - eyeEnd)));
  else {
    const total = clamp((time - retinaEnd) / (end - retinaEnd));
    const pair = clamp((time - pairStart) / (end - pairStart));
    chromosomeScene(ctx, total, ease(pair / 0.79), data);
  }
  // Fade through charcoal between the photographic and coordinate scales.
  for (const boundary of [eyeEnd, retinaEnd]) {
    const opacity = 1 - ease(Math.abs(time - boundary) / 0.46);
    if (opacity > 0) {
      ctx.fillStyle = "rgba(20,24,23," + opacity + ")";
      ctx.fillRect(0, 0, 1280, 720);
    }
  }
};
