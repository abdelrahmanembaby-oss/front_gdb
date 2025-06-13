import React from 'react';
import Sidebar from './components/Sidebar';
import MainContent from './components/MainContent';
import TopBar from './components/TopBar';
import InputBar from './components/InputBar';
import './index.css';

const App = () => {
  return (
    <div className="app-container flex h-screen bg-white">
      {/* Sidebar */}
      <Sidebar />

      {/* Main Panel */}
      <div className="main-panel flex flex-col flex-1 relative">
        <TopBar />
        <MainContent />
        <InputBar />
      </div>
    </div>
  );
};

export default App;
