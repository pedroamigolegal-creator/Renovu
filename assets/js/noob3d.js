/* =====================================================================
   Renovu – visualizador 3D do noob (WebGL puro, sem bibliotecas)
   Lê o modelo original /assets/noob/scene.gltf (+ scene.bin + textura).
   Ele fica PARADO na pose padrão e só gira quando o usuário arrasta.
   ===================================================================== */
(function () {
  'use strict';

  var BASE = '/assets/noob/';

  // Pose padrão: 3/4, câmera acima, igual à miniatura de referência
  // (valores medidos: a silhueta do modelo fica 99% igual à imagem de referência)
  var POSE = { yaw: -26.6, pitch: 23.8, cy: -0.04, size: 7.01, fov: 70.8 };
  // Foto de rosto (cabeça + ombros), usada nos círculos de perfil/amigos
  var HEAD = { yaw: 20, pitch: 4, cy: 1.93, size: 2.45, fov: 28 };

  // nome das cores do corpo -> parte do modelo (a pessoa vê o braço/perna "direito" do lado esquerdo da tela)
  var PART_OF = { head: 'head', torso: 'torso', armR: 'armN', armL: 'armP', legR: 'legN', legL: 'legP' };
  var modelPromise = null;

  /* ------------------------------ modelo ------------------------------ */
  function loadModel() {
    if (modelPromise) return modelPromise;
    modelPromise = Promise.all([
      fetch(BASE + 'scene.gltf').then(function (r) { return r.json(); }),
      fetch(BASE + 'scene.bin').then(function (r) { return r.arrayBuffer(); }),
      new Promise(function (ok, fail) {
        var im = new Image();
        im.onload = function () { ok(im); };
        im.onerror = fail;
        im.src = BASE + 'textures/N00b1Mtl_baseColor.png';
      })
    ]).then(function (a) {
      var g = a[0], bin = a[1], tex = a[2];
      var prim = g.meshes[0].primitives[0];

      function read(ai, comps, Type) {
        var A = g.accessors[ai], V = g.bufferViews[A.bufferView];
        var off = (V.byteOffset || 0) + (A.byteOffset || 0);
        var bytes = (Type === Uint32Array ? 4 : 4) * comps;
        var stride = V.byteStride || bytes;
        var dv = new DataView(bin);
        var out = new (Type === Uint32Array ? Uint32Array : Float32Array)(A.count * comps);
        for (var i = 0; i < A.count; i++) {
          for (var c = 0; c < comps; c++) {
            var p = off + i * stride + c * 4;
            out[i * comps + c] = Type === Uint32Array ? dv.getUint32(p, true) : dv.getFloat32(p, true);
          }
        }
        return out;
      }

      var P = read(prim.attributes.POSITION, 3);
      var N = read(prim.attributes.NORMAL, 3);
      var T = read(prim.attributes.TEXCOORD_0, 2);
      var I = read(prim.indices, 1, Uint32Array);
      var n = P.length / 3;

      // o modelo vem com Z para cima; o WebGL usa Y para cima:  (x, y, z) -> (x, z, -y)
      var min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9], i, k;
      var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
      for (i = 0; i < n; i++) {
        pos[i * 3] = P[i * 3]; pos[i * 3 + 1] = P[i * 3 + 2]; pos[i * 3 + 2] = -P[i * 3 + 1];
        nor[i * 3] = N[i * 3]; nor[i * 3 + 1] = N[i * 3 + 2]; nor[i * 3 + 2] = -N[i * 3 + 1];
        for (k = 0; k < 3; k++) {
          if (pos[i * 3 + k] < min[k]) min[k] = pos[i * 3 + k];
          if (pos[i * 3 + k] > max[k]) max[k] = pos[i * 3 + k];
        }
      }
      var ctr = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
      var data = new Float32Array(n * 8);
      for (i = 0; i < n; i++) {
        data[i * 8] = pos[i * 3] - ctr[0];
        data[i * 8 + 1] = pos[i * 3 + 1] - ctr[1];
        data[i * 8 + 2] = pos[i * 3 + 2] - ctr[2];
        data[i * 8 + 3] = nor[i * 3]; data[i * 8 + 4] = nor[i * 3 + 1]; data[i * 8 + 5] = nor[i * 3 + 2];
        // a textura deste modelo (export do Sketchfab) vem com o V invertido
        data[i * 8 + 6] = T[i * 2]; data[i * 8 + 7] = 1 - T[i * 2 + 1];
      }
      // --- partes do corpo (cabeça, tronco, braços, pernas): cada uma é um componente separado ---
      var par = []; for (i = 0; i < n; i++) par[i] = i;
      function find(x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }
      for (i = 0; i < I.length; i += 3) { par[find(I[i])] = find(I[i + 1]); par[find(I[i + 1])] = find(I[i + 2]); }
      var comp = {};
      for (i = 0; i < n; i++) {
        var r = find(i), c = comp[r] || (comp[r] = { y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 });
        // coordenadas originais do glTF: y = lateral, z = altura
        c.y0 = Math.min(c.y0, P[i * 3 + 1]); c.y1 = Math.max(c.y1, P[i * 3 + 1]);
        c.z0 = Math.min(c.z0, P[i * 3 + 2]); c.z1 = Math.max(c.z1, P[i * 3 + 2]);
      }
      Object.keys(comp).forEach(function (key) {
        var c = comp[key], cy = (c.y0 + c.y1) / 2, cz = (c.z0 + c.z1) / 2;
        c.part = cz > 4.2 ? 'head' : cy < 1 ? 'armP' : cy > 3 ? 'armN' : (c.y1 - c.y0) > 1.5 ? 'torso' : cy < 2 ? 'legP' : 'legN';
      });
      var ORDER = ['torso', 'head', 'armP', 'armN', 'legP', 'legN'], tris = [];
      for (i = 0; i < I.length; i += 3) tris.push({ p: ORDER.indexOf(comp[find(I[i])].part), a: I[i], b: I[i + 1], c: I[i + 2] });
      tris.sort(function (u, v) { return u.p - v.p; });
      var idx = new Uint16Array(I.length), parts = {}, t;
      for (t = 0; t < tris.length; t++) {
        idx[t * 3] = tris[t].a; idx[t * 3 + 1] = tris[t].b; idx[t * 3 + 2] = tris[t].c;
        var nm = ORDER[tris[t].p]; (parts[nm] || (parts[nm] = { start: t * 3, count: 0 })).count += 3;
      }
      // articulações no sistema do modelo já centralizado (x = profundidade, y = altura, z = lado)
      var shoulderY = 4 - ctr[1], hipY = 2 - ctr[1];
      function lat(rawY) { return -rawY - ctr[2]; }       // y lateral do glTF -> z do modelo centralizado
      var pivots = {
        torso: [0, hipY, 0], head: [0, shoulderY, 0], body: [0, hipY, 0],
        armP: [0, shoulderY, lat(1)], armN: [0, shoulderY, lat(3)],
        legP: [0, hipY, lat(1.5)], legN: [0, hipY, lat(2.5)]
      };
      var bounds = {};
      Object.keys(parts).forEach(function (nm) {
        var pt = parts[nm], b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
        for (var q = pt.start; q < pt.start + pt.count; q++) {
          var vi = idx[q] * 8;
          b.x0 = Math.min(b.x0, data[vi]);     b.x1 = Math.max(b.x1, data[vi]);
          b.y0 = Math.min(b.y0, data[vi + 1]); b.y1 = Math.max(b.y1, data[vi + 1]);
          b.z0 = Math.min(b.z0, data[vi + 2]); b.z1 = Math.max(b.z1, data[vi + 2]);
        }
        bounds[nm] = b;
      });
      return { data: data, indices: idx, tex: tex, parts: parts, pivots: pivots, bounds: bounds };
    });
    return modelPromise;
  }

  /* ------------------------------ matrizes ---------------------------- */
  function mul(a, b) { // coluna-maior: a * b
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  }
  function rotX(t) { var c = Math.cos(t), s = Math.sin(t); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); }
  function rotY(t) { var c = Math.cos(t), s = Math.sin(t); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); }
  function rotZ(t) { var c = Math.cos(t), s = Math.sin(t); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
  function trans(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); }
  function persp(fov, asp, n, f) {
    var t = 1 / Math.tan(fov / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  }
  var RAD = Math.PI / 180;
  // rotação de uma peça em torno da articulação: Rz * Ry * Rx (graus)
  function limb(a) { return mul(rotZ((a[2] || 0) * RAD), mul(rotY((a[1] || 0) * RAD), rotX((a[0] || 0) * RAD))); }
  function around(R, p) { return mul(trans(p[0], p[1], p[2]), mul(R, trans(-p[0], -p[1], -p[2]))); }

  function isPOT(n) { return n > 0 && (n & (n - 1)) === 0; }
  // textura de um <img>/<canvas>; potência de 2 -> mipmap (repeat só se pedido); senão -> clamp
  function makeTex(gl, src, repeat) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (!src) {                       // sem textura: cinza claro
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([205, 205, 205, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      return t;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    var w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
    if (isPOT(w) && isPOT(h)) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      var wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  /* ------------------------------ shaders ----------------------------- */
  var VS = 'attribute vec3 aP;attribute vec3 aN;attribute vec2 aT;' +
    'uniform mat4 uMVP;uniform mat4 uR;varying vec3 vN;varying vec2 vT;' +
    'void main(){vN=(uR*vec4(aN,0.0)).xyz;vT=aT;gl_Position=uMVP*vec4(aP,1.0);}';
  var FS = 'precision mediump float;varying vec3 vN;varying vec2 vT;uniform sampler2D uTex;uniform float uMan;uniform float uCloth;uniform float uTintOn;uniform vec3 uTint;' +
    'void main(){vec3 n=normalize(vN);' +
    'vec3 L1=normalize(vec3(-0.45,0.70,0.62));vec3 L2=normalize(vec3(0.75,0.05,0.40));' +
    'float key=max(dot(n,L1),0.0);float fill=max(dot(n,L2),0.0);' +
    'float amb=mix(0.30,0.60,0.5+0.5*n.y);' +                                     // céu/chão: parte de baixo fica mais escura
    'float rim=pow(1.0-max(n.z,0.0),3.0)*0.07;' +
    'float k=amb+0.56*key+0.14*fill+rim;' +
    'float sp=pow(max(dot(n,normalize(L1+vec3(0.0,0.0,1.0))),0.0),26.0)*0.26;' +   // brilho (estilo plástico do Roblox)
    'vec4 c=texture2D(uTex,vT);' +
    'if(uCloth>0.5){gl_FragColor=vec4(c.rgb*k*c.a,c.a);return;}' +
    'if(c.a<0.5)discard;vec3 col=c.rgb;' +
    'if(uMan>1.5){float l=dot(col,vec3(0.299,0.587,0.114));col=vec3(mix(0.05,1.0,smoothstep(0.12,0.55,l)));}' +
    'else if(uMan>0.5){col=vec3(0.95);}' +
    'else if(uTintOn>0.5){if(uTintOn>1.5){float l=dot(col,vec3(0.299,0.587,0.114));col=mix(uTint,col,1.0-smoothstep(0.22,0.42,l));}else col=uTint;}' +
    'float kk=uMan>0.5?clamp(k*1.12+0.05,0.0,1.0):k;' +                          // manequim bem claro, como nas miniaturas de roupa do Roblox
    'gl_FragColor=vec4(col*kk+vec3(sp)*step(uMan,0.5),1.0);}';

  /* ------------------------------ roupas ------------------------------ */
  // Molde clássico 585x559 (camisa/calça). Cada região: [x, y, largura, altura] em pixels.
  var TPL = { w: 585, h: 559 };
  var REG = {
    torso: { front: [231, 74, 128, 128], back: [427, 74, 128, 128], right: [165, 74, 64, 128], left: [361, 74, 64, 128], top: [231, 8, 128, 64], bottom: [231, 204, 128, 64] },
    R: { front: [217, 355, 64, 128], back: [85, 355, 64, 128], right: [151, 355, 64, 128], left: [19, 355, 64, 128], top: [217, 289, 64, 64], bottom: [217, 485, 64, 64] },
    L: { front: [308, 355, 64, 128], back: [440, 355, 64, 128], left: [374, 355, 64, 128], right: [506, 355, 64, 128], top: [308, 289, 64, 64], bottom: [308, 485, 64, 64] }
  };
  // Modelo: x = profundidade (rosto em -x), y = altura, z = lado (direita do personagem = -z).
  function quad(g, c, rect, wholeImage) {
    var u0 = 0, u1 = 1, v0 = 0, v1 = 1;
    if (!wholeImage) { u0 = (rect[0] + 0.4) / TPL.w; u1 = (rect[0] + rect[2] - 0.4) / TPL.w; v0 = (rect[1] + 0.4) / TPL.h; v1 = (rect[1] + rect[3] - 0.4) / TPL.h; }
    var uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], base = g.v.length / 8, n = c[4], k;
    for (k = 0; k < 4; k++) g.v.push(c[k][0], c[k][1], c[k][2], n[0], n[1], n[2], uv[k][0], uv[k][1]);
    g.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function addBox(g, b, e, regions) {
    var x0 = b.x0 - e, x1 = b.x1 + e, y0 = b.y0 - e, y1 = b.y1 + e, z0 = b.z0 - e, z1 = b.z1 + e;
    var F = {
      front: [[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0], [-1, 0, 0]],
      back: [[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [1, 0, 0]],
      right: [[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0], [0, 0, -1]],
      left: [[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1], [0, 0, 1]],
      top: [[x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [x0, y1, z0], [0, 1, 0]],
      bottom: [[x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [0, -1, 0]]
    };
    Object.keys(regions).forEach(function (k) { quad(g, F[k], regions[k]); });
  }
  function fin(g, part) { return { part: part, v: new Float32Array(g.v), i: new Uint16Array(g.i) }; }
  // Roupa = a própria malha do corpo, com UV novo (projeção em caixa por face), igual ao Roblox:
  // a camisa/calça/camiseta fazem parte do personagem, sem "casca" separada.
  // camadas: calça (por baixo), camisa, camiseta estampada (por cima)
  function buildCloth(model) {
    var D = model.data, I = model.indices, B = model.bounds, out = { pants: [], shirt: [], tshirt: [] };
    function side(a, b) { var c1 = (B[a].z0 + B[a].z1) / 2, c2 = (B[b].z0 + B[b].z1) / 2; return c1 < c2 ? [a, b] : [b, a]; }   // [direita, esquerda] do personagem
    var arms = side('armP', 'armN'), legs = side('legP', 'legN');
    function face(nx, ny, nz) {
      var ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ax >= ay && ax >= az) return nx < 0 ? 'front' : 'back';
      if (az >= ay) return nz < 0 ? 'right' : 'left';
      return ny > 0 ? 'top' : 'bottom';
    }
    // layer: { part: regiões } ; whole: tamanho total da imagem só na frente (camiseta)
    function make(map, whole) {
      var v = new Float32Array(D), list = [];
      Object.keys(map).forEach(function (part) {
        var pt = model.parts[part], b = B[part]; if (!pt || !b) return;
        var seen = {}, keep = [], q, k;
        for (q = pt.start; q < pt.start + pt.count; q += 3) {
          var ok = true;
          for (k = 0; k < 3; k++) {
            var vi = I[q + k] * 8, f = face(D[vi + 3], D[vi + 4], D[vi + 5]);
            if (whole && (f !== 'front' || D[vi + 3] > -0.7)) ok = false;
          }
          if (!ok) continue;
          for (k = 0; k < 3; k++) {
            var ii = I[q + k]; keep.push(ii);
            if (seen[ii]) continue; seen[ii] = 1;
            var o = ii * 8, fx = (D[o] - b.x0) / (b.x1 - b.x0), fy = (D[o + 1] - b.y0) / (b.y1 - b.y0), fz = (D[o + 2] - b.z0) / (b.z1 - b.z0), u, w;
            fx = Math.min(1, Math.max(0, fx)); fy = Math.min(1, Math.max(0, fy)); fz = Math.min(1, Math.max(0, fz));
            var fc = whole ? 'front' : face(D[o + 3], D[o + 4], D[o + 5]);
            if (fc === 'front') { u = fz; w = 1 - fy; } else if (fc === 'back') { u = 1 - fz; w = 1 - fy; }
            else if (fc === 'right') { u = 1 - fx; w = 1 - fy; } else if (fc === 'left') { u = fx; w = 1 - fy; }
            else if (fc === 'top') { u = fz; w = 1 - fx; } else { u = fz; w = fx; }
            if (whole) { v[o + 6] = u; v[o + 7] = w; }
            else {
              var r = map[part][fc];
              v[o + 6] = (r[0] + 0.4 + u * (r[2] - 0.8)) / TPL.w; v[o + 7] = (r[1] + 0.4 + w * (r[3] - 0.8)) / TPL.h;
            }
          }
        }
        if (keep.length) list.push({ part: part, i: new Uint16Array(keep) });
      });
      return { v: v, parts: list };
    }
    var m;
    m = {}; m.torso = REG.torso; m[legs[0]] = REG.R; m[legs[1]] = REG.L; out.pants = make(m);
    m = {}; m.torso = REG.torso; m[arms[0]] = REG.R; m[arms[1]] = REG.L; out.shirt = make(m);
    m = {}; m.torso = true; out.tshirt = make(m, true);
    return out;
  }
  // desenha a imagem em uma tela de potência de 2 (mipmap) – o mapeamento usa UV normalizado
  function potCanvas(src, n) {
    var c = document.createElement('canvas'); c.width = n; c.height = n;
    var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, n, n);
    return c;
  }
  // visão de corpo inteiro (manequim) para miniaturas e página do item
  var CLOTH_VIEW = { yaw: -28, pitch: 8, cy: 0.0, size: 7.4, fov: 24 };   // corpo inteiro, 3/4 de cima, como a miniatura de roupa do Roblox
  var CLOTH_POSE = { armP: [7, 0, 0], armN: [-7, 0, 0] };
  // roupas: todas com o mesmo enquadramento (corpo inteiro)
  var CLOTH_VIEWS = { shirt: CLOTH_VIEW, tshirt: CLOTH_VIEW, pants: CLOTH_VIEW };

/* ------------------------------ viewer ------------------------------ */
  // opts: { view:{yaw,pitch,cy,size,fov}, preserve:bool, heightScale:number }
  function create(canvas, opts) {
    opts = opts || {};
    var view = {}, base = opts.view || POSE, k;
    for (k in base) view[k] = base[k];
    var yawTarget = view.yaw, yawCur = view.yaw, raf = 0, dead = false, model = null, pose = opts.pose || null;
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: !!opts.preserve }) ||
             canvas.getContext('experimental-webgl', { antialias: true, alpha: true, preserveDrawingBuffer: !!opts.preserve });
    if (!gl) return null;

    var prog, loc = {}, buf, ibuf, texture, count = 0, acc = [], cl = {}, cgeo = null, accBox = null, tints = null;

    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }

    var api = {
      view: view,
      ready: loadModel().then(function (m) {
        if (dead) return api;
        model = m;
        prog = gl.createProgram();
        gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
        gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
        gl.useProgram(prog);
        ['aP', 'aN', 'aT'].forEach(function (a) { loc[a] = gl.getAttribLocation(prog, a); });
        ['uMVP', 'uR', 'uTex', 'uMan', 'uCloth', 'uTintOn', 'uTint'].forEach(function (u) { loc[u] = gl.getUniformLocation(prog, u); });

        buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW);
        ibuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW);
        count = m.indices.length;

        texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m.tex);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        var ext = gl.getExtension('EXT_texture_filter_anisotropic');
        if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        gl.enable(gl.DEPTH_TEST);
        draw();
        return api;
      })
    };

    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (w && h && (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr))) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      }
    }

    function draw() {
      if (!model || dead) return;
      size();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var asp = canvas.width / canvas.height;
      var fov = view.fov * RAD;
      // altura visível do mundo (em unidades do modelo)
      // O boneco fica do mesmo tamanho e no mesmo lugar. Só afasta a câmera se o item for tão grande que sairia da imagem,
      // e só o tanto que precisa.
      var room = 1;
      if (acc.length && (!opts.view || opts.autoFrame) && accBox) {
        var half0 = view.size * (opts.heightScale || 1) / 2, cyv = view.cy;
        var needH = Math.max(accBox.maxY - cyv, cyv - accBox.minY) / 0.94 / half0;
        var needW = accBox.r / (0.94 * asp) / half0;
        room = Math.min(2.2, Math.max(1, needH, needW));
      }
      var vis = view.size * (opts.heightScale || 1) * room;
      var dist = (vis / 2) / Math.tan(fov / 2);
      var rot = mul(rotX(view.pitch * RAD), rotY((yawCur + 90) * RAD)); // o rosto do modelo aponta para -x
      var cam = mul(trans(0, 0, -dist), mul(rot, trans(0, -view.cy, 0)));
      var proj = persp(fov, asp, dist * 0.2, dist * 3);

      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf);
      gl.enableVertexAttribArray(loc.aP); gl.vertexAttribPointer(loc.aP, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(loc.aN); gl.vertexAttribPointer(loc.aN, 3, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(loc.aT); gl.vertexAttribPointer(loc.aT, 2, gl.FLOAT, false, 32, 24);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(loc.uTex, 0);

      var body = pose && pose.body ? limb(pose.body) : null;
      function setMats(name) {
        var a = pose && pose[name];
        var R = a ? limb(a) : null, W = null;
        if (R) W = around(R, model.pivots[name]);
        if (body) W = W ? mul(around(body, model.pivots.body), W) : around(body, model.pivots.body);
        var RR = R && body ? mul(body, R) : (R || body);
        gl.uniformMatrix4fv(loc.uMVP, false, mul(proj, W ? mul(cam, W) : cam));
        gl.uniformMatrix4fv(loc.uR, false, RR ? mul(rot, RR) : rot);
      }
      Object.keys(model.parts).forEach(function (name) {
        var pt = model.parts[name];
        setMats(name);
        gl.uniform1f(loc.uMan, opts.mannequin ? (name === 'head' ? 2 : 1) : 0);
        var tc = tints && tints[name];
        if (tc) { gl.uniform3f(loc.uTint, tc[0], tc[1], tc[2]); gl.uniform1f(loc.uTintOn, name === 'head' ? 2 : 1); } else gl.uniform1f(loc.uTintOn, 0);
        gl.drawElements(gl.TRIANGLES, pt.count, gl.UNSIGNED_SHORT, pt.start * 2);
      });
      gl.uniform1f(loc.uMan, 0); gl.uniform1f(loc.uTintOn, 0);

      // itens vestidos (UGC): acompanham a cabeça ou o tronco
      acc.forEach(function (a) {
        if (!a.buf) {
          a.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, a.buf); gl.bufferData(gl.ARRAY_BUFFER, a.v, gl.STATIC_DRAW);
          a.ibuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, a.ibuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a.i, gl.STATIC_DRAW);
          a.gltex = makeTex(gl, a.tex, a.rep);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, a.buf); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, a.ibuf);
        gl.vertexAttribPointer(loc.aP, 3, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(loc.aN, 3, gl.FLOAT, false, 32, 12);
        gl.vertexAttribPointer(loc.aT, 2, gl.FLOAT, false, 32, 24);
        gl.bindTexture(gl.TEXTURE_2D, a.gltex);
        setMats(a.part);
        gl.drawElements(gl.TRIANGLES, a.i.length, gl.UNSIGNED_SHORT, 0);
      });

      // roupas (calça -> camisa -> camiseta): caixas um pouco maiores que o corpo, com transparência
      var layers = ['pants', 'shirt', 'tshirt'].filter(function (k) { return cl[k]; });
      if (layers.length) {
        if (!cgeo) cgeo = buildCloth(model);
        gl.uniform1f(loc.uCloth, 1);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthFunc(gl.LEQUAL); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -1);   // mesma superfície do corpo, sem brigar na profundidade
        layers.forEach(function (k) {
          var L = cl[k], G = cgeo[k];
          if (!L.gltex) L.gltex = makeTex(gl, potCanvas(L.src, k === 'tshirt' ? 512 : 1024));
          if (!G.buf) { G.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.buf); gl.bufferData(gl.ARRAY_BUFFER, G.v, gl.STATIC_DRAW); }
          gl.bindTexture(gl.TEXTURE_2D, L.gltex);
          gl.bindBuffer(gl.ARRAY_BUFFER, G.buf);
          gl.vertexAttribPointer(loc.aP, 3, gl.FLOAT, false, 32, 0);
          gl.vertexAttribPointer(loc.aN, 3, gl.FLOAT, false, 32, 12);
          gl.vertexAttribPointer(loc.aT, 2, gl.FLOAT, false, 32, 24);
          G.parts.forEach(function (g) {
            if (!g.ibuf) { g.ibuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ibuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i, gl.STATIC_DRAW); }
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ibuf);
            setMats(g.part);
            gl.drawElements(gl.TRIANGLES, g.i.length, gl.UNSIGNED_SHORT, 0);
          });
        });
        gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthFunc(gl.LESS);
        gl.disable(gl.BLEND); gl.uniform1f(loc.uCloth, 0);
      }
    }

    function tick() {
      raf = 0;
      var d = yawTarget - yawCur;
      if (Math.abs(d) < 0.05) { yawCur = yawTarget; draw(); return; }
      yawCur += d * 0.25;           // suaviza o arrasto (sem "pular")
      draw();
      raf = requestAnimationFrame(tick);
    }

    api.setYaw = function (deg, instant) {
      yawTarget = deg;
      if (instant) yawCur = deg;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    api.getYaw = function () { return yawTarget; };
    api.draw = draw;
    api.setPose = function (p) { pose = p || null; draw(); };
    // cores do corpo: { head, torso, armL, armR, legL, legR } em #rrggbb (o que faltar fica com a cor original)
    api.setBodyColors = function (bc) {
      tints = null;
      if (bc && typeof bc === 'object') {
        var any = false, t = {};
        Object.keys(PART_OF).forEach(function (k) {
          var m = /^#?([0-9a-f]{6})$/i.exec(String(bc[k] || ''));
          if (m) { var n = parseInt(m[1], 16); t[PART_OF[k]] = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; any = true; }
        });
        if (any) tints = t;
      }
      draw();
    };
    // items: [{ v, i, tex, kind, rep }]  (chapéu/cabelo/...)  ou  [{ kind:'shirt'|'pants'|'tshirt', tex }]  (roupa)
    var CLOTHES = { shirt: 1, pants: 1, tshirt: 1 };
    function dropCloth() { Object.keys(cl).forEach(function (k) { if (cl[k].gltex) gl.deleteTexture(cl[k].gltex); }); cl = {}; }
    api.setClothing = function (o) {
      dropCloth();
      Object.keys(o || {}).forEach(function (k) { if (CLOTHES[k] && o[k]) cl[k] = { src: o[k] }; });
      draw();
    };
    api.setAccessories = function (items) {
      acc.forEach(function (a) { if (a.buf) { gl.deleteBuffer(a.buf); gl.deleteBuffer(a.ibuf); gl.deleteTexture(a.gltex); } });
      var worn = {};
      acc = []; accBox = null;
      (items || []).forEach(function (it) {
        if (CLOTHES[it.kind]) { if (it.tex) worn[it.kind] = it.tex; return; }
        if (it.v) {                                            // tamanho do item (para saber se cabe na imagem)
          accBox = accBox || { minY: 9, maxY: -9, r: 0 };
          for (var q = 0; q < it.v.length; q += 8) {
            var x = it.v[q], y = it.v[q + 1], z = it.v[q + 2], rr = Math.sqrt(x * x + z * z);
            if (y < accBox.minY) accBox.minY = y; if (y > accBox.maxY) accBox.maxY = y; if (rr > accBox.r) accBox.r = rr;
          }
        }
        acc.push({ v: it.v, i: it.i, tex: it.tex, rep: it.rep, part: (it.kind === 'neck' || it.kind === 'back') ? 'torso' : 'head' });
      });
      dropCloth();
      Object.keys(worn).forEach(function (k) { cl[k] = { src: worn[k] }; });
      draw();
    };
    api.resetPose = function () { yawTarget = base.yaw; yawCur = base.yaw; draw(); };
    api.destroy = function () {
      dead = true; if (raf) cancelAnimationFrame(raf);
      var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
    };
    return api;
  }

  window.Noob3D = {
    create: create, POSE: POSE, HEAD: HEAD, CLOTH_VIEW: CLOTH_VIEW, CLOTH_VIEWS: CLOTH_VIEWS, CLOTH_POSE: CLOTH_POSE, preload: loadModel,
    util: { mul: mul, rotX: rotX, rotY: rotY, trans: trans, persp: persp, VS: VS, FS: FS, makeTex: makeTex, isPOT: isPOT, RAD: RAD }
  };
})();
