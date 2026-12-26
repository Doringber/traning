import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { AvatarMood, WordTiming } from "../lib/types";
import { visemeForWord, visemeFromAmplitude } from "../lib/visemes";

type Props = {
  mood: AvatarMood;
  speaking: boolean;
  amplitude: number;
  currentWord: string;
  customUrl?: string | null;
};

type MorphMesh = THREE.Mesh & {
  morphTargetDictionary?: Record<string, number>;
  morphTargetInfluences?: number[];
};

function findMorphMeshes(root: THREE.Object3D): MorphMesh[] {
  const meshes: MorphMesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as MorphMesh;
    if (mesh.isMesh && mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
      meshes.push(mesh);
    }
  });
  return meshes;
}

function setMorph(meshes: MorphMesh[], name: string, value: number) {
  const aliases = [name, `blendShape1.${name}`, name.replace(/Left$/, "_L").replace(/Right$/, "_R")];
  for (const mesh of meshes) {
    const dict = mesh.morphTargetDictionary!;
    const inf = mesh.morphTargetInfluences!;
    for (const alias of aliases) {
      const idx = dict[alias];
      if (idx !== undefined) inf[idx] = value;
    }
  }
}

function lerpMorphs(meshes: MorphMesh[], target: Record<string, number>, alpha: number) {
  const names = new Set<string>();
  for (const mesh of meshes) {
    Object.keys(mesh.morphTargetDictionary || {}).forEach((n) => names.add(n.replace("blendShape1.", "")));
  }
  for (const name of names) {
    const desired = target[name] ?? 0;
    for (const mesh of meshes) {
      const dict = mesh.morphTargetDictionary!;
      const inf = mesh.morphTargetInfluences!;
      const idx = dict[name] ?? dict[`blendShape1.${name}`];
      if (idx === undefined) continue;
      inf[idx] = inf[idx] + (desired - inf[idx]) * alpha;
    }
  }
}

export function AvatarStage({ mood, speaking, amplitude, currentWord, customUrl }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ mood, speaking, amplitude, currentWord });
  stateRef.current = { mood, speaking, amplitude, currentWord };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0b1016, 4.5, 11);

    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    camera.position.set(0, 0.08, 2.35);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    mount.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xf3e6c8, 0x1a2430, 1.05);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffe2c4, 1.75);
    key.position.set(1.4, 2.2, 2.4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fb4c9, 0.7);
    rim.position.set(-2.2, 1.2, -1.4);
    scene.add(rim);
    const fill = new THREE.PointLight(0xc4a15a, 0.35, 8);
    fill.position.set(0, -0.4, 1.6);
    scene.add(fill);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 48),
      new THREE.MeshStandardMaterial({ color: 0x10161e, roughness: 0.9, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.15;
    scene.add(floor);

    const torso = new THREE.Group();
    const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x1d2836, roughness: 0.55, metalness: 0.08 });
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.42, 8, 16), shoulderMat);
    chest.position.set(0, -0.92, 0.02);
    chest.scale.set(1.35, 1, 0.7);
    torso.add(chest);
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 0.22, 16),
      new THREE.MeshStandardMaterial({ color: 0xc4a48a, roughness: 0.6 }),
    );
    neck.position.set(0, -0.52, 0.02);
    torso.add(neck);
    scene.add(torso);

    const root = new THREE.Group();
    scene.add(root);

    let morphs: MorphMesh[] = [];
    let mixer: THREE.AnimationMixer | null = null;
    const loader = new GLTFLoader();
    const ktx2 = new KTX2Loader().setTranscoderPath("/basis/").detectSupport(renderer);
    loader.setKTX2Loader(ktx2);
    loader.setMeshoptDecoder(MeshoptDecoder);
    const url = customUrl || "/avatars/facecap.glb";
    loader.load(
      url,
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = false;
            const mat = mesh.material as THREE.MeshStandardMaterial;
            if (mat && "roughness" in mat) {
              mat.roughness = Math.min(0.72, mat.roughness ?? 0.55);
              mat.envMapIntensity = 0.6;
            }
          }
        });
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = 1.35 / Math.max(size.y, 0.001);
        model.scale.setScalar(scale);
        box.setFromObject(model);
        const center = new THREE.Vector3();
        box.getCenter(center);
        model.position.sub(center);
        model.position.y += 0.08;
        root.add(model);
        morphs = findMorphMeshes(model);
        if (gltf.animations.length) {
          mixer = new THREE.AnimationMixer(model);
        }
      },
      undefined,
      () => {
        const fallback = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 32, 32),
          new THREE.MeshStandardMaterial({ color: 0xd7b79a, roughness: 0.5 }),
        );
        root.add(fallback);
      },
    );

    const clock = new THREE.Clock();
    let raf = 0;
    let blinkUntil = 0;
    let nextBlink = 1.6;
    let nodPhase = 0;

    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = clock.getElapsedTime();
      const dt = clock.getDelta();
      mixer?.update(dt);
      const s = stateRef.current;

      const breath = Math.sin(t * 1.15) * 0.012;
      root.position.y = breath;
      torso.position.y = breath * 0.6;
      root.rotation.y = Math.sin(t * 0.35) * 0.045;
      root.rotation.x = Math.sin(t * 0.27) * 0.02;

      if (s.mood === "listening") {
        nodPhase += dt * 2.2;
        root.rotation.x += Math.sin(nodPhase) * 0.035;
        root.rotation.y += 0.03;
      } else if (s.mood === "thinking") {
        root.rotation.z = 0.06;
        root.rotation.y = -0.08;
      } else {
        root.rotation.z *= 0.9;
      }

      if (t > nextBlink) {
        blinkUntil = t + 0.12;
        nextBlink = t + 2.2 + Math.random() * 2.8;
      }
      const blink = t < blinkUntil ? 1 : 0;

      const target: Record<string, number> = {
        eyeBlinkLeft: blink,
        eyeBlinkRight: blink,
        browInnerUp: s.mood === "thinking" ? 0.28 : 0.04,
        mouthSmileLeft: s.mood === "listening" ? 0.32 : s.mood === "idle" ? 0.12 : 0.08,
        mouthSmileRight: s.mood === "listening" ? 0.32 : s.mood === "idle" ? 0.12 : 0.08,
        cheekSquintLeft: s.mood === "listening" ? 0.18 : 0.04,
        cheekSquintRight: s.mood === "listening" ? 0.18 : 0.04,
      };

      if (s.speaking) {
        const vis = s.currentWord ? visemeForWord(s.currentWord, s.amplitude) : visemeFromAmplitude(s.amplitude);
        Object.assign(target, vis);
      }

      if (morphs.length) lerpMorphs(morphs, target, 0.28);
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      ktx2.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, [customUrl]);

  return <div ref={mountRef} className="absolute inset-0" />;
}

export function currentWordAt(words: WordTiming[], t: number): string {
  const hit = words.find((w) => t >= w.start && t <= w.end);
  return hit?.word || "";
}
