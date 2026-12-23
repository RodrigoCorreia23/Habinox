"use client";

/**
 * Vista 3D do produto (GLB do TopSolid). Carregada só quando o cliente abre o
 * separador «3D» (next/dynamic no configurador), para o three não pesar na página.
 *
 * No beta muda só a cor. Levam a cor escolhida (`viewerColor`) as peças marcadas na
 * coluna «Leva a cor» do backoffice (`paint`: índices dos nós do glTF, porque o
 * three muda os nomes) e as que tiverem o material «acabamento». Pinta-se por peça e
 * não por material: o TopSolid partilha o mesmo material entre a chapa e a fechadura.
 * Sem cor (ex.: inox, que esconde a cor), aspeto metálico neutro.
 * As medidas não mexem no modelo (3D por medida é da fase 8).
 * Meshopt descomprime no browser sem pedidos a terceiros; Draco fica desligado
 * (o envio recusa-o), porque o descodificador do drei vem de um CDN externo.
 */
import {
  Component,
  type ReactNode,
  type RefObject,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  useGLTF,
  useProgress,
} from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Maximize2, Minimize2, Minus, Plus, Rotate3d, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Box3,
  Color,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  Vector3,
} from "three";
import { GLB_FINISH_MATERIAL } from "@/lib/glb";
import {
  useCoarsePointer,
  useFullscreen,
  useFullscreenEnabled,
  useReducedMotion,
} from "./use-browser";

/** Metal neutro quando não há cor escolhida. */
const BARE_METAL = { color: "#b8bbbe", metalness: 0.7, roughness: 0.32 };
const PAINTED = { metalness: 0.25, roughness: 0.55 };

function finishFor(material: Material, hex: string | null): Material {
  const finish =
    material instanceof MeshStandardMaterial
      ? material.clone()
      : new MeshStandardMaterial({ name: material.name, side: material.side });
  // O TopSolid exporta algumas peças invisíveis (alpha 0): pintadas ficam opacas.
  finish.transparent = false;
  finish.opacity = 1;
  finish.map = null;
  if (hex) {
    finish.color = new Color(hex);
    finish.metalness = PAINTED.metalness;
    finish.roughness = PAINTED.roughness;
  } else {
    finish.color = new Color(BARE_METAL.color);
    finish.metalness = BARE_METAL.metalness;
    finish.roughness = BARE_METAL.roughness;
  }
  return finish;
}

/** Algum nó acima (ou o próprio) está na lista dos que levam a cor? */
function inPaintedPart(object: Object3D, paint: Set<number>): boolean {
  for (let node: Object3D | null = object; node; node = node.parent)
    if (typeof node.userData.gltfNode === "number" && paint.has(node.userData.gltfNode))
      return true;
  return false;
}

function Model({
  url,
  paint,
  color,
}: {
  url: string;
  paint: number[] | null;
  color: string | null;
}) {
  const { scene, parser } = useGLTF(url, false, true);
  // Uma cópia por vista: o modelo em cache não é alterado. O índice do nó vai no
  // userData, que a cópia leva (o mapa do loader não).
  const model = useMemo(() => {
    scene.traverse((object: Object3D) => {
      const node = parser.associations.get(object)?.nodes;
      if (node !== undefined) object.userData.gltfNode = node;
    });
    return scene.clone(true);
  }, [scene, parser]);
  const paintKey = paint?.join(",") ?? "";
  useEffect(() => {
    const painted = new Set(paintKey ? paintKey.split(",").map(Number) : []);
    const created: Material[] = [];
    // Um acabamento por material do ficheiro, partilhado pelas peças pintadas.
    const finishes = new Map<Material, Material>();
    model.traverse((object: Object3D) => {
      if (!(object instanceof Mesh)) return;
      // Os materiais do ficheiro guardam-se na primeira vez, para trocar de cor.
      const original = (object.userData.original ?? object.material) as Material | Material[];
      object.userData.original = original;
      const whole = inPaintedPart(object, painted);
      const swap = (material: Material) => {
        if (!whole && material.name !== GLB_FINISH_MATERIAL) return material;
        let finish = finishes.get(material);
        if (!finish) {
          finish = finishFor(material, color);
          finishes.set(material, finish);
          created.push(finish);
        }
        return finish;
      };
      object.material = Array.isArray(original) ? original.map(swap) : swap(original);
    });
    return () => created.forEach((material) => material.dispose());
  }, [model, color, paintKey]);
  // Assente no chão (y = 0) e centrado em x/z; a câmara enquadra-o a 3/4, um pouco de cima.
  const { box, size } = useMemo(() => {
    const bounds = new Box3().setFromObject(model);
    return { box: bounds, size: bounds.getSize(new Vector3()) };
  }, [model]);
  const center = box.getCenter(new Vector3());
  return (
    <>
      <primitive object={model} position={[-center.x, -box.min.y, -center.z]} />
      <Frame size={size} />
      <ContactShadows
        position={[0, 0.001, 0]}
        opacity={0.55}
        scale={Math.max(size.x, size.z) * 1.6}
        blur={2.2}
        far={size.y}
      />
    </>
  );
}

