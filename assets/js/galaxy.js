/* 银河系结构示意：原生 Canvas 2D，无依赖、离线可用。
   只做「看得懂结构」的程度：中心棒、两条主旋臂与两条次旋臂、核球辉光、尘埃带、
   背景星场，并标出太阳系（猎户臂）。不是照片，比例经过压缩。
   交互：拖动旋转、竖向拖动改视角、点击聚焦后滚轮缩放、按钮缩放与俯视/侧视切换；
   进入视口才播放，离开暂停；prefers-reduced-motion 时只静态绘制。 */
(function () {
  "use strict";

  var canvas = document.getElementById("galaxy-canvas");
  if (!canvas || !canvas.getContext) return;

  var stage = canvas.parentElement;
  var ctx = canvas.getContext("2d");
  var reduceQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

  var viewButtons = Array.prototype.slice.call(document.querySelectorAll("[data-view]"));
  var zoomButtons = Array.prototype.slice.call(document.querySelectorAll("[data-zoom]"));

  var state = {
    angle: -0.38,
    zoom: 1,
    tilt: 1,
    dragging: false,
    visible: false,
    w: 0,
    h: 0,
    dpr: 1,
    raf: 0,
    dirty: true
  };

  var galaxy = null; // 离屏画布：星系本体，只在尺寸变化时重建
  var galaxyRadius = 0;
  var stars = [];

  /* ---------- 几何与取样 ---------- */

  var BAR_ANGLE = -0.45;
  var SUN_RADIUS = 0.56;
  var SUN_ANGLE = 1.02;

  var ARMS = [
    { start: BAR_ANGLE, wrap: 3.1, weight: 1.35, width: 0.085, r0: 0.2, warm: 0 },
    { start: BAR_ANGLE + Math.PI, wrap: 3.1, weight: 1.35, width: 0.085, r0: 0.2, warm: 0 },
    { start: BAR_ANGLE + Math.PI / 2, wrap: 2.3, weight: 0.85, width: 0.07, r0: 0.3, warm: 0.35 },
    { start: BAR_ANGLE - Math.PI / 2, wrap: 2.3, weight: 0.85, width: 0.07, r0: 0.3, warm: 0.35 }
  ];

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function gaussian() {
    return (Math.random() + Math.random() + Math.random() + Math.random() - 2) / 2;
  }

  function particleCount(width) {
    if (width < 620) return 2200;
    if (width < 1024) return 4200;
    return 6800;
  }

  /** 把星系画到离屏画布：先画盘面辉光与尘埃带，再撒恒星。 */
  function buildGalaxy(size) {
    var S = Math.max(720, Math.round(size));
    var c = S / 2;
    var R = S * 0.46;
    var cv = document.createElement("canvas");
    cv.width = S;
    cv.height = S;
    var g = cv.getContext("2d");

    // 盘面辉光：给尘埃带一点可压暗的底
    var disk = g.createRadialGradient(c, c, R * 0.04, c, c, R);
    disk.addColorStop(0, "rgba(168, 190, 220, 0.16)");
    disk.addColorStop(0.42, "rgba(120, 148, 190, 0.10)");
    disk.addColorStop(0.78, "rgba(92, 118, 158, 0.05)");
    disk.addColorStop(1, "rgba(70, 92, 128, 0)");
    g.fillStyle = disk;
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.fill();

    // 核球与中心棒
    var bulge = g.createRadialGradient(c, c, 0, c, c, R * 0.3);
    bulge.addColorStop(0, "rgba(255, 244, 214, 0.95)");
    bulge.addColorStop(0.22, "rgba(255, 222, 168, 0.72)");
    bulge.addColorStop(0.55, "rgba(240, 196, 140, 0.26)");
    bulge.addColorStop(1, "rgba(220, 180, 130, 0)");
    g.fillStyle = bulge;
    g.beginPath();
    g.arc(c, c, R * 0.3, 0, Math.PI * 2);
    g.fill();

    var nucleus = g.createRadialGradient(c, c, 0, c, c, R * 0.075);
    nucleus.addColorStop(0, "rgba(255, 252, 240, 0.98)");
    nucleus.addColorStop(0.5, "rgba(255, 238, 200, 0.6)");
    nucleus.addColorStop(1, "rgba(255, 226, 176, 0)");
    g.fillStyle = nucleus;
    g.beginPath();
    g.arc(c, c, R * 0.075, 0, Math.PI * 2);
    g.fill();

    g.save();
    g.translate(c, c);
    g.rotate(BAR_ANGLE);
    var bar = g.createLinearGradient(-R * 0.34, 0, R * 0.34, 0);
    bar.addColorStop(0, "rgba(255, 226, 176, 0)");
    bar.addColorStop(0.5, "rgba(255, 232, 190, 0.55)");
    bar.addColorStop(1, "rgba(255, 226, 176, 0)");
    g.fillStyle = bar;
    g.beginPath();
    g.ellipse(0, 0, R * 0.34, R * 0.085, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // 旋臂辉光：先用宽笔画一条连续光带，再撒点，避免旋臂看起来是断开的珠链
    ARMS.forEach(function (arm) {
      var path = new Path2D();
      for (var i = 0; i <= 90; i += 1) {
        var t = i / 90;
        var r = (arm.r0 + (1 - arm.r0) * t) * R;
        var theta = arm.start + t * arm.wrap;
        var x = c + Math.cos(theta) * r;
        var y = c + Math.sin(theta) * r;
        if (i === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      }
      g.strokeStyle = "rgba(150, 180, 220, 0.075)";
      g.lineWidth = R * (arm.wrap > 2.5 ? 0.105 : 0.075);
      g.lineCap = "round";
      g.stroke(path);
      g.strokeStyle = "rgba(196, 220, 244, 0.06)";
      g.lineWidth = R * 0.04;
      g.stroke(path);
    });

    // 尘埃带：沿旋臂内侧画暗色，稍微错开一点才像遮挡
    g.lineCap = "round";
    ARMS.forEach(function (arm) {
      for (var i = 0; i < 130; i += 1) {
        var t = i / 130;
        var r = (arm.r0 + (1 - arm.r0) * t) * R;
        var theta = arm.start + t * arm.wrap;
        var jitter = gaussian() * R * 0.012;
        var x = c + Math.cos(theta) * (r - R * 0.015) - Math.sin(theta) * jitter;
        var y = c + Math.sin(theta) * (r - R * 0.015) + Math.cos(theta) * jitter;
        g.strokeStyle = "rgba(6, 9, 14, " + (0.11 - t * 0.06).toFixed(3) + ")";
        g.lineWidth = R * (0.011 - t * 0.005);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(c + Math.cos(theta + 0.06) * r, c + Math.sin(theta + 0.06) * r);
        g.stroke();
      }
    });

    // 旋臂恒星
    var count = particleCount(window.innerWidth || 1280);
    var totalWeight = ARMS.reduce(function (sum, arm) {
      return sum + arm.weight;
    }, 0);

    for (var n = 0; n < count; n += 1) {
      var pick = Math.random() * totalWeight;
      var arm = ARMS[0];
      for (var a = 0; a < ARMS.length; a += 1) {
        pick -= ARMS[a].weight;
        if (pick <= 0) {
          arm = ARMS[a];
          break;
        }
      }
      var t = Math.sqrt(Math.random());
      var radial = (arm.r0 + (1 - arm.r0) * t) * R;
      var theta = arm.start + t * arm.wrap + gaussian() * 0.14 * (1 - t * 0.3);
      var spread = gaussian() * arm.width * R * (0.55 + t * 0.7);
      var x = c + Math.cos(theta) * radial - Math.sin(theta) * spread;
      var y = c + Math.sin(theta) * radial + Math.cos(theta) * spread;

      var warm = Math.random() < 0.18 + arm.warm * 0.2;
      var alpha = rand(0.42, 0.95) * (1 - t * 0.15);
      var size = rand(0.7, 1.85) * (S / 1400);
      g.fillStyle = warm
        ? "rgba(255, " + Math.round(rand(214, 232)) + ", " + Math.round(rand(176, 204)) + ", " + alpha.toFixed(3) + ")"
        : "rgba(" + Math.round(rand(198, 232)) + ", " + Math.round(rand(218, 240)) + ", 255, " + alpha.toFixed(3) + ")";
      g.beginPath();
      g.arc(x, y, size, 0, Math.PI * 2);
      g.fill();
    }

    // 年轻星团与电离氢区：少量更亮的点，给旋臂一点颗粒感
    for (var k = 0; k < 150; k += 1) {
      var armB = ARMS[k % ARMS.length];
      var tb = Math.sqrt(Math.random());
      var rb = (armB.r0 + (1 - armB.r0) * tb) * R;
      var thb = armB.start + tb * armB.wrap + gaussian() * 0.05;
      var xb = c + Math.cos(thb) * rb;
      var yb = c + Math.sin(thb) * rb;
      g.fillStyle = Math.random() < 0.45 ? "rgba(255, 196, 214, 0.75)" : "rgba(206, 230, 255, 0.8)";
      g.beginPath();
      g.arc(xb, yb, rand(1.2, 2.4) * (S / 1200), 0, Math.PI * 2);
      g.fill();
    }

    // 核球里的老年恒星：暖色、密度高
    for (var m = 0; m < Math.round(count * 0.18); m += 1) {
      var rr = Math.abs(gaussian()) * R * 0.2;
      var aa = Math.random() * Math.PI * 2;
      g.fillStyle = "rgba(255, " + Math.round(rand(220, 244)) + ", " + Math.round(rand(170, 206)) + ", " + rand(0.25, 0.7).toFixed(3) + ")";
      g.beginPath();
      g.arc(c + Math.cos(aa) * rr, c + Math.sin(aa) * rr, rand(0.5, 1.2) * (S / 1400), 0, Math.PI * 2);
      g.fill();
    }

    galaxy = cv;
    galaxyRadius = R;
  }

  function buildStars() {
    stars = [];
    var count = Math.round(state.w * state.h / 5200);
    for (var i = 0; i < count; i += 1) {
      stars.push({
        x: Math.random(),
        y: Math.random(),
        r: rand(0.4, 1.2),
        a: rand(0.12, 0.55)
      });
    }
  }

  /* ---------- 绘制 ---------- */

  function drawStars() {
    for (var i = 0; i < stars.length; i += 1) {
      var s = stars[i];
      ctx.fillStyle = "rgba(226, 236, 248, " + s.a + ")";
      ctx.fillRect(s.x * state.w, s.y * state.h, s.r, s.r);
    }
  }

  function draw() {
    var w = state.w;
    var h = state.h;
    if (!w || !h || !galaxy) return;

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawStars();

    var cx = w / 2;
    var cy = h / 2;
    var base = (Math.min(w, h) / 2) * (w < 620 ? 0.78 : 0.98);
    var scale = base * state.zoom;
    var tilt = state.tilt;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.angle);
    ctx.scale(scale / galaxyRadius, (scale / galaxyRadius) * tilt);
    ctx.drawImage(galaxy, -galaxyRadius, -galaxyRadius, galaxyRadius * 2, galaxyRadius * 2);
    // 侧视时压一条尘埃带，穿过盘面中缝
    if (tilt < 0.55) {
      var dustAlpha = (0.55 - tilt) / 0.55;
      ctx.fillStyle = "rgba(5, 8, 13, " + (0.72 * dustAlpha).toFixed(3) + ")";
      ctx.fillRect(-galaxyRadius * 0.98, -galaxyRadius * 0.022, galaxyRadius * 1.96, galaxyRadius * 0.044);
    }
    ctx.restore();

    drawSun(cx, cy, scale, tilt);
    state.dirty = false;
  }

  function plate(x, y, w, h) {
    ctx.fillStyle = "rgba(7, 13, 22, 0.72)";
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fill();
    } else {
      ctx.fillRect(x, y, w, h);
    }
  }

  function clampTo(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /** 把文字底板夹在画布内，引线连到底板最近的一边，避免小屏被裁掉。 */
  function labelBox(bx, by, bw, bh, fromX, fromY) {
    var x = clampTo(bx, 8, Math.max(8, state.w - bw - 8));
    var y = clampTo(by, 8, Math.max(8, state.h - bh - 8));
    var toX = clampTo(fromX, x, x + bw);
    var toY = clampTo(fromY, y, y + bh);
    ctx.strokeStyle = "rgba(237, 208, 159, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();
    plate(x, y, bw, bh);
    return { x: x, y: y, w: bw, h: bh };
  }

  function drawSun(cx, cy, scale, tilt) {
    var nx = Math.cos(SUN_ANGLE) * SUN_RADIUS;
    var ny = Math.sin(SUN_ANGLE) * SUN_RADIUS;
    var cos = Math.cos(state.angle);
    var sin = Math.sin(state.angle);
    var px = cx + (nx * cos - ny * sin) * scale;
    var py = cy + (nx * sin + ny * cos) * scale * tilt;

    ctx.font = '11px "Asteria Mono", "PingFang SC", "Noto Sans CJK SC", sans-serif';
    var line1 = "太阳系 · 猎户臂";
    var line2 = state.w < 620 ? "" : "距银心约 2.6 万光年";

    // 标记点：环 + 点，保证在星场上仍可见
    ctx.beginPath();
    ctx.arc(px, py, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(7, 13, 22, 0.72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(237, 208, 159, 0.9)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, 2.1, 0, Math.PI * 2);
    ctx.fillStyle = "#edd09f";
    ctx.fill();

    // 太阳系标注：默认放在右侧，靠近右边界时翻到左侧
    var w1 = ctx.measureText(line1).width;
    var w2 = line2 ? ctx.measureText(line2).width : 0;
    var bw = Math.max(w1, w2) + 14;
    var bh = line2 ? 36 : 22;
    var openRight = px + 58 + bw < state.w - 8;
    var bx = openRight ? px + 58 : px - 58 - bw;
    var box = labelBox(bx, py - (line2 ? 34 : 28), bw, bh, px, py);

    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "rgba(237, 243, 251, 0.95)";
    ctx.fillText(line1, box.x + 7, box.y + (line2 ? 21 : 16));
    if (line2) {
      ctx.fillStyle = "rgba(169, 188, 208, 0.92)";
      ctx.textBaseline = "top";
      ctx.fillText(line2, box.x + 7, box.y + 23);
    }

    // 银心标注：拉到核心左上方，避开中心棒
    var core = "银心 · 人马座 A*";
    var cw = ctx.measureText(core).width + 14;
    var coreBox = labelBox(cx - 92 - cw, cy - 70, cw, 22, cx, cy - 6);
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "rgba(237, 208, 159, 0.9)";
    ctx.fillText(core, coreBox.x + 7, coreBox.y + 16);
  }

  /* ---------- 尺寸与循环 ---------- */

  function resize() {
    var rect = stage.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var sizeChanged = w !== state.w || h !== state.h || dpr !== state.dpr;

    state.w = w;
    state.h = h;
    state.dpr = dpr;
    if (!sizeChanged) return;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";

    buildStars();
    if (!galaxy || Math.abs((galaxy.width / 2) / galaxyRadius - 1) > 0.001) {
      buildGalaxy(w < 700 ? 1100 : 1600);
    }
    draw();
  }

  function start() {
    if (state.raf || reduceQuery && reduceQuery.matches) return;
    state.raf = window.requestAnimationFrame(tick);
  }

  function stop() {
    if (state.raf) {
      window.cancelAnimationFrame(state.raf);
      state.raf = 0;
    }
  }

  function tick() {
    if (!state.visible) {
      state.raf = 0;
      return;
    }
    if (!state.dragging) {
      state.angle += 0.0016;
      state.dirty = true;
    }
    if (state.dirty) draw();
    state.raf = window.requestAnimationFrame(tick);
  }

  function renderStatic() {
    stop();
    draw();
  }

  /* ---------- 交互 ---------- */

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function syncViewButtons() {
    var edge = state.tilt < 0.55;
    viewButtons.forEach(function (button) {
      var isEdge = button.getAttribute("data-view") === "edge";
      button.setAttribute("aria-pressed", String(isEdge === edge));
    });
  }

  function setZoom(next) {
    state.zoom = clamp(next, 0.7, 2.6);
    state.dirty = true;
    if (reduceQuery && reduceQuery.matches) draw();
  }

  function resetView() {
    state.angle = -0.38;
    state.zoom = 1;
    state.tilt = 1;
    syncViewButtons();
    state.dirty = true;
    if (reduceQuery && reduceQuery.matches) draw();
  }

  canvas.addEventListener("pointerdown", function (event) {
    if (event.button != null && event.button !== 0) return;
    state.dragging = true;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    canvas.setPointerCapture && canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
  });

  canvas.addEventListener("pointermove", function (event) {
    if (!state.dragging) return;
    var dx = event.clientX - state.lastX;
    var dy = event.clientY - state.lastY;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    state.angle += dx * 0.006;
    state.tilt = clamp(state.tilt - dy * 0.0035, 0.16, 1);
    syncViewButtons();
    state.dirty = true;
    if (reduceQuery && reduceQuery.matches) draw();
  });

  function endDrag() {
    state.dragging = false;
    canvas.classList.remove("is-dragging");
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", function () {
    if (state.dragging) endDrag();
  });

  // 只有画布获得焦点时才拦截滚轮，避免页面滚动被吃掉
  canvas.addEventListener(
    "wheel",
    function (event) {
      if (document.activeElement !== canvas) return;
      event.preventDefault();
      setZoom(state.zoom * Math.exp(-event.deltaY * 0.0012));
    },
    { passive: false }
  );

  canvas.addEventListener("keydown", function (event) {
    var handled = true;
    switch (event.key) {
      case "ArrowLeft":
        state.angle -= 0.08;
        break;
      case "ArrowRight":
        state.angle += 0.08;
        break;
      case "ArrowUp":
        setZoom(state.zoom * 1.12);
        break;
      case "ArrowDown":
        setZoom(state.zoom / 1.12);
        break;
      case "Home":
        resetView();
        break;
      default:
        handled = false;
    }
    if (handled) {
      event.preventDefault();
      state.dirty = true;
      if (reduceQuery && reduceQuery.matches) draw();
    }
  });

  viewButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      state.tilt = button.getAttribute("data-view") === "edge" ? 0.16 : 1;
      syncViewButtons();
      state.dirty = true;
      if (reduceQuery && reduceQuery.matches) draw();
    });
  });

  zoomButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      var action = button.getAttribute("data-zoom");
      if (action === "in") setZoom(state.zoom * 1.2);
      else if (action === "out") setZoom(state.zoom / 1.2);
      else resetView();
    });
  });

  /* ---------- 生命周期 ---------- */

  if ("IntersectionObserver" in window) {
    var observer = new IntersectionObserver(
      function (entries) {
        state.visible = entries.some(function (entry) {
          return entry.isIntersecting;
        });
        if (state.visible) {
          draw();
          start();
        } else {
          stop();
        }
      },
      { rootMargin: "120px" }
    );
    observer.observe(stage);
  } else {
    state.visible = true;
    draw();
    start();
  }

  if ("ResizeObserver" in window) {
    new ResizeObserver(function () {
      resize();
    }).observe(stage);
  } else {
    window.addEventListener("resize", resize);
  }

  if (reduceQuery && reduceQuery.addEventListener) {
    reduceQuery.addEventListener("change", function () {
      if (reduceQuery.matches) renderStatic();
      else if (state.visible) start();
    });
  }

  resize();
  syncViewButtons();
  if (reduceQuery && reduceQuery.matches) renderStatic();
}());
