/**
 * One lit shader for all art styles, specialised by a STYLE define. It goes through three's own light loop, so the
 * characters react to whatever lights, shadows and fog a game sets up.
 */
import * as THREE from 'three';
import type { CharStyle3D } from '@/shared/types';

const STYLE_ID: Record<CharStyle3D, number> = { toon3d: 0, clay: 1, lowpoly: 2, voxel: 3, ghost3d: 4, holo: 5, gold: 6, plush: 7, jelly: 8, cardboard: 9 };

/** What the second mesh of a rig is used for in a style. */
export type SecondPass = 'outline' | 'fuzz' | 'none';
export const STYLE_INFO: Record<CharStyle3D, { second: SecondPass; seeThrough: boolean; shadow: boolean; fps: number }> = {
  toon3d: { second: 'outline', seeThrough: false, shadow: true, fps: 0 },
  clay: { second: 'none', seeThrough: false, shadow: true, fps: 12 },
  lowpoly: { second: 'none', seeThrough: false, shadow: true, fps: 0 },
  voxel: { second: 'none', seeThrough: false, shadow: true, fps: 0 },
  ghost3d: { second: 'none', seeThrough: true, shadow: false, fps: 0 },
  holo: { second: 'none', seeThrough: true, shadow: false, fps: 0 },
  gold: { second: 'none', seeThrough: false, shadow: true, fps: 0 },
  plush: { second: 'fuzz', seeThrough: false, shadow: true, fps: 0 },
  jelly: { second: 'none', seeThrough: true, shadow: true, fps: 0 },
  cardboard: { second: 'none', seeThrough: false, shadow: true, fps: 0 },
};

export interface CharUniforms {
  [k: string]: THREE.IUniform;
  uColor: { value: THREE.Color };
  uTime: { value: number };
  uFlash: { value: number };
  uAlpha: { value: number };
  uTint: { value: THREE.Color };
  uTintAmt: { value: number };
  uLine: { value: number };
  uWobble: { value: number };
}

/** Displacement shared by every pass, so outline and depth passes match the body exactly. */
const DEFORM = /* glsl */ `
  #if STYLE == 4
    { float k = smoothstep( 0.55, 0.05, position.y );
      transformed.x += sin( position.y * 9.0 + uTime * 3.1 ) * 0.035 * k;
      transformed.z += cos( position.y * 7.0 + uTime * 2.6 ) * 0.03 * k; }
  #elif STYLE == 5
    { float slice = floor( position.y * 14.0 );
      float h = fract( sin( slice * 91.7 + floor( uTime * 11.0 ) * 37.3 ) * 43758.5 );
      float on = step( 0.93, fract( sin( floor( uTime * 2.3 ) * 12.9 ) * 4375.5 ) );
      transformed.x += ( h - 0.5 ) * 0.16 * on * step( 0.55, h ); }
  #elif STYLE == 8
    // Swell around the middle axis rather than along normals, so face and stickers ride along with the skin.
    { float a = 0.028 + uWobble * 0.13;
      transformed.xz *= 1.0 + ( sin( position.y * 10.0 - uTime * 7.0 ) + 0.6 * sin( position.y * 17.0 + uTime * 9.3 ) ) * a;
      transformed.x += sin( position.y * 5.0 + uTime * 5.3 ) * a * 0.35 * position.y; }
  #endif
`;

