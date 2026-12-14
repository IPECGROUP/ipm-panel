// src/main.jsx
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AuthProvider } from "./components/AuthProvider.jsx";
import "./index.css";          // 👈 این خط مهمه

// Keep only the opaque push ID across the existing login redirect.
const notificationId = new URLSearchParams(window.location.search).get("ipsNotification");
if (notificationId && /^\d+$/.test(notificationId)) {
  try { sessionStorage.setItem("ipsNotification", notificationId); } catch { /* storage disabled */ }
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
