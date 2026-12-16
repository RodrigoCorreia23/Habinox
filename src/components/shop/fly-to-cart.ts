/**
 * Depois de adicionar ao carrinho: uma miniatura do produto (ou um ponto âmbar,
 * sem fotografia) sai do botão e voa em arco até ao carrinho do cabeçalho, e o
 * contador dá um salto ao chegar. Com movimento reduzido, só o salto (sem voo).
 * O carrinho do cabeçalho marca-se com `data-cart-target`; o número com `data-cart-count`.
 * Se o cabeçalho já saiu do ecrã (página descida), aparece uma cópia do carrinho no
 * canto de cima, no mesmo sítio, que recebe a miniatura e leva ao carrinho se se
 * carregar nela; fica uns segundos (mais, enquanto tiver o rato em cima).
 */
const FLY_MS = 1500;
/** Quanto tempo a cópia do carrinho fica no ecrã depois de a miniatura chegar. */
const CHIP_MS = 4000;

/** Cópia do carrinho do cabeçalho, presa ao topo do ecrã; leva ao carrinho. */
function floatingCart(target: HTMLElement, count: number) {
  const rect = target.getBoundingClientRect();
  const chip = target.cloneNode(true) as HTMLElement;
  // O cabeçalho pode ainda não ter o número novo (chega com a revalidação): usa o do servidor.
  let badge = chip.querySelector<HTMLElement>("[data-cart-count]");
  if (!badge) {
    badge = document.createElement("span");
    badge.setAttribute("data-cart-count", "");
    badge.className =
      "bg-amber text-on-amber inline-block min-w-5 rounded-full px-1.5 text-center font-mono text-xs leading-5";
    chip.append(badge);
  }
  badge.textContent = String(count);
  chip.removeAttribute("data-cart-target");
  // Para o rato e o dedo; no teclado e nos leitores de ecrã fica a ligação do cabeçalho
  // e o «Ver carrinho» que aparece junto do botão.
  chip.removeAttribute("aria-label");
  chip.setAttribute("aria-hidden", "true");
  chip.tabIndex = -1;
  chip.className = `${target.className} bg-night border-night-line text-night-text hover:border-amber fixed top-4 z-[99] cursor-pointer rounded-full border px-4 transition-colors`;
  // A ligação do cabeçalho navega sem recarregar a página (é a do Next).
  chip.addEventListener("click", (event) => {
    event.preventDefault();
    chip.remove();
    target.click();
  });
  chip.style.left = `${rect.left - 17}px`;
  document.body.append(chip);
  chip.animate([{ opacity: 0, transform: "translateY(-12px)" }, { opacity: 1 }], {
    duration: 250,
    easing: "ease-out",
  });
  return chip;
}

function bump(target: Element) {
  const badge = target.querySelector("[data-cart-count]") ?? target;
  badge.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.35)" }, { transform: "scale(1)" }],
    { duration: 420, easing: "cubic-bezier(.34,1.56,.64,1)" },
  );
}

export function flyToCart(from: HTMLElement, image: string | null, count: number) {
  const header = document.querySelector<HTMLElement>("[data-cart-target]");
  if (!header) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const headerRect = header.getBoundingClientRect();
  const hidden = headerRect.bottom < 8 || headerRect.top > innerHeight;
  // Com movimento reduzido e o cabeçalho à vista, só o salto do contador.
  if (reduced && !hidden) {
    bump(header);
    return;
  }
  const chip = hidden ? floatingCart(header, count) : null;
  const target = chip ?? header;
  const leave = () => {
    if (!chip) return;
    let timer = 0;
    const fade = () => {
      if (chip.matches(":hover")) return;
      const out = chip.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 300,
        fill: "forwards",
      });
      out.onfinish = () => chip.remove();
    };
    timer = window.setTimeout(fade, CHIP_MS);
    // Com o rato em cima não desaparece; ao sair, ainda fica um momento.
    chip.addEventListener("mouseleave", () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(fade, 1200);
    });
  };
  if (reduced) {
    bump(target);
    leave();
    return;
  }

  const start = from.getBoundingClientRect();
  const end = (target.querySelector("[data-cart-count]") ?? target).getBoundingClientRect();
  const size = image ? 72 : 20;
  const flyer = document.createElement(image ? "img" : "span");
  if (flyer instanceof HTMLImageElement && image) {
    flyer.src = image;
    flyer.alt = "";
    flyer.className = "object-cover";
  }
  flyer.setAttribute("aria-hidden", "true");
  flyer.className += " bg-amber pointer-events-none fixed top-0 left-0 z-[100]";
  if (!image) flyer.className += " rounded-full";
  Object.assign(flyer.style, { width: `${size}px`, height: `${size}px` });
  document.body.append(flyer);

  const x0 = start.left + start.width / 2 - size / 2;
  const y0 = start.top + start.height / 2 - size / 2;
  const x1 = end.left + end.width / 2 - size / 2;
  const y1 = end.top + end.height / 2 - size / 2;
  // Arco: o ponto do meio fica acima da linha reta entre o botão e o carrinho.
  const xm = x0 + (x1 - x0) * 0.4;
  const ym = Math.min(y0, y1) - 120;
  const endScale = 14 / size;

  const animation = flyer.animate(
    [
      { transform: `translate(${x0}px, ${y0}px) scale(0.6)`, opacity: 0 },
      { transform: `translate(${x0}px, ${y0 - 24}px) scale(1)`, opacity: 1, offset: 0.12 },
      { transform: `translate(${xm}px, ${ym}px) scale(0.7)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${x1}px, ${y1}px) scale(${endScale})`, opacity: 0.9 },
    ],
    { duration: FLY_MS, easing: "cubic-bezier(.45,0,.25,1)", fill: "forwards" },
  );
  animation.onfinish = () => {
    flyer.remove();
    bump(target);
    leave();
  };
  animation.oncancel = () => {
    flyer.remove();
    chip?.remove();
  };
}
