import React, { useEffect, useMemo, useState } from 'react';
import type { CanonicalTelemetry, DriftType } from './types/telemetry';
import { generateMockTelemetryDataset } from './services/mockDataGenerator';
import { Header } from './components/layout/Header';
import type { NavPage } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { HomeView } from './views/HomeView';
import { NodesView } from './views/NodesView';
import { LiveTelemetryView } from './views/LiveTelemetryView';
import { AnalyticsView } from './views/AnalyticsView';
import { VisualsView } from './views/VisualsView';
import { DriftEventsView } from './views/DriftEventsView';
import { CsvImportModal } from './components/common/CsvImportModal';
import { ApiConfigModal } from './components/common/ApiConfigModal';
import { DEFAULT_API_CONFIG, TelemetryApiClient } from './services/apiAdapter';
import type { ApiConfig } from './services/apiAdapter';

export const App: React.FC = () => {
  // Theme State (Light vs Dark)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('soilsync_theme');
    return (saved === 'dark' || saved === 'light') ? saved : 'light';
  });

  // Current Navigation Page
  const [activePage, setActivePage] = useState<NavPage>('home');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('node-3');

  // Drift Scenario State
  const [driftScenario, setDriftScenario] = useState<DriftType>('gradual');

  // Dataset State & Pipeline Mode
  const [dataset, setDataset] = useState<CanonicalTelemetry[]>(() => generateMockTelemetryDataset('gradual'));
  const [activeMode, setActiveMode] = useState<'mock' | 'csv' | 'rest'>('mock');

  // Simulation Playback State
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(64);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Modals
  const [isCsvModalOpen, setIsCsvModalOpen] = useState<boolean>(false);
  const [isApiModalOpen, setIsApiModalOpen] = useState<boolean>(false);
  const [apiConfig, setApiConfig] = useState<ApiConfig>(DEFAULT_API_CONFIG);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('soilsync_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'));
  };

  // Re-generate dataset when drift scenario changes in mock mode
  const handleChangeDriftScenario = (scenario: DriftType) => {
    setDriftScenario(scenario);
    if (activeMode === 'mock') {
      const newDataset = generateMockTelemetryDataset(scenario);
      setDataset(newDataset);
    }
  };

  // Playback timer (runs every 1.5s in simulation mode)
  useEffect(() => {
    if (!isPlaying || activeMode !== 'mock') return;

    const interval = setInterval(() => {
      setCurrentStepIndex((prev) => {
        const maxSteps = Math.floor(dataset.length / 3) - 1;
        if (prev >= maxSteps) return 0;
        return prev + 1;
      });
    }, 1500);

    return () => clearInterval(interval);
  }, [isPlaying, dataset.length, activeMode]);

  // REST API Live Polling
  useEffect(() => {
    if (activeMode !== 'rest' || !apiConfig.useLiveStream) return;

    const client = new TelemetryApiClient(apiConfig);
    const interval = setInterval(async () => {
      const res = await client.fetchLatest();
      if (res.success && res.data.length > 0) {
        setDataset((prev) => [...prev, ...res.data]);
        setCurrentStepIndex((prev) => prev + 1);
      }
    }, apiConfig.pollingIntervalMs);

    return () => clearInterval(interval);
  }, [activeMode, apiConfig]);

  // Handle custom CSV ingestion
  const handleCsvLoaded = (importedData: CanonicalTelemetry[]) => {
    setDataset(importedData);
    setActiveMode('csv');
    setIsPlaying(false);
    setCurrentStepIndex(Math.max(0, Math.floor(importedData.length / 3) - 1));
  };

  // Handle REST API Config save
  const handleSaveApiConfig = (newConfig: ApiConfig) => {
    setApiConfig(newConfig);
    setActiveMode('rest');
    setIsPlaying(false);
  };

  // Slice dataset up to current step
  const currentDatasetSlice = useMemo(() => {
    const totalRecordsUptoNow = Math.min((currentStepIndex + 1) * 3, dataset.length);
    return dataset.slice(0, Math.max(3, totalRecordsUptoNow));
  }, [dataset, currentStepIndex]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-sand)' }}>
      {/* Sticky Top Navigation Bar / Header */}
      <Header 
        theme={theme} 
        onToggleTheme={toggleTheme} 
        activePage={activePage} 
        onNavigate={(page) => {
          setActivePage(page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }} 
      />

      {/* Main Page View Router */}
      <main style={{ flex: 1, padding: activePage === 'home' ? '1rem 3.5rem 3rem' : '2rem 3.5rem 3rem' }}>
        {/* 1. Home / Landing Page */}
        {activePage === 'home' && (
          <HomeView 
            theme={theme}
            onNavigate={(page) => {
              setActivePage(page);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }} 
          />
        )}

        {/* 2. Nodes Page (Real-Time Changes in Sensor Values & Reliability Trend) */}
        {activePage === 'nodes' && (
          <NodesView
            telemetryDataset={currentDatasetSlice}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            theme={theme}
          />
        )}

        {/* 3. Simulations Page (Drift Scenarios, Playback & Injection) */}
        {activePage === 'simulations' && (
          <div style={{ maxWidth: '1350px', margin: '0 auto' }}>
            <LiveTelemetryView
              currentDataset={dataset}
              currentStepIndex={currentStepIndex}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying(!isPlaying)}
              onStepForward={() => setCurrentStepIndex(prev => Math.min(Math.floor(dataset.length / 3) - 1, prev + 1))}
              onReset={() => setCurrentStepIndex(0)}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              driftScenario={driftScenario}
              onChangeDriftScenario={handleChangeDriftScenario}
            />
          </div>
        )}

        {/* 4. Analysis Page (Drift Analysis, Curves, Recalibration Engine) */}
        {activePage === 'analysis' && (
          <div style={{ maxWidth: '1350px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <AnalyticsView
              telemetryDataset={currentDatasetSlice}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
            />
            <DriftEventsView telemetryDataset={currentDatasetSlice} />
          </div>
        )}

        {/* 5. Visuals Page (Spatial Arrangement of Nodes & Mesh Field) */}
        {activePage === 'visuals' && (
          <VisualsView
            telemetryDataset={currentDatasetSlice}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
          />
        )}
      </main>

      {/* Footer with Clickable Navigation Links */}
      <Footer 
        theme={theme}
        onNavigate={(page) => {
          setActivePage(page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }} 
        activePage={activePage} 
      />

      {/* Modals for CSV Ingestion and REST API config */}
      <CsvImportModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        onDataLoaded={handleCsvLoaded}
      />

      <ApiConfigModal
        isOpen={isApiModalOpen}
        onClose={() => setIsApiModalOpen(false)}
        currentConfig={apiConfig}
        onSaveConfig={handleSaveApiConfig}
      />
    </div>
  );
};

export default App;
