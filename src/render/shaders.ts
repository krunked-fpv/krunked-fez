// ============================================================================
// krunked FEZ — Custom WebGL2 / Three.js GLSL Shaders
// Trixel diorama lighting + cloud shadows + vertex AO + emissive glow,
// behind-wall protagonist silhouette cutout (GreaterDepth), pixel sprite
// billboard, Dawn/Day/Dusk/Night sky dome, animated water & waterfall,
// and fullscreen ColorSwap + First-Person vignette post-processor.
// ============================================================================

import * as THREE from 'three';

// ============================================================================
// 1. TRIXEL DIORAMA SHADER MATERIAL
// ============================================================================

export interface TrixelDioramaUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uMap: THREE.IUniform<THREE.Texture | null>;
  uCloudMap: THREE.IUniform<THREE.Texture | null>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uAmbientColor: THREE.IUniform<THREE.Color>;
  uShadowColor: THREE.IUniform<THREE.Color>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uFogNear: THREE.IUniform<number>;
  uFogFar: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uNightFactor: THREE.IUniform<number>;
  uCloudStrength: THREE.IUniform<number>;
  uLightningFlash: THREE.IUniform<number>;
}

const TRIXEL_VERT = /* glsl */ `
  attribute float aAo;
  attribute float aEmissive;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying float vAo;
  varying float vEmissive;
  varying float vViewDepth;

  void main() {
    vUv = uv;
    vAo = aAo;
    vEmissive = aEmissive;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 mvPosition = viewMatrix * worldPos;
    vViewDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const TRIXEL_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientColor;
  uniform vec3 uShadowColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uTime;
  uniform float uNightFactor;
  uniform float uCloudStrength;
  uniform float uLightningFlash;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying float vAo;
  varying float vEmissive;
  varying float vViewDepth;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.5) discard;

    vec3 n = normalize(vWorldNormal);
    vec3 sunDir = normalize(uSunDir);

    // Distinct 4-face + top/bottom diorama contrast so every corner pops cleanly
    float topMask = smoothstep(0.4, 0.85, n.y);
    float bottomMask = smoothstep(0.4, 0.85, -n.y);
    float ndotl = dot(n, sunDir);
    float sideSun = clamp(ndotl * 0.55 + 0.52, 0.0, 1.0);

    // Subtle directional separation between +X, +Z, -X, -Z faces for ortho clarity
    float faceBias = 1.0;
    if (abs(n.y) < 0.5) {
      faceBias = 0.88 + 0.14 * max(0.0, n.z) + 0.08 * max(0.0, n.x) - 0.10 * max(0.0, -n.z) - 0.06 * max(0.0, -n.x);
    }

    // Drifting living cloud shadows across upward/top surfaces
    vec2 cloudUv = vWorldPos.xz * 0.032 + vec2(uTime * 0.016, uTime * 0.0085);
    float cloudSample = texture2D(uCloudMap, cloudUv).r;
    float cloudFactor = mix(1.0, cloudSample, topMask * uCloudStrength);

    // Combine warm directional sun + cool sky-tinted shadow faces
    vec3 directLight = mix(uShadowColor, uSunColor, sideSun) * faceBias;
    vec3 topLight = mix(uAmbientColor * 0.92, uSunColor * 1.12, 0.68) * cloudFactor;
    vec3 bottomLight = uShadowColor * 0.62;

    vec3 light = directLight;
    light = mix(light, topLight, topMask);
    light = mix(light, bottomLight, bottomMask);

    // Subtle hemisphere bounce + baked vertex ambient occlusion in recessed corners
    vec3 aoTint = mix(uShadowColor * 0.58 + vec3(0.06), vec3(1.0), clamp(vAo, 0.35, 1.0));
    light = (light + uAmbientColor * 0.28) * aoTint;

    vec3 litColor = tex.rgb * light;

    // Night/dusk glowing runes, lanterns, and warm cottage windows
    if (vEmissive > 0.01) {
      float pulse = 0.92 + 0.14 * sin(uTime * 2.6 + vWorldPos.x * 0.7 + vWorldPos.z * 0.7);
      float boost = mix(0.65, 1.55, uNightFactor) * vEmissive * pulse;
      litColor = mix(litColor, tex.rgb * (1.15 + boost * 0.55), clamp(vEmissive * (0.45 + uNightFactor * 0.55), 0.0, 1.0));
    }

    // Storm lightning flash illumination
    litColor += tex.rgb * vec3(0.65, 0.78, 1.0) * uLightningFlash * 0.75;

    // Gentle distant atmospheric depth fog
    float fogFactor = smoothstep(uFogNear, uFogFar, vViewDepth) * 0.38;
    vec3 finalColor = mix(litColor, uFogColor, clamp(fogFactor, 0.0, 0.55));

    gl_FragColor = vec4(finalColor, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createTrixelDioramaMaterial(
  atlasTexture: THREE.Texture | null,
  cloudTexture: THREE.Texture | null,
): THREE.ShaderMaterial {
  const uniforms: TrixelDioramaUniforms = {
    uMap: { value: atlasTexture },
    uCloudMap: { value: cloudTexture },
    uSunDir: { value: new THREE.Vector3(0.55, 0.82, 0.45).normalize() },
    uSunColor: { value: new THREE.Color('#fff5dc') },
    uAmbientColor: { value: new THREE.Color('#8ec8f6') },
    uShadowColor: { value: new THREE.Color('#5a79a8') },
    uFogColor: { value: new THREE.Color('#9cd9f9') },
    uFogNear: { value: 48 },
    uFogFar: { value: 185 },
    uTime: { value: 0 },
    uNightFactor: { value: 0 },
    uCloudStrength: { value: 0.72 },
    uLightningFlash: { value: 0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: TRIXEL_VERT,
    fragmentShader: TRIXEL_FRAG,
    side: THREE.FrontSide,
  });
}

// ============================================================================
// 2. PIXEL-CRISP SPRITE BILLBOARD & BEHIND-WALL SILHOUETTE CUTOUT MATERIALS
// ============================================================================

const SPRITE_VERT = /* glsl */ `
  uniform vec4 uUvRect;
  uniform float uFlipX;

  varying vec2 vUv;

  void main() {
    float u = mix(uv.x, 1.0 - uv.x, uFlipX);
    vUv = vec2(
      mix(uUvRect.x, uUvRect.z, u),
      mix(uUvRect.y, uUvRect.w, uv.y)
    );
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SPRITE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform float uOpacity;
  uniform float uGlowBoost;

  varying vec2 vUv;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.5) discard;
    vec3 col = tex.rgb * uTint * (1.0 + uGlowBoost);
    gl_FragColor = vec4(col, tex.a * uOpacity);
    #include <colorspace_fragment>
  }
