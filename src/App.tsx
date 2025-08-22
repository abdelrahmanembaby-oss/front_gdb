import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Session from "./pages/Session";
import LoginModal from "./components/Login";

const App: React.FC = () => {
  return (
    <>
      <Routes>
        <Route path="/" element={<Navigate to="/session" replace />} />
        <Route path="/session" element={<Session />} />
        <Route path="/session/:id" element={<Session />} />
      </Routes>
      <LoginModal />
    </>
  );
};

export default App;
