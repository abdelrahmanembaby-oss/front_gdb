import Leftbar from "./Leftbar/Leftbar";
import MainPanel from "./MainPanel/MainPanel";

export default function Session() {
  return (
    <main className="flex h-screen w-screen overflow-hidden relative">
      <Leftbar />
      <MainPanel />
    </main>
  );
}
