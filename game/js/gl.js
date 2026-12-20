// Kestrel Drift III — hand-written WebGL core: shaders, flat-shaded geometry
// builder, matrix math. No libraries, no CDN; everything renders offline.
(function (root) {
  'use strict';

  // ---------- tiny matrix library (column-major, like WebGL) ----------
  function matIdentity() { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; }
  function matMul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function matPerspective(fovY, aspect, near, far) {
    var f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far);
    return [f / aspect,0,0,0, 0,f,0,0, 0,0,(far + near) * nf,-1, 0,0,2 * far * near * nf,0];
  }
  function norm3(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function matLookAt(eye, center, up) {
    var z = norm3([eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]]);
    var x = norm3(cross(up, z));
    var y = cross(z, x);
    return [
      x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]),
      -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]),
      -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]), 1
    ];
  }
  // model matrix from position + heading/pitch/bank (plane convention: fwd +Z)
  function matCompose(px, py, pz, heading, pitch, bank, scale) {
    var cy = Math.cos(heading), sy = Math.sin(heading);
    var cx = Math.cos(-pitch), sx = Math.sin(-pitch);
    var cz = Math.cos(bank), sz = Math.sin(bank);
    var ry = [cy,0,-sy,0, 0,1,0,0, sy,0,cy,0, 0,0,0,1];
    var rx = [1,0,0,0, 0,cx,sx,0, 0,-sx,cx,0, 0,0,0,1];
    var rz = [cz,sz,0,0, -sz,cz,0,0, 0,0,1,0, 0,0,0,1];
    var m = matMul(matMul(ry, rx), rz);
    var s = scale || 1;
    for (var i = 0; i < 12; i++) m[i] *= s;
    m[12] = px; m[13] = py; m[14] = pz;
    return m;
  }
  function matTranslateScale(px, py, pz, s) {
    return [s,0,0,0, 0,s,0,0, 0,0,s,0, px,py,pz,1];
  }

  // ---------- geometry builder: flat-shaded triangles with vertex colour ----------
  function hexRgb(hex) {
    return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  }
  function shade(rgb, f) { return [rgb[0] * f, rgb[1] * f, rgb[2] * f]; }
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  function Builder() { this.pos = []; this.norm = []; this.col = []; this.glow = []; }
  Builder.prototype.tri = function (a, b, c, rgb, glow) {
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    var v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    var n = norm3(cross(u, v));
    var pts = [a, b, c];
    for (var i = 0; i < 3; i++) {
      this.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      this.norm.push(n[0], n[1], n[2]);
      this.col.push(rgb[0], rgb[1], rgb[2]);
      this.glow.push(glow || 0);
    }
  };
  Builder.prototype.quad = function (a, b, c, d, rgb, glow) {
    this.tri(a, b, c, rgb, glow); this.tri(a, c, d, rgb, glow);
  };
  // transform helper: rotate (ry then rx then rz, small angles ok) + translate
  function xform(p, t) {
    var x = p[0], y = p[1], z = p[2], c, s, tmp;
    if (t.rz) { c = Math.cos(t.rz); s = Math.sin(t.rz); tmp = x * c - y * s; y = x * s + y * c; x = tmp; }
    if (t.rx) { c = Math.cos(t.rx); s = Math.sin(t.rx); tmp = y * c - z * s; z = y * s + z * c; y = tmp; }
    if (t.ry) { c = Math.cos(t.ry); s = Math.sin(t.ry); tmp = x * c + z * s; z = -x * s + z * c; x = tmp; }
    var sc = t.s || 1;
    return [x * sc + (t.x || 0), y * sc + (t.y || 0), z * sc + (t.z || 0)];
  }
  Builder.prototype.box = function (t, w, h, d, rgb, glow, topRgb) {
    var x = w / 2, y = h / 2, z = d / 2;
    var c = [[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]]
      .map(function (p) { return xform(p, t); });
    var side = shade(rgb, 0.92), dark = shade(rgb, 0.78);
    this.quad(c[4], c[5], c[6], c[7], rgb, glow);            // +z
    this.quad(c[1], c[0], c[3], c[2], dark, glow);           // -z
    this.quad(c[5], c[1], c[2], c[6], side, glow);           // +x
    this.quad(c[0], c[4], c[7], c[3], side, glow);           // -x
    this.quad(c[7], c[6], c[2], c[3], topRgb || shade(rgb, 1.06), glow); // +y
    this.quad(c[0], c[1], c[5], c[4], dark, glow);           // -y
  };
  // gabled roof prism sitting on top of a box of width w, depth d
  Builder.prototype.roof = function (t, w, h, d, rgb, glow) {
    var x = w / 2, z = d / 2;
    var a = xform([-x, 0, -z], t), b = xform([x, 0, -z], t), c = xform([x, 0, z], t), dd = xform([-x, 0, z], t);
    var r1 = xform([0, h, -z], t), r2 = xform([0, h, z], t);
    this.quad(b, c, r2, r1, rgb, glow);
    this.quad(dd, a, r1, r2, shade(rgb, 0.85), glow);
    this.tri(a, b, r1, shade(rgb, 0.75), glow);
    this.tri(c, dd, r2, shade(rgb, 0.75), glow);
  };
  Builder.prototype.cone = function (t, r, h, seg, rgb, glow, rTop) {
    rTop = rTop || 0;
    for (var i = 0; i < seg; i++) {
      var a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
      var p1 = xform([Math.cos(a1) * r, 0, Math.sin(a1) * r], t);
      var p2 = xform([Math.cos(a2) * r, 0, Math.sin(a2) * r], t);
      var q1 = xform([Math.cos(a1) * rTop, h, Math.sin(a1) * rTop], t);
      var q2 = xform([Math.cos(a2) * rTop, h, Math.sin(a2) * rTop], t);
      var f = 0.9 + 0.14 * Math.cos(a1 + 0.7);
      if (rTop > 0.01) this.quad(p1, p2, q2, q1, shade(rgb, f), glow);
      else this.tri(p1, p2, q1, shade(rgb, f), glow);
    }
  };
  Builder.prototype.cylinder = function (t, r, h, seg, rgb, glow, rTop) {
    this.cone(t, r, h, seg, rgb, glow, rTop == null ? r : rTop);
    // top cap
    var c = xform([0, h, 0], t);
    var rt = rTop == null ? r : rTop;
    for (var i = 0; i < seg; i++) {
      var a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
      this.tri(c, xform([Math.cos(a2) * rt, h, Math.sin(a2) * rt], t),
        xform([Math.cos(a1) * rt, h, Math.sin(a1) * rt], t), shade(rgb, 1.05), glow);
    }
  };
  Builder.prototype.sphere = function (t, r, seg, rings, rgb, glow, squashY) {
    squashY = squashY || 1;
    for (var j = 0; j < rings; j++) {
      var v1 = j / rings * Math.PI, v2 = (j + 1) / rings * Math.PI;
      for (var i = 0; i < seg; i++) {
        var a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
        var P = function (a, v) {
          return xform([Math.cos(a) * Math.sin(v) * r, Math.cos(v) * r * squashY, Math.sin(a) * Math.sin(v) * r], t);
        };
        var f = 0.92 + 0.1 * Math.cos(a1 + 0.7);
        this.quad(P(a1, v2), P(a2, v2), P(a2, v1), P(a1, v1), shade(rgb, f), glow);
      }
    }
  };
  // torus in XY plane (facing +Z), for flight rings
  Builder.prototype.torus = function (t, R, r, seg, tubeSeg, rgb, glow) {
    for (var i = 0; i < seg; i++) {
      var a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
      for (var j = 0; j < tubeSeg; j++) {
        var b1 = j / tubeSeg * Math.PI * 2, b2 = (j + 1) / tubeSeg * Math.PI * 2;
        var P = function (a, b) {
          var rr = R + Math.cos(b) * r;
          return xform([Math.cos(a) * rr, Math.sin(a) * rr, Math.sin(b) * r], t);
        };
        this.quad(P(a1, b1), P(a2, b1), P(a2, b2), P(a1, b2), rgb, glow);
      }
    }
  };
  Builder.prototype.build = function (gl) {
    function buf(arr) {
      var b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      return b;
    }
    return { pos: buf(this.pos), norm: buf(this.norm), col: buf(this.col), glow: buf(this.glow), count: this.pos.length / 3 };
  };

  // ---------- shaders ----------
  var VERT = [
    'attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol; attribute float aGlow;',
    'uniform mat4 uMVP; uniform mat4 uModel;',
    'varying vec3 vCol; varying vec3 vNorm; varying vec3 vWorld; varying float vGlow;',
    'void main(){ vec4 w = uModel * vec4(aPos,1.0); vWorld = w.xyz;',
    ' vNorm = mat3(uModel) * aNorm; vCol = aCol; vGlow = aGlow;',
    ' gl_Position = uMVP * vec4(aPos,1.0); }'
  ].join('\n');
  var FRAG = [
    'precision mediump float;',
    'varying vec3 vCol; varying vec3 vNorm; varying vec3 vWorld; varying float vGlow;',
    'uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uCam;',
    'uniform vec3 uFogCol; uniform float uFogFar; uniform float uAlpha;',
    'void main(){ vec3 n = normalize(vNorm);',
    ' float diff = max(dot(n, uSunDir), 0.0);',
    ' vec3 hemi = mix(vec3(0.56,0.54,0.48), vec3(0.66,0.74,0.86), n.y*0.5+0.5);',
    ' vec3 col = vCol * (hemi + uSunCol * diff * 0.95);',
    ' col += vCol * vGlow * 1.6;',
    ' float d = distance(uCam, vWorld);',
    ' float f = smoothstep(uFogFar*0.35, uFogFar, d);',
    ' col = mix(col, uFogCol, f*0.85);',
    ' gl_FragColor = vec4(col, uAlpha); }'
  ].join('\n');
  var SKY_VERT = 'attribute vec2 aXY; varying vec2 vXY; void main(){ vXY=aXY; gl_Position=vec4(aXY,0.999,1.0); }';
  var SKY_FRAG = [
    'precision mediump float; varying vec2 vXY;',
    'uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot;',
    'uniform vec3 uSunDir; uniform mat4 uInvVP; uniform vec3 uCam;',
    'void main(){ vec4 p = uInvVP * vec4(vXY, 1.0, 1.0);',
    ' vec3 dir = normalize(p.xyz/p.w - uCam);',
    ' float h = clamp(dir.y, -0.12, 1.0);',
    ' vec3 col = h < 0.14 ? mix(uBot, uMid, smoothstep(-0.05,0.14,h))',
    '                      : mix(uMid, uTop, smoothstep(0.14,0.65,h));',
    ' float s = max(dot(dir, uSunDir), 0.0);',
    ' col += vec3(1.0,0.85,0.55) * (pow(s, 350.0)*1.6 + pow(s, 24.0)*0.38 + pow(s,4.0)*0.12);',
    ' gl_FragColor = vec4(col, 1.0); }'
  ].join('\n');
  var WATER_VERT = [
    'attribute vec3 aPos; uniform mat4 uMVP; varying vec3 vWorld;',
    'void main(){ vWorld = aPos; gl_Position = uMVP * vec4(aPos,1.0); }'
  ].join('\n');
  var WATER_FRAG = [
    'precision mediump float; varying vec3 vWorld;',
    'uniform vec3 uCam; uniform vec3 uSunDir; uniform vec3 uFogCol; uniform float uFogFar; uniform float uTime;',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }',
    'float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
    ' return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }',
    'void main(){ vec2 p = vWorld.xz;',
    ' float n = noise(p*0.045 + uTime*0.55) * 0.6 + noise(p*0.16 - uTime*0.8) * 0.4;',
    ' vec3 deep = vec3(0.01,0.26,0.50); vec3 shallow = vec3(0.05,0.55,0.68);',
    ' vec3 col = mix(deep, shallow, n);',
    ' vec3 view = normalize(uCam - vWorld);',
    ' float fres = pow(1.0 - max(view.y,0.0), 2.2);',
    ' col = mix(col, vec3(0.55,0.75,0.95), fres*0.55);',
    ' vec3 nrm = normalize(vec3((n-0.5)*0.55, 1.0, (noise(p*0.09-uTime*0.6)-0.5)*0.55));',
    ' vec3 hv = normalize(view + uSunDir);',
    ' float spec = pow(max(dot(nrm,hv),0.0), 90.0);',
    ' col += vec3(1.0,0.88,0.62) * spec * 1.5;',
    ' float sparkle = step(0.985, hash(floor(p*1.4) + floor(uTime*3.0)));',
    ' col += vec3(0.5) * sparkle * max(dot(view, vec3(0,1,0)),0.0);',
    ' float d = distance(uCam, vWorld);',
    ' col = mix(col, uFogCol, smoothstep(uFogFar*0.35, uFogFar, d)*0.9);',
    ' gl_FragColor = vec4(col, 1.0); }'
  ].join('\n');
  var PTS_VERT = [
    'attribute vec3 aPos; attribute vec3 aCol; attribute float aSize;',
    'uniform mat4 uMVP; varying vec3 vCol;',
    'void main(){ vCol=aCol; vec4 mv = uMVP * vec4(aPos,1.0);',
    ' gl_PointSize = clamp(aSize * 240.0 / max(1.0,-mv.z), 1.0, 26.0); gl_Position = mv; }'
  ].join('\n');
  var PTS_FRAG = [
    'precision mediump float; varying vec3 vCol;',
    'void main(){ vec2 d = gl_PointCoord - 0.5; if(dot(d,d) > 0.25) discard;',
    ' gl_FragColor = vec4(vCol, 0.85); }'
  ].join('\n');

  function compile(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  function program(gl, vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var out = { prog: p, u: {}, a: {} };
    var nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < nu; i++) { var info = gl.getActiveUniform(p, i); out.u[info.name] = gl.getUniformLocation(p, info.name); }
    var na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
    for (var j = 0; j < na; j++) { var ai = gl.getActiveAttrib(p, j); out.a[ai.name] = gl.getAttribLocation(p, ai.name); }
    return out;
  }
  function matInvert(m) {
    var a = m, o = new Array(16);
    var b00=a[0],b01=a[1],b02=a[2],b03=a[3],b10=a[4],b11=a[5],b12=a[6],b13=a[7],
        b20=a[8],b21=a[9],b22=a[10],b23=a[11],b30=a[12],b31=a[13],b32=a[14],b33=a[15];
    var det = b00*(b11*(b22*b33-b23*b32)-b12*(b21*b33-b23*b31)+b13*(b21*b32-b22*b31))
            - b01*(b10*(b22*b33-b23*b32)-b12*(b20*b33-b23*b30)+b13*(b20*b32-b22*b30))
            + b02*(b10*(b21*b33-b23*b31)-b11*(b20*b33-b23*b30)+b13*(b20*b31-b21*b30))
            - b03*(b10*(b21*b32-b22*b31)-b11*(b20*b32-b22*b30)+b12*(b20*b31-b21*b30));
    if (!det) return matIdentity();
    det = 1 / det;
    o[0]=(b11*(b22*b33-b23*b32)-b12*(b21*b33-b23*b31)+b13*(b21*b32-b22*b31))*det;
    o[1]=(b02*(b21*b33-b23*b31)-b01*(b22*b33-b23*b32)-b03*(b21*b32-b22*b31))*det;
    o[2]=(b01*(b12*b33-b13*b32)-b02*(b11*b33-b13*b31)+b03*(b11*b32-b12*b31))*det;
    o[3]=(b02*(b13*b22-b12*b23)-b01*(b13*b21-b11*b23)+b03*(b12*b21-b11*b22))*det;
    o[4]=(b12*(b20*b33-b23*b30)-b10*(b22*b33-b23*b32)-b13*(b20*b32-b22*b30))*det;
    o[5]=(b00*(b22*b33-b23*b32)-b02*(b20*b33-b23*b30)+b03*(b20*b32-b22*b30))*det;
    o[6]=(b02*(b10*b33-b13*b30)-b00*(b12*b33-b13*b32)+b03*(b12*b30-b10*b32))*det;
    o[7]=(b00*(b13*b22-b12*b23)-b02*(b13*b20-b10*b23)+b03*(b12*b20-b10*b22))*det;
    o[8]=(b10*(b21*b33-b23*b31)-b11*(b20*b33-b23*b30)+b13*(b20*b31-b21*b30))*det;
    o[9]=(b01*(b20*b33-b23*b30)-b00*(b21*b33-b23*b31)-b03*(b20*b31-b21*b30))*det;
    o[10]=(b00*(b11*b33-b13*b31)-b01*(b10*b33-b13*b30)+b03*(b10*b31-b11*b30))*det;
    o[11]=(b01*(b13*b20-b10*b23)-b00*(b13*b21-b11*b23)+b03*(b11*b20-b10*b21))*det;
    o[12]=(b11*(b22*b30-b20*b32)-b10*(b21*b30-b20*b31)-b12*(b21*b31-b22*b30))*det;
    o[13]=(b00*(b21*b32-b22*b31)-b01*(b20*b32-b22*b30)+b02*(b20*b31-b21*b30))*det;
    o[14]=(b00*(b12*b31-b11*b32)-b01*(b10*b32-b12*b30)+b02*(b10*b31-b11*b30))*det;
    o[15]=(b01*(b12*b20-b10*b22)-b00*(b12*b21-b11*b22)+b02*(b11*b20-b10*b21))*det;
    return o;
  }

  root.KDGL = {
    matIdentity: matIdentity, matMul: matMul, matPerspective: matPerspective,
    matLookAt: matLookAt, matCompose: matCompose, matTranslateScale: matTranslateScale,
    matInvert: matInvert, Builder: Builder, hexRgb: hexRgb, shade: shade, mixc: mixc,
    norm3: norm3, program: program,
    SHADERS: { VERT: VERT, FRAG: FRAG, SKY_VERT: SKY_VERT, SKY_FRAG: SKY_FRAG,
               WATER_VERT: WATER_VERT, WATER_FRAG: WATER_FRAG, PTS_VERT: PTS_VERT, PTS_FRAG: PTS_FRAG }
  };
})(typeof window !== 'undefined' ? window : globalThis);
