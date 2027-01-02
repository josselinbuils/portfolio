import {
  DoubleSide,
  FrontSide,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  RepeatWrapping,
  ShaderChunk,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
} from 'three';

import { type Area } from '../../../utils/getView';
import { GLASS, loadModel } from '../../../utils/loadModel';
import { loadPicture } from '../../../utils/loadPicture';
import { WHEEL, WHOLE } from '../../../utils/surroundings';
import { type Cabin } from '../../../vehicles';
import { type Grain, GRAIN_LIGHT, GRAINS } from './grains';

/** What its picture shows of the light, from the seat. */
type Light = { area: Area; map: Texture };

/** What the dark is made lighter with: the eyes get used to it. */
export const DARK = { power: 0.25, start: 0.1 };
/** Where the lights begin to be softened. */
export const SOFT_START = 0.76;
/** The color of the sky, once the eyes are used to the dark. */
const LIGHT_COLOR = [5.7, 5.5, 5.2];
/** What the light is multiplied by as it gets weaker: the sun that gets in lights the rest. */
const LIGHT_CURVE = { middle: 0.15, power: 0.5 };
/** Where the picture of what is reflected is taken from, next to the eyes. */
export const REFLECTION_PLACE: [number, number, number] = [0, -0.1, 0.5];
/** Of the sky in what is reflected, for eyes that are used to the dark. The paint, which is outside, does without it. */
export const SKY_LIGHT = 4;
/** Of the sun inside, for eyes that are used to the dark. */
const SUN_LIGHT = 3;
const SCREEN_INTENSITY = 0.75;

const PLACE_HEADER = `
  uniform mat4 placement;
  varying vec3 vFacing;
  varying vec3 vPlace;
`;
const PLACE = `
  vFacing = normal;
  vPlace = (placement * vec4(position, 1.0)).xyz;
`;
const HEADER = `
  uniform vec3 eye;
  uniform vec4 lightArea;
  uniform sampler2D lightMap;
  varying vec3 vFacing;
  varying vec3 vPlace;

  #ifdef GRAIN
    uniform sampler2D grainMap;
    uniform vec2 grainSize;
    uniform vec2 grainStrength;
    uniform mat3 normalMatrix;
  #endif

  /** What is reflected is as close as the sides of the car. */
  vec3 toRoom(vec3 direction) {
    vec3 start = vec3(-0.8, eye.y - 0.95, eye.z - 1.0);
    vec3 end = vec3(0.8, eye.y + 0.25, eye.z + 1.35);

    if (any(lessThan(vPlace, start)) || any(greaterThan(vPlace, end))) {
      return direction;
    }
    vec3 reach = (mix(start, end, step(0.0, direction)) - vPlace) / direction;
    float side = min(reach.x, min(reach.y, reach.z));
    return vPlace + side * direction - eye - vec3(${REFLECTION_PLACE.join()});
  }
`;
const REFLECTION = ShaderChunk.envmap_physical_pars_fragment.replace(
  'envMapRotation * reflectVec',
  'toRoom(envMapRotation * reflectVec)',
);
/** Projected along the axis that the surface looks at the most. */
const GRAIN_COLOR = `
  #ifdef GRAIN
    vec3 facing = abs(vFacing);
    vec3 along = vec3(1.0, 0.0, 0.0);
    vec3 across = vec3(0.0, 1.0, 0.0);

    if (facing.x > max(facing.y, facing.z)) {
      along = vec3(0.0, 0.0, 1.0);
    } else if (facing.y > facing.z) {
      across = vec3(0.0, 0.0, 1.0);
      #ifdef IS_LONG
        along = across;
        across = vec3(1.0, 0.0, 0.0);
      #endif
    }
    mat2x3 grainAxes = mat2x3(along / grainSize.x, across / grainSize.y);
    vec3 grain = 2.0 * textureGrad(
      grainMap,
      vPlace * grainAxes,
      dFdx(vPlace) * grainAxes,
      dFdy(vPlace) * grainAxes
    ).rgb - 1.0;
    vec3 grainSlope = grainStrength.x * (grain.x * along + grain.y * across);
    diffuseColor.rgb *= 1.0 + grainStrength.y * grain.z;
  #endif
`;
const GRAIN_NORMAL = `
  #ifdef GRAIN
    normal = normalize(
      normal + faceDirection * (normalize(normalMatrix * (vFacing + grainSlope)) - normalize(normalMatrix * vFacing))
    );
  #endif
`;
/** What the light does all around, as seen from the seat. */
const LIGHT = `
  vec3 fromEye = normalize(vPlace - eye);
  vec2 lightUv = vec2(atan(fromEye.z, fromEye.x) / PI2, asin(fromEye.y) / PI) + 0.5;
  vec3 light = texture2D(lightMap, (lightUv - lightArea.xy) / lightArea.zw).rgb;

  light += 0.01;
  light *= pow(luminance(light) / ${LIGHT_CURVE.middle}, ${(LIGHT_CURVE.power - 1).toFixed(2)});

  #ifdef GRAIN
    light *= 1.0 + dot(grainSlope, vec3(${GRAIN_LIGHT.join()}));
  #endif
  #ifdef IS_PAINT
    reflectedLight.indirectSpecular /= ${SKY_LIGHT.toFixed(1)};
    clearcoatSpecularIndirect /= ${SKY_LIGHT.toFixed(1)};
  #else
    reflectedLight.directDiffuse *= ${SUN_LIGHT.toFixed(1)};
  #endif
  reflectedLight.indirectDiffuse = vec3(${LIGHT_COLOR.join()}) * light * material.diffuseContribution;

  // What is smooth reflects the inside of the car, which is dark enough by itself
  float shine = mix(
    1.0,
    computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), min(1.5 * luminance(light), 1.0), material.roughness),
    smoothstep(0.05, 0.6, material.roughness)
  );
  // The eyes get used to the color of the sky
  reflectedLight.indirectSpecular = shine * mix(vec3(luminance(reflectedLight.indirectSpecular)), reflectedLight.indirectSpecular, 0.25);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= shine;
  #endif
`;
/** What it reflects is in the sun, and what is behind takes its color. */
const WINDSCREEN = `
  reflectedLight.indirectSpecular *= 0.5;
  reflectedLight.indirectSpecular += 0.5 * (material.diffuseColor - min(material.diffuseColor.r, min(material.diffuseColor.g, material.diffuseColor.b)));
`;
const SCREEN = `
  #include <emissivemap_fragment>
  totalEmissiveRadiance = ${SCREEN_INTENSITY.toFixed(2)} * diffuseColor.rgb;
  diffuseColor.rgb = vec3(0.01);
`;
const SHADOWS = `
  gl_FragColor.rgb *= pow(clamp(luminance(gl_FragColor.rgb) / ${DARK.start}, 0.001, 1.0), -${DARK.power});
`;
/** As `NeutralToneMapping`, which would leave nothing of the dark colors. */
const TONE = `
  #ifdef TONE_MAPPING
    gl_FragColor.rgb *= toneMappingExposure;
    float peak = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));

    if (peak > ${SOFT_START}) {
      float newPeak = 1.0 - ${((1 - SOFT_START) ** 2).toFixed(4)} / (peak + ${(1 - 2 * SOFT_START).toFixed(2)});
      gl_FragColor.rgb = mix(gl_FragColor.rgb * newPeak / peak, vec3(newPeak), 1.0 - 1.0 / (0.15 * (peak - newPeak) + 1.0));
    }
  #endif
`;

