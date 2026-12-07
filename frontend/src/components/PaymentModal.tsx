import React, { useState, useEffect } from 'react';
import { Bill, PaymentReceipt } from '../types';
import { api } from '../api/client';
import { executeRazorpayPayment } from '../utils/razorpay';
import { X, CreditCard, QrCode, Building, CheckCircle, AlertTriangle, ShieldCheck, Download, Loader2 } from 'lucide-react';

interface PaymentModalProps {
  bill: Bill;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({ bill, isOpen, onClose, onSuccess }) => {
  const [paymentMode, setPaymentMode] = useState<'UPI' | 'Card' | 'Net Banking'>('UPI');
  const [upiId, setUpiId] = useState('success@razorpay');
  const [cardNumber, setCardNumber] = useState('4532 8921 7843 9012');
  const [cardExpiry, setCardExpiry] = useState('08/29');
  const [cardCvv, setCardCvv] = useState('482');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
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

  const lateFee = bill.calculated_late_fee || 0;
  const payableAmount = bill.payable_amount || bill.total_amount;

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    setErrorMsg(null);

    try {
      const res = await executeRazorpayPayment({
        paymentType: 'bill',
        customerId: bill.customer_id,
        billId: bill.bill_id,
        paymentMode,
        simulateFailure,
        upiId,
      });

      setReceipt({
        payment_id: res.payment_id,
        bill_id: bill.bill_id,
        customer_id: bill.customer_id,
        amount: res.amount,
        payment_mode: res.payment_mode as any,
        transaction_id: res.transaction_id,
        payment_status: 'Success',
        payment_date: res.payment_date,
        billing_month: bill.billing_month,
      });

      onSuccess();
    } catch (err: any) {
      setErrorMsg(err.message || 'Razorpay payment failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              {receipt ? 'Payment Receipt' : 'Razorpay Test Payment Gateway'}
            </h3>
            <p className="text-xs text-slate-500">Bill ID: {bill.bill_id} • Billing Month: {bill.billing_month}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {receipt ? (
          /* Receipt View */
          <div className="p-6">
            <div className="text-center mb-6">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center mb-3">
                <CheckCircle className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">Payment Successful</h4>
              <p className="text-xs text-slate-500">Transaction ID: {receipt.transaction_id}</p>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2 mb-6">
              <div className="flex justify-between">
                <span className="text-slate-500">Payment ID:</span>
                <span className="font-mono font-medium text-slate-900">{receipt.payment_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer ID:</span>
                <span className="font-mono text-slate-900">{receipt.customer_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Billing Cycle:</span>
                <span className="font-medium text-slate-900">{receipt.billing_month}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Mode:</span>
                <span className="font-medium text-slate-900">{receipt.payment_mode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date & Time:</span>
                <span className="text-slate-900">{receipt.payment_date}</span>
              </div>
              {lateFee > 0 && (
                <div className="flex justify-between text-amber-600">
                  <span>Late Fee Applied:</span>
                  <span>+₹{lateFee.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                <span>Total Amount Paid:</span>
                <span className="text-emerald-600">₹{receipt.amount.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={handlePrint}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 font-semibold text-xs text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" /> Download Receipt
              </button>
              <button
                onClick={onClose}
                className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 font-semibold text-xs text-white hover:bg-blue-700 shadow-md shadow-blue-500/20"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Payment Form */
          <form onSubmit={handlePay} className="p-6">
            
            {/* Amount & Late Fee Banner */}
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white p-4 rounded-xl mb-5 shadow-sm">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs text-slate-400">Total Payable Amount</p>
                  <p className="text-2xl font-black text-white mt-0.5">₹{payableAmount.toFixed(2)}</p>
                </div>
                <div className="text-right text-xs">
                  <span className="text-slate-400">Due Date: </span>
                  <span className="font-semibold">{bill.due_date}</span>
                </div>
              </div>

              {bill.is_overdue && (
                <div className="mt-3 pt-2.5 border-t border-slate-700/80 flex items-center justify-between text-xs text-amber-300">
                  <span className="flex items-center gap-1.5 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> Overdue: Late fee applied
                  </span>
                  <span className="font-semibold">+₹{lateFee.toFixed(2)}</span>
                </div>
              )}
            </div>

            {rzpMode === 'razorpay' ? (
              <div className="text-xs text-slate-600 bg-indigo-50/70 p-3.5 rounded-xl border border-indigo-200 mb-4 flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  Powered by <strong>Razorpay Test Gateway</strong>. Clicking Pay below opens Razorpay Checkout (UPI, Cards, Net Banking).
                </span>
              </div>
            ) : (
              <>
            {/* Payment Mode Selector */}
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Select Payment Method
            </label>
            <div className="grid grid-cols-3 gap-2 mb-4">
              <button
                type="button"
                onClick={() => setPaymentMode('UPI')}
                className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 transition-all text-xs font-semibold ${
                  paymentMode === 'UPI'
                    ? 'border-blue-600 bg-blue-50/60 text-blue-700 shadow-xs ring-1 ring-blue-600'
                    : 'border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <QrCode className="w-5 h-5" /> UPI Apps
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode('Card')}
                className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 transition-all text-xs font-semibold ${
                  paymentMode === 'Card'
                    ? 'border-blue-600 bg-blue-50/60 text-blue-700 shadow-xs ring-1 ring-blue-600'
                    : 'border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <CreditCard className="w-5 h-5" /> Debit / Credit
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode('Net Banking')}
                className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 transition-all text-xs font-semibold ${
                  paymentMode === 'Net Banking'
                    ? 'border-blue-600 bg-blue-50/60 text-blue-700 shadow-xs ring-1 ring-blue-600'
                    : 'border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <Building className="w-5 h-5" /> Net Banking
              </button>
            </div>

            {/* Mode-specific Fields */}
            {paymentMode === 'UPI' && (
              <div className="space-y-2 mb-4">
                <label className="block text-xs font-semibold text-slate-700">UPI ID / VPA</label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="username@bank"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
                <div className="flex gap-2 pt-1">
                  {['success@razorpay', 'failure@razorpay', '@okhdfcbank'].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setUpiId(val.startsWith('@') ? `customer${val}` : val)}
                      className="text-[11px] bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded text-slate-600"
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {paymentMode === 'Card' && (
              <div className="space-y-3 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Card Number</label>
                  <input
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="4532 8921 7843 9012"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Expiry (MM/YY)</label>
                    <input
                      type="text"
                      required
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="08/29"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">CVV</label>
                    <input
                      type="password"
                      maxLength={4}
                      required
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      placeholder="•••"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>
            )}

            {paymentMode === 'Net Banking' && (
              <div className="space-y-2 mb-4">
                <label className="block text-xs font-semibold text-slate-700">Select Bank</label>
                <select
                  value={selectedBank}
                  onChange={(e) => setSelectedBank(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden bg-white"
                >
                  <option>HDFC Bank</option>
                  <option>State Bank of India (SBI)</option>
                  <option>ICICI Bank</option>
                  <option>Axis Bank</option>
                  <option>Kotak Mahindra Bank</option>
                  <option>Punjab National Bank</option>
                </select>
              </div>
            )}

            {/* Simulation Options for Requirement 3.3 Failure Testing */}
            <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200 mb-4">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-amber-900 font-medium">
                <input
                  type="checkbox"
                  checked={simulateFailure}
                  onChange={(e) => setSimulateFailure(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                Simulate Payment Gateway Failure (Bank decline test)
              </label>
            </div>
              </>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2 mb-4">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isProcessing}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Verifying through Gateway...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" /> Pay ₹{payableAmount.toFixed(2)} via Razorpay
                </>
              )}
            </button>
          </form>
        )}

      </div>
    </div>
  );
};
