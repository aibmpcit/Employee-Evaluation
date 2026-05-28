import React from "react";
import ReactDOM from "react-dom/client";
import { Toaster } from "sonner";

import { ThemeProvider } from "@/components/theme/theme-provider";
import App from "./App";
import "./styles/globals.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <App />
      <Toaster richColors />
    </ThemeProvider>
  </React.StrictMode>,
);
