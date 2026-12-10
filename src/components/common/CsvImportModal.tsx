import React, { useState } from 'react';
import { exportDatasetToCsv, parseCanonicalCsv } from '../../services/csvParser';
import type { CanonicalTelemetry } from '../../types/telemetry';
import { generateMockTelemetryDataset } from '../../services/mockDataGenerator';
import { Download, FileUp, Upload, X } from 'lucide-react';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDataLoaded: (data: CanonicalTelemetry[]) => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  onDataLoaded,
}) => {
  const [csvText, setCsvText] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedCount, setParsedCount] = useState<number | null>(null);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setCsvText(content);
      validateContent(content);
    };
    reader.readAsText(file);
  };

  const validateContent = (text: string) => {
    setParseError(null);
    setParsedCount(null);
    const result = parseCanonicalCsv(text);
    if (!result.success) {
      setParseError(result.error || 'Failed to parse CSV');
    } else {
      setParsedCount(result.data.length);
    }
  };

  const handleApply = () => {
    const result = parseCanonicalCsv(csvText);
    if (result.success && result.data.length > 0) {
      onDataLoaded(result.data);
      onClose();
    } else {
      setParseError(result.error || 'Cannot apply invalid dataset');
    }
  };

  const handleDownloadSample = () => {
    const sampleData = generateMockTelemetryDataset('gradual');
    const csvString = exportDatasetToCsv(sampleData);
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'canonical_soil_telemetry_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      width: '100vw',
      height: '100vh',
      background: 'rgba(31, 52, 69, 0.6)',
      backdropFilter: 'blur(3px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10000,
      padding: '1rem',
    }}>
      <div className="card" style={{
        maxWidth: '650px',
        width: '100%',
        padding: '1.75rem',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-sand-gray)',
        borderRadius: '20px',
        boxShadow: 'var(--shadow-lg)',
        maxHeight: '90vh',
        overflowY: 'auto',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--border-sand-gray)', paddingBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileUp size={20} color="var(--indigo-peer)" />
            <h3 style={{ fontSize: '1.1rem', color: 'var(--navy-dark)', margin: 0 }}>
              Import Canonical Telemetry CSV
            </h3>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
            <X size={20} />
          </button>
        </div>

        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1rem', lineHeight: 1.4 }}>
          Upload offline laboratory validation datasets or field experimental runs. The CSV must match the <strong>SoilSync Canonical Schema</strong> (e.g. <code>timestamp_utc</code>, <code>raw_adc</code>, <code>initial_moisture_vwc</code>, <code>corrected_moisture_vwc</code>).
        </p>

        {/* Upload Controls */}
        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <label style={{
            background: 'var(--leaf-green-calibrated)',
            color: '#fff',
            padding: '0.5rem 1rem',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '0.8rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}>
            <Upload size={16} />
            Select CSV File
            <input type="file" accept=".csv" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>

          <button
            onClick={handleDownloadSample}
            style={{
              background: 'var(--bg-card-subtle)',
              border: '1px solid var(--border-sand-dark)',
              color: 'var(--navy-dark)',
              padding: '0.5rem 1rem',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '0.8rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Download size={16} />
            Download Canonical Template
          </button>
        </div>

        {/* CSV Textarea */}
        <div style={{ marginBottom: '1rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--navy-dark)', marginBottom: '4px' }}>
            Or Paste Raw CSV Text:
          </div>
          <textarea
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              validateContent(e.target.value);
            }}
            placeholder="timestamp_utc,node_id,zigbee_role,raw_adc,initial_moisture_vwc,corrected_moisture_vwc..."
            style={{
              width: '100%',
              height: '140px',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.75rem',
              padding: '0.5rem',
              borderRadius: '6px',
              border: '1px solid var(--border-sand-gray)',
              background: 'var(--bg-sand)',
              resize: 'vertical',
            }}
          />
        </div>

        {/* Validation Status */}
        {parseError && (
          <div style={{
            background: 'var(--earth-red-light)',
            color: 'var(--earth-red-alert)',
            padding: '0.5rem 0.75rem',
            borderRadius: '6px',
            fontSize: '0.75rem',
            marginBottom: '1rem',
          }}>
            <strong>Error:</strong> {parseError}
          </div>
        )}

        {parsedCount !== null && (
          <div style={{
            background: 'var(--leaf-green-light)',
            color: 'var(--leaf-green-calibrated)',
            padding: '0.5rem 0.75rem',
            borderRadius: '6px',
            fontSize: '0.75rem',
            marginBottom: '1rem',
          }}>
            ✓ Validated {parsedCount} canonical telemetry records ready for dashboard ingestion.
          </div>
        )}

        {/* Modal Actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border-sand-gray)', paddingTop: '1rem' }}>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: '1px solid var(--border-sand-gray)',
              padding: '0.45rem 0.9rem',
              borderRadius: '5px',
              fontSize: '0.8rem',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            disabled={parsedCount === null || parsedCount === 0}
            style={{
              background: parsedCount && parsedCount > 0 ? 'var(--leaf-green-calibrated)' : 'var(--border-sand-dark)',
              color: '#fff',
              border: 'none',
              padding: '0.45rem 1.25rem',
              borderRadius: '5px',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: parsedCount && parsedCount > 0 ? 'pointer' : 'not-allowed',
            }}
          >
            Load Dataset into Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
