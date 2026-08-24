import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import type { Pincode, QuoteResponse } from '../../api/types';
import { DollarSign, UserCheck } from 'lucide-react';

const isValidPincode = (value: string): boolean => {
  return value.trim().length === 6;
};

const toPositiveNumber = (value: string): number => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

export const AdminNewOrderPage: React.FC = () => {
  const navigate = useNavigate();

  const [orderType, setOrderType] = useState<'B2B' | 'B2C'>('B2B');
  const [paymentType, setPaymentType] = useState<'PREPAID' | 'COD'>('COD');

  const [pickupPincode, setPickupPincode] = useState('600003');
  const [pickupAddress, setPickupAddress] = useState('10 Evening Bazaar, Park Town');
  const [pickupZoneInfo, setPickupZoneInfo] = useState<Pincode | null>(null);

  const [dropPincode, setDropPincode] = useState('600011');
  const [dropAddress, setDropAddress] = useState('88 Paper Mills Rd, Perambur');
  const [dropZoneInfo, setDropZoneInfo] = useState<Pincode | null>(null);

  const [lengthCm, setLengthCm] = useState('40');
  const [breadthCm, setBreadthCm] = useState('30');
  const [heightCm, setHeightCm] = useState('20');
  const [actualWeightKg, setActualWeightKg] = useState('3.5');

  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!isValidPincode(pickupPincode)) {
      setPickupZoneInfo(null);
      return;
    }

    api
      .lookupPincode(pickupPincode.trim())
      .then(setPickupZoneInfo)
      .catch(() => setPickupZoneInfo(null));
  }, [pickupPincode]);

  useEffect(() => {
    if (!isValidPincode(dropPincode)) {
      setDropZoneInfo(null);
      return;
    }

    api
      .lookupPincode(dropPincode.trim())
      .then(setDropZoneInfo)
      .catch(() => setDropZoneInfo(null));
  }, [dropPincode]);

  useEffect(() => {
    const parsedLength = toPositiveNumber(lengthCm);
    const parsedBreadth = toPositiveNumber(breadthCm);
    const parsedHeight = toPositiveNumber(heightCm);
    const parsedWeight = toPositiveNumber(actualWeightKg);

    const canRequestQuote =
      isValidPincode(pickupPincode) &&
      pickupAddress.trim().length > 0 &&
      isValidPincode(dropPincode) &&
      dropAddress.trim().length > 0 &&
      parsedLength > 0 &&
      parsedBreadth > 0 &&
      parsedHeight > 0 &&
      parsedWeight > 0;

    if (!canRequestQuote) {
      setQuote(null);
      setQuoteError(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      setQuoteLoading(true);
      setQuoteError(null);

      try {
        const response = await api.quoteOrder({
          order_type: orderType,
          payment_type: paymentType,
          pickup_pincode: pickupPincode.trim(),
          pickup_address_line: pickupAddress.trim(),
          drop_pincode: dropPincode.trim(),
          drop_address_line: dropAddress.trim(),
          length_cm: parsedLength,
          breadth_cm: parsedBreadth,
          height_cm: parsedHeight,
          actual_weight_kg: parsedWeight,
        });

        setQuote(response);
      } catch (error: any) {
        setQuote(null);
        setQuoteError(error?.error?.message || 'Quote computation failed.');
      } finally {
        setQuoteLoading(false);
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [
    orderType,
    paymentType,
    pickupPincode,
    pickupAddress,
    dropPincode,
    dropAddress,
    lengthCm,
    breadthCm,
    heightCm,
    actualWeightKg,
  ]);

  const handleCreateOrder = async () => {
    if (!quote) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      await api.createOrder({
        quote_token: quote.quote_token,
        auto_assign: true,
      });

      navigate('/admin/orders');
    } catch (error: any) {
      setSubmitError(error?.error?.message || 'Failed to place order on behalf.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 py-10">
      <div>
        <h1 className="flex items-center gap-3 text-3xl font-bold text-white">
          <UserCheck className="h-8 w-8 text-indigo-400" />
          Create Order on Behalf of Customer
        </h1>
        <p className="mt-1 text-base text-slate-400">
          Admin portal direct booking with dynamic rate cards and automated dispatch.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          {/* Order Details Card */}
          <div className="glass-card flex flex-col gap-5 p-6">
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              1. Customer & Payment Terms
            </h2>

            <div className="grid grid-cols-2 gap-4">
              <div className="form-group mb-0">
                <label className="form-label">Order Type</label>
                <select
                  value={orderType}
                  onChange={(event) => setOrderType(event.target.value as 'B2B' | 'B2C')}
                  className="form-select"
                >
                  <option value="B2B">B2B (Business)</option>
                  <option value="B2C">B2C (Retail)</option>
                </select>
              </div>

              <div className="form-group mb-0">
                <label className="form-label">Payment Method</label>
                <select
                  value={paymentType}
                  onChange={(event) =>
                    setPaymentType(event.target.value as 'PREPAID' | 'COD')
                  }
                  className="form-select"
                >
                  <option value="PREPAID">Prepaid</option>
                  <option value="COD">Cash on Delivery (COD)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Locations Card */}
          <div className="glass-card flex flex-col gap-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              2. Routing Addresses
            </h2>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="form-group sm:col-span-1">
                <label className="form-label">Pickup PIN</label>
                <input
                  type="text"
                  value={pickupPincode}
                  onChange={(event) => setPickupPincode(event.target.value.trim())}
                  className="form-input font-mono"
                />
                {pickupZoneInfo && (
                  <p className="mt-1 text-xs text-emerald-400">Pickup PIN serviceable.</p>
                )}
              </div>

              <div className="form-group sm:col-span-2">
                <label className="form-label">Pickup Address Line</label>
                <input
                  type="text"
                  value={pickupAddress}
                  onChange={(event) => setPickupAddress(event.target.value)}
                  className="form-input"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="form-group sm:col-span-1">
                <label className="form-label">Drop PIN</label>
                <input
                  type="text"
                  value={dropPincode}
                  onChange={(event) => setDropPincode(event.target.value.trim())}
                  className="form-input font-mono"
                />
                {dropZoneInfo && (
                  <p className="mt-1 text-xs text-emerald-400">Drop PIN serviceable.</p>
                )}
              </div>

              <div className="form-group sm:col-span-2">
                <label className="form-label">Drop Address Line</label>
                <input
                  type="text"
                  value={dropAddress}
                  onChange={(event) => setDropAddress(event.target.value)}
                  className="form-input"
                />
              </div>
            </div>
          </div>

          {/* Package Specs */}
          <div className="glass-card">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-white">
              3. Package Specifications
            </h2>

            <div className="grid grid-cols-4 gap-3">
              <div className="form-group mb-0">
                <label className="form-label">L (cm)</label>
                <input
                  type="number"
                  min="1"
                  value={lengthCm}
                  onChange={(event) => setLengthCm(event.target.value)}
                  className="form-input font-mono"
                />
              </div>

              <div className="form-group mb-0">
                <label className="form-label">B (cm)</label>
                <input
                  type="number"
                  min="1"
                  value={breadthCm}
                  onChange={(event) => setBreadthCm(event.target.value)}
                  className="form-input font-mono"
                />
              </div>

              <div className="form-group mb-0">
                <label className="form-label">H (cm)</label>
                <input
                  type="number"
                  min="1"
                  value={heightCm}
                  onChange={(event) => setHeightCm(event.target.value)}
                  className="form-input font-mono"
                />
              </div>

              <div className="form-group mb-0">
                <label className="form-label">Wt (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={actualWeightKg}
                  onChange={(event) => setActualWeightKg(event.target.value)}
                  className="form-input font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Live Quote Panel */}
        <div className="sticky top-20 lg:col-span-5">
          <div className="glass-card border-indigo-500/30">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-white">
              <DollarSign className="h-5 w-5 text-emerald-400" />
              Calculated Rate Breakdown
            </h3>

            {quoteLoading ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Computing charge...
              </div>
            ) : quote ? (
              <div className="animate-fade-in flex flex-col gap-3 text-xs">
                <div className="space-y-1 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Origin / Destination:</span>
                    <span className="font-mono font-semibold text-white">
                      {quote.breakdown.pickup_zone_name} → {quote.breakdown.drop_zone_name}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-slate-400">Chargeable Slab:</span>
                    <span className="font-mono font-bold text-cyan-300">
                      {quote.breakdown.chargeable_weight_kg} kg
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <div className="flex justify-between text-slate-300">
                    <span>Freight Charge:</span>
                    <span className="font-mono">
                      ₹{Number(quote.breakdown.freight_charge || 0).toFixed(2)}
                    </span>
                  </div>

                  <div className="flex justify-between text-slate-300">
                    <span>COD Surcharge:</span>
                    <span className="font-mono text-amber-300">
                      ₹{Number(quote.breakdown.cod_surcharge || 0).toFixed(2)}
                    </span>
                  </div>

                  <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-bold text-white">
                    <span>Total Amount:</span>
                    <span className="font-mono text-lg text-emerald-400">
                      ₹{Number(quote.breakdown.total_charge || 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                {submitError && (
                  <div className="rounded border border-rose-500/30 bg-rose-950/50 p-2.5 text-xs text-rose-300">
                    {submitError}
                  </div>
                )}

                <button
                  onClick={handleCreateOrder}
                  disabled={submitting}
                  className="btn btn-primary btn-lg mt-4 w-full font-bold"
                >
                  {submitting ? 'Creating Order...' : 'Confirm & Dispatch Order'}
                </button>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                {quoteError ||
                  'Enter valid addresses and weights to calculate rates.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};