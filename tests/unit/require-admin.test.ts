import { beforeEach, describe, expect, it, vi } from "vitest";

// requireAdmin sem Next nem Better Auth: redirect e notFound lançam, como no Next.
const getSessionMock = vi.fn();
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/server/auth/auth", () => ({
  auth: { api: { getSession: () => getSessionMock() } },
}));

const { requireAdmin } = await import("@/server/auth/session");

beforeEach(() => getSessionMock.mockReset());

describe("requireAdmin", () => {
  it("sem sessão leva ao login na língua pedida e volta à página", async () => {
    getSessionMock.mockResolvedValue(null);
    await expect(requireAdmin("/en/pre-visualizar/abc", "en")).rejects.toThrow(
      "redirect:/en?next=%2Fen%2Fpre-visualizar%2Fabc#entrar",
    );
  });

  it("sem língua usa a língua por omissão (backoffice)", async () => {
    getSessionMock.mockResolvedValue(null);
    await expect(requireAdmin()).rejects.toThrow("redirect:/pt?next=%2Fadmin#entrar");
  });

  it("quem não é admin recebe 404", async () => {
    getSessionMock.mockResolvedValue({ user: { role: "cliente" } });
    await expect(requireAdmin("/en/x", "en")).rejects.toThrow("notFound");
  });

  it("o admin passa", async () => {
    getSessionMock.mockResolvedValue({ user: { role: "admin" } });
    await expect(requireAdmin("/en/x", "en")).resolves.toEqual({ user: { role: "admin" } });
  });
});