/** Põe a câmara a uma distância em que o modelo cabe todo, com folga. */
function Frame({ size }: { size: Vector3 }) {
  // O estado do three lê-se dentro do efeito (get), não do render: a câmara é mutável.
  const get = useThree((state) => state.get);
  const controls = useThree((state) => state.controls);
  useEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    const orbit = get().controls as { target: Vector3; update(): void } | null;
    // Cabe na largura e na altura do ecrã (a esfera envolvente deixava os portões,
    // largos e baixos, pequenos de mais).
    const vertical = Math.tan(((camera.fov / 2) * Math.PI) / 180);
    const horizontal = vertical * camera.aspect;
    const distance = Math.max(size.x / 2 / horizontal, size.y / 2 / vertical) * 1.25 + size.z / 2;
    const direction = new Vector3(0.55, 0.32, 1).normalize();
    const target = new Vector3(0, size.y / 2, 0);
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.near = distance / 100;
    camera.far = distance * 10;
    camera.updateProjectionMatrix();
    if (orbit) {
      orbit.target.copy(target);
      const limits = orbit as unknown as { minDistance: number; maxDistance: number };
      limits.minDistance = distance * 0.35;
      limits.maxDistance = distance * 2.5;
      orbit.update();
    }
  }, [get, controls, size]);
  return null;
}

/** Aproximar e afastar pelos botões: a câmara anda na linha até ao centro do modelo. */
type ZoomApi = { zoom(factor: number): void };
function ZoomBridge({ zoomRef }: { zoomRef: RefObject<ZoomApi | null> }) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    zoomRef.current = {
      zoom(factor) {
        const { camera, controls } = get();
        const orbit = controls as unknown as {
          target: Vector3;
          minDistance: number;
          maxDistance: number;
          update(): void;
        } | null;
        if (!orbit) return;
        const offset = camera.position.clone().sub(orbit.target);
        const length = Math.min(
          Math.max(offset.length() * factor, orbit.minDistance),
          orbit.maxDistance,
        );
        camera.position.copy(orbit.target).addScaledVector(offset.normalize(), length);
        orbit.update();
      },
    };
    return () => {
      zoomRef.current = null;
    };
  }, [zoomRef, get]);
  return null;
}

