/* =====================================================================
   Renovu – visualizador 3D do boneco R6 (WebGL puro, sem bibliotecas)
   Modelo: /assets/models/r6.json (extraído do roblox-r6-rigged.fbx)
   O boneco fica PARADO na pose padrão e só gira quando o usuário arrasta.
   Uso: Renovu3D.mount(elemento, { colors: {...}, yaw, pitch, fov, interactive })
   ===================================================================== */
(function () {
  'use strict';
  var BASE = '/assets/models/';
  var DEFAULT_COLORS = { head: '#f5cd30', torso: '#0d69ac', armL: '#f5cd30', armR: '#f5cd30', legL: '#a4bd47', legR: '#a4bd47' };
  var PARTS = ['torso', 'head', 'armL', 'armR', 'legL', 'legR'];
  var modelP = null;

  function loadModel() {
    if (modelP) return modelP;
    modelP = Promise.all([
      fetch(BASE + 'r6.json').then(function (r) { return r.json(); }),
      new Promise(function (ok, fail) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = fail; im.src = BASE + 'Head1_diff.png'; })
    ]).then(function (r) { return { parts: r[0], face: r[1] }; });
    return modelP;
  }

  function hex(c) { c = String(c || '#ffffff').replace('#', ''); if (c.length === 3) c = c.replace(/(.)/g, '$1$1'); var n = parseInt(c, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }

  var VS = 'attribute vec3 p;attribute vec3 n;attribute vec2 t;uniform mat4 mvp;uniform mat3 nm;varying vec3 vn;varying vec2 vt;void main(){vn=nm*n;vt=t;gl_Position=mvp*vec4(p,1.0);}';
  var FS = 'precision mediump float;varying vec3 vn;varying vec2 vt;uniform vec3 col;uniform sampler2D tex;uniform float useTex;' +
    'void main(){vec3 c=col;if(useTex>0.5){vec3 s=texture2D(tex,vt).rgb;c=col*clamp(s/0.64,0.0,1.4);}' +
    'vec3 N=normalize(vn);float d1=max(dot(N,normalize(vec3(-0.35,0.6,0.75))),0.0);float d2=max(dot(N,normalize(vec3(0.7,0.2,-0.5))),0.0);' +
    'float l=0.52+0.5*d1+0.12*d2+0.1*N.y;gl_FragColor=vec4(c*l,1.0);}';

  function sh(gl, type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }

  function persp(fov, asp, n, f) { var t = 1 / Math.tan(fov * Math.PI / 360); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; }
  function mul(a, b) { var o = new Array(16), i, j, k; for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) { var s = 0; for (k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }

  function mount(el, opts) {
    opts = opts || {};
    var colors = {}; for (var k in DEFAULT_COLORS) colors[k] = hex((opts.colors || {})[k] || DEFAULT_COLORS[k]);
    var yaw = opts.yaw == null ? 28 : opts.yaw, pitch = opts.pitch == null ? 8 : opts.pitch;
    var fov = opts.fov || 28, cy = opts.cy == null ? 0.45 : opts.cy, dist = opts.dist || 12.5;
    var cv = document.createElement('canvas'); cv.className = 'r6-canvas'; cv.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;cursor:' + (opts.interactive === false ? 'default' : 'grab');
    el.appendChild(cv);
    var gl = cv.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false }) || cv.getContext('experimental-webgl');
    if (!gl) { el.classList.add('r6-nogl'); return null; }
    var prog = gl.createProgram(); gl.attachShader(prog, sh(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl, gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    var L = { p: gl.getAttribLocation(prog, 'p'), n: gl.getAttribLocation(prog, 'n'), t: gl.getAttribLocation(prog, 't'), mvp: gl.getUniformLocation(prog, 'mvp'), nm: gl.getUniformLocation(prog, 'nm'), col: gl.getUniformLocation(prog, 'col'), ut: gl.getUniformLocation(prog, 'useTex') };
    var bufs = {}, tex = null, ready = false;
    function buf(type, data, Arr) { var b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, new Arr(data), gl.STATIC_DRAW); return b; }
    loadModel().then(function (m) {
      PARTS.forEach(function (n) { var P = m.parts[n]; bufs[n] = { p: buf(gl.ARRAY_BUFFER, P.p, Float32Array), n: buf(gl.ARRAY_BUFFER, P.n, Float32Array), t: buf(gl.ARRAY_BUFFER, P.uv, Float32Array), i: buf(gl.ELEMENT_ARRAY_BUFFER, P.i, Uint16Array), c: P.i.length }; });
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, m.face);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      ready = true; draw();
    });
    function draw() {
      if (!ready) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
      var ya = yaw * Math.PI / 180, pa = pitch * Math.PI / 180, cyw = Math.cos(ya), syw = Math.sin(ya), cp = Math.cos(pa), sp = Math.sin(pa);
      // rotação: primeiro yaw (Y) depois pitch (X)
      var R = [cyw, sp * syw, -cp * syw, 0, 0, cp, sp, 0, syw, -sp * cyw, cp * cyw, 0, 0, 0, 0, 1];
      var T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, cy, -dist, 1];
      var mvp = mul(persp(fov, w / h, 0.1, 100), mul(T, R));
      gl.uniformMatrix4fv(L.mvp, false, new Float32Array(mvp));
      gl.uniformMatrix3fv(L.nm, false, new Float32Array([R[0], R[1], R[2], R[4], R[5], R[6], R[8], R[9], R[10]]));
      gl.enableVertexAttribArray(L.p); gl.enableVertexAttribArray(L.n); gl.enableVertexAttribArray(L.t);
      PARTS.forEach(function (n) {
        var b = bufs[n];
        gl.bindBuffer(gl.ARRAY_BUFFER, b.p); gl.vertexAttribPointer(L.p, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, b.n); gl.vertexAttribPointer(L.n, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, b.t); gl.vertexAttribPointer(L.t, 2, gl.FLOAT, false, 0, 0);
        gl.uniform3fv(L.col, colors[n]); gl.uniform1f(L.ut, n === 'head' ? 1 : 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); gl.drawElements(gl.TRIANGLES, b.c, gl.UNSIGNED_SHORT, 0);
      });
    }
    var api = { redraw: draw, setColors: function (c) { for (var k in c) colors[k] = hex(c[k]); draw(); }, setPose: function (y, p) { yaw = y; pitch = p; draw(); } };
    if (opts.interactive !== false) {
      var down = false, lx = 0, ly = 0;
      cv.addEventListener('pointerdown', function (e) { down = true; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
      cv.addEventListener('pointermove', function (e) { if (!down) return; yaw += (e.clientX - lx) * 0.8; pitch = Math.max(-60, Math.min(60, pitch + (e.clientY - ly) * 0.5)); lx = e.clientX; ly = e.clientY; draw(); });
      var up = function () { down = false; cv.style.cursor = 'grab'; };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    }
    window.addEventListener('resize', draw);
    return api;
  }

  window.Renovu3D = { mount: mount, DEFAULT_COLORS: DEFAULT_COLORS };
})();
