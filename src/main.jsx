import React from "react";
import { createRoot } from "react-dom/client";
import Chatbot from "./components/Chatbot.jsx";

const rootEl = document.getElementById("chat-widget-root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <Chatbot />
    </React.StrictMode>
  );
}

