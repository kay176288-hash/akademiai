import { useEffect, useRef } from 'react';

interface HeroMeshCanvasProps {
  className?: string;
  reducedMotion?: boolean;
  variant?: 'hero' | 'closing';
}

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

// Smooth 3D simplex-noise academic silk ribbon shader tuned to akademiai's
// midnight-navy, royal indigo, luminous cobalt, sapphire sky, and emerald tones.
const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_resolution;
  uniform vec2 u_mouse;
  uniform float u_variant;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);

    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);

    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;

    i = mod289(i);
    vec4 p = permute(
      permute(
        permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
        + i.y + vec4(0.0, i1.y, i2.y, 1.0)
      )
      + i.x + vec4(0.0, i1.x, i2.x, 1.0)
    );

    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;

    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);

    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);

    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);

    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;

    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 p = vec2((uv.x - 0.5) * min(aspect, 1.85), uv.y - 0.5);

    // Subtle cursor drift for living 3D ribbon perspective
    vec2 drift = (u_mouse - 0.5) * 0.14;
    float t = u_time * 0.14;

    float n1 = snoise(vec3(p.x * 1.15 + t * 0.55 + drift.x, p.y * 1.4 - t * 0.25 + drift.y, t * 0.65));
    float n2 = snoise(vec3(p.x * 1.9 - t * 0.35 + n1 * 0.45, p.y * 1.65 + t * 0.3, t * 0.5 + 4.2));
    float ribbon = snoise(vec3(p.x * 0.9 + n2 * 0.55, p.y * 2.1 + n1 * 0.35, t * 0.4 + 9.7));

    // akademiai brand color palette: deep midnight -> royal indigo -> cobalt -> sapphire -> emerald glint
    vec3 deepMidnight = vec3(0.039, 0.078, 0.188);   // #0A1430
    vec3 navyCore     = vec3(0.067, 0.129, 0.298);   // #11214C
    vec3 royalIndigo  = vec3(0.231, 0.357, 0.859);   // #3B5BDB
    vec3 irisGlow     = vec3(0.388, 0.400, 0.945);   // #6366F1
    vec3 sapphire     = vec3(0.149, 0.576, 0.949);   // #2693F2
    vec3 emeraldMist  = vec3(0.059, 0.624, 0.431);   // #0F9F6E

    vec3 col = mix(deepMidnight, navyCore, smoothstep(-0.6, 0.7, uv.y + n1 * 0.22));

    // Flowing indigo & cobalt ribbons
    float waveA = smoothstep(-0.15, 0.68, n1 * 0.55 + ribbon * 0.45 + (1.0 - uv.y) * 0.22);
    col = mix(col, royalIndigo, waveA * (u_variant > 0.5 ? 0.52 : 0.74));

    float waveB = smoothstep(0.08, 0.78, n2 * 0.65 + (uv.x - 0.15) * 0.45);
    col = mix(col, irisGlow, waveB * (u_variant > 0.5 ? 0.32 : 0.48));

    // Focused luminous sapphire silk ridge across the right/upper-center horizon
    float silkRidge = smoothstep(0.32, 0.88, ribbon * 0.65 + n2 * 0.4 + uv.x * 0.25);
    col = mix(col, sapphire, silkRidge * (u_variant > 0.5 ? 0.22 : 0.38));

    // Whisper of emerald study-sync accent on the lower-right fold
    float emeraldFold = smoothstep(0.42, 0.92, -n1 * 0.55 + n2 * 0.55 + uv.x * 0.35 - uv.y * 0.25);
    col = mix(col, emeraldMist, emeraldFold * (u_variant > 0.5 ? 0.18 : 0.28));

    // Keep upper-left headline zone calm and high-contrast (> 9:1 for white display text)
    float textVignette = smoothstep(0.0, 0.82, length((uv - vec2(0.32, 0.66)) * vec2(1.25, 1.15)));
    col = mix(deepMidnight * 0.92 + col * 0.32, col, mix(0.45, 1.0, textVignette));

    // Soft top vignette for nav clarity
    col *= mix(0.86, 1.0, smoothstep(1.0, 0.65, uv.y));

    gl_FragColor = vec4(col, 1.0);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function HeroMeshCanvas({
  className = '',
  reducedMotion = false,
  variant = 'hero',
}: HeroMeshCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const timeLoc = gl.getUniformLocation(program, 'u_time');
    const resLoc = gl.getUniformLocation(program, 'u_resolution');
    const mouseLoc = gl.getUniformLocation(program, 'u_mouse');
    const variantLoc = gl.getUniformLocation(program, 'u_variant');

    let rafId = 0;
    let inView = true;
    let disposed = false;
    const startTime = performance.now();
    const targetMouse = { x: 0.5, y: 0.5 };
    const currentMouse = { x: 0.5, y: 0.5 };

    const resize = () => {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const drawFrame = (elapsedSec: number) => {
      if (disposed) return;
      currentMouse.x += (targetMouse.x - currentMouse.x) * 0.05;
      currentMouse.y += (targetMouse.y - currentMouse.y) * 0.05;

      gl.uniform1f(timeLoc, elapsedSec);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform2f(mouseLoc, currentMouse.x, currentMouse.y);
      gl.uniform1f(variantLoc, variant === 'closing' ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const tick = (now: number) => {
      if (disposed || !inView || document.hidden) return;
      drawFrame((now - startTime) / 1000 + 3.8);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (reducedMotion || disposed) {
        drawFrame(4.2);
        return;
      }
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    resize();
    drawFrame(4.2);
    startLoop();

    const ro = new ResizeObserver(() => {
      resize();
      if (reducedMotion) drawFrame(4.2);
    });
    ro.observe(canvas);

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        if (inView && !document.hidden) startLoop();
        else stopLoop();
      },
      { threshold: 0.02 }
    );
    io.observe(canvas);

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion || e.pointerType !== 'mouse') return;
      targetMouse.x = Math.min(1, Math.max(0, e.clientX / Math.max(window.innerWidth, 1)));
      targetMouse.y = Math.min(1, Math.max(0, 1 - e.clientY / Math.max(window.innerHeight, 1)));
    };

    const onVisibility = () => {
      if (document.hidden) stopLoop();
      else if (inView) startLoop();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      stopLoop();
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [reducedMotion, variant]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden ${className}`}
      style={{
        background:
          variant === 'closing'
            ? 'radial-gradient(ellipse 92% 85% at 50% 22%, #1E326D 0%, #0E1A3B 58%, #091128 100%)'
            : 'radial-gradient(ellipse 85% 78% at 72% 24%, #3B5BDB 0%, #192B63 44%, #0B1531 100%)',
      }}
    >
      <canvas ref={canvasRef} className="h-full w-full block" />
    </div>
  );
}
