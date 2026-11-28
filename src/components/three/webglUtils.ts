export function detectWebGLSupport(): { available: boolean; isSoftwareGl: boolean } {
  if (typeof window === 'undefined') {
    return { available: false, isSoftwareGl: true };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { available: false, isSoftwareGl: true };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { available: true, isSoftwareGl };
  } catch {
    return { available: false, isSoftwareGl: true };
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getAdaptiveQualityTier(): 'high' | 'medium' | 'low' {
  if (typeof window === 'undefined') return 'low';
  if (prefersReducedMotion()) return 'low';
  const width = window.innerWidth;
  const cores = navigator.hardwareConcurrency || 4;
  if (width < 768 || cores <= 2) return 'low';
  if (width < 1200 || cores <= 4) return 'medium';
  return 'high';
}
