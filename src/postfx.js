// ── AURA ONE · optics. bokeh, bloom, grain, vignette, ring flash ──
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAspect: { value: 1.78 },
    uChroma: { value: 1.0 },
    uContrast: { value: 1.04 },
    uVignette: { value: 0.62 },
    uGrain: { value: 0.045 },
    uFlash: { value: 0.0 },
    uFlashR: { value: 0.0 },
    uExposure: { value: 1.0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
  `,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime, uAspect, uChroma, uContrast, uVignette, uGrain, uFlash, uFlashR, uExposure;
    varying vec2 vUv;

    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    void main(){
      vec2 uv = vUv;
      vec2 q = uv - 0.5;
      q.x *= uAspect;
      float r = length(q);

      // ── lateral chromatic aberration, edges only ──────────
      float k = uChroma * 0.00082 * smoothstep(0.24, 0.86, r);
      vec2 dir = normalize(q + 1e-6) / vec2(uAspect, 1.0);
      vec3 col;
      col.r = texture2D(tDiffuse, uv - dir * k).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv + dir * k).b;

      col *= uExposure;

      // ── ring flash ────────────────────────────────────────
      if (uFlash > 0.0005) {
        float band = exp(-pow((r - uFlashR) / 0.17, 2.0));
        col += vec3(0.93, 0.96, 1.0) * band * uFlash;
        col += vec3(uFlash * uFlash * 0.10);
      }

      // ── contrast ──────────────────────────────────────────
      col = (col - 0.5) * uContrast + 0.5;

      // ── vignette ──────────────────────────────────────────
      float vig = smoothstep(1.12, 0.30, r);
      col *= mix(1.0, vig, uVignette);

      // ── animated grain, heavier in the shadows ────────────
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float g = hash(uv * vec2(1024.0, 1024.0) + fract(uTime) * 91.7) - 0.5;
      col += g * uGrain * (1.0 - luma * 0.72);

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export class PostFX {
  constructor(renderer, scene, camera, size) {
    const target = new THREE.WebGLRenderTarget(size.w, size.h, {
      type: THREE.HalfFloatType,
      samples: 4,
      colorSpace: THREE.NoColorSpace,
    });
    this.composer = new EffectComposer(renderer, target);
    this.composer.setSize(size.w, size.h);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bokeh = new BokehPass(scene, camera, { focus: 3.0, aperture: 0.028, maxblur: 0.012 });
    this.bokeh.enabled = false;
    this.composer.addPass(this.bokeh);

    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.w, size.h), 0.42, 0.55, 0.88);
    this.composer.addPass(this.bloom);

    this.output = new OutputPass();
    this.composer.addPass(this.output);

    this.final = new ShaderPass(FinalShader);
    this.composer.addPass(this.final);

    this.renderer = renderer;
  }

  setCamera(camera) {
    this.renderPass.camera = camera;
    this.bokeh.camera = camera;
  }

  setSize(w, h, dpr) {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloom.setSize(w * dpr, h * dpr);
    this.final.uniforms.uAspect.value = w / h;
  }

  apply(s, time) {
    const f = this.final.uniforms;
    f.uTime.value = time;
    f.uChroma.value = s.chroma;
    f.uContrast.value = s.contrast;
    f.uVignette.value = s.vignette;
    f.uGrain.value = s.grain;
    f.uFlash.value = s.flash;
    f.uFlashR.value = s.flashR;
    f.uExposure.value = s.exposure;

    this.bloom.strength = s.bloom;

    this.bokeh.enabled = s.bokeh > 0.0005;
    if (this.bokeh.enabled) {
      const u = this.bokeh.materialBokeh.uniforms;
      u.focus.value = s.focus;
      u.aperture.value = s.aperture;
      u.maxblur.value = s.maxblur;
    }
  }

  render() { this.composer.render(); }
}
