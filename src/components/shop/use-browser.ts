"use client";

/** Leituras do browser sem efeitos (no servidor dão sempre false). */
import { useSyncExternalStore } from "react";

let webglCache: boolean | null = null;
function hasWebgl() {
  if (webglCache === null) {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    webglCache = Boolean(context);
    // Liberta o contexto de teste (o Safari no telemóvel limita os contextos abertos).
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webglCache;
}
const never = () => () => {};
const no = () => false;

/** O browser desenha WebGL (sem ele, não há vista 3D). Só testa quando `wanted`. */
export function useWebgl(wanted: boolean) {
  return useSyncExternalStore(never, wanted ? hasWebgl : no, no);
}

const REDUCED = "(prefers-reduced-motion: reduce)";
/** O cliente pediu menos movimento no sistema. */
export function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const query = matchMedia(REDUCED);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => matchMedia(REDUCED).matches,
    no,
  );
}

const COARSE = "(pointer: coarse)";
/** O ponteiro principal é o dedo (ecrã tátil). */
export function useCoarsePointer() {
  return useSyncExternalStore(
    (onChange) => {
      const query = matchMedia(COARSE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => matchMedia(COARSE).matches,
    no,
  );
}

/** Este elemento está em ecrã inteiro. */
export function useFullscreen(element: () => Element | null) {
  return useSyncExternalStore(
    (onChange) => {
      document.addEventListener("fullscreenchange", onChange);
      return () => document.removeEventListener("fullscreenchange", onChange);
    },
    () => document.fullscreenElement !== null && document.fullscreenElement === element(),
    no,
  );
}

/** O browser deixa pôr elementos em ecrã inteiro (o Safari do iPhone não deixa). */
export function useFullscreenEnabled() {
  return useSyncExternalStore(never, () => document.fullscreenEnabled, no);
}