function Loading() {
  const t = useTranslations("Shop.configurator");
  const { active, progress } = useProgress();
  if (!active) return null;
  // Uma linha âmbar fina no fundo do palco, com a percentagem por cima.
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0">
      <p className="text-night-muted px-4 pb-3 font-mono text-xs tracking-[0.08em] uppercase">
        {t("viewerLoading", { progress: Math.round(progress) })}
      </p>
      <div className="bg-night-line h-px">
        <div
          className="bg-amber h-px transition-[width] duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

class ViewerBoundary extends Component<{ fallback: ReactNode; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function ModelViewer({
  url,
  paint,
  color,
  label,
}: {
  url: string;
  /** Índices dos nós que levam a cor (null = só o material «acabamento»). */
  paint: number[] | null;
  color: string | null;
  label: string;
}) {
  const t = useTranslations("Shop.configurator");
  const reducedMotion = useReducedMotion();
  const [spin, setSpin] = useState(true);
  const [view, setView] = useState(0);
  const [touched, setTouched] = useState(false);
  const figureRef = useRef<HTMLElement>(null);
  const zoomRef = useRef<ZoomApi | null>(null);
  const coarse = useCoarsePointer();
  const fullscreen = useFullscreen(() => figureRef.current);
  const canFullscreen = useFullscreenEnabled();
  // A carregar, o canto de baixo é da percentagem: a dica só aparece depois.
  const loading = useProgress((state) => state.active);
  const rotating = spin && !reducedMotion;
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void figureRef.current?.requestFullscreen();
  };

  return (
    <figure
      ref={figureRef}
      className={`bg-night-stage relative w-full ${fullscreen ? "h-full" : "aspect-[4/3]"}`}
      aria-label={label}
      onPointerDown={() => setTouched(true)}
      onWheel={() => setTouched(true)}
    >
      <ViewerBoundary
        fallback={
          <p role="alert" className="text-night-error grid h-full place-items-center px-6 text-sm">
            {t("viewerError")}
          </p>
        }
      >
        <Canvas
          key={view}
          dpr={[1, 2]}
          camera={{ position: [3.5, 2.2, 6], fov: 32 }}
          gl={{ antialias: true }}
          className="touch-none"
        >
          <hemisphereLight intensity={0.9} color="#fff1dc" groundColor="#2a2724" />
          <directionalLight position={[4, 6, 5]} intensity={2.4} color="#ffe3bd" />
          {/* Ambiente para os reflexos do metal, feito aqui (sem descarregar HDR de terceiros):
              luz quente de fim de dia, como a fotografia da loja. */}
          <Environment resolution={256}>
            <Lightformer
              form="rect"
              intensity={6}
              color="#ffd9a8"
              position={[0, 4, 3]}
              scale={[10, 3, 1]}
            />
            <Lightformer
              form="rect"
              intensity={3}
              color="#e9e4dc"
              position={[-5, 1, -2]}
              rotation-y={Math.PI / 2}
              scale={[6, 2, 1]}
            />
            <Lightformer
              form="rect"
              intensity={2}
              color="#9fb3c8"
              position={[5, 1, -2]}
              rotation-y={-Math.PI / 2}
              scale={[6, 2, 1]}
            />
          </Environment>
          <Suspense fallback={null}>
            <Model url={url} paint={paint} color={color} />
          </Suspense>
          <ZoomBridge zoomRef={zoomRef} />
          <OrbitControls
            makeDefault
            enableDamping
            enablePan={false}
            autoRotate={rotating}
            autoRotateSpeed={0.6}
          />
        </Canvas>
        <Loading />
      </ViewerBoundary>
      {/* Dica de uso: aparece quando o modelo chega e some ao primeiro toque. */}
      <p
        aria-hidden
        className={`text-night-faint pointer-events-none absolute bottom-4 left-4 hidden max-w-[50%] font-mono text-xs tracking-[0.08em] uppercase transition-opacity duration-500 sm:block ${
          touched || loading ? "opacity-0" : "opacity-100"
        }`}
      >
        {t(coarse ? "viewerHintTouch" : "viewerHint")}
      </p>
      <div
        role="toolbar"
        aria-label={t("viewerControls")}
        className="absolute right-3 bottom-3 flex gap-1.5 sm:right-4 sm:bottom-4"
      >
        {!reducedMotion && (
          <ToolButton
            label={t("viewerSpin")}
            pressed={spin}
            onClick={() => setSpin((value) => !value)}
          >
            <Rotate3d />
          </ToolButton>
        )}
        <ToolButton label={t("viewerZoomIn")} onClick={() => zoomRef.current?.zoom(0.8)}>
          <Plus />
        </ToolButton>
        <ToolButton label={t("viewerZoomOut")} onClick={() => zoomRef.current?.zoom(1.25)}>
          <Minus />
        </ToolButton>
        <ToolButton label={t("viewerReset")} onClick={() => setView((value) => value + 1)}>
          <RotateCcw />
        </ToolButton>
        {canFullscreen && (
          <ToolButton
            label={t(fullscreen ? "viewerExitFullscreen" : "viewerFullscreen")}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize2 /> : <Maximize2 />}
          </ToolButton>
        )}
      </div>
    </figure>
  );
}

/**
 * Botão só com ícone (traço de 1,5), 44 px, com o nome no `aria-label` e no `title`.
 * Ligado (rodar sozinho): ícone e contorno âmbar, `aria-pressed`.
 */
function ToolButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="border-night-line-strong text-night-soft hover:text-night-text hover:border-night-soft aria-pressed:text-amber aria-pressed:border-amber/70 focus-visible:outline-night-text bg-night/70 grid size-11 place-items-center rounded-full border backdrop-blur-sm transition-colors outline-offset-3 focus-visible:outline-2 [&>svg]:size-[18px] [&>svg]:stroke-[1.5]"
    >
      {children}
    </button>
  );
}
