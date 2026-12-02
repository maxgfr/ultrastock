// The browser script of the interactive chart page (chart-html.ts), as text.
//
// It reads the page's JSON data block, builds a lightweight-charts v5 chart
// (candles, a volume histogram on its own scale), draws the overlay zones,
// fib levels, volume profile and inline labels through a series primitive,
// the lines as line series (each level's price as one axis label, levels at
// the same price merged), the markers through createSeriesMarkers, and wires
// a toolbar (Focus / All, one toggle per layer and per kind group, a
// timeframe switch) and a hover tooltip with each drawing's full text.
//
// It opens like the static SVG: the focus view (the essential drawings, the
// priorities chart-focus.ts computed into `view`) on the last ~130 bars, with
// empty bars on the right; the price scale fits the visible candles only.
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
  var view = payload.view;
  var opts = payload.opts;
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
  // "focus": the essential drawings (priority 1); "full": all of them, the higher-timeframe context faint.
  var detail = "focus";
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
    return p.toFixed(a >= 1 ? 2 : 5);
  }
  function clip(s) {
    s = String(s || "").trim();
    return s.length > opts.labelMax ? s.slice(0, opts.labelMax - 1).trim() + "…" : s;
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
    data.layers.forEach(function (layer, i) {
      if (layerOn[i]) out.push({ layer: layer, ch: channel(layer), view: view[i], i: i });
    });
    return out;
  }
  function shown(v, kind, k) {
    return v.view[kind][k] <= (detail === "focus" ? 1 : 3);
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
    timeScale: { borderColor: th.border, timeVisible: intraday, secondsVisible: false, rightOffset: opts.rightOffset },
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

  // ---------- the overlay primitive: zones, ray extensions, fib, volume profile, inline labels ----------
  var drawn = { zones: [], fibs: [], profiles: [] };
  var markerSpots = [];
  var axisSpots = [];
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
      v.layer.zones.forEach(function (z, k) {
        var st = style.zones[z.kind];
        if (!st || !groupOn[st.group] || !shown(v, "zones", k)) return;
        var r = zoneBox(z, w);
        if (!r) return;
        var prio = v.view.zones[k];
        var faded = z.state === "mitigated" || z.state === "filled";
        // Higher-timeframe context: half the fill, a thin dotted edge.
        ctx.fillStyle = hexA(st.color, st.fill * (faded ? 0.45 : 1) * (prio === 3 ? 0.5 : 1));
        ctx.fillRect(r.x1, r.y1, r.x2 - r.x1, Math.max(1, r.y2 - r.y1));
        if (prio === 3 || v.ch) {
          ctx.save();
          ctx.setLineDash(prio === 3 ? [2, 3] : [5, 3]);
          ctx.strokeStyle = prio === 3 ? hexA(st.color, 0.7) : st.color;
          ctx.lineWidth = prio === 3 ? 0.75 : 1;
          ctx.strokeRect(r.x1 + 0.5, r.y1 + 0.5, r.x2 - r.x1 - 1, Math.max(1, r.y2 - r.y1 - 1));
          ctx.restore();
        }
        drawn.zones.push({ box: r, z: z, ch: v.ch, title: v.view.zoneLabels[k][1], short: v.view.zoneLabels[k][0], color: st.color, kind: z.kind, prio: prio });
      });
      var vp = v.layer.volumeProfile;
      if (detail === "full" && vp && groupOn[style.volumeProfileGroup] && vp.bins && vp.bins.length) {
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
    // A level runs on into the empty bars right of the last one, up to the price axis.
    var xl = current.times.length ? chart.timeScale().timeToCoordinate(current.times[current.times.length - 1]) : null;
    if (xl !== null) {
      lineHits.forEach(function (h) {
        if (!h.ray) return;
        var y = yOf(h.pts[h.pts.length - 1].value);
        if (y === null) return;
        ctx.save();
        ctx.setLineDash(h.dash);
        ctx.strokeStyle = h.color;
        ctx.lineWidth = h.width;
        ctx.beginPath(); ctx.moveTo(xl, y); ctx.lineTo(w, y); ctx.stroke();
        ctx.restore();
      });
    }
  }
  function drawFront(scope) {
    var ctx = scope.context;
    var w = scope.mediaSize.width;
    var h = scope.mediaSize.height;
    var t = theme();
    drawn.fibs = [];
    ctx.font = "10px ui-sans-serif, system-ui, sans-serif";
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    // Every label claims its box; a label with no free spot is left out (its tooltip keeps it).
    var taken = [];
    function free(b) {
      if (b.x1 < 0 || b.x2 > w || b.y1 < 0 || b.y2 > h) return false;
      for (var i = 0; i < taken.length; i++) {
        var o = taken[i];
        if (b.x1 < o.x2 && b.x2 > o.x1 && b.y1 < o.y2 && b.y2 > o.y1) return false;
      }
      return true;
    }
    function place(text, color, spots) {
      text = clip(text);
      var tw = ctx.measureText(text).width + 2;
      for (var i = 0; i < spots.length; i++) {
        var s = spots[i];
        var x1 = s.anchor === "end" ? s.x - tw : s.anchor === "middle" ? s.x - tw / 2 : s.x;
        var b = { x1: x1, y1: s.y - 9, x2: x1 + tw, y2: s.y + 3 };
        if (!free(b)) continue;
        taken.push(b);
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.strokeStyle = t.bg;
        ctx.strokeText(text, x1, s.y);
        ctx.fillStyle = color;
        ctx.fillText(text, x1, s.y);
        return true;
      }
      return false;
    }
    // The markers and the axis labels' titles are drawn by the library: keep their places free.
    markerSpots.forEach(function (m) {
      var x = chart.timeScale().timeToCoordinate(m.time);
      var y = yOf(m.price);
      if (x === null || y === null) return;
      taken.push(m.above ? { x1: x - 12, y1: y - 26, x2: x + 12, y2: y } : { x1: x - 12, y1: y, x2: x + 12, y2: y + 26 });
    });
    axisSpots.forEach(function (a) {
      var y = yOf(a.price);
      if (y === null) return;
      taken.push({ x1: w - a.width, y1: y - 9, x2: w, y2: y + 9 });
    });
    // Fib levels (full view): one line per ratio from the impulse start, labelled with the ratio.
    var labels = [];
    if (detail === "full" && groupOn[style.fibGroup]) {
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
          labels.push({ prio: 2, text: (v.ch ? v.view.initials + " " : "") + lv.ratio + " (" + fmt(lv.price) + ")", color: t.muted, spots: [{ x: x0 + 3, y: y - 3, anchor: "start" }, { x: x0 + 3, y: y + 11, anchor: "start" }] });
          drawn.fibs.push({ y: y, x0: x0, lv: lv, ch: v.ch });
        });
      });
    }
    // Zone labels: inside the top-left corner, lower inside, just above or below, then at the right end.
    drawn.zones.forEach(function (d) {
      if (d.kind === "premium" || d.kind === "discount" || d.kind === "leg-up" || d.kind === "leg-down") return;
      var r = d.box;
      var x = Math.max(2, r.x1) + 3;
      var spots = [];
      for (var k = 0, ly = r.y1 + 11; k < 4 && ly <= r.y2 - 2; k++, ly += 12) spots.push({ x: x, y: ly, anchor: "start" });
      spots.push({ x: x, y: r.y1 - 3, anchor: "start" }, { x: x, y: r.y2 + 11, anchor: "start" });
      spots.push({ x: Math.min(w, r.x2) - 3, y: r.y1 + 11, anchor: "end" }, { x: Math.min(w, r.x2) - 3, y: r.y1 - 3, anchor: "end" });
      labels.push({ prio: d.prio, text: d.short, color: d.prio === 3 ? hexA(d.color, 0.75) : d.color, spots: spots });
    });
    // Break lines (BOS / CHoCH) labelled over their middle, sloped lines at their end.
    lineHits.forEach(function (hh) {
      if (hh.ray || hh.flat || hh.pts.length < 2) return;
      var p1 = hh.pts[hh.pts.length - 2], p2 = hh.pts[hh.pts.length - 1];
      var x1 = chart.timeScale().timeToCoordinate(p1.time), x2 = chart.timeScale().timeToCoordinate(p2.time);
      var y2 = yOf(p2.value);
      if (x2 === null || y2 === null) return;
      var spots = hh.kind === "bos" || hh.kind === "choch"
        ? [{ x: ((x1 === null ? 0 : x1) + x2) / 2, y: y2 - 4, anchor: "middle" }, { x: ((x1 === null ? 0 : x1) + x2) / 2, y: y2 + 12, anchor: "middle" }]
        : [{ x: x2 + 4, y: y2 - 4, anchor: "start" }, { x: x2 + 4, y: y2 + 12, anchor: "start" }, { x: x2 - 4, y: y2 - 6, anchor: "end" }];
      labels.push({ prio: hh.prio, text: hh.short, color: hh.color, spots: spots });
    });
    labels.sort(function (a, b) { return a.prio - b.prio; });
    labels.forEach(function (lb) { place(lb.text, lb.color, lb.spots); });
  }
  var VIEWS = [
    { zOrder: function () { return "bottom"; }, renderer: function () { return { draw: function (target) { target.useMediaCoordinateSpace(drawBack); } }; } },
    { zOrder: function () { return "top"; }, renderer: function () { return { draw: function (target) { target.useMediaCoordinateSpace(drawFront); } }; } }
  ];
  candles.attachPrimitive(primitive);

  // ---------- lines, axis labels, markers ----------
  var lineSeries = [];
  var lineHits = [];
  function clearLines() {
    lineSeries.forEach(function (s) { chart.removeSeries(s); });
    lineSeries = [];
    lineHits = [];
    axisSpots = [];
  }
  var DASH = { solid: 0, dotted: 1, dashed: 2 };
  var CANVAS_DASH = { 0: [], 1: [1.5, 3], 2: [6, 4] };
  // Two levels closer than this share one axis label: a fraction of the price span of the bars the chart opens on.
  function mergeTolerance() {
    var bars = current.bars.slice(-opts.visibleBars);
    var lo = Infinity, hi = -Infinity;
    bars.forEach(function (b) { if (b.low < lo) lo = b.low; if (b.high > hi) hi = b.high; });
    return hi > lo ? (hi - lo) * opts.mergeFraction : 0;
  }
  // Each distinct name once, an analyst's initials said once: "PMH · BSL", "CLT Target · Key".
  function mergedName(names, initials) {
    var seen = {}, said = {}, out = [];
    names.forEach(function (name) {
      if (!name || seen[name]) return;
      seen[name] = true;
      var sp = name.indexOf(" ");
      var head = sp > 0 ? name.slice(0, sp) : "";
      if (head && initials.indexOf(head) >= 0) {
        out.push(said[head] ? name.slice(sp + 1) : name);
        said[head] = true;
      } else out.push(name);
    });
    return clip(out.join(" · "));
  }
  function buildLines() {
    clearLines();
    var lastTime = current.times[current.times.length - 1];
    var levels = [];
    var initials = [];
    visibleLayers().forEach(function (v) {
      if (v.view.initials) initials.push(v.view.initials);
      v.layer.lines.forEach(function (l, k) {
        var st = style.lines[l.kind];
        if (!st || !groupOn[st.group] || !l.points || !l.points.length || !shown(v, "lines", k)) return;
        var prio = v.view.lines[k];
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
        var n = l.points.length;
        var flat = !ray && l.kind !== "bos" && l.kind !== "choch" && l.points[n - 1].price === l.points[n - 2].price;
        var lineStyle = prio === 3 ? 1 : v.ch ? 2 : DASH[l.style || st.dash];
        var color = prio === 3 ? hexA(st.color, 0.7) : st.color;
        var width = prio === 3 ? 1 : st.width > 1 ? 2 : 1;
        var s = chart.addSeries(LWC.LineSeries, {
          color: color,
          lineWidth: width,
          lineStyle: lineStyle,
          lastValueVisible: false,
          priceLineVisible: false,
          crosshairMarkerVisible: false,
          pointMarkersVisible: pts.length === 1,
          title: "",
          autoscaleInfoProvider: function () { return null; }
        });
        s.setData(pts);
        lineSeries.push(s);
        if (ray || flat) levels.push({ price: l.points[n - 1].price, name: v.view.lineLabels[k][0], series: s, rank: prio * 1000 + levels.length });
        lineHits.push({
          l: l, ch: v.ch, title: v.view.lineLabels[k][1], short: v.view.lineLabels[k][0], pts: pts, ray: ray, flat: flat,
          kind: l.kind, prio: prio, color: color, width: width, dash: CANVAS_DASH[lineStyle] || []
        });
      });
    });
    // One axis label per price: levels within the tolerance share it, the most essential one leads.
    var tol = mergeTolerance();
    levels.sort(function (a, b) { return b.price - a.price || a.rank - b.rank; });
    var groups = [];
    levels.forEach(function (lv) {
      var g = groups[groups.length - 1];
      if (g && (g[0].price - lv.price <= tol || fmt(g[0].price) === fmt(lv.price))) g.push(lv);
      else groups.push([lv]);
    });
    // The label is the lead line's own last-value label, not a price line on the candles: a line
    // series has no say in the autoscale, so a far level never stretches the price scale.
    groups.forEach(function (g) {
      g.sort(function (a, b) { return a.rank - b.rank; });
      var title = mergedName(g.map(function (x) { return x.name; }), initials);
      g[0].series.applyOptions({ lastValueVisible: true, title: title });
      axisSpots.push({ price: g[0].price, width: title.length * 6 + 16 });
    });
  }
  function buildMarkers() {
    var list = [];
    markerSpots = [];
    visibleLayers().forEach(function (v) {
      v.layer.markers.forEach(function (m, k) {
        var st = style.markers[m.kind];
        if (!st || !groupOn[st.group] || !shown(v, "markers", k)) return;
        var i = logicalOf(m.date);
        if (i < 0) return;
        var shape = st.shape === "up" ? "arrowUp" : st.shape === "down" ? "arrowDown" : st.shape === "tag" ? "square" : "circle";
        var text = st.shape === "up" || st.shape === "down" ? "" : st.shape === "cross" ? "✕" + (m.text ? " " + m.text : "") : m.text || m.kind;
        list.push({
          time: current.times[i], position: m.position === "below" ? "belowBar" : "aboveBar", color: st.color,
          shape: shape, text: clip((v.ch && text ? v.view.initials + " " : "") + text), size: st.shape === "text" || st.shape === "cross" ? 0 : 1, id: m.id
        });
        markerSpots.push({ time: current.times[i], price: m.price, above: m.position !== "below" });
      });
    });
    list.sort(function (a, b) { return a.time - b.time; });
    markersApi.setMarkers(list);
  }

  // The last bars (about six months of daily ones) with empty bars on their right; the rest scrolls into view.
  function showRecent() {
    var n = current.bars.length;
    if (!n) return;
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - opts.visibleBars) - 0.5, to: n - 1 + opts.rightOffset });
  }
  function setTimeframe(tf) {
    current.tf = tf;
    current.bars = barsFor(tf);
    current.times = current.bars.map(function (b) { return toTime(b.date); });
    candles.setData(current.bars.map(function (b, i) {
      return { time: current.times[i], open: b.open, high: b.high, low: b.low, close: b.close };
    }));
    // A bar without volume is whitespace: a zero would still draw a one-pixel bar.
    volume.setData(current.bars.map(function (b, i) {
      if (!(b.volume > 0)) return { time: current.times[i] };
      return { time: current.times[i], value: b.volume, color: b.close >= b.open ? hexA(style.candle.up, 0.35) : hexA(style.candle.down, 0.35) };
    }));
    // No volume (an index): the candles take the room the volume pane would.
    var hasVolume = current.bars.some(function (b) { return b.volume > 0; });
    chart.priceScale("right").applyOptions({ scaleMargins: { top: 0.06, bottom: hasVolume ? 0.22 : 0.06 } });
    rebuild();
    showRecent();
    // autoSize measures the container on the next frame: frame the bars again once it has.
    if (window.requestAnimationFrame) window.requestAnimationFrame(showRecent);
  }
  function rebuild() {
    buildLines();
    buildMarkers();
    if (primitive._req) primitive._req();
  }

  // ---------- toolbar ----------
  function button(text, pressed, onClick, swatch, dashed, hint) {
    var b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-pressed", pressed ? "true" : "false");
    if (hint) b.title = hint;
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
  var detailButtons = [];
  [["focus", "Focus", "The essential drawings: recent swings, last break, invalidation, stop, targets, best zones, analysts' levels"],
   ["full", "All", "Every drawing, the higher-timeframe context faint"]].forEach(function (d) {
    detailButtons.push(button(d[1], detail === d[0], function (b) {
      detail = d[0];
      detailButtons.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      rebuild();
    }, null, false, d[2]));
  });
  sep();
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
