import React, { useState } from 'react';
import { QuoteData, Customer } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  savedQuotes: QuoteData[];
  onSelectQuote: (quote: QuoteData) => void;
  onDeleteQuote: (estNum: string) => void;
  customers: Customer[];
  onSelectCustomer: (cust: Customer) => void;
}

export const ClientRecallModal: React.FC<Props> = ({
  isOpen,
  onClose,
  savedQuotes,
  onSelectQuote,
  onDeleteQuote,
  customers,
  onSelectCustomer,
}) => {
  const [activeTab, setActiveTab] = useState<'quotes' | 'customers'>('quotes');
  const [searchQuery, setSearchQuery] = useState('');

  if (!isOpen) return null;

  const filteredQuotes = savedQuotes.filter(q => {
    const qStr = searchQuery.toLowerCase();
    return (
      q.estimateNumber.toLowerCase().includes(qStr) ||
      q.client.toLowerCase().includes(qStr) ||
      q.project.toLowerCase().includes(qStr)
    );
  });

  const filteredCustomers = customers.filter(c => {
    const qStr = searchQuery.toLowerCase();
    return (
      c.company.toLowerCase().includes(qStr) ||
      c.contacts.some(cnt => cnt.toLowerCase().includes(qStr)) ||
      c.email.toLowerCase().includes(qStr)
    );
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden text-slate-800">
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h3 className="font-bold text-sm">Quote & Client Recall Center</h3>
            <div className="flex bg-slate-800 rounded p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('quotes')}
                className={`px-3 py-1 rounded font-semibold transition ${activeTab === 'quotes' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
              >
                Saved Quotes ({savedQuotes.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('customers')}
                className={`px-3 py-1 rounded font-semibold transition ${activeTab === 'customers' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
              >
                Client Directory ({customers.length})
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white rounded p-1 text-xs"
          >
            ✕
          </button>
        </div>

        {/* Search Bar */}
        <div className="p-3 border-b border-slate-200 bg-slate-50">
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={activeTab === 'quotes' ? 'Filter quotes by #, client name, or project...' : 'Search clients by company, contact, or email...'}
            className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white focus:outline-none focus:border-blue-600"
          />
        </div>

        {/* Content Body */}
        <div className="p-4 overflow-y-auto flex-1 max-h-[55vh]">
          {activeTab === 'quotes' ? (
            filteredQuotes.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs italic">
                {savedQuotes.length === 0
                  ? 'No quotes saved yet. Click "Save Quote JSON" on the quote page to store quotes.'
                  : 'No matching quotes found.'}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {filteredQuotes.map(q => {
                  const total = q.items.reduce((s, itm) => s + (itm.qty * itm.price), 0);
                  return (
                    <div
                      key={q.estimateNumber}
                      className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:border-blue-500 hover:bg-blue-50/30 transition text-xs"
                    >
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-blue-900 bg-blue-100/80 px-2 py-0.5 rounded">
                            #{q.estimateNumber}
                          </span>
                          <span className="font-bold text-slate-900">{q.client || 'Unspecified Client'}</span>
                        </div>
                        <div className="text-slate-500 text-[11px]">
                          Project: <span className="font-medium text-slate-700">{q.project || 'General'}</span> · Date: {q.date} · Items: {q.items.length}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-emerald-700 text-sm">
                          ${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectQuote(q);
                            onClose();
                          }}
                          className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded text-xs transition"
                        >
                          Open Quote
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteQuote(q.estimateNumber)}
                          className="text-red-500 hover:text-red-700 p-1"
                          title="Delete from saved list"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            filteredCustomers.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs italic">
                No matching clients found in directory.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {filteredCustomers.map((c, i) => (
                  <div
                    key={i}
                    onClick={() => {
                      onSelectCustomer(c);
                      onClose();
                    }}
                    className="p-3 rounded-lg border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 cursor-pointer transition text-xs flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{c.company}</div>
                      <div className="text-slate-500 text-[11px] mt-0.5">
                        Contacts: {c.contacts.join(', ') || 'None specified'}
                      </div>
                      {c.email && (
                        <div className="text-slate-500 text-[11px]">Email: {c.email}</div>
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px]">
                      <span className="text-blue-800 font-semibold">Terms: {c.terms || '50% down'}</span>
                      <span className="text-blue-600 font-bold hover:underline">Select Client →</span>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>

        <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 text-white rounded text-xs font-semibold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
