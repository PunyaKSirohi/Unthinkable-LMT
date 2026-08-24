import React, { useState, useEffect } from 'react';
import { api } from '../../api/client';
import type { RateCard, InterZoneRate, Zone } from '../../api/types';
import { Modal } from '../../components/Modal';
import { DollarSign, Plus, ArrowRightLeft } from 'lucide-react';

export const AdminRateCardsPage: React.FC = () => {
  const [intraRates, setIntraRates] = useState<RateCard[]>([]);
  const [interRates, setInterRates] = useState<InterZoneRate[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'INTRA' | 'INTER'>('INTRA');

  const [isIntraModalOpen, setIsIntraModalOpen] = useState(false);
  const [intraZoneId, setIntraZoneId] = useState('');
  const [intraOrderType, setIntraOrderType] = useState<'B2B' | 'B2C'>('B2C');
  const [intraBaseCharge, setIntraBaseCharge] = useState('30.00');
  const [intraBaseWeightKg, setIntraBaseWeightKg] = useState('0.500');
  const [intraPerKgRate, setIntraPerKgRate] = useState('10.00');
  const [intraMinCharge] = useState('30.00');
  const [intraEffectiveFrom, setIntraEffectiveFrom] = useState(() => new Date().toISOString().split('T')[0]);
  const [intraLoading, setIntraLoading] = useState(false);
  const [intraError, setIntraError] = useState<string | null>(null);

  const [isInterModalOpen, setIsInterModalOpen] = useState(false);
  const [interOriginZoneId, setInterOriginZoneId] = useState('');
  const [interDestZoneId, setInterDestZoneId] = useState('');
  const [interOrderType, setInterOrderType] = useState<'B2B' | 'B2C'>('B2C');
  const [interBaseCharge, setInterBaseCharge] = useState('45.00');
  const [interBaseWeightKg] = useState('0.500');
  const [interPerKgRate, setInterPerKgRate] = useState('15.00');
  const [interMinCharge] = useState('45.00');
  const [interEffectiveFrom, setInterEffectiveFrom] = useState(() => new Date().toISOString().split('T')[0]);
  const [interLoading, setInterLoading] = useState(false);
  const [interError, setInterError] = useState<string | null>(null);

  const fetchRatesData = async () => {
    setLoading(true);
    try {
      const [ratesRes, zonesRes] = await Promise.all([api.getRateCards(), api.getZones()]);
      setIntraRates(ratesRes.intra_zone_rates || []);
      setInterRates(ratesRes.inter_zone_rates || []);
      setZones(zonesRes);
      if (zonesRes.length > 0 && !intraZoneId) {
        setIntraZoneId(zonesRes[0].id);
        setInterOriginZoneId(zonesRes[0].id);
        if (zonesRes.length > 1) setInterDestZoneId(zonesRes[1].id);
      }
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void fetchRatesData(); }, []);

  const handleCreateIntra = async (e: React.FormEvent) => {
    e.preventDefault();
    setIntraLoading(true); setIntraError(null);
    try {
      await api.createIntraZoneRate({
        zone_id: intraZoneId, order_type: intraOrderType,
        base_charge: parseFloat(intraBaseCharge), base_weight_kg: parseFloat(intraBaseWeightKg),
        per_kg_rate: parseFloat(intraPerKgRate), min_charge: parseFloat(intraMinCharge),
        effective_from: intraEffectiveFrom,
      });
      setIsIntraModalOpen(false); await fetchRatesData();
    } catch (err: any) {
      setIntraError(err?.error?.message || 'Failed to create intra-zone rate card.');
    } finally {
      setIntraLoading(false);
    }
  };

  const handleCreateInter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (interOriginZoneId === interDestZoneId) {
      setInterError('Origin and destination zones must be distinct for inter-zone rate cards.'); return;
    }
    setInterLoading(true); setInterError(null);
    try {
      await api.createInterZoneRate({
        origin_zone_id: interOriginZoneId, destination_zone_id: interDestZoneId, order_type: interOrderType,
        base_charge: parseFloat(interBaseCharge), base_weight_kg: parseFloat(interBaseWeightKg),
        per_kg_rate: parseFloat(interPerKgRate), min_charge: parseFloat(interMinCharge),
        effective_from: interEffectiveFrom,
      });
      setIsInterModalOpen(false); await fetchRatesData();
    } catch (err: any) {
      setInterError(err?.error?.message || 'Failed to create inter-zone rate card.');
    } finally {
      setInterLoading(false);
    }
  };

  const handleMirrorInter = async (id: string) => {
    try {
      await api.mirrorInterZoneRate(id); await fetchRatesData();
    } catch (err: any) {
      alert(err?.error?.message || 'Failed to mirror rate card.');
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-400">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-mono">Loading pricing rate cards...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-10 flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <DollarSign className="w-8 h-8 text-emerald-400" /> Rate Cards & Slab Pricing Architecture
          </h1>
          <p className="text-base text-slate-400 mt-1">Append-only, date-versioned intra-zone and inter-zone slab pricing.</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setIsIntraModalOpen(true)} className="btn btn-primary font-bold">
            <Plus className="w-4 h-4" /> New Intra-Zone Rate
          </button>
          <button onClick={() => setIsInterModalOpen(true)} className="btn btn-secondary font-bold">
            <Plus className="w-4 h-4 text-cyan-400" /> New Inter-Zone Rate
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 border-b border-white/10 pb-4">
        <button onClick={() => setActiveTab('INTRA')} className={`px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer ${activeTab === 'INTRA' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
          Intra-Zone Rate Cards ({intraRates.length})
        </button>
        <button onClick={() => setActiveTab('INTER')} className={`px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer ${activeTab === 'INTER' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
          Inter-Zone Directional Rates ({interRates.length})
        </button>
      </div>

      {activeTab === 'INTRA' ? (
        <div className="table-container bg-[#121824]">
          <table className="data-table">
            <thead>
              <tr>
                <th>Zone</th><th>Order Type</th><th>Base Charge (₹)</th><th>Base Weight (Kg)</th><th>Per Kg Rate (₹)</th><th>Min Charge (₹)</th><th>Effective From</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {intraRates.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="font-bold text-white text-xs">{r.zone_name}</div>
                    <div className="text-[10px] text-cyan-300 font-mono">{r.zone_code}</div>
                  </td>
                  <td><span className="text-xs px-2 py-0.5 rounded bg-white/5 font-mono font-bold text-slate-200">{r.order_type}</span></td>
                  <td className="font-mono font-bold text-white text-xs">₹{Number(r.base_charge).toFixed(2)}</td>
                  <td className="font-mono text-xs text-slate-300">{Number(r.base_weight_kg).toFixed(3)} kg</td>
                  <td className="font-mono font-bold text-emerald-400 text-xs">₹{Number(r.per_kg_rate).toFixed(2)} / kg</td>
                  <td className="font-mono text-xs text-slate-300">₹{Number(r.min_charge).toFixed(2)}</td>
                  <td className="font-mono text-xs text-slate-400">{r.effective_from}</td>
                  <td><span className="badge-active">ACTIVE</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="table-container bg-[#121824]">
          <table className="data-table">
            <thead>
              <tr>
                <th>Directional Zone Pair</th><th>Type</th><th>Base Charge (₹)</th><th>Base Weight (Kg)</th><th>Per Kg Rate (₹)</th><th>Effective From</th><th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {interRates.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="flex items-center gap-2 font-mono font-bold text-xs">
                      <span className="text-indigo-300">{r.origin_zone_name} ({r.origin_zone_code})</span>
                      <span className="text-slate-500">→</span>
                      <span className="text-cyan-300">{r.destination_zone_name} ({r.destination_zone_code})</span>
                    </div>
                  </td>
                  <td><span className="text-xs px-2 py-0.5 rounded bg-white/5 font-mono font-bold text-slate-200">{r.order_type}</span></td>
                  <td className="font-mono font-bold text-white text-xs">₹{Number(r.base_charge).toFixed(2)}</td>
                  <td className="font-mono text-xs text-slate-300">{Number(r.base_weight_kg).toFixed(3)} kg</td>
                  <td className="font-mono font-bold text-emerald-400 text-xs">₹{Number(r.per_kg_rate).toFixed(2)} / kg</td>
                  <td className="font-mono text-xs text-slate-400">{r.effective_from}</td>
                  <td className="text-right">
                    <button onClick={() => handleMirrorInter(r.id)} title="Mirror Rate to Reverse Direction" className="btn btn-secondary btn-sm py-1 px-2.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-950/40">
                      <ArrowRightLeft className="w-3.5 h-3.5" /> Mirror Reverse
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={isIntraModalOpen} onClose={() => setIsIntraModalOpen(false)} title="Create Versioned Intra-Zone Rate Card">
        <form onSubmit={handleCreateIntra} className="flex flex-col gap-4">
          {intraError && <div className="p-3 rounded bg-rose-950/50 border border-rose-500/30 text-rose-300 text-xs">{intraError}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Zone</label>
              <select required value={intraZoneId} onChange={(e) => setIntraZoneId(e.target.value)} className="form-select font-semibold">
                {zones.map((z) => (<option key={z.id} value={z.id}>{z.name} ({z.code})</option>))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Order Type</label>
              <select value={intraOrderType} onChange={(e) => setIntraOrderType(e.target.value as 'B2B' | 'B2C')} className="form-select font-semibold">
                <option value="B2C">B2C</option><option value="B2B">B2B</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Base Charge (₹)</label>
              <input type="number" step="0.5" required value={intraBaseCharge} onChange={(e) => setIntraBaseCharge(e.target.value)} className="form-input font-mono" />
            </div>
            <div className="form-group">
              <label className="form-label">Base Weight Included (kg)</label>
              <input type="number" step="0.1" required value={intraBaseWeightKg} onChange={(e) => setIntraBaseWeightKg(e.target.value)} className="form-input font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Per Additional Kg Rate (₹)</label>
              <input type="number" step="0.5" required value={intraPerKgRate} onChange={(e) => setIntraPerKgRate(e.target.value)} className="form-input font-mono" />
            </div>
            <div className="form-group">
              <label className="form-label">Effective From Date</label>
              <input type="date" required value={intraEffectiveFrom} onChange={(e) => setIntraEffectiveFrom(e.target.value)} className="form-input font-mono" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsIntraModalOpen(false)} className="btn btn-secondary btn-sm">Cancel</button>
            <button type="submit" disabled={intraLoading} className="btn btn-primary btn-sm font-bold">{intraLoading ? 'Creating...' : 'Save Rate Card'}</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isInterModalOpen} onClose={() => setIsInterModalOpen(false)} title="Create Directional Inter-Zone Rate Card">
        <form onSubmit={handleCreateInter} className="flex flex-col gap-4">
          {interError && <div className="p-3 rounded bg-rose-950/50 border border-rose-500/30 text-rose-300 text-xs">{interError}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Origin Zone</label>
              <select required value={interOriginZoneId} onChange={(e) => setInterOriginZoneId(e.target.value)} className="form-select font-semibold">
                {zones.map((z) => (<option key={z.id} value={z.id}>{z.name} ({z.code})</option>))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Destination Zone</label>
              <select required value={interDestZoneId} onChange={(e) => setInterDestZoneId(e.target.value)} className="form-select font-semibold">
                {zones.map((z) => (<option key={z.id} value={z.id}>{z.name} ({z.code})</option>))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="form-group">
              <label className="form-label">Order Type</label>
              <select value={interOrderType} onChange={(e) => setInterOrderType(e.target.value as 'B2B' | 'B2C')} className="form-select font-semibold">
                <option value="B2C">B2C</option><option value="B2B">B2B</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Base Charge (₹)</label>
              <input type="number" step="0.5" required value={interBaseCharge} onChange={(e) => setInterBaseCharge(e.target.value)} className="form-input font-mono" />
            </div>
            <div className="form-group">
              <label className="form-label">Per Kg Rate (₹)</label>
              <input type="number" step="0.5" required value={interPerKgRate} onChange={(e) => setInterPerKgRate(e.target.value)} className="form-input font-mono" />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Effective From Date</label>
            <input type="date" required value={interEffectiveFrom} onChange={(e) => setInterEffectiveFrom(e.target.value)} className="form-input font-mono" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsInterModalOpen(false)} className="btn btn-secondary btn-sm">Cancel</button>
            <button type="submit" disabled={interLoading} className="btn btn-primary btn-sm font-bold">{interLoading ? 'Creating...' : 'Save Directional Rate'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};