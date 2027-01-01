import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import Layout from "./site/Layout";
import Home from "./site/Home";
import { About, Blog, Contact, CustomPage, Downloads, Events, Ministries, Ministry, NotFound, Post } from "./site/Pages";

import Privacy from "./site/Privacy";

const Panel = lazy(() => import("./panel/Panel"));
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } });

const App = () => (
  <QueryClientProvider client={queryClient}>
    <Toaster position="top-center" richColors />
    <BrowserRouter>
      <Suspense fallback={<p className="auth">Cargando…</p>}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/quienes-somos" element={<About />} />
            <Route path="/ministerios" element={<Ministries />} />
            <Route path="/ministerios/:slug" element={<Ministry />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<Post />} />
            <Route path="/eventos" element={<Events />} />
            <Route path="/descargas" element={<Downloads />} />
            <Route path="/contacto" element={<Contact />} />
            <Route path="/privacidad" element={<Privacy />} />
            <Route path="/p/:slug" element={<CustomPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="/panel/*" element={<Panel />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </QueryClientProvider>
);

export default App;
