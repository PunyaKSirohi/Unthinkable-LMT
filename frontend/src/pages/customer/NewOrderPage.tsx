import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import type { QuoteResponse, Pincode } from '../../api/types';
import { Package, MapPin, Scale, DollarSign, Clock, AlertCircle, Sparkles, ShieldCheck, Check, X } from 'lucide-react';

export const NewOrderPage: React.FC = () => {
  const navigate = useNavigate();

  const [orderType, setOrderType] = useState<'B2B' | 'B2C'>('B2C');
  const [paymentType, setPaymentType] = useState<'PREPAID' | 'COD'>('PREPAID');

  const [pickupPincode, setPickupPincode] = useState('600001');
  const [pickupAddress, setPickupAddress] = useState('12 NSC Bose Road, George Town');
  const [pickupZoneInfo, setPickupZoneInfo] = useState<Pincode | null>(null);
  const [pickupPincodeLoading, setPickupPincodeLoading] = useState(false);
  const [pickupPincodeError, setPickupPincodeError] = useState<string | null>(null);

  const [dropPincode, setDropPincode] = useState('600028');
  const [dropAddress, setDropAddress] = useState('45 RK Salai, Mylapore');
  const [dropZoneInfo, setDropZoneInfo] = useState<Pincode | null>(null);
  const [dropPincodeLoading, setDropPincodeLoading] = useState(false);
  const [dropPincodeError, setDropPincodeError] = useState<string | null>(null);

  const [lengthCm, setLengthCm] = useState<number>(30);
  const [breadthCm, setBreadthCm] = useState<number>(20);
  const [heightCm, setHeightCm] = useState<number>(15);
  const [actualWeightKg, setActualWeightKg] = useState<number>(2.5);

  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const rawVolumetric = (lengthCm * breadthCm * heightCm) / 5000;
  const volumetricDisplay = (Math.ceil(rawVolumetric / 0.5) * 0.5).toFixed(1);
  const actualDisplay = (Math.ceil(actualWeightKg / 0.5) * 0.5).toFixed(1);
  const chargeableEstimated = Math.max(parseFloat(volumetricDisplay), parseFloat(actualDisplay)).toFixed(1);

  useEffect(() => {
    if (!pickupPincode || pickupPincode.length < 6) {
      setPickupZoneInfo(null);
      setPickupPincodeError(null);
      return;
    }
    const timer = setTimeout(async () => {
      setPickupPincodeLoading(true);
      setPickupPincodeError(null);
      try {
        const info = await api.lookupPincode(pickupPincode);
        setPickupZoneInfo(info);
      } catch (err: any) {
        setPickupZoneInfo(null);
        setPickupPincodeError(err?.error?.message || 'Pincode not serviceable');
      } finally {
        setPickupPincodeLoading(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [pickupPincode]);

  useEffect(() => {
    if (!dropPincode || dropPincode.length < 6) {
      setDropZoneInfo(null);
      setDropPincodeError(null);
      return;
    }
    const timer = setTimeout(async () => {
      setDropPincodeLoading(true);
      setDropPincodeError(null);
      try {
        const info = await api.lookupPincode(dropPincode);
        setDropZoneInfo(info);
      } catch (err: any) {
        setDropZoneInfo(null);
        setDropPincodeError(err?.error?.message || 'Pincode not serviceable');
      } finally {
        setDropPincodeLoading(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [dropPincode]);

  useEffect(() => {
    setQuote(null);
    setQuoteError(null);

    if (!pickupPincode || !pickupAddress || !dropPincode || !dropAddress || lengthCm <= 0 || breadthCm <= 0 || heightCm <= 0 || actualWeightKg <= 0) return;

    const timer = setTimeout(async () => {
      setQuoteLoading(true);
      setQuoteError(null);
      try {
        const res = await api.quoteOrder({
          order_type: orderType, payment_type: paymentType,
          pickup_pincode: pickupPincode, pickup_address_line: pickupAddress,
          drop_pincode: dropPincode, drop_address_line: dropAddress,
          length_cm: lengthCm, breadth_cm: breadthCm, height_cm: heightCm, actual_weight_kg: actualWeightKg,
        });
        setQuote(res);
        setSecondsRemaining(res.expires_in_seconds || 600);
      } catch (err: any) {
        setQuote(null);
        setQuoteError(err?.error?.message || 'Unable to compute delivery charge.');
      } finally {
        setQuoteLoading(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [orderType, paymentType, pickupPincode, pickupAddress, dropPincode, dropAddress, lengthCm, breadthCm, heightCm, actualWeightKg]);

  useEffect(() => {
    if (!secondsRemaining || secondsRemaining <= 0) return;
    const interval = setInterval(() => {
      setSecondsRemaining((prev) => (prev && prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [secondsRemaining]);

  const handleConfirmOrder = async () => {
    if (!quote) return;
    if (secondsRemaining !== null && secondsRemaining <= 0) {
      setSubmitError('Quote has expired. Please adjust any field to refresh pricing.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const order = await api.createOrder({ quote_token: quote.quote_token, auto_assign: true });
      navigate(`/customer/orders/${order.id}`);
    } catch (err: any) {
      setSubmitError(err?.error?.message || 'Failed to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="max-w-6xl mx-auto py-10 flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold text-white flex items-center gap-3">
          <Package className="w-8 h-8 text-indigo-400" />
          Create New Delivery Order
        </h1>
        <p className="text-base text-slate-400 mt-1">Instant zone lookup, automated volumetric rate calculation, and tiered agent assignment.</p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="glass-card p-6 flex flex-col gap-5">
            <h2 className="text-base font-bold text-white flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-indigo-400" />
              1. Order & Billing Type
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group mb-0">
                <label className="form-label">Order Type</label>
                <select value={orderType} onChange={(e) => setOrderType(e.target.value as 'B2B' | 'B2C')} className="form-select">
                  <option value="B2C">B2C (Consumer Retail)</option>
                  <option value="B2B">B2B (Business to Business)</option>
                </select>
              </div>
              <div className="form-group mb-0">
                <label className="form-label">Payment Method</label>
                <select value={paymentType} onChange={(e) => setPaymentType(e.target.value as 'PREPAID' | 'COD')} className="form-select">
                  <option value="PREPAID">Prepaid (Zero Surcharge)</option>
                  <option value="COD">Cash on Delivery (COD)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="glass-card p-6 flex flex-col gap-5">
            <h2 className="text-base font-bold text-white flex items-center gap-3">
              <MapPin className="w-5 h-5 text-indigo-400" />
              2. Route & Location Details
            </h2>

            <div className="p-4 rounded-lg bg-white/[0.03] border border-white/10 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                <span className="text-xs font-bold text-indigo-300 uppercase tracking-wide">Pickup Location</span>
                {pickupPincodeLoading ? (
                  <span className="text-xs text-slate-400 font-mono">Verifying PIN...</span>
                ) : pickupZoneInfo ? (
                  <span className="badge-active shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Serviceable ({typeof pickupZoneInfo.zone === 'string' ? pickupZoneInfo.zone : pickupZoneInfo.zone?.name || 'Detected'})
                  </span>
                ) : pickupPincodeError ? (
                  <span className="badge-disabled shrink-0">
                    <X className="w-3.5 h-3.5" />
                    {pickupPincodeError}
                  </span>
                ) : null}
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="form-group sm:col-span-1 mb-0">
                  <label className="form-label">PIN Code</label>
                  <input type="text" value={pickupPincode} onChange={(e) => setPickupPincode(e.target.value.trim())} placeholder="e.g. 600001" className="form-input font-mono" />
                </div>
                <div className="form-group sm:col-span-2 mb-0">
                  <label className="form-label">Pickup Address Line</label>
                  <input type="text" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} placeholder="Door no, Building, Street" className="form-input" />
                </div>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-white/[0.03] border border-white/[0.08]">
              <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                <span className="text-xs font-bold text-cyan-300 uppercase tracking-wide">Delivery Destination</span>
                {dropPincodeLoading ? (
                  <span className="text-xs text-slate-400 font-mono">Verifying PIN...</span>
                ) : dropZoneInfo ? (
                  <span className="badge-active shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Serviceable ({typeof dropZoneInfo.zone === 'string' ? dropZoneInfo.zone : dropZoneInfo.zone?.name || 'Detected'})
                  </span>
                ) : dropPincodeError ? (
                  <span className="badge-disabled shrink-0">
                    <X className="w-3.5 h-3.5" />
                    {dropPincodeError}
                  </span>
                ) : null}
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="form-group sm:col-span-1 mb-0">
                  <label className="form-label">PIN Code</label>
                  <input type="text" value={dropPincode} onChange={(e) => setDropPincode(e.target.value.trim())} placeholder="e.g. 600028" className="form-input font-mono" />
                </div>
                <div className="form-group sm:col-span-2 mb-0">
                  <label className="form-label">Drop Address Line</label>
                  <input type="text" value={dropAddress} onChange={(e) => setDropAddress(e.target.value)} placeholder="Door no, Street, Landmark" className="form-input" />
                </div>
              </div>
            </div>
          </div>

          <div className="glass-card p-6">
            <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2">
              <Scale className="w-4 h-4 text-indigo-400" />
              3. Package Specifications
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="form-group mb-0">
                <label className="form-label">Length (cm)</label>
                <input type="number" min="1" value={lengthCm} onChange={(e) => setLengthCm(Math.max(1, parseInt(e.target.value) || 1))} className="form-input font-mono" />
              </div>
              <div className="form-group mb-0">
                <label className="form-label">Breadth (cm)</label>
                <input type="number" min="1" value={breadthCm} onChange={(e) => setBreadthCm(Math.max(1, parseInt(e.target.value) || 1))} className="form-input font-mono" />
              </div>
              <div className="form-group mb-0">
                <label className="form-label">Height (cm)</label>
                <input type="number" min="1" value={heightCm} onChange={(e) => setHeightCm(Math.max(1, parseInt(e.target.value) || 1))} className="form-input font-mono" />
              </div>
              <div className="form-group mb-0">
                <label className="form-label">Actual Wt (kg)</label>
                <input type="number" step="0.1" min="0.1" value={actualWeightKg} onChange={(e) => setActualWeightKg(Math.max(0.1, parseFloat(e.target.value) || 0.1))} className="form-input font-mono" />
              </div>
            </div>
            <div className="mt-4 p-3 rounded-lg bg-indigo-950/30 border border-indigo-500/20 flex items-center justify-between text-xs text-indigo-200">
              <span>Volumetric: <span className="font-mono font-bold">({lengthCm}×{breadthCm}×{heightCm})/5000 = {rawVolumetric.toFixed(2)} kg</span></span>
              <span className="font-mono bg-indigo-500/20 px-2 py-0.5 rounded text-indigo-100 font-semibold">Chargeable Slab: {chargeableEstimated} kg</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 sticky top-20">
          <div className="glass-card border-indigo-500/30 shadow-xl shadow-indigo-950/40 p-6">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-white">Estimated Charge</h3>
              </div>
              {quote && secondsRemaining !== null && (
                <div className="flex items-center gap-2 text-xs text-amber-300 font-mono bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                  <Clock className="w-3.5 h-3.5 animate-pulse" />
                  <span>Lock: {formatTimer(secondsRemaining)}</span>
                </div>
              )}
            </div>

            {quoteLoading ? (
              <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-3">
                <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                <p className="text-xs font-mono">Running 6-step rate engine...</p>
              </div>
            ) : quoteError ? (
              <div className="p-4 rounded-lg bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <div>
                  <div className="font-bold mb-1">Pricing Notice</div>
                  <div>{quoteError}</div>
                </div>
              </div>
            ) : quote ? (
              <div className="flex flex-col gap-5 animate-fade-in">
                <div className="p-4 rounded-lg bg-white/[0.03] border border-white/[0.08] text-xs flex flex-col gap-2">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-400 shrink-0">Route Zone:</span>
                    <span className="font-semibold text-white font-mono text-right">{quote.breakdown.pickup_zone_name || 'Pickup Zone'} → {quote.breakdown.drop_zone_name || 'Drop Zone'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Type / Classification:</span>
                    <span className="font-mono text-cyan-300">{quote.breakdown.is_intra_zone ? 'Intra-Zone' : 'Inter-Zone'} ({orderType})</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Chargeable Weight:</span>
                    <span className="font-mono font-bold text-indigo-300">{quote.breakdown.chargeable_weight_kg} kg</span>
                  </div>
                </div>

                <div className="flex flex-col gap-3 text-sm pt-2">
                  {quote.breakdown.pricing_components?.base_charge !== undefined && (
                    <div className="flex justify-between text-slate-300">
                      <span>Base Freight Charge:</span>
                      <span className="font-mono font-medium">₹{Number(quote.breakdown.pricing_components.base_charge).toFixed(2)}</span>
                    </div>
                  )}
                  {quote.breakdown.pricing_components && quote.breakdown.pricing_components.extra_weight_kg > 0 && (
                    <div className="flex justify-between text-slate-400 text-xs pl-3 border-l-2 border-indigo-500/30">
                      <span>Additional ({quote.breakdown.pricing_components.extra_weight_kg} kg @ ₹{quote.breakdown.pricing_components.per_kg_rate}/kg):</span>
                      <span className="font-mono">₹{(quote.breakdown.pricing_components.extra_units * 0.5 * quote.breakdown.pricing_components.per_kg_rate).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-300">
                    <span>Freight Total:</span>
                    <span className="font-mono font-medium">₹{Number(quote.breakdown.freight_charge).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>COD Surcharge ({paymentType}):</span>
                    <span className="font-mono font-medium text-amber-300">₹{Number(quote.breakdown.cod_surcharge || 0).toFixed(2)}</span>
                  </div>
                  <div className="pt-4 border-t border-white/10 flex justify-between items-baseline">
                    <span className="text-base font-bold text-white">Total Amount:</span>
                    <span className="text-3xl font-extrabold text-emerald-400 font-mono">₹{Number(quote.breakdown.total_charge).toFixed(2)}</span>
                  </div>
                </div>

                {submitError && (
                  <div className="p-3 rounded bg-rose-950/50 border border-rose-500/30 text-rose-300 text-xs">{submitError}</div>
                )}

                <button onClick={handleConfirmOrder} disabled={submitting || (secondsRemaining !== null && secondsRemaining <= 0)} className="btn btn-primary btn-lg w-full mt-4 font-bold shadow-lg shadow-indigo-600/30">
                  {submitting ? (
                    <span className="flex items-center gap-2">
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Allocating Agent & Placing Order...
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-5 h-5" />
                      Confirm & Place Order (₹{Number(quote.breakdown.total_charge).toFixed(2)})
                    </span>
                  )}
                </button>
              </div>
            ) : (
              <div className="py-10 text-center text-slate-400 text-xs">
                Fill in the pickup and destination details above to generate a guaranteed delivery quote.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};