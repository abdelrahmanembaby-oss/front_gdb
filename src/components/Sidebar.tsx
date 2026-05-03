import { Link } from "react-router-dom";

const Sidebar = () => {
  return (
    <div className="w-64 bg-gray-100 p-5 border-r border-gray-200 space-y-6">
      <h3 className="text-lg font-semibold">New Prompt</h3>

      {/* History Items */}
      <p className="text-sm text-gray-600">History</p>
      <div className="space-y-3">
        <div className="bg-white p-3 rounded-md shadow-sm border text-sm">
          📎 Intersect the attached Raster Files
        </div>
        <div className="bg-white p-3 rounded-md shadow-sm border text-sm">
          🌥️ Process Cloud Masking
        </div>
        <div className="bg-white p-3 rounded-md shadow-sm border text-sm">
          🗺️ Map Matching
        </div>
      </div>

      <hr className="my-5" />

      {/* Research Tools */}
      <p className="text-sm text-gray-600">🔧 Research Tools</p>
      <div className="space-y-3">
        <div className="bg-white p-3 rounded-md shadow-sm border text-sm">
          📄 Extractor
        </div>
        <div className="bg-white p-3 rounded-md shadow-sm border text-sm">
          📘 Reader
        </div>
        <div className="bg-white p-3 rounded-md shadow-sm border text-sm">
          🖼️ Map Chat
        </div>
        <div className="bg-white p-3 rounded-md shadow-sm border text-sm flex items-center justify-between">
          <span>🌐 Map Generator</span>
          <span className="text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">BETA</span>
        </div>
        <Link to="/earth-explorer" className="block bg-white p-3 rounded-md shadow-sm border text-sm hover:bg-gray-50">
          🌍 Earth Explorer
        </Link>
        <Link to="/osm-explorer" className="block bg-white p-3 rounded-md shadow-sm border text-sm hover:bg-gray-50">
          🗺️ OSM Downloader
        </Link>
        <div className="bg-white p-3 rounded-md shadow-sm border text-sm">
          🧪 More Beta Tools
        </div>
      </div>
    </div>
  );
};

export default Sidebar;
