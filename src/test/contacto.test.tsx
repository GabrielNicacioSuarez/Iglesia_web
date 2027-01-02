import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { Contact } from "@/site/Pages";

const insert = vi.fn();
vi.mock("@/lib/db", async (original) => ({
  ...(await original<typeof import("@/lib/db")>()),
  db: { from: () => ({ insert, select: () => Promise.resolve({ data: [], error: null }) }) },
}));

const fill = (consent = true) => {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Contact /></MemoryRouter></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana" } });
  fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "ana@x.pe" } });
  fireEvent.change(screen.getByLabelText("Mensaje"), { target: { value: "Hola" } });
  if (consent) fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
};

describe("formulario de contacto", () => {
  beforeEach(() => { insert.mockReset(); });
  it("no envía sin consentimiento", () => {
    fill(false);
    expect(insert).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("consentimiento");
  });
  it("envía y confirma", async () => {
    insert.mockResolvedValue({ error: null });
    fill();
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Mensaje enviado"));
    expect(insert).toHaveBeenCalledWith({ name: "Ana", email: "ana@x.pe", message: "Hola" });
  });
  it("si se cae la red avisa y el botón vuelve a funcionar", async () => {
    insert.mockRejectedValue(new TypeError("fetch failed"));
    fill();
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("conexión"));
    expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeEnabled();
  });
});
