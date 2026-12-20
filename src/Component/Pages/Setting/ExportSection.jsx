import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { FaFileCsv, FaPrint, FaShareAlt } from 'react-icons/fa';
import Button from '../../Common/Primitives/Button';
import { api, showError } from '../../../api/client';
import { getAllGroup } from '../../../redux/groupSlice';
import { categoryInfo } from '../../../helpers/categories';
import { toCsv, exportFileName, monthKeyOf, monthsBetween } from '../../../helpers/csv';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_MONTHS = 24;

const fieldClass = 'tactile-input w-full h-11 px-3 text-base text-[var(--text-primary)] bg-[var(--surface-1)]';

// Settings → Your data (#12): CSV made in the browser, or a printable page for
// "Save as PDF". The server returns plain rows for the chosen period.
const ExportSection = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { groups = [], groupsStatus } = useSelector((s) => s.group);

  const now = monthKeyOf();
  const [scope, setScope] = useState('personal');
  const [from, setFrom] = useState(`${now.slice(0, 4)}-01`);
  const [to, setTo] = useState(now);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shareFile, setShareFile] = useState(null);

  useEffect(() => {
    if (groupsStatus === 'idle') dispatch(getAllGroup());
  }, [dispatch, groupsStatus]);

  const validate = () => {
    if (!MONTH_RE.test(from) || !MONTH_RE.test(to)) return 'Choose a month for both "From" and "To"';
    if (from > to) return '"From" must not be after "To"';
    if (monthsBetween(from, to) > MAX_MONTHS) return `Choose at most ${MAX_MONTHS} months`;
    return '';
  };

  const query = () => new URLSearchParams({ scope, from, to }).toString();

  const downloadCsv = async () => {
    const problem = validate();
    setError(problem);
    setShareFile(null);
    if (problem) return;
    setBusy(true);
    try {
      const data = await api.get(`/export?${query()}`, { background: true });
      const csv = toCsv(data.rows || [], (v) => categoryInfo(v).display);
      const name = exportFileName(data.title, from, to);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      // Installed iPhone apps often ignore a download link: offer the share sheet too.
      try {
        const file = new File([blob], name, { type: 'text/csv' });
        if (navigator.canShare?.({ files: [file] })) setShareFile(file);
      } catch {
        // File constructor unsupported: no share button
      }
      if (!data.rows?.length) setError('Nothing in this period. The file has only the column titles.');
    } catch (err) {
      showError(err, 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    try {
      await navigator.share({ files: [shareFile], title: shareFile.name });
    } catch {
      // the user closed the share sheet
    }
  };

  const openPrint = () => {
    const problem = validate();
    setError(problem);
    if (!problem) navigate(`/export/print?${query()}`);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="block space-y-1.5 sm:col-span-3">
          <span className="block text-sm font-semibold text-[var(--text-primary)]">What</span>
          <select name="exportScope" value={scope} onChange={(e) => setScope(e.target.value)} className={fieldClass}>
            <option value="personal">Personal expenses and Lend &amp; Borrow</option>
            <option value="all">Everything (personal and all my groups)</option>
            {groups.map((g) => (
              <option key={g._id} value={`group:${g._id}`}>
                Group: {g.groupName}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="block text-sm font-semibold text-[var(--text-primary)]">From</span>
          <input
            type="month"
            name="exportFrom"
            value={from}
            max={now}
            onChange={(e) => setFrom(e.target.value)}
            className={fieldClass}
            placeholder="YYYY-MM"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-sm font-semibold text-[var(--text-primary)]">To</span>
          <input
            type="month"
            name="exportTo"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className={fieldClass}
            placeholder="YYYY-MM"
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-[var(--negative)]" data-testid="export-error">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button icon={FaFileCsv} onClick={downloadCsv} isLoading={busy} data-testid="export-csv">
          Download CSV
        </Button>
        <Button variant="secondary" icon={FaPrint} onClick={openPrint} data-testid="export-print">
          Print / Save as PDF
        </Button>
        {shareFile && (
          <Button variant="secondary" icon={FaShareAlt} onClick={share}>
            Share file
          </Button>
        )}
      </div>
      <p className="text-xs text-[var(--text-muted)]">Up to {MAX_MONTHS} months at a time. Amounts are in rupees.</p>
    </div>
  );
};

export default ExportSection;
