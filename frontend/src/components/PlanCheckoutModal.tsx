import React, { useState, useEffect } from 'react';
import { ServicePlan } from '../types';
import { api } from '../api/client';
import { executeRazorpayPayment } from '../utils/razorpay';
import { 
  X, CreditCard, QrCode, Building, CheckCircle, AlertTriangle, 
  ShieldCheck, Download, Loader2, Wifi, Phone, Clock, ArrowRight
} from 'lucide-react';

interface PlanStatusInfo {
  customer_id: string;
  has_active_plan: boolean;
  active_plan: ServicePlan | null;
  plan_subscribed_date: string | null;
  days_elapsed: number;
  days_remaining: number;
  expiry_date: string | null;
  is_mid_cycle: boolean;
  has_unpaid_bills: boolean;
  unpaid_bills_count: number;
}

interface PlanCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  targetPlan: ServicePlan;
  planStatus: PlanStatusInfo | null;
  customerId: string;
}

export const PlanCheckoutModal: React.FC<PlanCheckoutModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  targetPlan,
  planStatus,
  customerId,
}) => {
  const isMidCycle = Boolean(planStatus?.is_mid_cycle && planStatus.active_plan && planStatus.days_remaining > 0);
  
  // Steps: 'warning' -> 'payment' -> 'receipt'
  const [step, setStep] = useState<'warning' | 'payment' | 'receipt'>(
    isMidCycle ? 'warning' : 'payment'
  );

  const [paymentMode, setPaymentMode] = useState<'UPI' | 'Card' | 'Net Banking'>('UPI');
  const [upiId, setUpiId] = useState('success@razorpay');
  const [cardNumber, setCardNumber] = useState('4532 8921 7843 9012');
  const [cardExpiry, setCardExpiry] = useState('08/29');
  const [cardCvv, setCardCvv] = useState('482');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receiptData, setReceiptData] = useState<any | null>(null);
  const [rzpMode, setRzpMode] = useState<'razorpay' | 'sandbox'>('sandbox');

  useEffect(() => {
    if (!isOpen) return;
    api.getRazorpayConfig()
      .then((cfg) => {
        setRzpMode(cfg.mode);
      })
      .catch(() => null);
  }, [isOpen]);

  if (!isOpen) return null;

  const basePrice = targetPlan.monthly_charge;
  const gstAmount = Math.round(basePrice * 0.18 * 100) / 100;
  const totalAmount = Math.round((basePrice + gstAmount) * 100) / 100;

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    setErrorMsg(null);

    try {
      const res = await executeRazorpayPayment({
        paymentType: 'plan',
        customerId,
        planId: targetPlan.plan_id,
        forfeitExistingPlan: true,
        paymentMode,
        simulateFailure,
        upiId,
      });

      setReceiptData(res);
      setStep('receipt');
      onSuccess();
    } catch (err: any) {
      setErrorMsg(err.message || 'Razorpay payment failed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              {step === 'warning' && 'Mid-Cycle Plan Change Protection'}
              {step === 'payment' && 'Razorpay Plan Checkout'}
              {step === 'receipt' && 'Subscription Receipt'}
            </h3>
            <p className="text-xs text-slate-500">
              {step === 'receipt'
                ? `Transaction ID: ${receiptData?.transaction_id || ''}`
                : `Target Plan: ${targetPlan.plan_name} (${targetPlan.plan_id})`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: MID-CYCLE WARNING */}
        {step === 'warning' && (
          <div className="p-6 space-y-5">
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1">
                <p className="font-bold text-sm text-amber-950">Active Plan Currently in Progress</p>
                <p>
                  You are currently subscribed to <strong>{planStatus?.active_plan?.plan_name}</strong> with{' '}
                  <span className="font-bold text-amber-950">{planStatus?.days_remaining} day(s) remaining</span>{' '}
                  (valid until {planStatus?.expiry_date}).
                </p>
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3 text-xs text-slate-700">
              <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                Telecom Policy Notice
              </h4>
              <p>
                In accordance with telecom service policy, switching plans in between an active cycle will immediately 
                conclude your current subscription and <strong>forfeit any remaining days and unused data quota</strong>.
              </p>
              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <div className="flex justify-between items-center text-slate-600">
                  <span>Current Plan:</span>
                  <span className="font-semibold text-slate-800">{planStatus?.active_plan?.plan_name}</span>
                </div>
                <div className="flex justify-between items-center text-slate-600 mt-1">
                  <span>Remaining Validity:</span>
                  <span className="font-semibold text-amber-700">{planStatus?.days_remaining} Days Left</span>
                </div>
                <div className="flex justify-between items-center text-slate-600 mt-1">
                  <span>New Selected Plan:</span>
                  <span className="font-semibold text-blue-700">{targetPlan.plan_name}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Keep Current Plan
              </button>
              <button
                type="button"
                onClick={() => setStep('payment')}
                className="flex-1 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-md shadow-blue-500/20"
              >
                <span>Confirm & Proceed</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: PAYMENT GATEWAY CHECKOUT */}
        {step === 'payment' && (
          <form onSubmit={handlePay} className="p-6 space-y-5">
            {/* Plan Summary Card */}
            <div className="bg-gradient-to-br from-blue-50 to-indigo-50/50 p-4 rounded-2xl border border-blue-100">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-blue-600 bg-blue-100/70 px-2 py-0.5 rounded-full">
                    Selected Plan
                  </span>
                  <h4 className="text-base font-bold text-slate-900 mt-1">{targetPlan.plan_name}</h4>
                </div>
                <span className="text-xs font-mono font-bold text-slate-500">{targetPlan.plan_id}</span>
              </div>

              <div className="grid grid-cols-3 gap-2 my-3 text-[11px] text-slate-700 bg-white/70 backdrop-blur-xs p-2.5 rounded-xl border border-blue-100/60">
                <div className="flex items-center gap-1.5">
                  <Wifi className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span><strong>{targetPlan.data_limit_gb} GB</strong> 5G</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span><strong>{targetPlan.call_minutes}</strong> Min</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span><strong>{targetPlan.validity_days}</strong> Days</span>
                </div>
              </div>

              {/* Price Breakdown */}
              <div className="space-y-1 text-xs border-t border-blue-100 pt-2 text-slate-600">
                <div className="flex justify-between">
                  <span>Plan Charge:</span>
                  <span className="font-semibold text-slate-900">₹{basePrice.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>18% GST (Tax):</span>
                  <span className="font-semibold text-slate-900">₹{gstAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-blue-900 pt-1 border-t border-blue-200/60">
                  <span>Total Payable:</span>
                  <span className="text-base font-black text-blue-700">₹{totalAmount.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* Error Message */}
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {rzpMode === 'razorpay' ? (
              <div className="text-xs text-slate-600 bg-indigo-50/70 p-3.5 rounded-xl border border-indigo-200 flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  Powered by <strong>Razorpay Test Gateway</strong>. Clicking Pay below opens Razorpay Checkout (UPI, Cards, Net Banking).
                </span>
              </div>
            ) : (
              <>
            {/* Payment Method Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">
                Select Payment Mode
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMode('UPI')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                    paymentMode === 'UPI'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <QrCode className="w-4 h-4" />
                  <span>UPI</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMode('Card')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                    paymentMode === 'Card'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Card</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMode('Net Banking')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                    paymentMode === 'Net Banking'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <Building className="w-4 h-4" />
                  <span>Net Banking</span>
                </button>
              </div>
            </div>

            {/* Payment Method Details */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
              {paymentMode === 'UPI' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Virtual Payment Address (UPI ID)
                  </label>
                  <input
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. mobile@upi or username@okhdfcbank"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Supports Google Pay, PhonePe, Paytm, BHIM</p>
                </div>
              )}

              {paymentMode === 'Card' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Card Number
                    </label>
                    <input
                      type="text"
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="16-digit card number"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white font-mono focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="text"
                        required
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        placeholder="MM/YY"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white text-center focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        CVV
                      </label>
                      <input
                        type="password"
                        required
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        placeholder="•••"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white text-center font-mono focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>
              )}

              {paymentMode === 'Net Banking' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Select Your Bank
                  </label>
                  <select
                    value={selectedBank}
                    onChange={(e) => setSelectedBank(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  >
                    <option value="HDFC Bank">HDFC Bank</option>
                    <option value="State Bank of India">State Bank of India (SBI)</option>
                    <option value="ICICI Bank">ICICI Bank</option>
                    <option value="Axis Bank">Axis Bank</option>
                    <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
                    <option value="Punjab National Bank">Punjab National Bank</option>
                  </select>
                </div>
              )}

              {/* Simulation failure toggle */}
              <div className="pt-2 border-t border-slate-200">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simulateFailure}
                    onChange={(e) => setSimulateFailure(e.target.checked)}
                    className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 h-3.5 w-3.5"
                  />
                  <span className="text-[11px] text-slate-500 font-medium">
                    Simulate Payment Gateway Failure (Error Handling Demonstration)
                  </span>
                </label>
              </div>
            </div>
              </>
            )}

            {/* Actions */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="py-3 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isProcessing}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying & Activating Plan...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Pay ₹{totalAmount.toFixed(2)} via Razorpay</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: RECEIPT VIEW */}
        {step === 'receipt' && receiptData && (
          <div className="p-6">
            <div className="text-center mb-6">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center mb-3">
                <CheckCircle className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">Plan Activated Successfully!</h4>
              <p className="text-xs text-slate-500">
                Payment verified through Telecom Gateway • {receiptData.payment_mode}
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-xs space-y-2.5 mb-6">
              <div className="flex justify-between">
                <span className="text-slate-500">Transaction ID:</span>
                <span className="font-mono font-bold text-slate-900">{receiptData.transaction_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice ID:</span>
                <span className="font-mono font-bold text-slate-900">{receiptData.bill_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Plan Subscribed:</span>
                <span className="font-bold text-blue-700">{receiptData.plan_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Validity:</span>
                <span className="font-semibold text-slate-900">{receiptData.validity_days} Days</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid:</span>
                <span className="font-black text-emerald-700 text-sm">₹{receiptData.amount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Date & Time:</span>
                <span className="text-slate-700">{receiptData.payment_date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status:</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                  Paid & Active
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handlePrint}
                className="flex-1 py-3 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20"
              >
                Go to Dashboard
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
