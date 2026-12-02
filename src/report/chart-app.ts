// The browser script of the interactive chart page (chart-html.ts), as text.
//
// It reads the page's JSON data block, builds a lightweight-charts v5 chart
// (candles, a volume histogram on its own scale), draws the overlay zones,
// fib levels and volume profile through a series primitive, the lines as line
// series (stops and targets also as price lines with an axis label), the
// markers through createSeriesMarkers, and wires a toolbar (one toggle per
// layer and per kind group, a timeframe switch) and a hover tooltip.
//
// It is plain ES2017 kept in a string — no template literal, no `${` — so it
// can sit in this TypeScript file; tests/chart-html.test.ts runs `node --check`
// on it. It writes text with textContent only, never innerHTML: labels and
// reasons come from analysts' videos and are untrusted.
export const CHART_APP_JS = `(function () {
  "use strict";
  var LWC = window.LightweightCharts;
  var root = document.getElementById("uc-app");
  if (!LWC || !root) return;
  var payload = JSON.parse(document.getElementById("uc-data").textContent);
  var data = payload.data;
  var style = payload.style;
  var el = document.getElementById("uc-chart");
  var tip = document.getElementById("uc-tip");
  var bar = document.getElementById("uc-toolbar");

  // ---------- theme ----------
  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function theme() {
    var dark = !!(media && media.matches);
    return dark
      ? { bg: "#131722", text: "#d1d4dc", grid: "#232632", border: "#363a45", muted: "#868993", label: "#d1d4dc" }
      : { bg: "#ffffff", text: "#131722", grid: "#eef0f4", border: "#c3c6ce", muted: "#787b86", label: "#131722" };
  }
  var th = theme();

  // ---------- time ----------
  function toTime(d) {
    var t = Date.parse(d.length <= 10 ? d + "T00:00:00Z" : d);
    return Math.floor(t / 1000);
  }
  function weekKey(d) {
    var t = Date.parse(d.slice(0, 10) + "T00:00:00Z");
    var dow = (new Date(t).getUTCDay() + 6) % 7;
    return new Date(t - dow * 86400000).toISOString().slice(0, 10);
  }
  function resample(bars, tf) {
    var out = [];
    var cur = null;
    var key = null;
    for (var i = 0; i < bars.length; i++) {
      var b = bars[i];
      var k = tf === "1M" ? b.date.slice(0, 7) : weekKey(b.date);
      if (k !== key) {
        if (cur) out.push(cur);
        key = k;
        cur = { date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 };
      } else {
        cur.high = Math.max(cur.high, b.high);
        cur.low = Math.min(cur.low, b.low);
        cur.close = b.close;
        cur.volume += b.volume || 0;
      }
    }
    if (cur) out.push(cur);
    return out;
  }
  var RANK = { "15m": 0, "1h": 1, "4h": 2, "1d": 3, "1w": 4, "1M": 5 };
  function barsFor(tf) {
    if (tf === data.timeframe) return data.bars;
    var h = (data.htf && data.htf[tf]) || [];
    var r = RANK[tf] > RANK[data.timeframe] ? resample(data.bars, tf) : [];
    return r.length > h.length ? r : h;
  }

  // ---------- state ----------
  var layerOn = data.layers.map(function () { return true; });
  var groupOn = {};
  style.groups.forEach(function (g) { groupOn[g.id] = true; });
  var current = { tf: data.timeframe, bars: [], times: [] };

  function channel(layer) {
    return layer.source.indexOf("analyst:") === 0 ? layer.source.slice(8) || "analyst" : null;
  }
  function tfLabel(tf) {
    return tf === "1M" || tf === "15m" ? tf : tf.toUpperCase();
  }
  function fmt(p) {
    if (typeof p !== "number" || !isFinite(p)) return "";
    var a = Math.abs(p);
    return p.toFixed(a >= 1000 ? 2 : a >= 1 ? 2 : 5);
  }
  // The logical index of the last bar on or before a date (-0.5 before the first bar).
  function logicalOf(d) {
    var t = toTime(d);
    var times = current.times;
    var lo = 0, hi = times.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (times[mid] <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }
  function visibleLayers() {
    var out = [];
    data.layers.forEach(function (layer, i) { if (layerOn[i]) out.push({ layer: layer, ch: channel(layer) }); });
    return out;
  }
  function zoneTitle(z, ch) {
    var st = style.zones[z.kind];
    var label = (z.label && z.label.trim()) || st.name;
    if (typeof z.score === "number" && z.score > 1 && label.indexOf("×") < 0) label += " ×" + z.score;
    if (z.timeframe) label += " " + tfLabel(z.timeframe);
    if (z.state && z.state !== "fresh") label += " (" + z.state + ")";
    return ch ? ch + " · " + label : label;
  }
  function lineTitle(l, ch) {
    var label = (l.label && l.label.trim()) || style.lines[l.kind].name;
    if (l.timeframe) label += " " + tfLabel(l.timeframe);
    return ch ? ch + " · " + label : label;
  }
  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }

  // ---------- chart ----------
  var intraday = data.bars.length > 0 && data.bars[0].date.length > 10;
  var chart = LWC.createChart(el, {
    autoSize: true,
    layout: { background: { type: "solid", color: th.bg }, textColor: th.text, fontSize: 11, attributionLogo: true },
    grid: { vertLines: { color: th.grid }, horzLines: { color: th.grid } },
    rightPriceScale: { borderColor: th.border, scaleMargins: { top: 0.06, bottom: 0.22 } },
    timeScale: { borderColor: th.border, timeVisible: intraday, secondsVisible: false, rightOffset: 4 },
    crosshair: { mode: 0 }
  });
  var candles = chart.addSeries(LWC.CandlestickSeries, {
    upColor: style.candle.up, downColor: style.candle.down, borderVisible: false,
    wickUpColor: style.candle.up, wickDownColor: style.candle.down
  });
  var volume = chart.addSeries(LWC.HistogramSeries, {
    priceScaleId: "uc-volume", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false
  });
  chart.priceScale("uc-volume").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  var markersApi = LWC.createSeriesMarkers(candles, []);

  // ---------- the overlay primitive: zones, fib, volume profile ----------
  var drawn = { zones: [], fibs: [], profiles: [] };
  var primitive = {
    _req: null,
    attached: function (p) { this._req = p.requestUpdate; },
    detached: function () { this._req = null; },
    updateAllViews: function () {},
    paneViews: function () { return VIEWS; }
  };
  function xOf(logical) {
    return chart.timeScale().logicalToCoordinate(logical);
  }
  // The left (side -1) or right (side 1) edge of bar i. logicalToCoordinate takes whole indices only:
  // a fractional one maps to 0, so the half bar comes from the distance to the next bar.
  function edgeOf(i, side) {
    var c = xOf(i), next = xOf(i + 1);
    if (c === null || next === null) return c;
    return c + side * (next - c) / 2;
  }
  function yOf(price) {
    return candles.priceToCoordinate(price);
  }
  function zoneBox(z, width) {
    var a = logicalOf(z.from);
    if (a < 0 && current.times.length && toTime(z.from) > current.times[current.times.length - 1]) return null;
    var x1 = edgeOf(a < 0 ? 0 : a, -1);
    var x2;
    if (z.to) {
      var b = logicalOf(z.to);
      if (b < 0) return null;
      x2 = edgeOf(b, 1);
    } else x2 = width;
    var y1 = yOf(Math.max(z.low, z.high));
    var y2 = yOf(Math.min(z.low, z.high));
    if (x1 === null || x2 === null || y1 === null || y2 === null) return null;
    return { x1: x1, x2: x2, y1: y1, y2: y2 };
  }
  function drawBack(scope) {
    var ctx = scope.context;
    var w = scope.mediaSize.width;
    drawn.zones = [];
    drawn.profiles = [];
    visibleLayers().forEach(function (v) {
      v.layer.zones.forEach(function (z) {
        var st = style.zones[z.kind];
        if (!st || !groupOn[st.group]) return;
        var r = zoneBox(z, w);
        if (!r) return;
        var faded = z.state === "mitigated" || z.state === "filled";
        ctx.fillStyle = hexA(st.color, st.fill * (faded ? 0.45 : 1));
        ctx.fillRect(r.x1, r.y1, r.x2 - r.x1, Math.max(1, r.y2 - r.y1));
        if (v.ch) {
          ctx.save();
          ctx.setLineDash([5, 3]);
          ctx.strokeStyle = st.color;
          ctx.lineWidth = 1;
          ctx.strokeRect(r.x1 + 0.5, r.y1 + 0.5, r.x2 - r.x1 - 1, Math.max(1, r.y2 - r.y1 - 1));
          ctx.restore();
        }
        drawn.zones.push({ box: r, z: z, ch: v.ch, title: zoneTitle(z, v.ch), color: st.color, kind: z.kind });
      });
      var vp = v.layer.volumeProfile;
      if (vp && groupOn[style.volumeProfileGroup] && vp.bins && vp.bins.length) {
        var a = logicalOf(vp.from);
        var b = logicalOf(vp.to);
        var x0 = edgeOf(a < 0 ? 0 : a, -1);
        var xe = edgeOf(b < 0 ? 0 : b, 1);
        if (x0 === null || xe === null) return;
        var maxLen = Math.min(240, Math.max(60, (xe - x0) * 0.55));
        var maxVol = 0;
        vp.bins.forEach(function (bin) { if (bin.volume > maxVol) maxVol = bin.volume; });
        if (!(maxVol > 0)) return;
        vp.bins.forEach(function (bin) {
          var yt = yOf(bin.high), yb = yOf(bin.low);
          if (yt === null || yb === null) return;
          var poc = vp.poc >= bin.low && vp.poc <= bin.high;
          var inside = bin.high > vp.val && bin.low < vp.vah;
          ctx.fillStyle = poc ? "rgba(216,27,96,0.6)" : inside ? "rgba(0,137,123,0.35)" : "rgba(120,123,134,0.35)";
          ctx.fillRect(x0, yt + 0.5, (bin.volume / maxVol) * maxLen, Math.max(0.5, yb - yt - 1));
        });
        var py = yOf(vp.poc);
        if (py !== null) {
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = "#d81b60";
          ctx.beginPath();
          ctx.moveTo(x0, py);
          ctx.lineTo(Math.max(xe, x0 + maxLen), py);
          ctx.stroke();
          ctx.restore();
        }
        drawn.profiles.push({ x0: x0, x1: x0 + maxLen, vp: vp, ch: v.ch });
      }
    });
  }
  function drawFront(scope) {
    var ctx = scope.context;
    var w = scope.mediaSize.width;
    var t = theme();
    drawn.fibs = [];
    ctx.font = "10px ui-sans-serif, system-ui, sans-serif";
    ctx.textBaseline = "bottom";
    // Fib levels: one line per ratio from the impulse start, labelled with the ratio.
    if (groupOn[style.fibGroup]) {
      visibleLayers().forEach(function (v) {
        var fib = v.layer.fib;
        if (!fib) return;
        var a = logicalOf(fib.from.date), b = logicalOf(fib.to.date);
        var xa = xOf(a < 0 ? 0 : a), xb = xOf(b < 0 ? 0 : b);
        var ya = yOf(fib.from.price), yb = yOf(fib.to.price);
        if (xa === null || xb === null) return;
        var x0 = Math.min(xa, xb);
        if (ya !== null && yb !== null) {
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = t.muted;
          ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.stroke();
          ctx.restore();
        }
        fib.levels.forEach(function (lv) {
          var y = yOf(lv.price);
          if (y === null) return;
          var key = lv.ratio === 0.5 || lv.ratio === 0.618 || lv.ratio === 0.705;
          ctx.save();
          if (v.ch) ctx.setLineDash([5, 3]);
          ctx.strokeStyle = key ? "#5d606b" : "#9598a1";
          ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(w, y); ctx.stroke();
          ctx.restore();
          ctx.fillStyle = t.muted;
          ctx.fillText((v.ch ? v.ch + " · " : "") + lv.ratio + " (" + fmt(lv.price) + ")", x0 + 3, y - 2);
          drawn.fibs.push({ y: y, x0: x0, lv: lv, ch: v.ch });
        });
      });
    }
    // Zone labels, above the candles.
    drawn.zones.forEach(function (d) {
      if (d.kind === "premium" || d.kind === "discount" || d.kind === "leg-up" || d.kind === "leg-down") return;
      var h = d.box.y2 - d.box.y1;
      ctx.fillStyle = d.color;
      ctx.fillText(d.title, Math.max(2, d.box.x1 + 3), h >= 14 ? d.box.y1 + 12 : d.box.y1 - 2);
    });
  }
  var VIEWS = [
    { zOrder: function () { return "bottom"; }, renderer: function () { return { draw: function (target) { target.useMediaCoordinateSpace(drawBack); } }; } },
    { zOrder: function () { return "top"; }, renderer: function () { return { draw: function (target) { target.useMediaCoordinateSpace(drawFront); } }; } }
  ];
  candles.attachPrimitive(primitive);

  // ---------- lines, price lines, markers ----------
  var lineSeries = [];
  var priceLines = [];
  var lineHits = [];
  function clearLines() {
    lineSeries.forEach(function (s) { chart.removeSeries(s); });
    priceLines.forEach(function (p) { candles.removePriceLine(p); });
    lineSeries = [];
    priceLines = [];
    lineHits = [];
  }
  var DASH = { solid: 0, dotted: 1, dashed: 2 };
  function buildLines() {
    clearLines();
    var lastTime = current.times[current.times.length - 1];
    visibleLayers().forEach(function (v) {
      v.layer.lines.forEach(function (l) {
        var st = style.lines[l.kind];
        if (!st || !groupOn[st.group] || !l.points || !l.points.length) return;
        var title = lineTitle(l, v.ch);
        var pts = [];
        var seen = {};
        l.points.forEach(function (p) {
          var i = logicalOf(p.date);
          if (i < 0) i = 0;
          var t = current.times[i];
          if (t === undefined) return;
          if (seen[t] !== undefined) pts[seen[t]].value = p.price;
          else { seen[t] = pts.length; pts.push({ time: t, value: p.price }); }
        });
        pts.sort(function (a, b) { return a.time - b.time; });
        var ray = l.points.length === 1;
        if (ray && pts.length === 1 && pts[0].time !== lastTime) pts.push({ time: lastTime, value: pts[0].value });
        if (!pts.length) return;
        var risk = l.kind === "stop" || l.kind === "target";
        var s = chart.addSeries(LWC.LineSeries, {
          color: st.color,
          lineWidth: st.width > 1 ? 2 : 1,
          lineStyle: v.ch ? 2 : DASH[l.style || st.dash],
          lastValueVisible: ray && !risk,
          priceLineVisible: false,
          crosshairMarkerVisible: false,
          pointMarkersVisible: pts.length === 1,
          title: ray && !risk ? title : "",
          autoscaleInfoProvider: function () { return null; }
        });
        s.setData(pts);
        lineSeries.push(s);
        if (risk) {
          priceLines.push(candles.createPriceLine({
            price: l.points[l.points.length - 1].price, color: st.color, lineWidth: 1, lineStyle: 2,
            lineVisible: false, axisLabelVisible: true, title: title
          }));
        }
        lineHits.push({ l: l, ch: v.ch, title: title, pts: pts, ray: ray });
      });
    });
  }
  function buildMarkers() {
    var list = [];
    visibleLayers().forEach(function (v) {
      v.layer.markers.forEach(function (m) {
        var st = style.markers[m.kind];
        if (!st || !groupOn[st.group]) return;
        var i = logicalOf(m.date);
        if (i < 0) return;
        var shape = st.shape === "up" ? "arrowUp" : st.shape === "down" ? "arrowDown" : st.shape === "tag" ? "square" : "circle";
        var text = st.shape === "up" || st.shape === "down" ? "" : st.shape === "cross" ? "✕" + (m.text ? " " + m.text : "") : m.text || m.kind;
        list.push({
          time: current.times[i], position: m.position === "below" ? "belowBar" : "aboveBar", color: st.color,
          shape: shape, text: (v.ch && text ? v.ch + " · " : "") + text, size: st.shape === "text" || st.shape === "cross" ? 0 : 1, id: m.id
        });
      });
    });
    list.sort(function (a, b) { return a.time - b.time; });
    markersApi.setMarkers(list);
  }

  function setTimeframe(tf) {
    current.tf = tf;
    current.bars = barsFor(tf);
    current.times = current.bars.map(function (b) { return toTime(b.date); });
    candles.setData(current.bars.map(function (b, i) {
      return { time: current.times[i], open: b.open, high: b.high, low: b.low, close: b.close };
    }));
    volume.setData(current.bars.map(function (b, i) {
      return { time: current.times[i], value: b.volume || 0, color: b.close >= b.open ? hexA(style.candle.up, 0.35) : hexA(style.candle.down, 0.35) };
    }));
    rebuild();
    chart.timeScale().fitContent();
    // autoSize measures the container on the next frame: fit again once it has.
    if (window.requestAnimationFrame) window.requestAnimationFrame(function () { chart.timeScale().fitContent(); });
  }
  function rebuild() {
    buildLines();
    buildMarkers();
    if (primitive._req) primitive._req();
  }

  // ---------- toolbar ----------
  function button(text, pressed, onClick, swatch, dashed) {
    var b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-pressed", pressed ? "true" : "false");
    if (swatch) {
      var s = document.createElement("span");
      s.className = "uc-swatch" + (dashed ? " uc-dashed" : "");
      s.style.borderColor = swatch;
      if (!dashed) s.style.background = hexA(swatch, 0.45);
      b.appendChild(s);
    }
    b.appendChild(document.createTextNode(text));
    b.addEventListener("click", function () { onClick(b); });
    bar.appendChild(b);
    return b;
  }
  function sep() {
    var s = document.createElement("span");
    s.className = "uc-sep";
    bar.appendChild(s);
  }
  var tfs = [data.timeframe];
  ["1w", "1M"].forEach(function (tf) {
    if (tf !== data.timeframe && RANK[tf] > RANK[data.timeframe] && data.htf && data.htf[tf] && data.htf[tf].length) tfs.push(tf);
  });
  if (tfs.length > 1) {
    var tfButtons = [];
    tfs.forEach(function (tf) {
      tfButtons.push(button(tfLabel(tf), tf === data.timeframe, function (b) {
        tfButtons.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        setTimeframe(tf);
      }));
    });
    sep();
  }
  data.layers.forEach(function (layer, i) {
    var ch = channel(layer);
    button(ch ? ch : "Engine", true, function (b) {
      layerOn[i] = !layerOn[i];
      b.setAttribute("aria-pressed", layerOn[i] ? "true" : "false");
      rebuild();
    }, "#787b86", !!ch);
  });
  sep();
  var present = {};
  data.layers.forEach(function (layer) {
    layer.zones.forEach(function (z) { if (style.zones[z.kind]) present[style.zones[z.kind].group] = true; });
    layer.lines.forEach(function (l) { if (style.lines[l.kind]) present[style.lines[l.kind].group] = true; });
    layer.markers.forEach(function (m) { if (style.markers[m.kind]) present[style.markers[m.kind].group] = true; });
    if (layer.volumeProfile) present[style.volumeProfileGroup] = true;
    if (layer.fib) present[style.fibGroup] = true;
  });
  style.groups.forEach(function (g) {
    if (!present[g.id]) return;
    button(g.name, true, function (b) {
      groupOn[g.id] = !groupOn[g.id];
      b.setAttribute("aria-pressed", groupOn[g.id] ? "true" : "false");
      rebuild();
    }, g.color, false);
  });

  // ---------- tooltip ----------
  function distToSegment(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = dx * dx + dy * dy;
    var t = len ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len)) : 0;
    var cx = x1 + t * dx, cy = y1 + t * dy;
    return Math.sqrt((px - cx) * (px - cx) + (py - cy) * (py - cy));
  }
  function hitTest(x, y) {
    var w = el.clientWidth;
    var best = null;
    lineHits.forEach(function (h) {
      var pts = h.pts.map(function (p) { return { x: chart.timeScale().timeToCoordinate(p.time), y: yOf(p.value) }; });
      if (h.ray && pts.length) pts.push({ x: w, y: pts[pts.length - 1].y });
      for (var k = 0; k < pts.length; k++) {
        var a = pts[k], b = pts[k + 1] || pts[k];
        if (a.x === null || a.y === null || b.x === null || b.y === null) continue;
        var d = distToSegment(x, y, a.x, a.y, b.x, b.y);
        if (d <= 5 && (!best || d < best.d)) best = { d: d, kind: "line", h: h };
      }
    });
    if (best) return best;
    drawn.fibs.forEach(function (f) {
      var d = Math.abs(y - f.y);
      if (x >= f.x0 && d <= 4 && (!best || d < best.d)) best = { d: d, kind: "fib", f: f };
    });
    if (best) return best;
    for (var i = drawn.zones.length - 1; i >= 0; i--) {
      var z = drawn.zones[i];
      if (x >= z.box.x1 && x <= z.box.x2 && y >= z.box.y1 && y <= z.box.y2) {
        // The smallest zone under the cursor wins: a reload box sits inside a premium half.
        var area = (z.box.x2 - z.box.x1) * (z.box.y2 - z.box.y1);
        if (!best || area < best.area) best = { area: area, kind: "zone", d: z };
      }
    }
    if (best) return best;
    drawn.profiles.forEach(function (p) {
      if (x >= p.x0 && x <= p.x1) {
        var yv = yOf(p.vp.vah), yl = yOf(p.vp.val);
        if (yv !== null && yl !== null && y >= yv - 20 && y <= yl + 20) best = { kind: "vp", p: p };
      }
    });
    return best;
  }
  function line(text, cls) {
    var d = document.createElement("div");
    if (cls) d.className = cls;
    d.textContent = text;
    tip.appendChild(d);
  }
  function showTip(hit, point) {
    while (tip.firstChild) tip.removeChild(tip.firstChild);
    var reasons = [], ev = null;
    if (hit.kind === "zone") {
      var z = hit.d.z;
      line(hit.d.title, "uc-tip-title");
      line(fmt(Math.min(z.low, z.high)) + " – " + fmt(Math.max(z.low, z.high)) + " · " + z.kind + (z.score ? " · score " + z.score : ""));
      reasons = z.reasons || [];
      ev = z.evidence;
    } else if (hit.kind === "line") {
      var l = hit.h.l;
      line(hit.h.title, "uc-tip-title");
      line(l.points.map(function (p) { return fmt(p.price); }).join(" → ") + " · " + l.kind);
      reasons = l.reasons || [];
      ev = l.evidence;
    } else if (hit.kind === "fib") {
      line((hit.f.ch ? hit.f.ch + " · " : "") + "Fib " + hit.f.lv.ratio, "uc-tip-title");
      line(fmt(hit.f.lv.price));
    } else {
      var vp = hit.p.vp;
      line((hit.p.ch ? hit.p.ch + " · " : "") + "Volume profile", "uc-tip-title");
      line("POC " + fmt(vp.poc) + " · VA " + fmt(vp.val) + " – " + fmt(vp.vah));
    }
    reasons.forEach(function (r) { line("• " + r); });
    if (ev) line("[" + ev + "]", "uc-tip-ev");
    tip.hidden = false;
    var left = point.x + 14, top = point.y + 14;
    if (left + tip.offsetWidth > el.clientWidth) left = point.x - tip.offsetWidth - 14;
    if (top + tip.offsetHeight > el.clientHeight) top = point.y - tip.offsetHeight - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, top) + "px";
  }
  chart.subscribeCrosshairMove(function (param) {
    if (!param.point) { tip.hidden = true; return; }
    var hit = hitTest(param.point.x, param.point.y);
    if (!hit) { tip.hidden = true; return; }
    showTip(hit, param.point);
  });

  // ---------- colour scheme ----------
  function applyTheme() {
    var t = theme();
    chart.applyOptions({
      layout: { background: { type: "solid", color: t.bg }, textColor: t.text },
      grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } },
      rightPriceScale: { borderColor: t.border },
      timeScale: { borderColor: t.border }
    });
    if (primitive._req) primitive._req();
  }
  if (media) {
    if (media.addEventListener) media.addEventListener("change", applyTheme);
    else if (media.addListener) media.addListener(applyTheme);
  }

  setTimeframe(data.timeframe);
})();
`;
