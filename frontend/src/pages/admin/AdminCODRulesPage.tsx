import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { CODSurchargeRule } from '../../api/types';
import { Modal } from '../../components/Modal';
import { Percent, Plus } from 'lucide-react';

const safeArray = <T,>(value: unknown): T[] => {
  return Array.isArray(value) ? (value as T[]) : [];
};

const extractRules = (response: any): CODSurchargeRule[] => {
  if (!response) return [];

  if (Array.isArray(response)) {
    return response as CODSurchargeRule[];
  }

  return response.rules || response.results || response.items || [];
};

const formatRuleValue = (rule: CODSurchargeRule): string => {
  const value = Number(rule.surcharge_value || 0);

  if (rule.surcharge_type === 'PERCENT') {
    return `${value.toFixed(2)}%`;
  }

  return `₹${value.toFixed(2)}`;
};

export const AdminCODRulesPage: React.FC = () => {
  const [rules, setRules] = useState<CODSurchargeRule[]>([]);
  const [loading, setLoading] = useState(true);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [orderType, setOrderType] = useState<'B2B' | 'B2C'>('B2C');
  const [surchargeType, setSurchargeType] = useState<'FLAT' | 'PERCENT'>('FLAT');
  const [surchargeValue, setSurchargeValue] = useState('25.00');
  const [minSurcharge, setMinSurcharge] = useState('0.00');
  const [effectiveFrom, setEffectiveFrom] = useState(() =>
    new Date().toISOString().split('T')[0],
  );

  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchRules = useCallback(async () => {
    setLoading(true);

    try {
      const response = await api.getCODRules();
      setRules(extractRules(response));
    } catch {
      setRules([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRules();
  }, [fetchRules]);

  const handleCreateRule = async (event: React.FormEvent) => {
    event.preventDefault();

    const parsedSurchargeValue = Number.parseFloat(surchargeValue);
    const parsedMinSurcharge = Number.parseFloat(minSurcharge);

    if (!Number.isFinite(parsedSurchargeValue) || parsedSurchargeValue <= 0) {
      setCreateError('Enter a valid surcharge value greater than 0.');
      return;
    }

    if (!Number.isFinite(parsedMinSurcharge) || parsedMinSurcharge < 0) {
      setCreateError('Minimum surcharge floor must be 0 or greater.');
      return;
    }

    if (!effectiveFrom) {
      setCreateError('Select an effective from date.');
      return;
    }

    setCreateLoading(true);
    setCreateError(null);

    try {
      await api.createCODRule({
        order_type: orderType,
        surcharge_type: surchargeType,
        surcharge_value: parsedSurchargeValue,
        min_surcharge: parsedMinSurcharge,
        effective_from: effectiveFrom,
      });

      setIsCreateOpen(false);
      setSurchargeValue('25.00');
      setMinSurcharge('0.00');
      setEffectiveFrom(new Date().toISOString().split('T')[0]);

      await fetchRules();
    } catch (error: any) {
      setCreateError(error?.error?.message || 'Failed to create COD surcharge rule.');
    } finally {
      setCreateLoading(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 py-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold text-white">
            <Percent className="h-8 w-8 text-amber-400" />
            COD Surcharge Rules Matrix
          </h1>
          <p className="mt-1 text-base text-slate-400">
            Order-type specific Cash-on-Delivery handling rules.
          </p>
        </div>

        <button onClick={() => setIsCreateOpen(true)} className="btn btn-primary font-bold">
          <Plus className="h-4 w-4" />
          Create COD Rule
        </button>
      </div>

      {/* Rules Table */}
      <div className="table-container bg-[#121824]">
        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
            <p className="font-mono text-xs">Loading COD rules...</p>
          </div>
        ) : rules.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">
            No COD rules configured.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Order Type</th>
                <th>Surcharge Type</th>
                <th>Surcharge Value</th>
                <th>Min Surcharge Floor</th>
                <th>Effective From</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.id}>
                  <td>
                    <span className="rounded border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-xs font-bold text-white">
                      {rule.order_type}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`rounded px-2.5 py-1 font-mono text-xs font-bold ${
                        rule.surcharge_type === 'FLAT'
                          ? 'border border-indigo-500/30 bg-indigo-500/20 text-indigo-300'
                          : 'border border-cyan-500/30 bg-cyan-500/20 text-cyan-300'
                      }`}
                    >
                      {rule.surcharge_type}
                    </span>
                  </td>

                  <td className="font-mono text-sm font-bold text-amber-400">
                    {formatRuleValue(rule)}
                  </td>

                  <td className="font-mono text-sm text-slate-300">
                    ₹{Number(rule.min_surcharge || 0).toFixed(2)}
                  </td>

                  <td className="font-mono text-xs text-slate-400">{rule.effective_from}</td>

                  <td>
                    <span className="badge-active">ACTIVE</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Create Rule Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Configure COD Surcharge Rule"
      >
        <form onSubmit={handleCreateRule} className="flex flex-col gap-4">
          {createError && (
            <div className="rounded border border-rose-500/30 bg-rose-950/50 p-3 text-xs text-rose-300">
              {createError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Order Type</label>
              <select
                value={orderType}
                onChange={(event) => setOrderType(event.target.value as 'B2B' | 'B2C')}
                className="form-select font-semibold"
              >
                <option value="B2C">B2C</option>
                <option value="B2B">B2B</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Surcharge Type</label>
              <select
                value={surchargeType}
                onChange={(event) =>
                  setSurchargeType(event.target.value as 'FLAT' | 'PERCENT')
                }
                className="form-select font-semibold"
              >
                <option value="FLAT">Flat Fee (₹)</option>
                <option value="PERCENT">Percentage of Freight (%)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">
                {surchargeType === 'FLAT'
                  ? 'Surcharge Amount (₹)'
                  : 'Surcharge Percentage (%)'}
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={surchargeValue}
                onChange={(event) => setSurchargeValue(event.target.value)}
                className="form-input font-mono"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Minimum Surcharge Floor (₹)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={minSurcharge}
                onChange={(event) => setMinSurcharge(event.target.value)}
                className="form-input font-mono"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Effective From Date</label>
            <input
              type="date"
              required
              value={effectiveFrom}
              onChange={(event) => setEffectiveFrom(event.target.value)}
              className="form-input font-mono"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={createLoading}
              className="btn btn-primary btn-sm font-bold"
            >
              {createLoading ? 'Saving...' : 'Save COD Rule'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};