`;

export function createPixelSpriteMaterial(texture: THREE.Texture | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uUvRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uFlipX: { value: 0 },
      uTint: { value: new THREE.Color('#ffffff') },
      uOpacity: { value: 1.0 },
      uGlowBoost: { value: 0.0 },
    },
    vertexShader: SPRITE_VERT,
    fragmentShader: SPRITE_FRAG,
    transparent: false,
    depthTest: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
}

const SILHOUETTE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uSilhouetteColor;
  uniform vec3 uRimColor;
  uniform float uOpacity;
  uniform float uTime;

  varying vec2 vUv;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.5) discard;
    // Crisp FEZ-style translucent dark-indigo silhouette with subtle cyan glow when occluded
    float shimmer = 0.85 + 0.15 * sin(uTime * 4.5);
    float luma = dot(tex.rgb, vec3(0.3, 0.59, 0.11));
    vec3 col = mix(uSilhouetteColor, uRimColor, smoothstep(0.55, 0.95, luma) * 0.45) * shimmer;
    gl_FragColor = vec4(col, uOpacity);
    #include <colorspace_fragment>
  }
`;

export function createSilhouetteMaterial(texture: THREE.Texture | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uUvRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uFlipX: { value: 0 },
      uSilhouetteColor: { value: new THREE.Color('#192857') },
      uRimColor: { value: new THREE.Color('#4be8ff') },
      uOpacity: { value: 0.78 },
      uTime: { value: 0 },
    },
    vertexShader: SPRITE_VERT,
    fragmentShader: SILHOUETTE_FRAG,
    transparent: true,
    depthTest: true,
    depthFunc: THREE.GreaterDepth,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// ============================================================================
// 3. SKY DOME SHADER (Dawn / Day / Dusk / Night, Sun, Moon, Stars & Clouds)
// ============================================================================

