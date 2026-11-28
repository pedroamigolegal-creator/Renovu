/* =====================================================================
   Renovu – motor de UGC
   - lê modelos .obj e .glb (sem bibliotecas)
   - "Fix Texture": corrige a textura para não ficar bugada no modelo
   - "fit": ajusta tamanho e posição do item no personagem (automático)
   - miniatura (mesmo ângulo do catálogo) e visualizador 3D do item
   Depende de noob3d.js (matrizes, shaders e medidas da cabeça/tronco).
   ===================================================================== */
(function () {
  'use strict';

  var LIMITS = { tris: 4000, modelBytes: 4 * 1024 * 1024, texBytes: 2 * 1024 * 1024, texMax: 1024, verts: 65000 };
  var KINDS = { hat: 'Hat', hair: 'Hair', face: 'Face accessory', neck: 'Neck accessory', back: 'Back accessory' };
  // ângulo da miniatura do catálogo (3/4, levemente de cima)
  var THUMB = { yaw: -32, pitch: 14, fov: 26 };

  /* ----------------------------- utilidades --------------------------- */
  function pot(n) { var p = 4; while (p < n && p < LIMITS.texMax) p *= 2; return p; }
  function nearPot(n) {                       // potência de 2 mais próxima (4..1024)
    var lo = 4; while (lo * 2 <= n && lo < LIMITS.texMax) lo *= 2;
    var hi = Math.min(lo * 2, LIMITS.texMax);
    return (n - lo) < (hi - n) ? lo : hi;
  }
  function b64FromBuf(buf) {
    var u = new Uint8Array(buf), s = '', CH = 0x8000;
    for (var i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, u.subarray(i, i + CH));
    return btoa(s);
  }
  function bufFromB64(b) {
    var s = atob(b), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u.buffer;
  }
  function readFile(file, as) {
    return new Promise(function (ok, fail) {
      var r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = function () { fail(new Error('Could not read the file.')); };
      as === 'text' ? r.readAsText(file) : r.readAsArrayBuffer(file);
    });
  }
  function loadImage(src) {
    return new Promise(function (ok, fail) {
      var im = new Image();
      im.onload = function () { ok(im); };
      im.onerror = function () { fail(new Error('Could not read this image.')); };
      im.src = src;
    });
  }

  /* ------------------------------- OBJ -------------------------------- */
  // malha crua: { p, n, t, i } (Float32Array, Float32Array, Float32Array, Uint32Array); Y para cima, frente +Z
  function parseOBJ(text) {
    var P = [], T = [], N = [], map = {}, p = [], n = [], t = [], idx = [], hasN = false, hasT = false;
    var lines = text.split(/\r?\n/);
    function corner(tok) {
      var a = tok.split('/');
      var vi = parseInt(a[0], 10), ti = a[1] ? parseInt(a[1], 10) : 0, ni = a[2] ? parseInt(a[2], 10) : 0;
      vi = vi < 0 ? P.length + vi : vi - 1;
      ti = ti ? (ti < 0 ? T.length + ti : ti - 1) : -1;
      ni = ni ? (ni < 0 ? N.length + ni : ni - 1) : -1;
      var key = vi + '/' + ti + '/' + ni;
      var k = map[key];
      if (k === undefined) {
        k = p.length / 3; map[key] = k;
        var v = P[vi]; if (!v) throw new Error('Invalid OBJ (bad vertex index).');
        p.push(v[0], v[1], v[2]);
        if (ni >= 0 && N[ni]) { n.push(N[ni][0], N[ni][1], N[ni][2]); hasN = true; } else n.push(0, 0, 0);
        if (ti >= 0 && T[ti]) { t.push(T[ti][0], T[ti][1]); hasT = true; } else t.push(0, 0);
      }
      return k;
    }
    for (var li = 0; li < lines.length; li++) {
      var ln = lines[li]; if (!ln || ln.charCodeAt(0) === 35) continue;
      var w = ln.trim().split(/\s+/), c = w[0];
      if (c === 'v') P.push([+w[1], +w[2], +w[3]]);
      else if (c === 'vt') T.push([+w[1], +w[2]]);
      else if (c === 'vn') N.push([+w[1], +w[2], +w[3]]);
      else if (c === 'f' && w.length >= 4) {
        var first = corner(w[1]), prev = corner(w[2]);
        for (var k = 3; k < w.length; k++) { var cur = corner(w[k]); idx.push(first, prev, cur); prev = cur; }
        if (idx.length > 3 * 400000) throw new Error('Model is too complex.');
      }
    }
    if (!idx.length) throw new Error('This OBJ has no faces.');
    var mesh = { p: new Float32Array(p), n: new Float32Array(n), t: new Float32Array(t), i: new Uint32Array(idx), src: 'obj', hasUV: hasT, vFlipped: false };
    if (!hasN) computeNormals(mesh);
    return mesh;
  }
  function computeNormals(m) {
    var n = new Float32Array(m.p.length), i, a, b, c;
    for (i = 0; i < m.i.length; i += 3) {
      a = m.i[i] * 3; b = m.i[i + 1] * 3; c = m.i[i + 2] * 3;
      var ux = m.p[b] - m.p[a], uy = m.p[b + 1] - m.p[a + 1], uz = m.p[b + 2] - m.p[a + 2];
      var vx = m.p[c] - m.p[a], vy = m.p[c + 1] - m.p[a + 1], vz = m.p[c + 2] - m.p[a + 2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      [a, b, c].forEach(function (q) { n[q] += nx; n[q + 1] += ny; n[q + 2] += nz; });
    }
    for (i = 0; i < n.length; i += 3) {
      var l = Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
    }
    m.n = n;
  }

  /* ------------------------------- GLB -------------------------------- */
  var CT = { 5120: [1, Int8Array], 5121: [1, Uint8Array], 5122: [2, Int16Array], 5123: [2, Uint16Array], 5125: [4, Uint32Array], 5126: [4, Float32Array] };
  var NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  function parseGLB(buf) {
    var dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('This is not a .glb file.');
    var off = 12, json = null, bin = null;
    while (off + 8 <= buf.byteLength) {
      var len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
      if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len)));
      else if (type === 0x004E4942 && !bin) bin = buf.slice(off + 8, off + 8 + len);
      off += 8 + len + ((4 - (len % 4)) % 4);
    }
    if (!json || !bin) throw new Error('Invalid .glb file.');
    var need = (json.extensionsRequired || []).join(',');
    if (/draco|meshopt/i.test(need)) throw new Error('Compressed .glb is not supported. Export it without Draco/Meshopt compression.');

    function acc(ai) {
      var A = json.accessors[ai], V = json.bufferViews[A.bufferView], ct = CT[A.componentType], nc = NC[A.type];
      var o = (V.byteOffset || 0) + (A.byteOffset || 0), stride = V.byteStride || ct[0] * nc;
      var d = new DataView(bin), out = new Float32Array(A.count * nc), z = 0;
      for (var i = 0; i < A.count; i++) for (var c = 0; c < nc; c++) {
        var q = o + i * stride + c * ct[0], v;
        switch (A.componentType) {
          case 5120: v = d.getInt8(q); if (A.normalized) v = Math.max(v / 127, -1); break;
          case 5121: v = d.getUint8(q); if (A.normalized) v /= 255; break;
          case 5122: v = d.getInt16(q, true); if (A.normalized) v = Math.max(v / 32767, -1); break;
          case 5123: v = d.getUint16(q, true); if (A.normalized) v /= 65535; break;
          case 5125: v = d.getUint32(q, true); break;
          default: v = d.getFloat32(q, true);
        }
        out[z++] = v;
      }
      return out;
    }
    var mat = Noob3D.util.mul;
    function local(nd) {
      if (nd.matrix) return new Float32Array(nd.matrix);
      var t = nd.translation || [0, 0, 0], r = nd.rotation || [0, 0, 0, 1], s = nd.scale || [1, 1, 1];
      var x = r[0], y = r[1], z = r[2], w = r[3];
      var R = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
               2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
               2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1];
      for (var c = 0; c < 3; c++) for (var k = 0; k < 3; k++) R[c * 4 + k] *= s[c];
      R[12] = t[0]; R[13] = t[1]; R[14] = t[2];
      return new Float32Array(R);
    }
    var p = [], n = [], t = [], idx = [], imageIndex = -1, hasT = false;
    function addMesh(mi, M) {
      json.meshes[mi].primitives.forEach(function (pr) {
        if (pr.mode !== undefined && pr.mode !== 4) return;
        var P = acc(pr.attributes.POSITION), base = p.length / 3, cnt = P.length / 3, i;
        var Nn = pr.attributes.NORMAL !== undefined ? acc(pr.attributes.NORMAL) : null;
        var Tt = pr.attributes.TEXCOORD_0 !== undefined ? acc(pr.attributes.TEXCOORD_0) : null;
        if (Tt) hasT = true;
        for (i = 0; i < cnt; i++) {
          var x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
          p.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
          if (Nn) {
            var a = Nn[i * 3], b = Nn[i * 3 + 1], c = Nn[i * 3 + 2];
            var nx = M[0] * a + M[4] * b + M[8] * c, ny = M[1] * a + M[5] * b + M[9] * c, nz = M[2] * a + M[6] * b + M[10] * c;
            var l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; n.push(nx / l, ny / l, nz / l);
          } else n.push(0, 0, 0);
          if (Tt) t.push(Tt[i * 2], Tt[i * 2 + 1]); else t.push(0, 0);
        }
        var I = pr.indices !== undefined ? acc(pr.indices) : null;
        if (I) for (i = 0; i < I.length; i++) idx.push(base + I[i]);
        else for (i = 0; i < cnt; i++) idx.push(base + i);
        if (imageIndex < 0 && pr.material !== undefined) {
          var mt = json.materials && json.materials[pr.material], bc = mt && mt.pbrMetallicRoughness && mt.pbrMetallicRoughness.baseColorTexture;
          if (bc && json.textures && json.textures[bc.index] && json.textures[bc.index].source !== undefined) imageIndex = json.textures[bc.index].source;
        }
        if (!Nn) { /* normais calculadas depois */ }
      });
    }
    var hasNormals = true;
    function walk(ni, parent) {
      var nd = json.nodes[ni], M = mat(parent, local(nd));
      if (nd.mesh !== undefined) addMesh(nd.mesh, M);
      (nd.children || []).forEach(function (c) { walk(c, M); });
    }
    var ident = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    var sc = json.scenes && json.scenes[json.scene || 0];
    (sc ? sc.nodes : json.nodes.map(function (_, i) { return i; })).forEach(function (ni) { walk(ni, ident); });
    if (!idx.length) throw new Error('No triangles found in this .glb.');
    var mesh = { p: new Float32Array(p), n: new Float32Array(n), t: new Float32Array(t), i: new Uint32Array(idx), src: 'glb', hasUV: hasT, vFlipped: false };
    for (var q = 0; q < mesh.n.length; q += 3) if (mesh.n[q] === 0 && mesh.n[q + 1] === 0 && mesh.n[q + 2] === 0) { hasNormals = false; break; }
    if (!hasNormals) computeNormals(mesh);
    var embedded = null;
    if (imageIndex >= 0 && json.images && json.images[imageIndex]) {
      var im = json.images[imageIndex];
      if (im.bufferView !== undefined) {
        var V = json.bufferViews[im.bufferView];
        embedded = new Blob([new Uint8Array(bin, V.byteOffset || 0, V.byteLength)], { type: im.mimeType || 'image/png' });
      }
    }
    return { mesh: mesh, embedded: embedded };
  }

  /* carrega o arquivo do modelo (.obj ou .glb) */
  function loadModelFile(file) {
    var name = (file.name || '').toLowerCase();
    if (file.size > LIMITS.modelBytes) return Promise.reject(new Error('Model file is larger than 4 MB.'));
    if (/\.obj$/.test(name)) return readFile(file, 'text').then(function (txt) { return { mesh: parseOBJ(txt), embedded: null }; });
    if (/\.glb$/.test(name)) return readFile(file).then(parseGLB);
    return Promise.reject(new Error('Use a .obj or .glb model.'));
  }

  /* --------------------------- Fix Texture ---------------------------- */
  // Devolve { canvas, log:[...] }. Corrige o que costuma deixar a textura "bugada" no modelo:
  //  - lado errado (V invertido nos .obj)  - tamanho que não é potência de 2 (repeat/mipmap quebram)
  //  - tamanho gigante  - borda transparente escura (costuras)
  function fixTexture(img, mesh) {
    var log = [], w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (mesh && mesh.src === 'obj' && !mesh.vFlipped) {
      for (var i = 1; i < mesh.t.length; i += 2) mesh.t[i] = 1 - mesh.t[i];
      mesh.vFlipped = true; log.push('Flipped the UV map (OBJ stores it upside down).');
    }
    var tw = nearPot(w), th = nearPot(h);
    if (w > LIMITS.texMax || h > LIMITS.texMax) log.push('Reduced from ' + w + '×' + h + ' to fit the ' + LIMITS.texMax + 'px limit.');
    if (tw !== w || th !== h) log.push('Resized ' + w + '×' + h + ' → ' + tw + '×' + th + ' (power of two).');
    var c = document.createElement('canvas'); c.width = tw; c.height = th;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, tw, th);
    // preenche a cor dos pixels transparentes (evita contorno preto/costuras)
    var d = g.getImageData(0, 0, tw, th), px = d.data, hasAlpha = false, k;
    for (k = 3; k < px.length; k += 4) if (px[k] < 255) { hasAlpha = true; break; }
    if (hasAlpha) {
      for (var pass = 0; pass < 6; pass++) {
        var copy = new Uint8ClampedArray(px), changed = false;
        for (var y = 0; y < th; y++) for (var x = 0; x < tw; x++) {
          var o = (y * tw + x) * 4; if (copy[o + 3] > 0) continue;
          var r = 0, gg = 0, b = 0, cnt = 0;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
            var xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= tw || yy >= th) continue;
            var q = (yy * tw + xx) * 4; if (copy[q + 3] > 0) { r += copy[q]; gg += copy[q + 1]; b += copy[q + 2]; cnt++; }
          }
          if (cnt) { px[o] = r / cnt; px[o + 1] = gg / cnt; px[o + 2] = b / cnt; changed = true; }
        }
        if (!changed) break;
      }
      g.putImageData(d, 0, 0);
      log.push('Cleaned the transparent edges.');
    }
    if (mesh && mesh.hasUV) {
      var out = false; for (k = 0; k < mesh.t.length; k++) if (mesh.t[k] < -0.001 || mesh.t[k] > 1.001) { out = true; break; }
      if (out) log.push('UVs go outside the image: texture set to repeat.');
    }
    if (!log.length) log.push('The texture was already fine. Nothing to change.');
    return { canvas: c, log: log };
  }
  function textureToDataURL(canvas) {
    var g = canvas.getContext('2d'), d = g.getImageData(0, 0, canvas.width, canvas.height).data, alpha = false;
    for (var k = 3; k < d.length; k += 4) if (d[k] < 255) { alpha = true; break; }
    return alpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
  }

  /* ------------------- orientação automática (como no Roblox) --------- */
  // Convenção do Roblox: Y para cima e a frente do item em -Z. Muitos .obj/.glb chegam
  // virados (de costas, de lado, deitados). Aqui o item é girado para ficar como no Roblox.
  var IDENT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  var YAW90 = [IDENT, [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
  function matMul(A, B) {
    var C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) for (var k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
    return C;
  }
  function rotated(P, M) {
    var n = P.length / 3, Q = new Float32Array(P.length);
    for (var i = 0; i < n; i++) {
      var x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      Q[i * 3] = M[0][0] * x + M[0][1] * y + M[0][2] * z;
      Q[i * 3 + 1] = M[1][0] * x + M[1][1] * y + M[1][2] * z;
      Q[i * 3 + 2] = M[2][0] * x + M[2][1] * y + M[2][2] * z;
    }
    return Q;
  }
  // Para onde a parte que "sai" (aba do boné) aponta no eixo Z: > 0 = para -Z (frente), < 0 = para +Z (trás).
  // Compara o centro da copa (metade de cima) com a caixa do item inteiro.
  function frontScore(Q) {
    var n = Q.length / 3, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9, u0 = 1e9, u1 = -1e9, i;
    for (i = 0; i < n; i++) { var y = Q[i * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    var mid = y0 + (y1 - y0) * 0.5;
    for (i = 0; i < n; i++) {
      var z = Q[i * 3 + 2]; if (z < z0) z0 = z; if (z > z1) z1 = z;
      if (Q[i * 3 + 1] >= mid) { if (z < u0) u0 = z; if (z > u1) u1 = z; }
    }
    var zc = (u0 + u1) / 2;
    return ((zc - z0) - (z1 - zc)) / Math.max(z1 - z0, 1e-6);
  }
  var TILT = [IDENT, [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, -1]], [[1, 0, 0], [0, 0, 1], [0, -1, 0]]];
  // item deitado (ex.: exportado com Z para cima): escolhe o giro em X que deixa a aba do boné para a frente.
  // Só age quando o sinal é claro; chapéus simétricos (cartola, cogumelo) ficam como estão.
  function autoTilt(mesh) {
    if (mesh._at !== undefined) return mesh._at;
    var best = 0, bs = -1e9, s0 = 0, t, k;
    for (t = 0; t < 4; t++) {
      var base = rotated(mesh.p, TILT[t]), m = -1e9;
      for (k = 0; k < 4; k++) m = Math.max(m, frontScore(rotated(base, YAW90[k])));
      if (t === 0) s0 = m;
      if (m > bs) { bs = m; best = t; }
    }
    mesh._at = (best !== 0 && bs >= 0.2 && bs - s0 > 0.1) ? best : 0;
    return mesh._at;
  }
  // turns: giro extra de 90° (botão "Turn"); tilt: item deitado, levanta 90° (botão "Stand up")
  function orient(mesh, kind, turns, tilt) {
    turns = ((turns || 0) % 4 + 4) % 4; tilt = ((tilt || 0) % 4 + 4) % 4;
    var key = kind + ':' + turns + ':' + tilt;
    if (mesh._or && mesh._or.key === key) return mesh._or;
    var notes = [], pick = 0, auto = kind === 'hat' ? autoTilt(mesh) : 0;
    var M = TILT[(auto + tilt) % 4], base = rotated(mesh.p, M);
    if (auto) notes.push('Stood the item up (it was lying down).');
    if (tilt) notes.push('Extra tilt: ' + (tilt * 90) + '°.');
    // a aba do boné tem que apontar para -Z (a frente, como no Roblox)
    if (kind === 'hat') {
      var sc = [], k;
      for (k = 0; k < 4; k++) sc.push(frontScore(rotated(base, YAW90[k])));
      var bk = 0; for (k = 1; k < 4; k++) if (sc[k] > sc[bk]) bk = k;
      if (bk !== 0 && sc[bk] - sc[0] > 0.12) {
        pick = bk;
        notes.push(bk === 2 ? 'Turned the item around (it was facing backwards).' : 'Turned the item ' + (bk === 1 ? '90° right' : '90° left') + ' so the front faces forward.');
      }
    }
    var tot = matMul(YAW90[(pick + turns) % 4], M);
    if (turns) notes.push('Extra turn: ' + (turns * 90) + '°.');
    mesh._or = { key: key, p: rotated(mesh.p, tot), n: rotated(mesh.n, tot), notes: notes };
    return mesh._or;
  }

  /* ------------------- ajuste automático no personagem ---------------- */
  // Entrada: malha crua. Depois da orientação: Y para cima, frente em -Z (como no Roblox).
  // Saída: dados prontos no espaço do noob (x = profundidade com o rosto em -x, y = altura, z = lado).
  function fit(mesh, kind, parts, turns, tilt) {
    var H = parts.head, T = parts.torso, n = mesh.p.length / 3, i;
    var o = orient(mesh, kind, turns, tilt), mp = o.p, mn = o.n;
    var X = new Float32Array(n * 3), NN = new Float32Array(n * 3);
    // item (x,y,z) -> noob (z, y, -x)
    var b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
    for (i = 0; i < n; i++) {
      X[i * 3] = mp[i * 3 + 2]; X[i * 3 + 1] = mp[i * 3 + 1]; X[i * 3 + 2] = -mp[i * 3];
      NN[i * 3] = mn[i * 3 + 2]; NN[i * 3 + 1] = mn[i * 3 + 1]; NN[i * 3 + 2] = -mn[i * 3];
      b.x0 = Math.min(b.x0, X[i * 3]); b.x1 = Math.max(b.x1, X[i * 3]);
      b.y0 = Math.min(b.y0, X[i * 3 + 1]); b.y1 = Math.max(b.y1, X[i * 3 + 1]);
      b.z0 = Math.min(b.z0, X[i * 3 + 2]); b.z1 = Math.max(b.z1, X[i * 3 + 2]);
    }
    var w = Math.max(b.x1 - b.x0, b.z1 - b.z0, 1e-6), h = Math.max(b.y1 - b.y0, 1e-6);
    var hw = Math.max(H.x1 - H.x0, H.z1 - H.z0), hh = H.y1 - H.y0;
    var hx = (H.x0 + H.x1) / 2, hz = (H.z0 + H.z1) / 2;
    var cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    var s, tx, ty, tz;
    if (kind === 'hair') {
      s = hw * 1.12 / w; if (h * s > hh * 2) s = hh * 2 / h;
      tx = hx - cx * s; tz = hz - cz * s; ty = (H.y1 - hh * 0.45) - b.y0 * s;
    } else if (kind === 'face') {
      s = hw * 0.95 / w; if (h * s > hh * 0.9) s = hh * 0.9 / h;
      tx = (H.x0 - 0.04) - b.x0 * s; tz = hz - cz * s; ty = (H.y0 + hh * 0.5) - ((b.y0 + b.y1) / 2) * s;
    } else if (kind === 'neck') {
      s = hw * 1.45 / w; if (h * s > 1.2) s = 1.2 / h;
      tx = hx - cx * s; tz = hz - cz * s; ty = (H.y0 - 0.05) - ((b.y0 + b.y1) / 2) * s;
    } else if (kind === 'back') {
      s = hw * 1.6 / w; if (h * s > 2.2) s = 2.2 / h;
      tx = (T.x1 + 0.02) - b.x0 * s; tz = hz - cz * s;
      ty = ((T.y0 + T.y1) / 2 + 0.2) - ((b.y0 + b.y1) / 2) * s;
    } else {                                  // hat
      s = hw * 1.22 / w; if (h * s > 2.5) s = 2.5 / h;
      tx = hx - cx * s; tz = hz - cz * s; ty = (H.y1 - hh * 0.12) - b.y0 * s;
    }
    var v = new Float32Array(n * 8);
    for (i = 0; i < n; i++) {
      v[i * 8] = X[i * 3] * s + tx; v[i * 8 + 1] = X[i * 3 + 1] * s + ty; v[i * 8 + 2] = X[i * 3 + 2] * s + tz;
      v[i * 8 + 3] = NN[i * 3]; v[i * 8 + 4] = NN[i * 3 + 1]; v[i * 8 + 5] = NN[i * 3 + 2];
      v[i * 8 + 6] = mesh.t[i * 2]; v[i * 8 + 7] = mesh.t[i * 2 + 1];
    }
    var idx = new Uint16Array(mesh.i.length); for (i = 0; i < idx.length; i++) idx[i] = mesh.i[i];
    return { v: v, i: idx, kind: kind, scale: s, size: [(b.x1 - b.x0) * s, h * s, (b.z1 - b.z0) * s], notes: o.notes };
  }

  /* ---------------------- armazenamento (jsonb) ----------------------- */
  function pack(f) { return { k: f.kind, n: f.v.length / 8, v: b64FromBuf(f.v.buffer), i: b64FromBuf(f.i.buffer) }; }
  function unpack(m) {
    return { kind: m.k, v: new Float32Array(bufFromB64(m.v)), i: new Uint16Array(bufFromB64(m.i)) };
  }

  /* --------------------- visualizador 3D do item ---------------------- */
  // opts: { yaw, pitch, fov, preserve, drag }
  function createItemView(canvas, item, tex, opts) {
    opts = opts || {};
    var U = Noob3D.util, RAD = U.RAD;
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: !!opts.preserve }) ||
             canvas.getContext('experimental-webgl', { antialias: true, alpha: true, preserveDrawingBuffer: !!opts.preserve });
    if (!gl) return null;
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, U.VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, U.FS));
    gl.linkProgram(prog); gl.useProgram(prog);
    var aP = gl.getAttribLocation(prog, 'aP'), aN = gl.getAttribLocation(prog, 'aN'), aT = gl.getAttribLocation(prog, 'aT');
    var uMVP = gl.getUniformLocation(prog, 'uMVP'), uR = gl.getUniformLocation(prog, 'uR'), uTex = gl.getUniformLocation(prog, 'uTex');
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, item.v, gl.STATIC_DRAW);
    var ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, item.i, gl.STATIC_DRAW);
    var gtex = U.makeTex(gl, tex);
    gl.enable(gl.DEPTH_TEST);

    // centro e raio da caixa do item
    var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], i, k;
    for (i = 0; i < item.v.length; i += 8) for (k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], item.v[i + k]); mx[k] = Math.max(mx[k], item.v[i + k]); }
    var ctr = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    var rad = Math.sqrt(Math.pow(mx[0] - mn[0], 2) + Math.pow(mx[1] - mn[1], 2) + Math.pow(mx[2] - mn[2], 2)) / 2 || 1;
    var yaw = opts.yaw === undefined ? THUMB.yaw : opts.yaw, pitch = opts.pitch === undefined ? THUMB.pitch : opts.pitch;
    var fov = (opts.fov || THUMB.fov) * RAD, dead = false;

    function draw() {
      if (dead) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      var w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
      if (canvas.clientWidth && (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr))) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var dist = rad / Math.sin(fov / 2) * 1.04;
      var rot = U.mul(U.rotX(pitch * RAD), U.rotY((yaw + 90) * RAD));
      var cam = U.mul(U.trans(0, 0, -dist), U.mul(rot, U.trans(-ctr[0], -ctr[1], -ctr[2])));
      var proj = U.persp(fov, canvas.width / canvas.height, dist * 0.1, dist * 4);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(aN); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(aT); gl.vertexAttribPointer(aT, 2, gl.FLOAT, false, 32, 24);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gtex); gl.uniform1i(uTex, 0);
      gl.uniformMatrix4fv(uMVP, false, U.mul(proj, cam)); gl.uniformMatrix4fv(uR, false, rot);
      gl.drawElements(gl.TRIANGLES, item.i.length, gl.UNSIGNED_SHORT, 0);
    }
    var api = {
      draw: draw,
      setYaw: function (d) { yaw = d; draw(); },
      getYaw: function () { return yaw; },
      destroy: function () { dead = true; var e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
    };
    if (opts.drag) {
      var dragging = false, lx = 0;
      canvas.style.touchAction = 'none'; canvas.style.cursor = 'grab';
      canvas.addEventListener('pointerdown', function (e) { dragging = true; lx = e.clientX; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} });
      canvas.addEventListener('pointermove', function (e) { if (dragging) { api.setYaw(yaw + (e.clientX - lx) * 0.6); lx = e.clientX; } });
      canvas.addEventListener('pointerup', function () { dragging = false; });
      canvas.addEventListener('pointercancel', function () { dragging = false; });
    }
    draw();
    return api;
  }

  // miniatura PNG/WebP com fundo transparente, no mesmo ângulo do catálogo
  function thumb(item, tex, size) {
    size = size || 256;
    var c = document.createElement('canvas'); c.width = size; c.height = size;
    var v = createItemView(c, item, tex, { preserve: true });
    if (!v) return null;
    v.draw();
    var url = c.toDataURL('image/webp', 0.9);
    if (url.indexOf('image/webp') < 0) url = c.toDataURL('image/png');
    v.destroy();
    return url;
  }

  /* ------------------------------ critérios --------------------------- */
  function nameProblem(name) {
    name = (name || '').trim();
    if (name.length < 3) return 'at least 3 characters';
    if (name.length > 50) return 'at most 50 characters';
    if (!/^[\w \-'.!&()]+$/.test(name)) return 'letters, numbers and simple punctuation only';
    return '';
  }
  function priceProblem(v) {
    if (v === '' || v === null || v === undefined) return 'required';
    var n = Number(v);
    if (!isFinite(n) || Math.floor(n) !== n) return 'whole number';
    if (n < 0 || n > 1000000) return 'between 0 and 1,000,000';
    return '';
  }

  window.UGC = {
    LIMITS: LIMITS, KINDS: KINDS, THUMB: THUMB,
    loadModelFile: loadModelFile, loadImage: loadImage, readFile: readFile,
    fixTexture: fixTexture, textureToDataURL: textureToDataURL,
    fit: fit, orient: orient, pack: pack, unpack: unpack,
    createItemView: createItemView, thumb: thumb,
    nameProblem: nameProblem, priceProblem: priceProblem,
    parseOBJ: parseOBJ
  };
})();
