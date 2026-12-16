import { cn } from "cn";

// Logótipo em texto, igual ao da página inicial (home.module.css, .logo):
// «HABINOX®» em Fraunces, espaçado, com o ® no acento. Usado em todos os cabeçalhos.
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "text-night-text font-serif text-base font-semibold tracking-[0.14em] whitespace-nowrap sm:text-[1.2rem] sm:tracking-[0.2em]",
        className,
      )}
    >
      HABINOX
      <sup className="text-amber ml-[0.15em] align-[0.9em] text-[0.5em] tracking-normal">®</sup>
    </span>
  );
}