const SKY_VERT = /* glsl */ `
  varying vec2 vScreenUv;

  void main() {
    vScreenUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform float uTime;
  uniform float uDayFraction;
  uniform float uNightFactor;
  uniform float uCameraYaw;
  uniform float uLightningFlash;
  uniform float uAspect;

  varying vec2 vScreenUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    float y = clamp(vScreenUv.y, 0.0, 1.0);
    float aspect = max(0.35, uAspect);
    // Lush vertical gradient with soft horizon bloom
    vec3 sky = mix(uHorizonColor, uZenithColor, pow(y, 0.72));
    float horizonGlow = exp(-abs(y - 0.18) * 5.2) * (0.28 + 0.25 * (1.0 - uNightFactor));
    sky += uSunColor * horizonGlow * 0.32;

    // Celestial arc for Sun (day) & Moon (night)
    float yawShift = fract(uCameraYaw / 6.2831853);
    vec2 starUv = vec2(fract(vScreenUv.x + yawShift * 0.65), y);

    // Aspect-correct square pixel-quantized sky coordinates (crisp circles on landscape & portrait!)
    vec2 gridRes = vec2(max(80.0, floor(135.0 * aspect)), 135.0);
    vec2 pxGrid = floor(vScreenUv * gridRes) / gridRes;

    // Sun position across daylight arc (0.22..0.82 dayFraction)
    float sunPhase = clamp((uDayFraction - 0.16) / 0.68, 0.0, 1.0);
    float sunVisible = sin(sunPhase * 3.14159265) * (1.0 - uNightFactor * 0.85);
    vec2 sunPos = vec2(fract(0.76 - sunPhase * 0.52 + yawShift * 0.35), 0.24 + sin(sunPhase * 3.14159265) * 0.54);
    vec2 sunDelta = (pxGrid - sunPos) * vec2(aspect, 1.0);
    float sunDist = length(sunDelta);
    if (sunVisible > 0.02) {
      float halo = exp(-sunDist * 6.5) * 0.45 * sunVisible;
      float disc = step(sunDist, 0.055) * sunVisible;
      sky += uSunColor * halo;
      sky = mix(sky, mix(uSunColor, vec3(1.0, 0.99, 0.92), 0.65), disc);
    }

    // Moon disc visible at Night & late Dusk
    if (uNightFactor > 0.08) {
      vec2 moonPos = vec2(fract(0.28 + yawShift * 0.35), 0.72);
      vec2 moonDelta = (pxGrid - moonPos) * vec2(aspect, 1.0);
      float moonDist = length(moonDelta);
      float moonDisc = step(moonDist, 0.044);
      float crescentCut = step(length((pxGrid - (moonPos + vec2(0.015 / aspect * 1.777, 0.008))) * vec2(aspect, 1.0)), 0.038);
      float moonMask = clamp(moonDisc - crescentCut * 0.75, 0.0, 1.0) * uNightFactor;
      float moonHalo = exp(-moonDist * 8.0) * 0.32 * uNightFactor;
      sky += vec3(0.65, 0.82, 1.0) * moonHalo;
      sky = mix(sky, vec3(0.95, 0.98, 1.0), moonMask);
    }

    // Crisp twinkling square pixel starfield at Dusk & Night
    if (uNightFactor > 0.05 && y > 0.22) {
      vec2 cell = floor(vec2(starUv.x * max(50.0, floor(90.0 * aspect)), starUv.y * 90.0));
      float h = hash21(cell);
      if (h > 0.982) {
        float twinkle = 0.55 + 0.45 * sin(uTime * (2.2 + h * 5.0) + h * 40.0);
        float starBright = smoothstep(0.22, 0.55, y) * uNightFactor * twinkle;
        vec3 starCol = mix(vec3(0.75, 0.92, 1.0), vec3(1.0, 0.95, 0.78), fract(h * 17.3));
        sky += starCol * starBright * 0.95;
      }
    }

    // Stylized flat-shaded FEZ pixel cumulus clouds (2 seamless periodic parallax layers)
    float cloudAlpha = 0.0;
    float cloudShade = 0.0;

    // Layer 1 (farther, higher soft cumulus bands)
    float c1x = fract(pxGrid.x + uTime * 0.0026 + yawShift * 0.25);
    float a1 = c1x * 6.2831853;
    float raw1 = max(0.0,
      sin(a1 * 2.0 + 0.4) * 0.55 +
      cos(a1 * 4.0 - 0.9) * 0.30 +
      sin(a1 * 6.0 + 2.1) * 0.18 - 0.06
    );
    float puff1 = pow(clamp(raw1, 0.0, 1.0), 0.62) * 0.062;
    float base1 = 0.58;
    float top1 = base1 + puff1;
    if (pxGrid.y >= base1 && pxGrid.y < top1) {
      cloudAlpha = 0.42;
      cloudShade = smoothstep(base1, base1 + 0.018, pxGrid.y);
    }

    // Layer 2 (closer, broad rounded flat-bottom FEZ cumulus terraces)
    float c2x = fract(pxGrid.x + uTime * 0.0048 + yawShift * 0.45 + 0.37);
    float a2 = c2x * 6.2831853;
    float raw2 = max(0.0,
      sin(a2 * 2.0 - 0.6) * 0.58 +
      cos(a2 * 4.0 + 1.1) * 0.28 +
      sin(a2 * 6.0 + 0.3) * 0.16 - 0.08
    );
    float puff2 = pow(clamp(raw2, 0.0, 1.0), 0.58) * 0.072;
    float base2 = 0.46;
    float top2 = base2 + puff2;
    if (pxGrid.y >= base2 && pxGrid.y < top2) {
      cloudAlpha = 0.72;
      cloudShade = smoothstep(base2, base2 + 0.018, pxGrid.y);
    }

    if (cloudAlpha > 0.01) {
      vec3 cloudTop = mix(
        mix(vec3(1.0, 0.99, 0.97), uSunColor, 0.14),
        uZenithColor * 1.4 + vec3(0.06, 0.08, 0.15),
        uNightFactor
      );
      vec3 cloudBot = mix(
        mix(uHorizonColor * 0.94, vec3(0.84, 0.92, 0.99), 0.5),
        uZenithColor * 1.15 + vec3(0.03, 0.04, 0.09),
        uNightFactor
      );
      vec3 cloudCol = mix(cloudBot, cloudTop, cloudShade);
      sky = mix(sky, cloudCol, cloudAlpha * (1.0 - uNightFactor * 0.52));
    }

    // Storm lightning flash
    sky = mix(sky, vec3(0.88, 0.94, 1.0), clamp(uLightningFlash * 0.65, 0.0, 0.8));

    gl_FragColor = vec4(sky, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uZenithColor: { value: new THREE.Color('#3b9be8') },
      uHorizonColor: { value: new THREE.Color('#bcecff') },
      uSunColor: { value: new THREE.Color('#fff1b8') },
      uTime: { value: 0 },
      uDayFraction: { value: 0.5 },
      uNightFactor: { value: 0 },
      uCameraYaw: { value: 0 },
      uLightningFlash: { value: 0 },
      uAspect: { value: 16 / 9 },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    depthTest: false,
    depthWrite: false,
  });
}

// ============================================================================
// 4. ANIMATED WATER SURFACE & WATERFALL CURTAIN SHADERS
// ============================================================================

const WATER_VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vWorldXz;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    float wave = sin(worldPos.x * 1.35 + uTime * 2.2) * 0.045 + cos(worldPos.z * 1.15 - uTime * 1.7) * 0.035;
    worldPos.y += wave;
    vWorldXz = worldPos.xz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform sampler2D uCausticMap;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform float uTime;
  uniform float uOpacity;

  varying vec2 vWorldXz;
  varying vec2 vUv;

  void main() {
    // Dual scrolling pixel caustic layers
    vec2 uv1 = vWorldXz * 0.18 + vec2(uTime * 0.06, uTime * 0.04);
    vec2 uv2 = vWorldXz * 0.24 - vec2(uTime * 0.045, -uTime * 0.035);
    vec4 c1 = texture2D(uCausticMap, uv1);
    vec4 c2 = texture2D(uCausticMap, uv2);
    float caustic = clamp((c1.r + c2.r) * 0.55, 0.0, 1.0);

    // Crisp sparkling pixel glint on wave peaks
    float sparkle = step(0.84, caustic) * (0.65 + 0.35 * sin(uTime * 5.0 + vWorldXz.x * 3.0));
    // Foam near outer edge of water basin
    float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float foamBand = smoothstep(0.055, 0.0, edgeDist);

    vec3 col = mix(uDeepColor, uShallowColor, 0.45 + caustic * 0.45);
    col = mix(col, uFoamColor, clamp(sparkle * 0.72 + foamBand * 0.8, 0.0, 1.0));

    gl_FragColor = vec4(col, uOpacity);
    #include <colorspace_fragment>
  }
`;

