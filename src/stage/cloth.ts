import { MeshStandardMaterial } from 'three';

/** The uniform's two colours. The black is a shade off pure, or folds and overlapping limbs would vanish into it. */
const COLOURS = { black: '#1b1d24', grey: '#7c828f' } as const;

/**
 * A matt material with a soft light round its edges, as a lamp behind the dancer would give. It keeps a black
 * sleeve apart from a black shirt, and black trousers apart from a dark stage.
 */
export function plain(color: string, roughness = 0.75, edge = 0): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color, roughness });
  if (edge) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.edge = { value: edge };
      shader.fragmentShader = `uniform float edge;\n${shader.fragmentShader}`.replace(
        '#include <opaque_fragment>',
        `outgoingLight += edge * vec3(0.30, 0.35, 0.46) * pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6);
        #include <opaque_fragment>`,
      );
    };
    material.customProgramCacheKey = () => 'edge-light';
  }
  return material;
}

export const cloth = (colour: keyof typeof COLOURS): MeshStandardMaterial => plain(COLOURS[colour], 0.8, colour === 'black' ? 1 : 0.4);
