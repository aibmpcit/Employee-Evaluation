import { BrowserRouter } from "react-router-dom";

import { AuthBootstrap } from "@/app/auth-bootstrap";
import { AppRouter } from "@/app/router";

export default function App() {
  return (
    <BrowserRouter>
      <AuthBootstrap />
      <AppRouter />
    </BrowserRouter>
  );
}