export function createWaterSurfaceMaterial(causticTexture: THREE.Texture | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCausticMap: { value: causticTexture },
      uDeepColor: { value: new THREE.Color('#1982b8') },
      uShallowColor: { value: new THREE.Color('#47ccf2') },
      uFoamColor: { value: new THREE.Color('#e8fcff') },
      uTime: { value: 0 },
      uOpacity: { value: 0.78 },
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

const WATERFALL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WATERFALL_FRAG = /* glsl */ `
  uniform sampler2D uWaterfallMap;
  uniform vec3 uTint;
  uniform float uTime;

  varying vec2 vUv;

  void main() {
    // Scroll downward continuously for cascading pixel waterfall curtain
    vec2 scrollUv = vec2(vUv.x, fract(vUv.y + uTime * 1.45));
    vec4 tex = texture2D(uWaterfallMap, scrollUv);

    // Bright frothy lip at top (vUv.y near 1) and mist splash foam at bottom (vUv.y near 0)
    float topFoam = smoothstep(0.86, 1.0, vUv.y);
    float botFoam = smoothstep(0.14, 0.0, vUv.y) * (0.75 + 0.25 * sin(uTime * 10.0 + vUv.x * 16.0));
    vec3 col = mix(tex.rgb * uTint, vec3(0.94, 0.99, 1.0), clamp(topFoam * 0.75 + botFoam * 0.9, 0.0, 1.0));
    float alpha = clamp(tex.a * 0.88 + topFoam * 0.2 + botFoam * 0.2, 0.0, 0.96);

    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

export function createWaterfallMaterial(waterfallTexture: THREE.Texture | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uWaterfallMap: { value: waterfallTexture },
      uTint: { value: new THREE.Color('#8ee8ff') },
      uTime: { value: 0 },
    },
    vertexShader: WATERFALL_VERT,
    fragmentShader: WATERFALL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// ============================================================================
// 5. FULLSCREEN COLORSWAP & FIRST-PERSON VIGNETTE POST-PROCESS SHADER
// ============================================================================

const POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const POST_FRAG = /* glsl */ `
  uniform sampler2D uScene;
  uniform float uColorSwap; // 0=None, 1=VirtualBoy, 2=Gameboy, 3=Cmyk
  uniform float uFirstPerson;

  varying vec2 vUv;

  vec3 linearToSrgb(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  }

  vec3 srgbToLinear(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(2.2));
  }

  void main() {
    vec2 uv = vUv;
    float vig = 1.0;

    // Subtle 75-deg First-Person lens fisheye & edge vignette
    if (uFirstPerson > 0.01) {
      vec2 centered = uv * 2.0 - 1.0;
      float r2 = dot(centered, centered);
      centered *= 1.0 + r2 * 0.065 * uFirstPerson;
      uv = centered * 0.5 + 0.5;
      vig = mix(1.0, smoothstep(1.42, 0.55, length(centered)), uFirstPerson * 0.55);
    }

    vec3 lin = texture2D(uScene, clamp(uv, 0.0, 1.0)).rgb * vig;

    if (uColorSwap < 0.5) {
      gl_FragColor = vec4(lin, 1.0);
      #include <colorspace_fragment>
      return;
    }

    vec3 srgb = linearToSrgb(lin);
    float luma = dot(srgb, vec3(0.299, 0.587, 0.114));
    vec3 outSrgb = srgb;

    if (uColorSwap < 1.5) {
      // VirtualBoy 4-level red phosphor palette
      if (luma < 0.22) outSrgb = vec3(0.05, 0.0, 0.0);
      else if (luma < 0.48) outSrgb = vec3(0.36, 0.02, 0.02);
      else if (luma < 0.74) outSrgb = vec3(0.72, 0.05, 0.05);
      else outSrgb = vec3(1.0, 0.14, 0.12);
    } else if (uColorSwap < 2.5) {
      // Classic Gameboy DMG 4-shade olive palette
      if (luma < 0.25) outSrgb = vec3(0.059, 0.220, 0.059);
      else if (luma < 0.50) outSrgb = vec3(0.188, 0.384, 0.188);
      else if (luma < 0.75) outSrgb = vec3(0.545, 0.675, 0.059);
      else outSrgb = vec3(0.608, 0.737, 0.059);
    } else {
      // CMYK crisp retro print separation palette
      float c = 1.0 - srgb.r;
      float m = 1.0 - srgb.g;
      float y = 1.0 - srgb.b;
      if (luma < 0.18) {
        outSrgb = vec3(0.08, 0.08, 0.10);
      } else if (luma > 0.85) {
        outSrgb = vec3(0.97, 0.96, 0.92);
      } else if (c >= m && c >= y) {
        outSrgb = vec3(0.0, 0.78, 0.94);
      } else if (m >= c && m >= y) {
        outSrgb = vec3(0.94, 0.16, 0.56);
      } else {
        outSrgb = vec3(1.0, 0.86, 0.08);
      }
    }

    gl_FragColor = vec4(srgbToLinear(outSrgb), 1.0);
    #include <colorspace_fragment>
  }
`;

export function createPostProcessMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uScene: { value: null },
      uColorSwap: { value: 0 },
      uFirstPerson: { value: 0 },
    },
    vertexShader: POST_VERT,
    fragmentShader: POST_FRAG,
    depthTest: false,
    depthWrite: false,
  });
}
