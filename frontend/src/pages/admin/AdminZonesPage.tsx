import React, { useState, useEffect } from 'react';
import { api } from '../../api/client';
import type { Zone, ZoneAdjacency } from '../../api/types';
import { Modal } from '../../components/Modal';
import { MapPin, Plus, Network, CheckCircle2, X } from 'lucide-react';

export const AdminZonesPage: React.FC = () => {
  const [zones, setZones] = useState<Zone[]>([]);
  const [adjacencies, setAdjacencies] = useState<ZoneAdjacency[]>([]);
  const [loading, setLoading] = useState(true);

  const [isCreateZoneOpen, setIsCreateZoneOpen] = useState(false);
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneCode, setNewZoneCode] = useState('');
  const [createZoneLoading, setCreateZoneLoading] = useState(false);
  const [createZoneError, setCreateZoneError] = useState<string | null>(null);

  const [selectedZoneForPincodes, setSelectedZoneForPincodes] = useState<Zone | null>(null);
  const [isAddPincodesOpen, setIsAddPincodesOpen] = useState(false);
  const [pincodesInput, setPincodesInput] = useState('');
  const [pincodeCity, setPincodeCity] = useState('Chennai');
  const [pincodeState, setPincodeState] = useState('Tamil Nadu');
  const [addPincodesLoading, setAddPincodesLoading] = useState(false);
  const [addPincodesError, setAddPincodesError] = useState<string | null>(null);

  const [isAddAdjacencyOpen, setIsAddAdjacencyOpen] = useState(false);
  const [adjZone1, setAdjZone1] = useState('');
  const [adjZone2, setAdjZone2] = useState('');
  const [addAdjLoading, setAddAdjLoading] = useState(false);
  const [addAdjError, setAddAdjError] = useState<string | null>(null);

  const fetchZonesData = async () => {
    setLoading(true);
    try {
      const [zonesData, adjData] = await Promise.all([api.getZones(), api.getZoneAdjacencies()]);
      setZones(zonesData);
      setAdjacencies(adjData);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void fetchZonesData(); }, []);

  const handleCreateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateZoneLoading(true); setCreateZoneError(null);
    try {
      await api.createZone({ name: newZoneName, code: newZoneCode });
      setNewZoneName(''); setNewZoneCode('');
      setIsCreateZoneOpen(false);
      await fetchZonesData();
    } catch (err: any) {
      setCreateZoneError(err?.error?.message || 'Failed to create zone.');
    } finally {
      setCreateZoneLoading(false);
    }
  };

  const handleOpenAddPincodes = (zone: Zone) => {
    setSelectedZoneForPincodes(zone);
    setPincodesInput('');
    setAddPincodesError(null);
    setIsAddPincodesOpen(true);
  };

  const handleAddPincodes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedZoneForPincodes) return;
    const rawPincodes = pincodesInput.split(/[,\s\n]+/).map((p) => p.trim()).filter((p) => p.length >= 6);
    if (rawPincodes.length === 0) {
      setAddPincodesError('Please enter at least one valid 6-digit PIN code.');
      return;
    }
    setAddPincodesLoading(true); setAddPincodesError(null);
    try {
      await api.addZonePincodes(selectedZoneForPincodes.id, { pincodes: rawPincodes, city: pincodeCity, state: pincodeState });
      setIsAddPincodesOpen(false);
      await fetchZonesData();
    } catch (err: any) {
      setAddPincodesError(err?.error?.message || 'Failed to add PIN codes.');
    } finally {
      setAddPincodesLoading(false);
    }
  };

  const handleDeletePincode = async (zoneId: string, pincode: string) => {
    if (!confirm(`Are you sure you want to remove PIN ${pincode}?`)) return;
    try {
      await api.deleteZonePincode(zoneId, pincode);
      await fetchZonesData();
    } catch (err: any) {
      alert(err?.error?.message || 'Failed to remove PIN code.');
    }
  };

  const handleAddAdjacency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjZone1 || !adjZone2 || adjZone1 === adjZone2) {
      setAddAdjError('Select two distinct zones.');
      return;
    }
    setAddAdjLoading(true); setAddAdjError(null);
    try {
      await api.createZoneAdjacency({ zone_id: adjZone1, adjacent_zone_id: adjZone2 });
      setIsAddAdjacencyOpen(false);
      await fetchZonesData();
    } catch (err: any) {
      setAddAdjError(err?.error?.message || 'Failed to link adjacent zones.');
    } finally {
      setAddAdjLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-400">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-mono">Loading zones configuration...</p>
      </div>
    );
  }

  return (
    <div className="max-w-[1600px] mx-auto px-6 md:px-8 py-8 flex flex-col gap-8">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <MapPin className="w-8 h-8 text-indigo-400" /> Zone & PIN Code Architecture
          </h1>
          <p className="text-base text-slate-400 mt-1.5">Deterministic PIN code mappings and Tier-2 adjacency relations.</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setIsCreateZoneOpen(true)} className="btn btn-primary font-bold">
            <Plus className="w-4 h-4" /> Create Zone
          </button>
          <button onClick={() => setIsAddAdjacencyOpen(true)} className="btn btn-secondary font-bold">
            <Network className="w-4 h-4 text-cyan-400" /> Add Adjacency Link
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-5">
        {zones.map((zone) => (
          <div key={zone.id} className="glass-card flex flex-col justify-between p-6 min-h-[300px]">
            <div className="flex flex-col gap-4">
              <div className="flex items-start justify-between">
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-bold text-white text-lg">{zone.name}</h3>
                  <span className="tag-code w-fit">CODE: {zone.code}</span>
                </div>
                <span className="badge-active shrink-0 ml-3">ACTIVE</span>
              </div>

              <div className="p-4 rounded-lg bg-white/[0.03] border border-white/[0.08] flex flex-col gap-3 min-h-[80px]">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold uppercase tracking-wider text-[11px]">Assigned PIN Codes ({zone.pincodes?.length || 0})</span>
                </div>
                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-0.5">
                  {zone.pincodes && zone.pincodes.length > 0 ? (
                    zone.pincodes.map((pin) => (
                      <span key={pin.id || pin.pincode} className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.07] text-slate-200 text-xs font-mono border border-white/10 hover:border-white/20 transition-all group">
                        <span className="font-semibold">{pin.pincode}</span>
                        <button onClick={() => handleDeletePincode(zone.id, pin.pincode)} title={`Remove PIN ${pin.pincode}`} className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-rose-500/20 transition cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))
                  ) : (
                    <div className="text-xs text-slate-500 italic py-2">No PIN codes mapped yet.</div>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/10 text-xs flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" /> Auto-Zone Resolved
              </div>
              <button onClick={() => handleOpenAddPincodes(zone)} className="btn btn-secondary btn-sm font-semibold">+ Assign PINs</button>
            </div>
          </div>
        ))}
      </div>

      <div className="glass-card p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between pb-3.5 border-b border-white/10">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-3">
              <Network className="w-5 h-5 text-cyan-400" /> Zone Adjacency Matrix (Tier-2 Fallback Dispatch)
            </h3>
            <p className="text-sm text-slate-400 mt-1">When Tier-1 home zone agents are unavailable, auto-assignment expands to linked adjacent zones.</p>
          </div>
          <button onClick={() => setIsAddAdjacencyOpen(true)} className="btn btn-secondary btn-sm">+ New Link</button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {adjacencies.map((adj) => (
            <div key={adj.id} className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.08] flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-indigo-300">{adj.zone_code || adj.zone_name}</span>
                <span className="text-slate-500">↔</span>
                <span className="font-mono font-bold text-cyan-300">{adj.adjacent_zone_code || adj.adjacent_zone_name}</span>
              </div>
              <span className="badge-tier-2">TIER-2</span>
            </div>
          ))}
        </div>
      </div>

      <Modal isOpen={isCreateZoneOpen} onClose={() => setIsCreateZoneOpen(false)} title="Create New Operating Zone">
        <form onSubmit={handleCreateZone} className="flex flex-col gap-4">
          {createZoneError && <div className="p-3 rounded bg-rose-950/50 border border-rose-500/30 text-rose-300 text-xs">{createZoneError}</div>}
          <div className="form-group">
            <label className="form-label">Zone Name</label>
            <input type="text" required value={newZoneName} onChange={(e) => setNewZoneName(e.target.value)} placeholder="e.g. Chennai Central" className="form-input" />
          </div>
          <div className="form-group">
            <label className="form-label">Zone Short Code (Unique)</label>
            <input type="text" required value={newZoneCode} onChange={(e) => setNewZoneCode(e.target.value.toUpperCase())} placeholder="e.g. CHN-C" className="form-input font-mono uppercase" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsCreateZoneOpen(false)} className="btn btn-secondary btn-sm">Cancel</button>
            <button type="submit" disabled={createZoneLoading} className="btn btn-primary btn-sm font-bold">{createZoneLoading ? 'Creating...' : 'Create Zone'}</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isAddPincodesOpen} onClose={() => setIsAddPincodesOpen(false)} title={`Assign PIN Codes to ${selectedZoneForPincodes?.name}`}>
        <form onSubmit={handleAddPincodes} className="flex flex-col gap-4">
          <p className="text-xs text-slate-300 leading-relaxed">Enter multiple PIN codes separated by commas, spaces, or new lines.</p>
          {addPincodesError && <div className="p-3 rounded bg-rose-950/50 border border-rose-500/30 text-rose-300 text-xs">{addPincodesError}</div>}
          <div className="form-group">
            <label className="form-label">PIN Codes List</label>
            <textarea required rows={4} value={pincodesInput} onChange={(e) => setPincodesInput(e.target.value)} placeholder="600001, 600002, 600003" className="form-textarea font-mono" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group mb-0">
              <label className="form-label">City</label>
              <input type="text" value={pincodeCity} onChange={(e) => setPincodeCity(e.target.value)} className="form-input" />
            </div>
            <div className="form-group mb-0">
              <label className="form-label">State</label>
              <input type="text" value={pincodeState} onChange={(e) => setPincodeState(e.target.value)} className="form-input" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsAddPincodesOpen(false)} className="btn btn-secondary btn-sm">Cancel</button>
            <button type="submit" disabled={addPincodesLoading} className="btn btn-primary btn-sm font-bold">{addPincodesLoading ? 'Mapping PINs...' : 'Assign PIN Codes'}</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isAddAdjacencyOpen} onClose={() => setIsAddAdjacencyOpen(false)} title="Add Zone Adjacency Pair (Tier-2)">
        <form onSubmit={handleAddAdjacency} className="flex flex-col gap-4">
          <p className="text-xs text-slate-300 leading-relaxed">Link two contiguous zones to allow Tier-2 fallback dispatch.</p>
          {addAdjError && <div className="p-3 rounded bg-rose-950/50 border border-rose-500/30 text-rose-300 text-xs">{addAdjError}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Primary Zone</label>
              <select required value={adjZone1} onChange={(e) => setAdjZone1(e.target.value)} className="form-select font-semibold">
                <option value="">-- Choose Zone --</option>
                {zones.map((z) => (<option key={z.id} value={z.id}>{z.name} ({z.code})</option>))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Adjacent Zone</label>
              <select required value={adjZone2} onChange={(e) => setAdjZone2(e.target.value)} className="form-select font-semibold">
                <option value="">-- Choose Zone --</option>
                {zones.map((z) => (<option key={z.id} value={z.id}>{z.name} ({z.code})</option>))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsAddAdjacencyOpen(false)} className="btn btn-secondary btn-sm">Cancel</button>
            <button type="submit" disabled={addAdjLoading} className="btn btn-primary btn-sm font-bold">{addAdjLoading ? 'Saving...' : 'Link Adjacency'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};