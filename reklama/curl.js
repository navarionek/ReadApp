/* ----------------- Przewracana kartka: cały kadr zwija się na walcu ----------------- */
// Poprzednia scena jest teksturą (kartka-*.jpg, robi je render.cjs). Piksel leży na jednej z trzech warstw:
// płaska kartka, walec zgięcia albo odwrócony spód; wszystko inne jest przezroczyste z cieniem.
const FRAG = `precision highp float;
uniform sampler2D tex; uniform vec2 res, n; uniform float c, r; uniform vec3 back;
bool inside(vec2 p){ return all(lessThanEqual(abs(p), res * .5)); }
vec3 look(vec2 p){ return texture2D(tex, p / res + .5).rgb; }
void main(){
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) - res * .5;
  float s = dot(p, n);
  float drop = s > c + r ? .42 * exp(-(s - c - r) / 90.) : .42;
  vec4 none = vec4(0., 0., 0., drop * smoothstep(-res.x * .9, -res.x * .2, c));
  if (s > c + r) { gl_FragColor = none; return; }
  float th = s > c ? asin(clamp((s - c) / r, 0., 1.)) : 0.;
  float front = s > c ? c + r * th : s;
  float rear = s > c ? c + r * (3.14159265 - th) : c + r * 3.14159265 + (c - s);
  vec2 pb = p + (rear - s) * n;
  vec2 pf = p + (front - s) * n;
  if (inside(pb)) {
    float lit = s > c ? mix(1.04, .62, pow(sin(th), 3.)) : 1.04 - .12 * exp(-(c - s) / 120.);
    vec3 col = mix(back, look(pb), .10) * lit;
    float edge = min(min(res.x * .5 - abs(pb.x), res.y * .5 - abs(pb.y)) / 2., 1.);
    gl_FragColor = vec4(col * edge, edge) + (1. - edge) * none;
  } else if (inside(pf)) {
    float shade = s > c ? 1. - .55 * sin(th) : 1. - .34 * exp(-(c - s) / 150.);
    gl_FragColor = vec4(look(pf) * shade, 1.);
  } else gl_FragColor = none;
}`;

export class Curl {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true, alpha: true });
    this.gl = gl;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(prog, 0, 'a');
    gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
    this.u = name => gl.getUniformLocation(prog, name);
    this.textures = {};
  }

  load(name, url) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const gl = this.gl;
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        this.textures[name] = t;
        resolve(true);
      };
      img.onerror = () => resolve(false);  // pierwszy przebieg render.cjs: kartek jeszcze nie ma
      img.src = url;
    });
  }

  // k: 0 = kartka leży, 1 = już jej nie ma
  draw(name, k, back, tilt = 0.2) {
    const { gl, canvas } = this;
    const { width: w, height: h } = canvas;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.textures[name]) return;
    const a = tilt * (1 - 0.6 * k);
    const n = [Math.cos(a), Math.sin(a)];
    const reach = (w * n[0] + h * Math.abs(n[1])) / 2;
    const r = (90 + 130 * Math.sin(Math.PI * Math.min(1, k * 1.2))) * (w / 1080);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[name]);
    gl.uniform2f(this.u('res'), w, h);
    gl.uniform2f(this.u('n'), ...n);
    gl.uniform1f(this.u('c'), reach - r * 0.2 - k * (2 * reach + r));
    gl.uniform1f(this.u('r'), r);
    gl.uniform3f(this.u('back'), ...[1, 3, 5].map(i => parseInt(back.slice(i, i + 2), 16) / 255));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
