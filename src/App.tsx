import { Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import LoginModal from "./components/Login";
import Session from "./pages/Session";

const App = () => {
  return (
    <>
      <Suspense fallback={<div>Loading...</div>}>
        <Routes>
          <Route path="/" element={<Session />} />
          <Route path="/session" element={<Navigate to="/" replace />} />
          <Route path="/session/:id" element={<Session />} />
        </Routes>
      </Suspense>
      <LoginModal />
    </>
  );
};

export default App;
