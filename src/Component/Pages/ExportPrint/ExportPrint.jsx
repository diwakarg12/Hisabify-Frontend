import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaArrowLeft, FaPrint } from 'react-icons/fa';
import Button from '../../Common/Primitives/Button';
import { api } from '../../../api/client';
import { categoryInfo } from '../../../helpers/categories';
import { formatMoney } from '../../../helpers/formatters';
import { KIND_LABELS, totals } from '../../../helpers/csv';

const money = (paise) => formatMoney((paise || 0) / 100);
const monthLabel = (key) => {
  const m = /^(\d{4})-(\d{2})$/.exec(key || '');
  return m
    ? new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' })
    : key;
};

// Printable export (#12): a plain page without the app's header and menu.
// The browser's "Save as PDF" turns it into a PDF; no PDF library needed.
const ExportPrint = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const scope = params.get('scope') || 'personal';
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });

  useEffect(() => {
    let alive = true;
    api
      .get(`/export?${new URLSearchParams({ scope, from, to })}`)
      .then((data) => {
        if (alive) setState({ status: 'ready', data, error: '' });
      })
      .catch((err) => {
        if (alive) setState({ status: 'error', data: null, error: err?.message || 'Export failed' });
      });
    return () => {
      alive = false;
    };
  }, [scope, from, to]);

  const rows = useMemo(() => state.data?.rows || [], [state.data]);
  const t = useMemo(() => totals(rows), [rows]);
  const isGroup = scope.startsWith('group:');

  useEffect(() => {
    if (state.status !== 'ready') return undefined;
    const id = setTimeout(() => window.print(), 300);
    return () => clearTimeout(id);
  }, [state.status]);

  const period = from === to ? monthLabel(from) : `${monthLabel(from)} – ${monthLabel(to)}`;

  return (
    <div className="min-h-screen bg-white text-black px-4 sm:px-8 py-6 print:p-0" data-testid="export-print-page">
      <div className="flex flex-wrap gap-2 mb-6 print:hidden">
        <Button variant="secondary" icon={FaArrowLeft} onClick={() => navigate('/setting')}>
          Back to Settings
        </Button>
        <Button icon={FaPrint} onClick={() => window.print()} disabled={state.status !== 'ready'}>
          Print / Save as PDF
        </Button>
      </div>

      {state.status === 'loading' && <p>Loading…</p>}
      {state.status === 'error' && (
        <p role="alert" className="text-red-700">
          {state.error}
        </p>
      )}

      {state.status === 'ready' && (
        <>
          <header className="mb-4">
            <h1 className="text-2xl font-bold">Hisabify: {state.data.title}</h1>
            <p className="text-sm">
              {period}
              {state.data.generatedFor ? ` · ${state.data.generatedFor}` : ''}
            </p>
          </header>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 text-sm">
            <div>
              <dt className="text-gray-600">Entries</dt>
              <dd className="font-bold">{t.count}</dd>
            </div>
            <div>
              <dt className="text-gray-600">
                {isGroup ? 'Group spending' : scope === 'all' ? 'Expenses (full amounts)' : 'Spending'}
              </dt>
              <dd className="font-bold">{money(t.spentPaise)}</dd>
            </div>
            <div>
              <dt className="text-gray-600">Your share</dt>
              <dd className="font-bold">{money(t.mySharePaise)}</dd>
            </div>
            {!isGroup && (
              <div>
                <dt className="text-gray-600">Lent / borrowed</dt>
                <dd className="font-bold">
                  {money(t.lentPaise)} / {money(t.borrowedPaise)}
                </dd>
              </div>
            )}
            {isGroup && (
              <div>
                <dt className="text-gray-600">Settled</dt>
                <dd className="font-bold">{money(t.settledPaise)}</dd>
              </div>
            )}
          </dl>

          {rows.length === 0 ? (
            <p>Nothing in this period.</p>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-black text-left">
                  <th className="py-1 pr-2">Date</th>
                  <th className="py-1 pr-2">Type</th>
                  {!isGroup && <th className="py-1 pr-2">Group</th>}
                  <th className="py-1 pr-2">Description</th>
                  <th className="py-1 pr-2">Category</th>
                  <th className="py-1 pr-2">Paid by / Person</th>
                  <th className="py-1 pr-2 text-right">Amount</th>
                  <th className="py-1 text-right">Your share</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-gray-300 align-top break-inside-avoid">
                    <td className="py-1 pr-2 whitespace-nowrap">{r.date}</td>
                    <td className="py-1 pr-2">
                      {r.kind === 'lendBorrow' ? (r.direction === 'lent' ? 'Lent' : 'Borrowed') : KIND_LABELS[r.kind]}
                    </td>
                    {!isGroup && <td className="py-1 pr-2">{r.group}</td>}
                    <td className="py-1 pr-2">
                      {r.description}
                      {r.note ? <span className="block text-gray-600">{r.note}</span> : null}
                    </td>
                    <td className="py-1 pr-2">{r.kind === 'expense' ? categoryInfo(r.category).display : ''}</td>
                    <td className="py-1 pr-2">
                      {r.kind === 'lendBorrow'
                        ? r.counterparty
                        : r.kind === 'settlement'
                          ? `${r.paidBy} → ${r.paidTo}`
                          : r.paidBy}
                    </td>
                    <td className="py-1 pr-2 text-right whitespace-nowrap">{money(r.amountPaise)}</td>
                    <td className="py-1 text-right whitespace-nowrap">
                      {r.yourSharePaise === null || r.yourSharePaise === undefined ? '' : money(r.yourSharePaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-4 text-[10px] text-gray-500">
            Made with Hisabify on {new Date().toLocaleDateString('en-IN')}.
          </p>
        </>
      )}
    </div>
  );
};

export default ExportPrint;
