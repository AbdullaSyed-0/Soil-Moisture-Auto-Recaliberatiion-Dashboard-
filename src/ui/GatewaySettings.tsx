import React, { useEffect, useState } from 'react';
import { api } from '../data/telemetry';

/** Each case tells the drift engine which evidence it may trust. Ids match server/drift_engine.js. */
const CASES = [
  { id: 'outdoor_similar', label: 'Outdoor, similar soil', detail: 'Compares neighbours, checks NASA and corrects automatically.' },
  { id: 'outdoor_distinct', label: 'Outdoor, different soils', detail: 'Compares neighbours but only raises alerts.' },
  { id: 'lab_same_soil', label: 'Lab, same soil', detail: 'Compares neighbours and corrects automatically. Ignores weather.' },
  { id: 'lab_diff_soil', label: 'Lab, different soils', detail: 'Neighbours can’t be compared, so nothing is corrected.' },
  { id: 'transported', label: 'Transported soil samples', detail: 'No neighbours or weather, so nothing is corrected.' },
  { id: 'injected_fault', label: 'Deliberate fault test', detail: 'Compares neighbours and corrects automatically. Ignores weather.' },
];

export const GatewaySettings: React.FC = () => {
  const [caseId, setCaseId] = useState('');
  const [address, setAddress] = useState(() => api.getConfig().baseUrl);
  const [message, setMessage] = useState('');

  const load = async () => {
    const result = await api.fetchDriftConfig();
    const current = result.config?.experimentCase;
    setCaseId(result.success && typeof current === 'string' ? current : '');
    return result.success;
  };

  useEffect(() => {
    let active = true;
    void api.fetchDriftConfig().then((result) => {
      if (active && result.success) setCaseId(result.config?.experimentCase ?? '');
    });
    return () => {
      active = false;
    };
  }, []);

  const changeCase = async (next: string) => {
    const previous = caseId;
    setCaseId(next);
    const result = await api.updateDriftConfig({ experimentCase: next });
    if (!result.success) setCaseId(previous);
    setMessage(result.success ? 'Experiment changed on the gateway.' : 'Couldn’t change the experiment. Check that the gateway is running.');
  };

  const connect = async (event: React.FormEvent) => {
    event.preventDefault();
    api.updateConfig({ baseUrl: address.trim().replace(/\/+$/, '') });
    setMessage('Connecting');
    setMessage((await load()) ? 'Connected to the gateway.' : 'No gateway answered at that address.');
  };

  return (
    <section className="panel">
      <h2>Gateway settings</h2>
      <p>{CASES.find(({ id }) => id === caseId)?.detail ?? 'Connect a gateway to choose how the engine judges drift.'}</p>
      <div className="settings">
        <label className="field-control">
          Experiment
          <select value={caseId} disabled={!caseId} onChange={(event) => changeCase(event.target.value)}>
            {!caseId && <option value="">Not connected</option>}
            {CASES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <form onSubmit={connect}>
          <label className="field-control">
            Gateway address
            <input type="url" required value={address} onChange={(event) => setAddress(event.target.value)} />
          </label>
          <button type="submit" className="button">Connect</button>
        </form>
      </div>
      <p className="settings__message" role="status">{message}</p>
    </section>
  );
};
