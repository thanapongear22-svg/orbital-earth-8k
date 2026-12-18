export const planetVertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorldNormal;
  varying vec3 vPosition;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vPosition = position;
    vNormal = normalize(normal);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const planetFragmentShader = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uAtmoColor;
  uniform float uShowAtmosphere;

  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uSpecMap;
  uniform sampler2D uNormalMap;
  uniform sampler2D uCloudMap;

  varying vec3 vNormal;
  varying vec3 vWorldNormal;
  varying vec3 vPosition;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  vec3 perturbNormal(vec3 N, vec3 pos, vec2 uv, vec3 mapN, float strength) {
    vec3 dp1 = dFdx(pos);
    vec3 dp2 = dFdy(pos);
    vec2 duv1 = dFdx(uv);
    vec2 duv2 = dFdy(uv);

    vec3 dp2perp = cross(dp2, N);
    vec3 dp1perp = cross(N, dp1);
    vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
    vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;

    float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-6);
    mat3 TBN = mat3(T * invmax, B * invmax, N);
    vec3 nMap = mapN * 2.0 - 1.0;
    nMap.xy *= strength;
    return normalize(TBN * nMap);
  }

  void main() {
    vec3 baseN = normalize(vWorldNormal);
    vec3 sunDir = normalize(uSunDir);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);

    // 8K NASA Blue Marble + 8K Black Marble City Lights + Normal Relief + Specular Ocean
    vec3 dayTex = texture2D(uDayMap, vUv, -0.55).rgb;
    vec3 nightTex = texture2D(uNightMap, vUv, -0.65).rgb;
    float specTex = texture2D(uSpecMap, vUv, -0.3).r;
    vec3 normalTex = texture2D(uNormalMap, vUv, -0.35).rgb;

    // Subtle cloud drop-shadow cast onto continents/oceans
    float cShadowSample = texture2D(uCloudMap, vUv + vec2(0.0020, -0.0012)).r;
    float cloudShadow = 1.0 - cShadowSample * 0.32;

    vec3 n = perturbNormal(baseN, vWorldPos, vUv, normalTex, 1.6);

    // High-contrast orbital color grading
    vec3 gradedDay = pow(dayTex, vec3(1.12)) * 1.18;
    float luma = dot(gradedDay, vec3(0.299, 0.587, 0.114));
    vec3 surfaceColor = mix(vec3(luma), gradedDay, 1.16);

    // Ultra-crisp pinprick golden-amber city lights on the night side
    float cityLum = max(nightTex.r, max(nightTex.g, nightTex.b));
    float sharpLights = smoothstep(0.05, 0.92, cityLum);
    vec3 warmGold = mix(vec3(1.0, 0.68, 0.22), vec3(1.0, 0.97, 0.84), smoothstep(0.32, 0.94, cityLum));
    vec3 nightEmission = warmGold * pow(sharpLights, 0.82) * 3.35;

    // Day / night terminator
    float rawNdotL = dot(baseN, sunDir);
    float ndotl = dot(n, sunDir);
    float dayFactor = smoothstep(-0.08, 0.18, rawNdotL);
    float nightMask = smoothstep(0.14, -0.14, rawNdotL);
    float diffuse = max(ndotl, 0.0);

    // Specular sun glint strictly on sunlit oceans
    vec3 halfVec = normalize(sunDir + viewDir);
    float spec = pow(max(dot(n, halfVec), 0.0), 64.0) * specTex * max(rawNdotL, 0.0);

    // Subtle atmospheric twilight scattering along the terminator
    float terminator = exp(-pow(rawNdotL * 7.2, 2.0)) * 0.18 * uShowAtmosphere;
    vec3 termColor = vec3(0.28, 0.58, 0.98);

    // Matching photographic ISS Rayleigh aerial-perspective haze hugging Earth's limb
    float ndotv = max(dot(baseN, viewDir), 0.0);
    float limbSharp = pow(1.0 - ndotv, 5.5);
    float limbSoft = pow(1.0 - ndotv, 2.4);
    float sunRim = smoothstep(-0.35, 0.45, rawNdotL);
    float rimLight = mix(0.14, 1.0, sunRim);

    vec3 horizonWhite = vec3(0.82, 0.95, 1.0);
    vec3 horizonBlue = vec3(0.18, 0.56, 1.0);
    vec3 rimGlow = (horizonWhite * limbSharp * 1.1 + horizonBlue * limbSoft * 0.42) * rimLight * uShowAtmosphere;

    // Deep velvet-black night shadow so 8K city lights sparkle cleanly
    vec3 ambient = surfaceColor * 0.012;
    vec3 lit = surfaceColor * (diffuse * 1.24) * cloudShadow + vec3(0.88, 0.95, 1.0) * spec * 0.65;
    vec3 night = nightEmission * nightMask;

    vec3 finalColor = ambient + lit + night + rimGlow + termColor * terminator;
    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

