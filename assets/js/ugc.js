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
  var KINDS = { hat: 'Hat', hair: 'Hair', face: 'Face accessory', neck: 'Neck accessory', back: 'Back accessory', shirt: 'Shirt', tshirt: 'T-Shirt', pants: 'Pants' };
  // ângulo da miniatura do catálogo (3/4, levemente de cima)
  var THUMB = { yaw: -26.3, pitch: 23.9, fov: 34 };
  // Câmera da miniatura = a do gerador de miniaturas do Roblox: olha o item de cima (23,9°) e girada 26,3° (a mesma de frente, ou
  // +180° quando o item está virado para trás), sempre com "zoom até caber" (o item preenche o quadro, centralizado). Sem chão, sem sombra.
  var KIND_VIEW = {
    hat: { yaw: -26.3, pitch: 23.9 }, hair: { yaw: -26.3, pitch: 21 }, face: { yaw: -22, pitch: 16 },
    neck: { yaw: -26.3, pitch: 23.9 }, back: { yaw: 153.7, pitch: 20 }
  };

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
  // malha crua: { p, n, t, i, noUV }; t já em coordenadas de imagem (V para baixo, como o WebGL usa aqui)
  function parseOBJ(text) {
    var P = [], T = [], N = [], map = {}, p = [], n = [], t = [], nouv = [], idx = [], hasN = false, hasT = false;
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
        if (ti >= 0 && T[ti]) { t.push(T[ti][0], 1 - T[ti][1]); hasT = true; nouv.push(0); } else { t.push(0, 0); nouv.push(1); }   // OBJ guarda V de baixo para cima: já converte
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
    var mesh = { p: new Float32Array(p), n: new Float32Array(n), t: new Float32Array(t), i: new Uint32Array(idx), src: 'obj', hasUV: hasT, noUV: new Uint8Array(nouv) };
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
    var mesh = { p: new Float32Array(p), n: new Float32Array(n), t: new Float32Array(t), i: new Uint32Array(idx), src: 'glb', hasUV: hasT, noUV: null };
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
  // Devolve { canvas, log:[...], solid }. Não mexe na malha. Corrige o que deixa a textura "bugada":
  //  - tamanho que não é potência de 2 / gigante
  //  - transparência quebrada (o canal alfa apaga o item e deixa buracos)
  //  - costuras escuras e riscos: o fundo da textura vaza nas bordas das ilhas do UV (mipmap).
  //    Aqui o UV é desenhado numa máscara e as cores das ilhas são esticadas para fora (padding).
  //  - faces sem UV: ganham um quadradinho com a cor principal da textura
  function coverage(mesh, tw, th) {
    var c = document.createElement('canvas'); c.width = tw; c.height = th;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.lineJoin = 'round';
    var T = mesh.t, I = mesh.i, nu = mesh.noUV, k;
    for (k = 0; k < I.length; k += 3) {
      var a = I[k], b = I[k + 1], d = I[k + 2];
      if (nu && (nu[a] || nu[b] || nu[d])) continue;
      var cu = (T[a * 2] + T[b * 2] + T[d * 2]) / 3, cv = (T[a * 2 + 1] + T[b * 2 + 1] + T[d * 2 + 1]) / 3;
      var ou = Math.floor(cu), ov = Math.floor(cv);            // UV fora de 0..1 (repete): leva de volta
      g.beginPath();
      g.moveTo((T[a * 2] - ou) * tw, (T[a * 2 + 1] - ov) * th);
      g.lineTo((T[b * 2] - ou) * tw, (T[b * 2 + 1] - ov) * th);
      g.lineTo((T[d * 2] - ou) * tw, (T[d * 2 + 1] - ov) * th);
      g.closePath(); g.fill(); g.stroke();
    }
    var px = g.getImageData(0, 0, tw, th).data, out = new Uint8Array(tw * th);
    for (k = 0; k < out.length; k++) out[k] = px[k * 4 + 3] > 24 ? 1 : 0;
    return out;
  }

  /* --------- UV virado? testa as 8 orientações e fica com a que cai no desenho --------- */
  var UVT = [
    function (u, v) { return [u, v]; }, function (u, v) { return [u, 1 - v]; }, function (u, v) { return [1 - u, v]; }, function (u, v) { return [1 - u, 1 - v]; },
    function (u, v) { return [v, u]; }, function (u, v) { return [v, 1 - u]; }, function (u, v) { return [1 - v, u]; }, function (u, v) { return [1 - v, 1 - u]; }
  ];
  var UVT_NAME = ['', 'flipped the UV map vertically', 'flipped the UV map horizontally', 'rotated the UV map 180°', 'transposed the UV map', 'rotated the UV map 90°', 'rotated the UV map 90°', 'transposed and rotated the UV map'];
  function applyUVT(t0, k) {
    var out = new Float32Array(t0.length), f = UVT[k];
    for (var i = 0; i < t0.length; i += 2) { var r = f(t0[i], t0[i + 1]); out[i] = r[0]; out[i + 1] = r[1]; }
    return out;
  }
  function pickUVTransform(img, mesh, t0) {
    var R = 128, c = document.createElement('canvas'); c.width = R; c.height = R;
    var g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, R, R);
    var d = g.getImageData(0, 0, R, R).data, n = R * R, k, content = new Uint8Array(n), hasAlpha = false;
    for (k = 0; k < n; k++) if (d[k * 4 + 3] < 200) { hasAlpha = true; break; }
    if (hasAlpha) { for (k = 0; k < n; k++) content[k] = d[k * 4 + 3] > 128 ? 1 : 0; }
    else {
      // cor de fundo = a mais comum entre uma moldura de pontos nas bordas (mediana por canal)
      var ring = [], j; for (j = 0; j < R; j += 4) ring.push(j, (R - 1) * R + j, j * R, j * R + R - 1);
      function med(ch) { var a = ring.map(function (o) { return d[o * 4 + ch]; }).sort(function (u, v) { return u - v; }); return a[a.length >> 1]; }
      var br = med(0), bg = med(1), bb = med(2), same = 0;
      ring.forEach(function (o) { if (Math.abs(d[o * 4] - br) + Math.abs(d[o * 4 + 1] - bg) + Math.abs(d[o * 4 + 2] - bb) < 30) same++; });
      if (same < ring.length * 0.85) return { k: 0, from: 0, to: 0 };     // borda cheia de desenho: não há "fundo" para comparar
      for (k = 0; k < n; k++) content[k] = (Math.abs(d[k * 4] - br) + Math.abs(d[k * 4 + 1] - bg) + Math.abs(d[k * 4 + 2] - bb)) > 36 ? 1 : 0;
    }
    var scores = [], best = 0, tmp = { t: null, i: mesh.i, noUV: mesh.noUV };
    for (var m = 0; m < 8; m++) {
      tmp.t = m ? applyUVT(t0, m) : t0;
      var cov = coverage(tmp, R, R), used = 0, hit = 0;
      for (k = 0; k < n; k++) if (cov[k]) { used++; if (content[k]) hit++; }
      scores.push(used ? hit / used : 0);
    }
    for (m = 1; m < 8; m++) if (scores[m] > scores[best]) best = m;
    // só troca com folga grande: um atlas que preenche a imagem toda empata em tudo e fica como está
    var res = { k: 0, from: scores[0], to: scores[0], fit: null };
    if (best && scores[best] > 0.6 && scores[best] - scores[0] > 0.15) res = { k: best, from: scores[0], to: scores[best], fit: null };
    // Esticar/mover o UV para cima do desenho: quando o desenho ocupa só uma parte da imagem (ou o UV ocupa só uma parte)
    var tk = res.k ? applyUVT(t0, res.k) : t0, ub = uvBounds(mesh, tk), cb = contentBounds(content, R);
    if (ub && cb && ub.u1 - ub.u0 > 0.02 && ub.v1 - ub.v0 > 0.02 && cb.u1 - cb.u0 > 0.02 && cb.v1 - cb.v0 > 0.02 &&
        ub.u0 > -0.001 && ub.v0 > -0.001 && ub.u1 < 1.001 && ub.v1 < 1.001) {
      var diff = Math.max(Math.abs(ub.u0 - cb.u0), Math.abs(ub.u1 - cb.u1), Math.abs(ub.v0 - cb.v0), Math.abs(ub.v1 - cb.v1));
      if (diff > 0.08) {
        var fit = { su: (cb.u1 - cb.u0) / (ub.u1 - ub.u0), sv: (cb.v1 - cb.v0) / (ub.v1 - ub.v0), u0: ub.u0, v0: ub.v0, cu: cb.u0, cv: cb.v0 };
        var tf = applyFitUV(tk, fit), a = score(tk), b = score(tf);
        if (b.p >= a.p + 0.08 || (b.r - a.r > 0.15 && b.p >= a.p - 0.02)) { res.fit = fit; res.fitFrom = a.p; res.fitTo = b.p; }
      }
    }
    return res;
    function score(t) {
      tmp.t = t; var cov = coverage(tmp, R, R), used = 0, hit = 0, tot = 0, m;
      for (m = 0; m < n; m++) { if (content[m]) tot++; if (cov[m]) { used++; if (content[m]) hit++; } }
      return { p: used ? hit / used : 0, r: tot ? hit / tot : 0 };
    }
  }
  function uvBounds(mesh, T) {
    var I = mesh.i, nu = mesh.noUV, u0 = 9, u1 = -9, v0 = 9, v1 = -9, any = false;
    for (var k = 0; k < I.length; k++) {
      var a = I[k]; if (nu && nu[a]) continue;
      var u = T[a * 2], v = T[a * 2 + 1]; any = true;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    return any ? { u0: u0, u1: u1, v0: v0, v1: v1 } : null;
  }
  function contentBounds(content, R) {
    var x0 = R, x1 = -1, y0 = R, y1 = -1;
    for (var y = 0; y < R; y++) for (var x = 0; x < R; x++) if (content[y * R + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { u0: x0 / R, u1: (x1 + 1) / R, v0: y0 / R, v1: (y1 + 1) / R };
  }
  function applyFitUV(t, f) {
    var out = new Float32Array(t.length);
    for (var i = 0; i < t.length; i += 2) { out[i] = (t[i] - f.u0) * f.su + f.cu; out[i + 1] = (t[i + 1] - f.v0) * f.sv + f.cv; }
    return out;
  }
  // textura com o mapa UV desenhado por cima (para você ver se encaixa)
  function uvPreview(canvas, mesh, size) {
    size = size || 240;
    var c = document.createElement('canvas'); c.width = size; c.height = size;
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.drawImage(canvas, 0, 0, size, size);
    g.strokeStyle = 'rgba(0,150,255,.75)'; g.lineWidth = 0.7;
    var T = mesh.t, I = mesh.i, nu = mesh.noUV; g.beginPath();
    for (var k = 0; k < I.length; k += 3) {
      var a = I[k], b = I[k + 1], d = I[k + 2]; if (nu && (nu[a] || nu[b] || nu[d])) continue;
      var ou = Math.floor((T[a * 2] + T[b * 2] + T[d * 2]) / 3), ov = Math.floor((T[a * 2 + 1] + T[b * 2 + 1] + T[d * 2 + 1]) / 3);
      g.moveTo((T[a * 2] - ou) * size, (T[a * 2 + 1] - ov) * size); g.lineTo((T[b * 2] - ou) * size, (T[b * 2 + 1] - ov) * size);
      g.lineTo((T[d * 2] - ou) * size, (T[d * 2 + 1] - ov) * size); g.closePath();
    }
    g.stroke(); return c;
  }
  function fixTexture(img, mesh, ops) {
    var log = [], w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, solid = null, k;
    var tw = nearPot(w), th = nearPot(h);
    if (w > LIMITS.texMax || h > LIMITS.texMax) log.push('Reduced from ' + w + '×' + h + ' to fit the ' + LIMITS.texMax + 'px limit.');
    if (tw !== w || th !== h) log.push('Resized ' + w + '×' + h + ' → ' + tw + '×' + th + ' (power of two).');
    var c = document.createElement('canvas'); c.width = tw; c.height = th;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, tw, th);
    if (mesh && mesh.hasUV) {
      var t0 = mesh.t0 || (mesh.t0 = Float32Array.from(mesh.t)), pk = pickUVTransform(img, mesh, t0);
      var base = pk.k ? applyUVT(t0, pk.k) : t0;                    // sempre a partir do UV original: clicar de novo dá o mesmo resultado
      if (pk.fit) { base = applyFitUV(base, pk.fit); log.push('The UV map and the drawing were not in the same place: moved and scaled the UV map onto the drawing (' + Math.round(pk.fitFrom * 100) + '% \u2192 ' + Math.round(pk.fitTo * 100) + '% of the item on the drawing).'); }
      (ops || []).forEach(function (o) { base = applyUVT(base, o); });
      if (ops && ops.length) log.push('Your manual changes: ' + ops.map(function (o) { return o === 1 ? 'flip \u2195' : o === 2 ? 'flip \u2194' : 'rotate 90\u00b0'; }).join(', ') + '.');
      mesh.t = base;
      if (pk.k) log.push('The UV map did not match the picture: ' + UVT_NAME[pk.k] + ' (' + Math.round(pk.from * 100) + '% → ' + Math.round(pk.to * 100) + '% of the item on the drawing).');
      var cov = coverage(mesh, tw, th), d = g.getImageData(0, 0, tw, th), px = d.data, used = 0, clear = 0, any = false;
      for (k = 0; k < cov.length; k++) if (cov[k]) { used++; if (px[k * 4 + 3] < 128) clear++; }
      if (used) {
        // 1) transparência quebrada: a maior parte do item estaria invisível
        if (clear / used >= 0.6) {
          for (k = 3; k < px.length; k += 4) px[k] = 255;
          log.push('The alpha channel hid most of the item. Made the texture fully opaque.');
        }
        // 2) padding: espalha a cor das ilhas para fora (sem costuras escuras)
        var have = new Uint8Array(cov), sr = 0, sg = 0, sb = 0;
        for (k = 0; k < cov.length; k++) if (cov[k]) { sr += px[k * 4]; sg += px[k * 4 + 1]; sb += px[k * 4 + 2]; }
        var mr = Math.round(sr / used), mg = Math.round(sg / used), mb = Math.round(sb / used);
        for (var pass = 0; pass < 12; pass++) {
          var next = new Uint8Array(have), ch = false;
          for (var y = 0; y < th; y++) for (var x = 0; x < tw; x++) {
            var o = y * tw + x; if (have[o]) continue;
            var r = 0, gg = 0, b = 0, n = 0;
            for (var dy = -1; dy <= 1; dy++) {
              var yy = y + dy; if (yy < 0 || yy >= th) continue;
              for (var dx = -1; dx <= 1; dx++) {
                var xx = x + dx; if (xx < 0 || xx >= tw) continue;
                var q = yy * tw + xx; if (have[q]) { r += px[q * 4]; gg += px[q * 4 + 1]; b += px[q * 4 + 2]; n++; }
              }
            }
            if (n) { px[o * 4] = r / n; px[o * 4 + 1] = gg / n; px[o * 4 + 2] = b / n; px[o * 4 + 3] = 255; next[o] = 1; ch = true; }
          }
          have = next; if (!ch) break;
        }
        for (k = 0; k < have.length; k++) if (!have[k]) { px[k * 4] = mr; px[k * 4 + 1] = mg; px[k * 4 + 2] = mb; px[k * 4 + 3] = 255; }
        log.push('Padded the texture borders (no dark seams).');
        // 3) faces sem UV: quadradinho com a cor principal, em um canto livre
        if (mesh.noUV) {
          var missing = 0; for (k = 0; k < mesh.noUV.length; k++) missing += mesh.noUV[k];
          if (missing) {
            var B = 8, spot = null;
            for (var cy = th - B; cy >= 0 && !spot; cy -= B) for (var cx = tw - B; cx >= 0 && !spot; cx -= B) {
              var free = true;
              for (var yy2 = cy; yy2 < cy + B && free; yy2++) for (var xx2 = cx; xx2 < cx + B; xx2++) if (cov[yy2 * tw + xx2]) { free = false; break; }
              if (free) spot = [cx, cy];
            }
            if (spot) {
              for (var yy3 = spot[1]; yy3 < spot[1] + B; yy3++) for (var xx3 = spot[0]; xx3 < spot[0] + B; xx3++) {
                var o3 = (yy3 * tw + xx3) * 4; px[o3] = mr; px[o3 + 1] = mg; px[o3 + 2] = mb; px[o3 + 3] = 255;
              }
              solid = { u: (spot[0] + B / 2) / tw, v: (spot[1] + B / 2) / th };
              log.push('Some faces had no UV map: painted with the main color of the texture.');
            }
          }
        }
        any = true;
      }
      g.putImageData(d, 0, 0);
      if (!any) log.push('The UV map does not cover the image. Check the texture file.');
      var out = false; for (k = 0; k < mesh.t.length; k++) if (mesh.t[k] < -0.001 || mesh.t[k] > 1.001) { out = true; break; }
      if (out) log.push('UVs go outside the image: texture set to repeat.');
    }
    if (!log.length) log.push('The texture was already fine. Nothing to change.');
    return { canvas: c, log: log, solid: solid };
  }
  // Textura "como veio": sem corrigir nada (só ajusta o tamanho para o WebGL aceitar). Usada quando "Adjust Texture" está desligado.
  function rawTexture(img, mesh) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, tw = nearPot(w), th = nearPot(h);
    var c = document.createElement('canvas'); c.width = tw; c.height = th;
    var g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, tw, th);
    if (mesh && mesh.t0) mesh.t = mesh.t0;                          // UV original, sem virar nada
    return { canvas: c, log: [], solid: null, raw: true };
  }
  // PNG sem perda quando cabe; senão JPEG. Reduz o tamanho se ainda ficar grande demais.
  var MAXURL = 2400000;
  function textureToDataURL(canvas) {
    var c = canvas, g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data, alpha = false, k;
    for (k = 3; k < d.length; k += 4) if (d[k] < 255) { alpha = true; break; }
    for (var tries = 0; tries < 4; tries++) {
      var url = c.toDataURL('image/png');
      if (url.length <= MAXURL) return url;
      if (!alpha) { url = c.toDataURL('image/jpeg', 0.92); if (url.length <= MAXURL) return url; }
      var s = document.createElement('canvas'); s.width = Math.max(4, c.width >> 1); s.height = Math.max(4, c.height >> 1);
      var sg = s.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(c, 0, 0, s.width, s.height); c = s;
    }
    return c.toDataURL('image/jpeg', 0.85);
  }

  /* ------------------- orientação automática (como no Roblox) --------- */
  // Convenção do Roblox: Y para cima e a frente do item em -Z. O item chega do jeito que veio do
  // programa 3D (deitado, de lado, de costas, girado em qualquer ângulo) e aqui é endireitado:
  //  1) eixo "para cima": o eixo em que as fatias do item são mais redondas (copa do chapéu)
  //  2) sentido: a base é mais larga que o topo (aba embaixo)
  //  3) frente: para onde a massa da aba puxa o item (giro livre, qualquer ângulo)
  var IDENT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  var UPR = {
    '0+': [[0, -1, 0], [1, 0, 0], [0, 0, 1]], '0-': [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
    '1+': IDENT, '1-': [[-1, 0, 0], [0, -1, 0], [0, 0, 1]],
    '2+': [[1, 0, 0], [0, 0, 1], [0, -1, 0]], '2-': [[1, 0, 0], [0, 0, -1], [0, 1, 0]]
  };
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
  function pct(arr, q) { var c = Float32Array.from(arr); c.sort(); return c[Math.max(0, Math.min(c.length - 1, Math.floor(q * (c.length - 1))))]; }
  // pontos espalhados pela superfície (proporcional à área; sempre os mesmos para o mesmo modelo)
  function sampleSurface(mesh, N) {
    var P = mesh.p, I = mesh.i, nt = I.length / 3, cum = new Float64Array(nt), tot = 0, t, s = 12345;
    for (t = 0; t < nt; t++) {
      var a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      var ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      var cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      tot += 0.5 * Math.sqrt(cx * cx + cy * cy + cz * cz); cum[t] = tot;
    }
    var out = new Float32Array(N * 3);
    function rnd() { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }
    for (var k = 0; k < N; k++) {
      var tg = rnd() * tot, lo = 0, hi = nt - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (cum[mid] < tg) lo = mid + 1; else hi = mid; }
      var a2 = I[lo * 3] * 3, b2 = I[lo * 3 + 1] * 3, c2 = I[lo * 3 + 2] * 3, r1 = Math.sqrt(rnd()), r2 = rnd();
      var wa = 1 - r1, wb = r1 * (1 - r2), wc = r1 * r2;
      for (var q = 0; q < 3; q++) out[k * 3 + q] = wa * P[a2 + q] + wb * P[b2 + q] + wc * P[c2 + q];
    }
    return out;
  }
  // quão "redondas" são as fatias perpendiculares ao eixo a (1 = círculo)
  function roundness(S, a) {
    var n = S.length / 3, lo = 1e9, hi = -1e9, i, K = 8, b = (a + 1) % 3, c = (a + 2) % 3;
    for (i = 0; i < n; i++) { var v = S[i * 3 + a]; if (v < lo) lo = v; if (v > hi) hi = v; }
    var sl = [], k; for (k = 0; k < K; k++) sl.push([0, 0, 0, 0, 0, 0]);
    var ext = Math.max(hi - lo, 1e-9);
    for (i = 0; i < n; i++) {
      var q = sl[Math.min(K - 1, Math.floor((S[i * 3 + a] - lo) / ext * K))], u = S[i * 3 + b], w = S[i * 3 + c];
      q[0]++; q[1] += u; q[2] += w; q[3] += u * u; q[4] += w * w; q[5] += u * w;
    }
    var sum = 0, wt = 0;
    sl.forEach(function (q) {
      if (q[0] < 30) return;
      var mu = q[1] / q[0], mw = q[2] / q[0], vu = q[3] / q[0] - mu * mu, vw = q[4] / q[0] - mw * mw, cv = q[5] / q[0] - mu * mw;
      var tr = (vu + vw) / 2, det = vu * vw - cv * cv, disc = Math.sqrt(Math.max(0, tr * tr - det)), l1 = tr + disc, l2 = Math.max(0, tr - disc);
      if (l1 <= 1e-12) return;
      sum += Math.sqrt(l2 / l1) * q[0]; wt += q[0];
    });
    return wt ? sum / wt : 0;
  }
  // +1: o item está com a base no lado negativo do eixo (então + é "para cima"); -1: ao contrário
  function upSign(S, a) {
    var n = S.length / 3, b = (a + 1) % 3, c = (a + 2) % 3, i, lo = 1e9, hi = -1e9, mb = 0, mc = 0;
    for (i = 0; i < n; i++) { var v = S[i * 3 + a]; if (v < lo) lo = v; if (v > hi) hi = v; mb += S[i * 3 + b]; mc += S[i * 3 + c]; }
    mb /= n; mc /= n;
    var ext = hi - lo, rl = 0, nl = 0, rh = 0, nh = 0;
    for (i = 0; i < n; i++) {
      var t = (S[i * 3 + a] - lo) / ext, r2 = Math.pow(S[i * 3 + b] - mb, 2) + Math.pow(S[i * 3 + c] - mc, 2);
      if (t < 0.25) { rl += r2; nl++; } else if (t > 0.75) { rh += r2; nh++; }
    }
    if (!nl || !nh) return { s: 1, r: 1 };
    var ratio = Math.sqrt(rl / nl) / Math.max(Math.sqrt(rh / nh), 1e-9);
    return { s: ratio < 0.926 ? -1 : 1, r: ratio };
  }
  // direção (no plano horizontal) para onde o item "olha". Y já é para cima.
  function frontDir(S, kind) {
    var n = S.length / 3, i, y0 = pct(S.filter(function (_, j) { return j % 3 === 1; }), 0.01), y1 = pct(S.filter(function (_, j) { return j % 3 === 1; }), 0.99);
    var H = Math.max(y1 - y0, 1e-9), tx = 0, tz = 0, tn = 0, lx = 0, lz = 0, ln = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (i = 0; i < n; i++) {
      var x = S[i * 3], y = S[i * 3 + 1], z = S[i * 3 + 2], t = (y - y0) / H;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
      if (t > 0.4) { tx += x; tz += z; tn++; } else if (t < 0.3) { lx += x; lz += z; ln++; }
    }
    if (tn < 30 || ln < 30) return null;
    var dx = lx / ln - tx / tn, dz = lz / ln - tz / tn, len = Math.sqrt(dx * dx + dz * dz), span = Math.max(x1 - x0, z1 - z0, 1e-9);
    var hair = kind === 'hair';
    if (len / span < (hair ? 0.06 : 0.035)) return null;
    return hair ? [-dx / len, -dz / len] : [dx / len, dz / len];
  }
  function orient(mesh, kind, raw) {
    var key = kind + (raw ? ':raw' : '');
    if (mesh._or && mesh._or.key === key) return mesh._or;
    var notes = [], S0 = mesh._S || (mesh._S = sampleSurface(mesh, 6000)), R = IDENT, S = S0;
    if (raw) notes.push('Auto-turn is off: the item is used exactly as it came in the file.');
    else if (kind === 'hat' || kind === 'hair') {
      var sc = [roundness(S0, 0), roundness(S0, 1), roundness(S0, 2)], ax = 0;
      if (sc[1] > sc[ax]) ax = 1; if (sc[2] > sc[ax]) ax = 2;
      if (sc[1] >= sc[ax] - 0.06) ax = 1;                       // na dúvida, mantém o Y do arquivo
      var sg = upSign(S0, ax).s;
      R = UPR[ax + (sg > 0 ? '+' : '-')]; S = rotated(S0, R);
      if (ax !== 1) notes.push('Stood the item up (it was lying down).');
      else if (sg < 0) notes.push('Turned the item right side up (it was upside down).');
      var d = frontDir(S, kind);
      if (d) {
        // giro em torno do eixo Y que leva a direção d para -Z
        var c = -d[1], s = -d[0], Y = [[c, 0, -s], [0, 1, 0], [s, 0, c]], deg = Math.round(Math.atan2(s, c) * 180 / Math.PI);
        if (Math.abs(deg) >= 3) {
          R = matMul(Y, R); S = rotated(S0, R);
          notes.push('Turned the item ' + Math.abs(deg) + '° so the front faces forward.');
        }
      }
    }
    return (mesh._or = { key: key, kind: kind, p: rotated(mesh.p, R), n: rotated(mesh.n, R), S: S, R: R, notes: notes });
  }


  /* --------- reconhece o tipo do item pela forma do modelo (só sugere quando tem certeza) --------- */
  // Anel oco e fino = pescoço; placa fina e larga e baixa = rosto; placa fina e larga e alta = costas. Formato "gordinho" (chapéu/cabelo): sem palpite.
  function guessKind(mesh) {
    try {
      var S = sampleSurface(mesh, 3000), n = S.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], i, k;
      for (i = 0; i < n; i++) for (k = 0; k < 3; k++) { var v = S[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
      var ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], ord = [0, 1, 2].sort(function (a, b) { return ext[b] - ext[a]; });
      var A = ext[ord[0]], B = ext[ord[1]], C = ext[ord[2]];
      if (!(A > 1e-9)) return null;
      var flat = C / A, asp = B / A;
      if (flat > 0.32) return null;
      var ax = ord[0], bx = ord[1], cx = ord[2], mu = (lo[ax] + hi[ax]) / 2, mv = (lo[bx] + hi[bx]) / 2, inner = 0;
      for (i = 0; i < n; i++) { var du = (S[i * 3 + ax] - mu) / (A / 2), dv = (S[i * 3 + bx] - mv) / ((B || A) / 2); if (du * du + dv * dv < 0.3) inner++; }
      if (asp > 0.8 && inner / n < 0.04) return 'neck';
      if (asp <= 0.52) return 'face';
      if (asp > 0.52 && flat < 0.2 && inner / n > 0.04) return 'back';
      return null;
    } catch (e) { return null; }
  }

  /* ------------------- ajuste automático no personagem ---------------- */
  // Saída: dados prontos no espaço do noob (x = profundidade com o rosto em -x, y = altura, z = lado).
  // Tamanho: pela largura da copa (mediana das fatias, ignora aba e enfeites). Posição: centro da copa
  // em cima da cabeça. Nada disso depende de como o arquivo foi exportado.
  function median(a) { a = a.slice().sort(function (u, v) { return u - v; }); return a[Math.floor(a.length / 2)]; }
  function fit(mesh, kind, parts, fx, adj) {
    var H = parts.head, T = parts.torso, n = mesh.p.length / 3, i;
    if (n > LIMITS.verts) throw new Error('Model has too many vertices.');
    var o = orient(mesh, kind, adj && adj.auto === false), mp = o.p, mn = o.n, S = o.S, ns = S.length / 3;
    var X = new Float32Array(n * 3), NN = new Float32Array(n * 3), SX = new Float32Array(ns * 3);
    var b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
    // item (x,y,z) -> noob (z, y, -x)
    for (i = 0; i < n; i++) {
      X[i * 3] = mp[i * 3 + 2]; X[i * 3 + 1] = mp[i * 3 + 1]; X[i * 3 + 2] = -mp[i * 3];
      NN[i * 3] = mn[i * 3 + 2]; NN[i * 3 + 1] = mn[i * 3 + 1]; NN[i * 3 + 2] = -mn[i * 3];
      b.x0 = Math.min(b.x0, X[i * 3]); b.x1 = Math.max(b.x1, X[i * 3]);
      b.y0 = Math.min(b.y0, X[i * 3 + 1]); b.y1 = Math.max(b.y1, X[i * 3 + 1]);
      b.z0 = Math.min(b.z0, X[i * 3 + 2]); b.z1 = Math.max(b.z1, X[i * 3 + 2]);
    }
    for (i = 0; i < ns; i++) { SX[i * 3] = S[i * 3 + 2]; SX[i * 3 + 1] = S[i * 3 + 1]; SX[i * 3 + 2] = -S[i * 3]; }
    var w = Math.max(b.x1 - b.x0, b.z1 - b.z0, 1e-6), h = Math.max(b.y1 - b.y0, 1e-6);
    var hl = H.z1 - H.z0, hd = H.x1 - H.x0, hw = Math.max(hl, hd), hh = H.y1 - H.y0;
    var hx = (H.x0 + H.x1) / 2, hz = (H.z0 + H.z1) / 2;
    var cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    var s, tx, ty, tz;
    if (kind === 'hat') {
      var ys = [], yz; for (i = 0; i < ns; i++) ys.push(SX[i * 3 + 1]);
      var yLo = pct(ys, 0.02), hgt = Math.max(b.y1 - yLo, 1e-6), mx = 0, mzv = 0, mc = 0, slices = [];
      for (i = 0; i < ns; i++) if (SX[i * 3 + 1] > yLo + 0.35 * hgt) { mx += SX[i * 3]; mzv += SX[i * 3 + 2]; mc++; }
      var crx = mc ? mx / mc : cx, crz = mc ? mzv / mc : cz;       // centro da copa
      for (var q = 0; q < 4; q++) {
        var lo = yLo + (0.15 + q * 0.1125) * hgt, hi = lo + 0.1125 * hgt, zs = [];
        for (i = 0; i < ns; i++) if (SX[i * 3 + 1] >= lo && SX[i * 3 + 1] < hi) zs.push(SX[i * 3 + 2]);
        if (zs.length > 20) slices.push(pct(zs, 0.98) - pct(zs, 0.02));
      }
      var crown = slices.length ? median(slices) : (b.z1 - b.z0);
      if (!(crown > 1e-6)) crown = b.z1 - b.z0;
      s = hl * 1.12 / crown;
      s = Math.min(s, hl * 3.4 / Math.max(b.z1 - b.z0, 1e-6), hd * 3.8 / Math.max(b.x1 - b.x0, 1e-6), hh * 2.6 / hgt);
      tx = hx - crx * s; tz = hz - crz * s; ty = (H.y1 - hh * 0.12) - yLo * s;
    } else if (kind === 'hair') {
      s = hw * 1.12 / w; if (h * s > hh * 2) s = hh * 2 / h;
      tx = hx - cx * s; tz = hz - cz * s; ty = (H.y1 - hh * 0.45) - b.y0 * s;
    } else if (kind === 'face') {
      s = hw * 0.95 / w; if (h * s > hh * 0.9) s = hh * 0.9 / h;
      tx = (H.x0 - 0.04) - b.x0 * s; tz = hz - cz * s; ty = (H.y0 + hh * 0.5) - ((b.y0 + b.y1) / 2) * s;
    } else if (kind === 'neck') {
      s = hw * 1.45 / w; if (h * s > 1.2) s = 1.2 / h;
      tx = hx - cx * s; tz = hz - cz * s; ty = (H.y0 - 0.05) - ((b.y0 + b.y1) / 2) * s;
    } else {                                  // back
      s = hw * 1.6 / w; if (h * s > 2.2) s = 2.2 / h;
      tx = (T.x1 + 0.02) - b.x0 * s; tz = hz - cz * s;
      ty = ((T.y0 + T.y1) / 2 + 0.2) - ((b.y0 + b.y1) / 2) * s;
    }
    var v = new Float32Array(n * 8), sol = fx && fx.solid, nu = mesh.noUV, rep = false;
    for (i = 0; i < n; i++) {
      var u0 = mesh.t[i * 2], v0 = mesh.t[i * 2 + 1];
      if (nu && nu[i] && sol) { u0 = sol.u; v0 = sol.v; }
      if (u0 < -0.001 || u0 > 1.001 || v0 < -0.001 || v0 > 1.001) rep = true;
      v[i * 8] = X[i * 3] * s + tx; v[i * 8 + 1] = X[i * 3 + 1] * s + ty; v[i * 8 + 2] = X[i * 3 + 2] * s + tz;
      v[i * 8 + 3] = NN[i * 3]; v[i * 8 + 4] = NN[i * 3 + 1]; v[i * 8 + 5] = NN[i * 3 + 2];
      v[i * 8 + 6] = u0; v[i * 8 + 7] = v0;
    }
    var notes = o.notes.slice();
    if (adjusted(adj)) { applyAdj(v, adj); notes.push('Your manual adjustments were applied.'); }
    var idx = new Uint16Array(mesh.i.length); for (i = 0; i < idx.length; i++) idx[i] = mesh.i[i];
    return { v: v, i: idx, kind: kind, rep: rep, scale: s, size: [(b.x1 - b.x0) * s, h * s, (b.z1 - b.z0) * s], notes: notes };
  }

  /* ---------------- ajuste manual (por cima do automático) ------------ */
  // adj: { auto, size (1 = normal), yaw, pitch, roll (graus), flip (de cabeça para baixo), x, y, z (deslocamento) }
  var ADJ0 = { auto: true, size: 1, yaw: 0, pitch: 0, roll: 0, flip: false, x: 0, y: 0, z: 0 };
  function adjusted(a) {
    return !!a && (a.size !== 1 || a.yaw || a.pitch || a.roll || a.flip || a.x || a.y || a.z);
  }
  // no espaço do noob: x = profundidade (rosto em -x), y = altura, z = lado. Gira/escala em torno do centro do item.
  function applyAdj(v, a) {
    var n = v.length / 8, i, c = [0, 0, 0], mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], k;
    for (i = 0; i < n; i++) for (k = 0; k < 3; k++) { var t = v[i * 8 + k]; if (t < mn[k]) mn[k] = t; if (t > mx[k]) mx[k] = t; }
    for (k = 0; k < 3; k++) c[k] = (mn[k] + mx[k]) / 2;
    var D = Math.PI / 180, ry = (a.yaw || 0) * D, rz = (a.pitch || 0) * D, rx = ((a.roll || 0) + (a.flip ? 180 : 0)) * D;
    var cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz), cx = Math.cos(rx), sx = Math.sin(rx);
    var sc = a.size > 0 ? a.size : 1;
    function rot(x, y, z) {
      var y1 = y * cx - z * sx, z1 = y * sx + z * cx; y = y1; z = z1;          // em torno de x (de lado / de cabeça para baixo)
      var x2 = x * cz - y * sz, y2 = x * sz + y * cz; x = x2; y = y2;          // em torno de z (inclina para frente/trás)
      var x3 = x * cy + z * sy, z3 = -x * sy + z * cy;                         // em torno de y (gira)
      return [x3, y, z3];
    }
    for (i = 0; i < n; i++) {
      var o = i * 8, p = rot(v[o] - c[0], v[o + 1] - c[1], v[o + 2] - c[2]), q = rot(v[o + 3], v[o + 4], v[o + 5]);
      v[o] = p[0] * sc + c[0] + (a.x || 0); v[o + 1] = p[1] * sc + c[1] + (a.y || 0); v[o + 2] = p[2] * sc + c[2] + (a.z || 0);
      v[o + 3] = q[0]; v[o + 4] = q[1]; v[o + 5] = q[2];
    }
  }

  /* ----------------------------- roupas ------------------------------- */
  // shirt/pants: molde 585×559; tshirt: imagem quadrada (estampa no peito)
  var CLOTH = { shirt: 'Shirt', tshirt: 'T-Shirt', pants: 'Pants' };
  function normalizeCloth(kind, img) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = document.createElement('canvas'), g, log = [];
    if (kind === 'tshirt') {
      var sz = Math.min(512, Math.max(w, h, 64)); c.width = sz; c.height = sz; g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      var k = Math.min(sz / w, sz / h); g.drawImage(img, (sz - w * k) / 2, (sz - h * k) / 2, w * k, h * k);
      if (w !== h) log.push('The image is not square: it was centered on a square.');
    } else {
      c.width = 585; c.height = 559; g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 585, 559);
      if (w !== 585 || h !== 559) log.push('Resized ' + w + '×' + h + ' → 585×559 (the clothing template size).');
    }
    return { canvas: c, log: log };
  }
  // miniatura do manequim vestido (fundo transparente)
  function clothThumb(kind, src, size) {
    size = size || 256;
    var c = document.createElement('canvas'); c.width = size; c.height = size;
    var v = Noob3D.create(c, { view: Noob3D.CLOTH_VIEWS[kind] || Noob3D.CLOTH_VIEW, pose: Noob3D.CLOTH_POSE, mannequin: true, preserve: true });
    if (!v) return Promise.resolve(null);
    return v.ready.then(function () {
      var o = {}; o[kind] = src; v.setClothing(o); v.draw();
      var url = c.toDataURL('image/webp', 0.92);
      if (url.indexOf('image/webp') < 0) url = c.toDataURL('image/png');
      v.destroy(); return url;
    });
  }

  /* ---------------------- armazenamento (jsonb) ----------------------- */
  function pack(f) { return { k: f.kind, n: f.v.length / 8, r: f.rep ? 1 : 0, v: b64FromBuf(f.v.buffer), i: b64FromBuf(f.i.buffer) }; }
  function unpack(m) {
    return { kind: m.k, rep: !!m.r, v: new Float32Array(bufFromB64(m.v)), i: new Uint16Array(bufFromB64(m.i)) };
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
    var gtex = U.makeTex(gl, tex, item.rep);
    gl.enable(gl.DEPTH_TEST);

    // centro e raio da caixa do item
    var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], i, k;
    for (i = 0; i < item.v.length; i += 8) for (k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], item.v[i + k]); mx[k] = Math.max(mx[k], item.v[i + k]); }
    var ctr = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    var rad = Math.sqrt(Math.pow(mx[0] - mn[0], 2) + Math.pow(mx[1] - mn[1], 2) + Math.pow(mx[2] - mn[2], 2)) / 2 || 1;
    var KV = KIND_VIEW[opts.kind || item.kind] || THUMB;
    var yaw = opts.yaw === undefined ? KV.yaw : opts.yaw, pitch = opts.pitch === undefined ? KV.pitch : opts.pitch;
    var fov = (opts.fov || THUMB.fov) * RAD, dead = false;

    // rot é column-major (WebGL): linha 0 = [m0,m4,m8], linha 1 = [m1,m5,m9], linha 2 = [m2,m6,m10]
    function frame(rot, asp) {
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, q, X, Y, Z, v = item.v;
      for (q = 0; q < v.length; q += 8) {
        var px = v[q] - ctr[0], py = v[q + 1] - ctr[1], pz = v[q + 2] - ctr[2];
        X = rot[0] * px + rot[4] * py + rot[8] * pz; Y = rot[1] * px + rot[5] * py + rot[9] * pz;
        if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
      }
      var ox = (x0 + x1) / 2, oy = (y0 + y1) / 2, t = Math.tan(fov / 2), need = 0, M = 1.5;
      for (q = 0; q < v.length; q += 8) {
        var qx = v[q] - ctr[0], qy = v[q + 1] - ctr[1], qz = v[q + 2] - ctr[2];
        X = rot[0] * qx + rot[4] * qy + rot[8] * qz; Y = rot[1] * qx + rot[5] * qy + rot[9] * qz; Z = rot[2] * qx + rot[6] * qy + rot[10] * qz;
        var d = Math.max(Math.abs(X - ox) / (t * asp), Math.abs(Y - oy) / t) * M + Z;
        if (d > need) need = d;
      }
      return { ox: ox, oy: oy, dist: Math.max(need, rad * 0.5) };
    }

    function draw() {
      if (dead) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      var w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
      if (canvas.clientWidth && (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr))) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var rot = U.mul(U.rotX(pitch * RAD), U.rotY((yaw + 90) * RAD));
      // enquadramento justo: gira os pontos do item, acha a caixa na tela, centraliza e afasta só o necessário
      var fr = frame(rot, canvas.width / canvas.height);
      var dist = fr.dist;
      var cam = U.mul(U.trans(-fr.ox, -fr.oy, -dist), U.mul(rot, U.trans(-ctr[0], -ctr[1], -ctr[2])));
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
  function thumb(item, tex, size, kind) {
    size = size || 256;
    var c = document.createElement('canvas'); c.width = size; c.height = size;
    var v = createItemView(c, item, tex, { preserve: true, kind: kind });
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
  // preço vazio = fora de venda (Off Sale)
  function priceProblem(v) {
    if (v === '' || v === null || v === undefined) return '';
    var n = Number(v);
    if (!isFinite(n) || Math.floor(n) !== n) return 'whole number';
    if (n < 0 || n > 1000000) return 'between 0 and 1,000,000';
    return '';
  }
  function parsePrice(v) { return (v === '' || v === null || v === undefined) ? null : Number(v); }

  window.UGC = {
    LIMITS: LIMITS, KINDS: KINDS, THUMB: THUMB,
    loadModelFile: loadModelFile, loadImage: loadImage, readFile: readFile,
    fixTexture: fixTexture, rawTexture: rawTexture, uvPreview: uvPreview, textureToDataURL: textureToDataURL,
    fit: fit, orient: orient, guessKind: guessKind, ADJ0: ADJ0, adjusted: adjusted, pack: pack, unpack: unpack, CLOTH: CLOTH, normalizeCloth: normalizeCloth, clothThumb: clothThumb, parsePrice: parsePrice,
    createItemView: createItemView, thumb: thumb,
    nameProblem: nameProblem, priceProblem: priceProblem,
    parseOBJ: parseOBJ
  };
})();
