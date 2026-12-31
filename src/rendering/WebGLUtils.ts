import * as THREE from 'three';
import { logger } from '../debug/Logger';
import { bugSnap } from '../debug/BugSnap';

export interface SafeWebGLResult {
  renderer: THREE.WebGLRenderer | null;
  error: string | null;
  info: string | null;
}

export function createSafeWebGLRenderer(opts: {
  antialias?: boolean;
  alpha?: boolean;
  label: string;
}): SafeWebGLResult {
  const { antialias = true, alpha = false, label } = opts;
  logger.info('WEBGL', `Creating WebGLRenderer for ${label} (antialias=${antialias}, alpha=${alpha})`);

  let renderer: THREE.WebGLRenderer | null = null;
  let lastErr: unknown = null;

  try {
    renderer = new THREE.WebGLRenderer({
      antialias,
      alpha,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    lastErr = err;
    logger.warn('WEBGL', `${label} high-performance WebGL failed; retrying safe fallback`, err);
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
    } catch (err2) {
      lastErr = err2;
      renderer = null;
    }
  }

  if (!renderer) {
    const msg = lastErr instanceof Error ? lastErr.message : String(lastErr ?? 'WebGL context could not be created.');
    logger.error('WEBGL', `${label} WebGL unavailable: ${msg}`, lastErr);
    return { renderer: null, error: msg, info: null };
  }

  let gpuInfo = 'WebGL ready';
  try {
    renderer.debug.checkShaderErrors = true;
    renderer.debug.onShaderError = (gl, program, vertexShader, fragmentShader) => {
      const msg = gl.getProgramInfoLog(program) || gl.getShaderInfoLog(vertexShader) || gl.getShaderInfoLog(fragmentShader) || 'Unknown shader compile error';
      bugSnap.recordShaderError(msg);
      logger.error('WEBGL', `${label} shader error: ${msg}`);
    };
    const gl = renderer.getContext();
    const version = gl.getParameter(gl.VERSION);
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const rName = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
      gpuInfo = `${version} · ${rName}`;
    } else {
      gpuInfo = String(version);
    }
    logger.info('WEBGL', `${label} initialized: ${gpuInfo}`);
  } catch (err) {
    logger.warn('WEBGL', `${label} could not read GPU info`, err);
  }

  const dom = renderer.domElement;
  dom.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    logger.warn('WEBGL', `${label} WebGL context lost!`);
  });
  dom.addEventListener('webglcontextrestored', () => {
    logger.info('WEBGL', `${label} WebGL context restored.`);
  });

  return { renderer, error: null, info: gpuInfo };
}
