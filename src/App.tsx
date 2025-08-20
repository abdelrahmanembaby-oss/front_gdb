import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import Session from "./pages/Session";

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Session />} />
        <Route path="/session/:id" element={<Session />} />
      </Routes>
    </Router>
  );
}

export default App;