/** What the driver of a car sees of it, with the light that gets there. */
export async function loadCabin({
  eye,
  lightUrl,
  modelUrl,
  wheelLightUrl,
}: Cabin): Promise<Object3D> {
  const [model, map, wheelMap] = await Promise.all([
    loadModel(modelUrl),
    loadLight(lightUrl),
    loadLight(wheelLightUrl),
  ]);
  const seat = new Vector3(...eye);
  const light = { area: WHOLE, map };
  const wheelLight = { area: WHEEL, map: wheelMap };

  model.updateMatrixWorld();

  for (const node of model.children) {
    node.traverse((object) => {
      if (object instanceof Mesh) {
        prepareMesh(
          object as Mesh,
          node.name === 'steering_wheel' ? wheelLight : light,
          seat,
        );
      }
    });
  }
  // One at a time, for the race to go on
  for (const { createTexture } of Object.values(GRAINS) as Grain[]) {
    await new Promise((resolve) => setTimeout(resolve));
    createTexture();
  }
  return model;
}

async function loadLight(url: string): Promise<Texture> {
  const texture = await loadPicture(url);
  // It would show a line where the picture starts
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter;
  texture.wrapS = RepeatWrapping;

  return texture;
}

function prepareMesh(mesh: Mesh, { area, map }: Light, eye: Vector3): void {
  const material = (mesh.material as MeshStandardMaterial).clone();
  const { name } = material;
  const grain = GRAINS[name];
  const isGlass = name === 'windscreen' || name === 'tintedGlass';
  const isLong = name === 'woodLong';
  const isScreen = name === 'screen';
  // Where it is in the car, whatever moves then
  const placement = mesh.matrixWorld.clone();

  // Its other side would darken what is behind again
  material.side = isGlass ? FrontSide : DoubleSide;

  if (isGlass) {
    // Only a veil, which hides nothing of the road
    material.roughness = 0.2;
  }
  mesh.castShadow = !isGlass;
  mesh.material = material;
  mesh.receiveShadow = true;
  material.defines = {
    ...material.defines,
    ...(grain && { GRAIN: '' }),
    ...(isLong && { IS_LONG: '' }),
    ...(name === 'paint' && { IS_PAINT: '' }),
  };
  material.customProgramCacheKey = () => `cabin-${isGlass}-${isScreen}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      eye: { value: eye },
      lightArea: {
        value: new Vector4(area.x, area.y, area.width, area.height),
      },
      lightMap: { value: map },
      placement: { value: placement },
      ...(grain && {
        grainMap: { value: grain.createTexture() },
        grainSize: { value: new Vector2(...grain.size) },
        grainStrength: { value: new Vector2(grain.relief, grain.tone) },
      }),
    });
    shader.vertexShader =
      PLACE_HEADER +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>${PLACE}`,
      );
    shader.fragmentShader =
      HEADER +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>${GRAIN_COLOR}`,
        )
        .replace('#include <normal_fragment_maps>', GRAIN_NORMAL)
        .replace('#include <envmap_physical_pars_fragment>', REFLECTION)
        .replace(
          '#include <emissivemap_fragment>',
          isScreen ? SCREEN : '#include <emissivemap_fragment>',
        )
        .replace('#include <aomap_fragment>', isGlass ? WINDSCREEN : LIGHT)
        .replace(
          '#include <opaque_fragment>',
          isGlass
            ? GLASS
            : `#include <opaque_fragment>${isScreen ? '' : SHADOWS}`,
        )
        .replace('#include <tonemapping_fragment>', TONE);
  };
}
