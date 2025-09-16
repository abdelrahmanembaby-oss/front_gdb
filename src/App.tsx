import { Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import LoginModal from "./components/Login";
import { SSEProvider } from "./context/SSEProvider";
import ToolCodes from "./pages/PythonToolCodes";
import Session from "./pages/Session";

const App = () => {
  return (
    <>
      <Suspense fallback={<div>Loading...</div>}>
        <Routes>
          <Route
            path="/"
            element={
              <SSEProvider>
                <Session />
              </SSEProvider>
            }
          />
          <Route path="/session" element={<Navigate to="/" replace />} />
          <Route
            path="/session/:id"
            element={
              <SSEProvider>
                <Session />
              </SSEProvider>
            }
          />
          <Route
            path="/tool-codes"
            element={
              <SSEProvider>
                <ToolCodes />
              </SSEProvider>
            }
          />
        </Routes>
      </Suspense>
      <LoginModal />
    </>
  );
};

export default App;