const VERT = /* glsl */ `
  attribute vec4 aCol;
  attribute vec4 aMat;
  attribute vec4 aOut;
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uLine;
  uniform float uWobble;
  varying vec3 vCol;
  varying vec4 vMat;
  varying float vAo;
  varying vec3 vBind;
  varying float vUp;
  varying vec3 vViewPosition;
  varying vec3 vN;
  #ifdef USE_TEX
    attribute vec3 aTex;
    varying vec3 vTex;
  #endif
  #include <common>
  #include <fog_pars_vertex>
  #include <skinning_pars_vertex>
  #include <shadowmap_pars_vertex>
  void main() {
    #ifdef PASS_LINE
      vec3 objectNormal = aOut.xyz;
    #else
      vec3 objectNormal = normal;
    #endif
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    vec3 transformed = position;
    #ifdef PASS_FUZZ
      transformed += aOut.xyz * 0.016;
    #endif
    #include <skinning_vertex>
    ${DEFORM}
    vec3 transformedNormal = normalize( normalMatrix * objectNormal );
    vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
    #ifdef PASS_LINE
      // Constant world width, held between 2 and 4.5 px of a 1080p picture.
      float px = - mvPosition.z / ( projectionMatrix[ 1 ][ 1 ] * 540.0 );
      float s = length( modelMatrix[ 1 ].xyz );
      mvPosition.xyz += transformedNormal * clamp( uLine * s, px * 2.0, px * 4.5 ) * aOut.w;
    #endif
    gl_Position = projectionMatrix * mvPosition;
    #ifdef PASS_LINE
      // A little behind the figure, measured in the world: a fixed step in depth would be metres for a camera far away, and the ink would sink into the floor.
      { vec2 zw = projectionMatrix[ 2 ].zw * ( mvPosition.z - 0.05 * s ) + projectionMatrix[ 3 ].zw; gl_Position.z = zw.x / zw.y * gl_Position.w; }
    #endif
    vec3 c = pow( aCol.rgb, vec3( 2.2 ) );
    vCol = mix( c, uColor * c, aMat.x );
    vAo = aCol.a;
    vMat = aMat;
    // Stickers are nudged toward the viewer in depth only, so a curved surface never pokes through them.
    if ( aMat.w > 0.029 ) {
      vMat.w -= 8.0 / 255.0;
      vec2 zw = projectionMatrix[ 2 ].zw * ( mvPosition.z + ( STYLE == 7 || STYLE == 2 ? 0.034 : 0.014 ) * length( modelMatrix[ 1 ].xyz ) ) + projectionMatrix[ 3 ].zw;
      gl_Position.z = zw.x / zw.y * gl_Position.w;
    }
    vBind = position;
    vN = transformedNormal;
    vViewPosition = - mvPosition.xyz;
    #ifdef USE_TEX
      vTex = aTex;
    #endif
    #ifdef PASS_LIT
      vec3 wn = normalize( mat3( modelMatrix ) * objectNormal );
      vUp = wn.y;
      vec4 worldPosition = modelMatrix * vec4( transformed, 1.0 );
      // Look the shadow up a little outside the skin: characters catch shadows from the set without acne from themselves.
      worldPosition.xyz += wn * 0.05;
      #include <shadowmap_vertex>
    #endif
    #include <fog_vertex>
  }
`;

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uFlash;
  uniform float uAlpha;
  uniform vec3 uTint;
  uniform float uTintAmt;
  uniform vec3 uColor;
  varying vec3 vCol;
  varying vec4 vMat;
  varying float vAo;
  varying vec3 vBind;
  varying float vUp;
  varying vec3 vViewPosition;
  varying vec3 vN;
  #ifdef USE_TEX
    varying vec3 vTex;
  #endif
  #include <common>
  #include <fog_pars_fragment>
  #include <bsdfs>
  #include <lights_pars_begin>

  struct CharMaterial { float gloss; float metal; };
  vec3 gSpec;
  vec3 gBack;

  float ramp( float ndl ) {
    #if STYLE == 0
      // Three tones: shadow, body, lit; the edges are soft enough not to shimmer.
      return 0.70 * smoothstep( -0.10, 0.10, ndl ) + 0.30 * smoothstep( 0.42, 0.66, ndl );
    #elif STYLE == 1
      float w = saturate( ndl * 0.62 + 0.38 ); return w * w * 1.12;
    #elif STYLE == 7
      return saturate( ndl * 0.6 + 0.4 );
    #elif STYLE == 8
      return saturate( ndl * 0.55 + 0.45 );
    #else
      return saturate( ndl * 0.85 + 0.15 );
    #endif
  }
  void RE_Direct_Char( const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cc, const in CharMaterial m, inout ReflectedLight r ) {
    float ndl = dot( n, l.direction );
    r.directDiffuse += ramp( ndl ) * l.color;
    float s = saturate( dot( n, normalize( l.direction + v ) ) );
    #if STYLE == 0
      float e = mix( 0.994, 0.968, m.gloss );
      gSpec += l.color * ( smoothstep( e, e + 0.006, s ) * m.gloss * 0.85 + pow( s, 14.0 ) * m.gloss * 0.12 );
    #elif STYLE == 1
      gSpec += l.color * pow( s, 9.0 ) * 0.09 * ( 0.4 + m.gloss );
    #elif STYLE == 8
      gSpec += l.color * ( smoothstep( 0.975, 0.985, s ) + pow( s, 24.0 ) * 0.35 );
    #elif STYLE == 6
      gSpec += l.color * pow( s, 60.0 ) * 0.9;
    #else
      gSpec += l.color * pow( s, 30.0 ) * 0.12 * m.gloss;
    #endif
    gBack += l.color * pow( saturate( dot( v, - l.direction ) * 0.5 + 0.5 ), 2.0 ) * saturate( 0.6 - ndl );
  }
  void RE_IndirectDiffuse_Char( const in vec3 irradiance, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cc, const in CharMaterial m, inout ReflectedLight r ) {
    r.indirectDiffuse += irradiance;
  }
  #define RE_Direct RE_Direct_Char
  #define RE_IndirectDiffuse RE_IndirectDiffuse_Char
  #include <shadowmap_pars_fragment>

  float hash3( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
  float noise3( vec3 x ) {
    vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( hash3( i ), hash3( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash3( i + vec3( 0, 1, 0 ) ), hash3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
      mix( mix( hash3( i + vec3( 0, 0, 1 ) ), hash3( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash3( i + vec3( 0, 1, 1 ) ), hash3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }
  // Tilt a normal by the screen-space slope of a height.
  vec3 bump( vec3 n, float h, float k ) {
    vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
    vec3 r1 = cross( sy, n ), r2 = cross( n, sx );
    float det = dot( sx, r1 );
    vec3 g = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 );
    return normalize( abs( det ) * n - g * k );
  }

  void main() {
    int kind = int( vMat.w * 255.0 + 0.5 );
    bool face = kind == 3;
    vec3 base = vCol;
    #ifdef FLAT
      vec3 normal = normalize( cross( dFdx( - vViewPosition ), dFdy( - vViewPosition ) ) );
    #else
      vec3 normal = normalize( vN );
    #endif
    float alpha = uAlpha;

    #ifdef PASS_FUZZ
      // Stray fibres: keep only specks of a slightly inflated shell.
      float f = noise3( vBind * vec3( 70.0, 38.0, 70.0 ) ) * 0.7 + noise3( vBind * 130.0 ) * 0.3;
      if ( f < 0.54 || face ) discard;
      base = base * ( 0.94 + 0.2 * f );
    #endif

    #if STYLE == 1
      if ( ! face ) {
        // Finger marks: patches of fine curved ridges, plus soft thumb dents.
        float patchy = smoothstep( 0.55, 0.68, noise3( vBind * 3.4 + 7.0 ) );
        vec3 q = vBind + 0.05 * vec3( noise3( vBind * 6.0 ), noise3( vBind * 6.0 + 9.0 ), 0.0 );
        float w = length( q.xy - vec2( 0.13, 0.62 ) ) * 330.0;
        float fine = 1.0 - smoothstep( 0.6, 1.8, fwidth( w ) );
        normal = bump( normal, sin( w ) * 0.0016 * patchy * fine + noise3( vBind * 17.0 ) * 0.012 + noise3( vBind * 41.0 ) * 0.004, 1.0 );
        base *= 0.90 + 0.16 * noise3( vBind * 9.0 );
        base *= 1.0 - 0.10 * patchy * ( 0.5 + 0.5 * sin( w ) ) * fine;
      }
    #elif STYLE == 7
      if ( ! face ) {
        float pile = noise3( vBind * vec3( 62.0, 34.0, 62.0 ) ) * 0.65 + noise3( vBind * 120.0 ) * 0.35;
        base *= 0.86 + 0.24 * pile;
        normal = bump( normal, pile * 0.009, 1.0 );
      }
    #endif

    vec3 geoN = normal;
    ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
    gSpec = vec3( 0.0 ); gBack = vec3( 0.0 );
    CharMaterial material = CharMaterial( vMat.y, kind == 2 ? 1.0 : 0.0 );
    #include <lights_fragment_begin>
    vec3 direct = reflectedLight.directDiffuse * RECIPROCAL_PI, ambient = ( reflectedLight.indirectDiffuse + irradiance ) * RECIPROCAL_PI;
    vec3 light = direct + ambient;
    float level = max( light.r, max( light.g, light.b ) );
    // Characters are the stars: whatever the set's exposure, keep them readable and never blown out.
    float kept = 1.12 - exp( - level * 1.75 ) * 0.86;
    light *= kept / max( level, 0.001 );
    light = mix( vec3( kept ), light, 0.72 );
    vec3 V = normalize( vViewPosition );
    float ndv = saturate( dot( geoN, V ) ), fres = 1.0 - ndv;
    vec3 sun = clamp( ( direct + ambient * 0.6 ) * 1.1, 0.25, 1.1 );
    float shade = smoothstep( 1.0, 0.4, kept );
    vec3 col;

    #if STYLE == 0
      // Shadows turn cooler and richer instead of just darker.
      vec3 lit = base * light;
      lit = mix( lit, lit * vec3( 0.80, 0.76, 1.06 ), shade );
      lit *= mix( 1.0, 0.45 + 0.55 * vAo, face ? 0.0 : 1.0 );
      if ( kind == 2 ) {
        vec3 R = reflect( - V, geoN );
        float up = R.y + R.x * 0.18;
        float band = smoothstep( -0.05, 0.02, up ) * 0.55 + smoothstep( 0.45, 0.52, up ) * 0.55 - smoothstep( 0.60, 0.66, up ) * 0.25;
        lit *= 0.62 + band * 0.62;
      }
      float rim = smoothstep( 0.60, 0.86, fres ) * smoothstep( -0.35, 0.65, vUp );
      col = lit + ( face ? vec3( 0.0 ) : rim * sun * mix( vec3( 0.30 ), base, 0.45 ) * 0.55 ) + gSpec * RECIPROCAL_PI * vAo * 0.9;
      if ( face ) col = mix( col, base, 0.35 );
    #elif STYLE == 1
      col = base * light * ( 0.5 + 0.5 * vAo ) + gSpec;
      col = mix( col, col * vec3( 0.86, 0.80, 1.02 ), shade );
      col += pow( fres, 3.0 ) * sun * 0.07;
    #elif STYLE == 2
      col = base * light * ( 0.55 + 0.45 * vAo );
      col = mix( col, col * vec3( 0.78, 0.80, 1.10 ), shade );
    #elif STYLE == 3
      vec2 e = min( vTex.xy, 1.0 - vTex.xy );
      float aa = max( fwidth( vTex.x ), fwidth( vTex.y ) );
      float edge = 1.0 - smoothstep( 0.05, 0.05 + aa + 0.02, min( e.x, e.y ) );
      edge *= 1.0 - smoothstep( 0.12, 0.35, aa );
      float hi = step( vTex.x, 0.5 ) * step( vTex.x, vTex.y ) + step( 0.5, vTex.y );
      col = base * light * ( 0.62 + 0.38 * vAo );
      col *= 1.0 + edge * mix( -0.16, 0.20, saturate( hi ) );
      col = mix( col, col * vec3( 0.80, 0.80, 1.08 ), shade );
    #elif STYLE == 4
      vec3 mist = mix( base * 1.5, vec3( dot( base, vec3( 0.3, 0.6, 0.1 ) ) ) * vec3( 0.80, 1.0, 1.25 ) + vec3( 0.20, 0.34, 0.44 ), 0.30 );
      mist = mix( mist, base * 1.7, 0.75 * vMat.x );
      float glow = pow( fres, 1.7 );
      col = mist * ( 0.55 + 0.45 * light ) + glow * mix( vec3( 0.60, 0.92, 1.0 ), base, 0.2 + 0.6 * vMat.x ) * 1.05;
      float hem = smoothstep( 0.02, 0.50, vBind.y );
      alpha *= face ? 1.0 : ( 0.72 + 0.28 * glow + 0.12 * vMat.x ) * hem;
      if ( face ) col = base * 1.05;
    #elif STYLE == 5
      float lum = dot( base, vec3( 0.35, 0.5, 0.15 ) );
      vec3 beam = mix( vec3( 0.06, 0.72, 1.0 ) * ( 0.34 + lum * 1.1 ), base * 1.4 + vec3( 0.0, 0.05, 0.10 ), 0.40 + 0.55 * vMat.x );
      float y = vBind.y * 62.0 - uTime * 2.2;
      float scan = 0.62 + 0.38 * smoothstep( 0.25, 0.6, abs( fract( y ) - 0.5 ) * 2.0 );
      float sweep = smoothstep( 0.92, 1.0, 1.0 - abs( fract( vBind.y * 0.45 - uTime * 0.32 ) - 0.5 ) * 2.0 );
      float flick = 0.90 + 0.10 * sin( uTime * 47.0 ) * step( 0.4, fract( uTime * 0.7 ) );
      float glow = pow( fres, 1.6 );
      col = ( beam * ( 0.72 + 1.5 * glow + sweep ) + vec3( 0.02, 0.10, 0.14 ) * glow ) * scan * flick;
      if ( face ) col = ( lum > 0.4 ? vec3( 0.75, 1.0, 1.0 ) : beam * 0.05 ) * flick;
      // Light that also covers what is behind it: figures that overlap stay separate instead of adding up to white.
      alpha = min( 1.0, uAlpha * ( face ? 1.1 : 0.76 + 0.40 * glow ) );
    #elif STYLE == 6
      vec3 R = reflect( - V, geoN ); // plinth is black marble, everything else metal
      float sky = smoothstep( -0.10, 0.55, R.y );
      float box1 = smoothstep( 0.62, 0.72, dot( R, normalize( vec3( -0.55, 0.62, 0.56 ) ) ) );
      float box2 = smoothstep( 0.90, 0.94, dot( R, normalize( vec3( 0.80, 0.25, 0.45 ) ) ) );
      float horizon = 1.0 - smoothstep( 0.0, 0.16, abs( R.y + 0.10 ) );
      float env = 0.34 + sky * 0.50 + box1 * 0.55 + box2 * 0.5 - horizon * 0.22;
      vec3 metal = vMat.x > 0.5 ? base * 1.15 + 0.02 : mix( vec3( 1.0, 0.56, 0.12 ), vec3( 1.0, 0.80, 0.38 ), saturate( env * 0.8 ) );
      float lum = dot( base, vec3( 0.3, 0.6, 0.1 ) );
      float tone = mix( 0.42, 1.06, smoothstep( 0.0, 0.45, lum ) );
      if ( face ) tone = lum < 0.12 ? 0.20 : 1.15;
      if ( vMat.x > 0.5 ) col = metal * tone * env * ( 0.55 + 0.6 * light ) * ( 0.42 + 0.58 * vAo );
      else {
        // Gold gets redder where it is dark, never greener: a plain dark yellow looks like khaki. Coloured light tints it only a little.
        float bright = dot( light, vec3( 0.35, 0.5, 0.15 ) ), v = tone * env * ( 0.55 + 0.6 * bright ) * ( 0.42 + 0.58 * vAo );
        vec3 deep = vec3( 0.95, 0.24, 0.02 ), warm = vec3( 1.0, 0.47, 0.045 ), pale = vec3( 1.0, 0.80, 0.36 );
        metal = mix( mix( deep, warm, smoothstep( 0.0, 0.42, v ) ), pale, smoothstep( 0.45, 1.15, v ) );
        col = metal * v * mix( vec3( 1.0 ), light / max( bright, 0.001 ), 0.25 );
      }
      col += metal * pow( fres, 3.0 ) * 0.55 * sun + gSpec * RECIPROCAL_PI * vec3( 1.0, 0.93, 0.75 );
      if ( kind == 4 ) col = vec3( 0.035, 0.028, 0.045 ) * ( 0.7 + env ) + box1 * 0.12;
    #elif STYLE == 7
      float rim = pow( fres, 2.2 );
      col = base * light * ( 0.45 + 0.55 * vAo );
      col = mix( col, col * vec3( 0.86, 0.80, 1.02 ), shade );
      #ifdef PASS_FUZZ
        rim *= 0.3;
      #endif
      col += ( face ? 0.0 : rim * 0.55 ) * sun * mix( base, vec3( 0.7 ), 0.25 ) + ( face ? gSpec * 2.0 : vec3( 0.0 ) );
      if ( kind == 0 ) {
        // Centre seam with little cross stitches.
        float d = abs( vBind.x ), aa = fwidth( vBind.x );
        float seam = 1.0 - smoothstep( 0.003, 0.006 + aa, d );
        float st = step( 0.62, fract( vBind.y * 21.0 + vBind.z * 9.0 ) ) * ( 1.0 - smoothstep( 0.022, 0.026 + aa, d ) );
        col *= 1.0 - 0.42 * max( seam, st * 0.9 );
      }
    #elif STYLE == 8
      vec3 rich = pow( base, vec3( 1.25 ) );
      float glow = pow( fres, 2.0 );
      vec3 inner = gBack * RECIPROCAL_PI;
      col = rich * ( light * 0.78 + 0.18 ) + rich * inner * 0.9 + mix( base, vec3( 1.0 ), 0.45 ) * glow * 0.65 * sun;
      // Light gathered at the bottom, as in a lit gummy sweet.
      col += base * smoothstep( 0.2, -0.9, vUp ) * 0.40 * ( 1.0 - glow );
      col += gSpec * RECIPROCAL_PI * 1.1;
      alpha *= face ? 1.0 : mix( 0.66, 0.96, max( glow, vMat.x * 0.8 ) );
      if ( face ) col = base * ( 0.35 + 0.65 * light ) + gSpec * 0.3;
    #else
      float fibre = noise3( vec3( vBind.x * 30.0, vBind.y * 210.0, vBind.z * 30.0 ) ) * 0.6 + noise3( vBind * 46.0 ) * 0.4;
      vec3 kraft = vec3( 0.50, 0.30, 0.145 ) * ( 0.84 + 0.3 * fibre );
      if ( vTex.z > 1.5 ) {
        // Cut edge: two liners with the wave between them.
        float w = 0.5 + 0.40 * sin( vTex.x * 175.0 );
        float aa = fwidth( vTex.x ) * 175.0;
        float t = fract( vTex.y );
        float wave = smoothstep( 0.14, 0.24, abs( t - w ) );
        wave = mix( mix( 0.62, 1.0, wave ), 0.86, smoothstep( 1.0, 3.0, aa ) );
        float liner = step( t, 0.10 ) + step( 0.90, t );
        base = kraft * mix( wave, 1.12, saturate( liner ) );
        base = mix( base, vCol, 0.10 );
      } else if ( ! face ) {
        float dry = smoothstep( 0.30, 0.52, fibre + 0.16 );
        base = mix( kraft, base * ( 0.93 + 0.12 * fibre ), 0.52 + 0.36 * dry );
        float ln = vTex.x + ( noise3( vBind * 16.0 ) - 0.5 ) * 0.5;
        float aa = fwidth( vTex.x );
        float mark = smoothstep( 0.20 - aa, 0.30, ln ) * ( 1.0 - smoothstep( 0.66, 0.78 + aa, ln ) );
        base = mix( base, vec3( 0.022, 0.016, 0.04 ), mark * 0.86 );
      }
      col = base * light;
      col = mix( col, col * vec3( 0.84, 0.80, 1.0 ), shade );
    #endif

    #if STYLE != 6
      col = mix( col, base * ( STYLE == 5 ? 1.6 : 1.12 ), vMat.z );
    #endif
    col = mix( col, uTint * ( 0.35 + 0.65 * dot( col, vec3( 0.4, 0.45, 0.15 ) ) * 1.6 ), uTintAmt * ( face ? 0.35 : 1.0 ) );
    col = mix( col, vec3( 1.0 ), uFlash );
    gl_FragColor = vec4( col, alpha );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
    #if STYLE == 5
      gl_FragColor.rgb *= min( 1.0, uAlpha );
    #endif
  }
`;

const FRAG_LINE = /* glsl */ `
  uniform float uAlpha;
  uniform vec3 uTint;
  uniform float uTintAmt;
  varying vec3 vCol;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec3 ink = vec3( 0.0085, 0.0065, 0.0242 );
    gl_FragColor = vec4( mix( ink, uTint * 0.18, uTintAmt * 0.6 ), uAlpha );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;
const FRAG_GLASS = /* glsl */ `
  uniform float uAlpha;
  uniform float uFlash;
  varying vec3 vViewPosition;
  varying vec3 vN;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec3 n = normalize( vN ), v = normalize( vViewPosition );
    float fres = 1.0 - saturate( dot( n, v ) );
    // One bold window arc up left, one small glint opposite: reads as a fishbowl at any size.
    float r = length( n.xy ), a = atan( n.y, n.x );
    float arc = smoothstep( 0.66, 0.70, r ) * ( 1.0 - smoothstep( 0.80, 0.84, r ) ) * smoothstep( 1.72, 1.80, a ) * ( 1.0 - smoothstep( 2.72, 2.80, a ) );
    float dotty = smoothstep( 0.66, 0.70, r ) * ( 1.0 - smoothstep( 0.80, 0.84, r ) ) * smoothstep( 2.90, 2.96, a ) * ( 1.0 - smoothstep( 3.04, 3.10, a ) );
    float glint = smoothstep( 0.76, 0.79, r ) * ( 1.0 - smoothstep( 0.85, 0.88, r ) ) * smoothstep( -0.95, -0.9, a ) * ( 1.0 - smoothstep( -0.35, -0.3, a ) );
    float shine = max( max( arc, dotty ), glint * 0.6 );
    float alpha = 0.05 + 0.62 * pow( fres, 3.0 );
    vec3 col = mix( vec3( 0.62, 0.85, 1.0 ), vec3( 1.0 ), max( shine, fres * 0.4 ) );
    gl_FragColor = vec4( mix( col, vec3( 1.0 ), uFlash ), max( alpha, shine * 0.92 ) * uAlpha );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;
const FRAG_DEPTH = /* glsl */ `void main() { gl_FragColor = vec4( 1.0 ); }`;

export const createUniforms = (): CharUniforms => ({
  ...THREE.UniformsUtils.merge([THREE.UniformsLib.common, THREE.UniformsLib.lights, THREE.UniformsLib.fog]),
  uColor: { value: new THREE.Color('#ffffff') },
  uTime: { value: 0 },
  uFlash: { value: 0 },
  uAlpha: { value: 1 },
  uTint: { value: new THREE.Color('#ffffff') },
  uTintAmt: { value: 0 },
  uLine: { value: 0.0165 },
  uWobble: { value: 0 },
});

/** Styles whose geometry carries pattern coordinates. */
export const usesTex = (style: CharStyle3D) => style === 'voxel' || style === 'cardboard';

export function createMaterial(style: CharStyle3D, pass: 'body' | 'outline' | 'fuzz' | 'depth' | 'glass', uniforms: CharUniforms): THREE.ShaderMaterial {
  const info = STYLE_INFO[style];
  const defines: Record<string, unknown> = { STYLE: STYLE_ID[style] };
  if (usesTex(style)) defines.USE_TEX = '';
  if (style === 'lowpoly') defines.FLAT = '';
  if (pass === 'outline') defines.PASS_LINE = '';
  if (pass === 'fuzz') defines.PASS_FUZZ = '';
  const lit = pass === 'body' || pass === 'fuzz';
  if (lit) defines.PASS_LIT = '';
  const m = new THREE.ShaderMaterial({
    name: `char-${style}-${pass}`,
    defines, uniforms, lights: lit, fog: pass !== 'depth',
    vertexShader: VERT,
    fragmentShader: lit ? FRAG : pass === 'outline' ? FRAG_LINE : pass === 'glass' ? FRAG_GLASS : FRAG_DEPTH,
    side: pass === 'outline' ? THREE.BackSide : THREE.FrontSide,
  });
  if (pass === 'outline') m.shadowSide = THREE.BackSide;
  if (pass === 'depth') { m.colorWrite = false; m.transparent = true; }
  // The outline does write depth: otherwise a see-through floor drawn later would wipe it out.
  else if (info.seeThrough || pass === 'glass') { m.transparent = true; m.depthWrite = pass === 'outline'; }
  if (style === 'holo' && lit) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; }
  return m;
}