export const cloudVertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const cloudFragmentShader = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uOpacity;
  uniform vec3 uTint;
  uniform sampler2D uCloudMap;

  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 n = normalize(vWorldNormal);
    vec3 sunDir = normalize(uSunDir);
    float ndotl = dot(n, sunDir);
    float light = smoothstep(-0.12, 0.32, ndotl);

    float rawCloud = texture2D(uCloudMap, vUv, -0.45).r;
    float crispCloud = smoothstep(0.12, 0.88, rawCloud);
    // Keep night-side clouds almost transparent so 8K city lights remain razor-sharp
    float alpha = crispCloud * uOpacity * mix(0.05, 1.0, light);

    vec3 col = mix(uTint * 0.04, uTint * 1.08, light);
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const atmosphereVertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const atmosphereFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uSunDir;
  uniform float uIntensity;
  uniform float uPlanetRadius;
  uniform float uAtmoRadius;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 ro = cameraPosition;
    vec3 rd = normalize(vWorldPos - ro);

    // Exact ray-to-center distance for true physical altitude above Earth's horizon
    float tca = max(dot(-ro, rd), 0.0);
    vec3 closest = ro + rd * tca;
    float distToCenter = length(closest);

    // Normalized altitude: 0.0 right at Earth's curved horizon -> 1.0 at outer atmosphere edge
    float h = clamp((distToCenter - uPlanetRadius) / max(uAtmoRadius - uPlanetRadius, 0.001), 0.0, 1.0);

    // Exponential Rayleigh density layers + silky zero-edge outer fade (ZERO hard cutoff!)
    float outerFade = smoothstep(1.0, 0.42, h);
    float thinHorizon = exp(-h * 11.5);  // Crisp luminous ice-white / cyan horizon line
    float midSky      = exp(-h * 4.8);   // Rich cerulean / sky blue mid-band
    float deepCobalt  = exp(-h * 2.4);   // Silky deep sapphire-indigo fade into space black

    // Sun angle along the horizon limb (bright on sunlit side, subtle ISS airglow on night side)
    vec3 limbDir = normalize(closest);
    float ndotl = dot(limbDir, normalize(uSunDir));
    float sunFactor = smoothstep(-0.40, 0.42, ndotl);
    float illumination = mix(0.16, 1.0, sunFactor);

    vec3 colWhite = vec3(0.88, 0.97, 1.0);
    vec3 colSky   = mix(vec3(0.18, 0.58, 1.0), uColor, 0.35);
    vec3 colRoyal = vec3(0.04, 0.18, 0.68);

    vec3 scatter = (
      colWhite * thinHorizon * 1.05 +
      colSky   * midSky      * 0.78 +
      colRoyal * deepCobalt  * 0.52
    ) * outerFade * illumination * uIntensity;

    float alpha = clamp((thinHorizon * 0.95 + midSky * 0.62 + deepCobalt * 0.32) * outerFade * illumination, 0.0, 1.0);

    gl_FragColor = vec4(scatter, alpha);
  }
`;

export const sunFlareVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const sunFlareFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    if (uOpacity <= 0.01) discard;
    vec2 uv = vUv * 2.0 - 1.0;
    float d = length(uv);
    if (d > 1.0) discard;

    float angle = atan(uv.y, uv.x);
    float shimmer = 0.95 + 0.05 * sin(uTime * 1.4);

    float core = exp(-d * 10.5) * 2.4;
    float innerHalo = exp(-d * 3.8) * 0.75;
    float rays1 = pow(abs(cos(angle * 6.0 + 0.25)), 18.0) * exp(-d * 3.2) * 0.85;
    float rays2 = pow(abs(cos(angle * 12.0 - 0.15)), 24.0) * exp(-d * 4.5) * 0.5;
    float streak = exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 2.6) * 0.55;

    float total = (core + innerHalo + rays1 + rays2 + streak) * shimmer * smoothstep(1.0, 0.2, d) * uOpacity;
    vec3 col = mix(uColor, vec3(1.0, 1.0, 1.0), clamp(core * 0.85 + innerHalo * 0.3, 0.0, 1.0));

    gl_FragColor = vec4(col * total, clamp(total, 0.0, 1.0));
  }
`;
