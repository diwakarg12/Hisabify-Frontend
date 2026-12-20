import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { fetchLendBorrow, deleteLendBorrow } from '../../../redux/lendBorrowSlice';
import { useSignal } from '../../../realtime/signals';
import { summarizeContacts, contactKeyFromParam, whatsappUrl } from '../../../helpers/lendBorrow';
import { formatMoney, formatOkCreditDate, formatTimeOnly } from '../../../helpers/formatters';
import Card from '../../Common/Primitives/Card';
import Button from '../../Common/Primitives/Button';
import Input from '../../Common/Primitives/Input';
import EmptyState from '../../Common/Primitives/EmptyState';
import { AddLendBorrowModal } from '../../Common/Lazy/LazyModals';
import { useConfirm } from '../../Common/Modal/useConfirm';
import Modal from '../../Common/Modal/Modal';
import {
  FaSearch,
  FaPlus,
  FaTrashAlt,
  FaEdit,
  FaArrowUp,
  FaArrowDown,
  FaUser,
  FaChevronLeft,
  FaFileAlt,
  FaCheck,
  FaShareAlt,
  FaTimes,
  FaUserCheck,
  FaExchangeAlt,
} from 'react-icons/fa';

export const LendBorrowContainer = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const transactionsContainerRef = useRef(null);

  const records = useSelector((state) => state.lendBorrow.records);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState('lent');
  const [modalContact, setModalContact] = useState(null);
  const [recordToEdit, setRecordToEdit] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPersonKey, setSelectedPersonKey] = useState(null);

  // Status Filter: 'all' | 'get' | 'give' | 'settled'
  const [statusFilter, setStatusFilter] = useState('all');
  const [isStatementOpen, setIsStatementOpen] = useState(false);

  useEffect(() => {
    dispatch(fetchLendBorrow());
  }, [dispatch]);

  // Live updates (#13): a shared record or a linked settlement changed.
  useSignal((s) => {
    if (s.t === 'lb' || s.t === 'group' || s.t === 'resync') dispatch(fetchLendBorrow({ isBackground: true }));
  });

  // Lock outer main scroll container when inside transaction detail page so ONLY transactions can scroll
  useEffect(() => {
    const mainEl = document.querySelector('main');
    if (selectedPersonKey) {
      if (mainEl) {
        mainEl.scrollTop = 0;
        mainEl.style.overflow = 'hidden';
      }
      // Reset transactions scroll to top so all transactions are visible from the start
      if (transactionsContainerRef.current) {
        transactionsContainerRef.current.scrollTop = 0;
      }
    } else {
      if (mainEl) {
        mainEl.style.overflow = '';
      }
    }

    return () => {
      if (mainEl) {
        mainEl.style.overflow = '';
      }
    };
  }, [selectedPersonKey]);

  // Contacts with totals and running balances (helpers/lendBorrow.js).
  const {
    byKey: contactsMap,
    totalYouWillGet,
    totalYouWillGive,
  } = useMemo(() => summarizeContacts(records), [records]);

  // Filtered contacts list
  const contactsList = useMemo(() => {
    return Object.values(contactsMap)
      .filter((c) => {
        const matchesSearch = !searchQuery.trim() || c.name.toLowerCase().includes(searchQuery.toLowerCase().trim());

        if (!matchesSearch) return false;
        if (statusFilter === 'get') return c.netBalance > 0;
        if (statusFilter === 'give') return c.netBalance < 0;
        if (statusFilter === 'settled') return c.netBalance === 0;
        return true;
      })
      .sort((a, b) => new Date(b.lastDate || 0) - new Date(a.lastDate || 0));
  }, [contactsMap, searchQuery, statusFilter]);

  const activeContact = selectedPersonKey ? contactsMap[selectedPersonKey] : null;

  // Handle auto-opening contact detail view when navigated from Dashboard or direct link
  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const contactFromParam = searchParams.get('contact');
    const contactKeyFromState = location.state?.selectedContactKey;

    const rawTarget = contactKeyFromState || contactFromParam;
    if (rawTarget) {
      const targetKey = contactKeyFromParam(rawTarget);
      if (contactsMap[targetKey]) {
        setSelectedPersonKey(targetKey);
      }
    }
  }, [location, contactsMap]);

  const handleBackToContacts = () => {
    setSelectedPersonKey(null);
    if (location.search || location.state?.selectedContactKey) {
      navigate('/lend-borrow', { replace: true, state: {} });
    }
  };

  const handleDeleteRecord = async (rec) => {
    if (rec.canDelete === false) return;
    const personName = rec.counterparty?.name || 'this person';
    const isConfirmed = await confirm({
      title: 'Delete Record',
      message: rec.shared
        ? `Delete this record with '${personName}'? It is shared, so it is removed for them too, and they are told.`
        : `Delete transaction for '${personName}'? This action cannot be undone.`,
      confirmText: 'Delete Record',
      cancelText: 'Cancel',
      variant: 'danger',
    });

    if (isConfirmed) {
      try {
        await dispatch(deleteLendBorrow({ id: rec.id })).unwrap();
      } catch {
        // The error was already shown.
      }
    }
  };

  // contact: { name, userId, phone } to pre-fill, or null for a new person.
  const openNewTransaction = (type = 'lent', contact = null) => {
    setRecordToEdit(null);
    setModalType(type);
    setModalContact(
      contact ? { name: contact.name, userId: contact.userId || null, phone: contact.phone || null } : null,
    );
    setIsModalOpen(true);
  };

  const openEditTransaction = (rec) => {
    setRecordToEdit(rec);
    setIsModalOpen(true);
  };

  // Group active contact transactions by date
  const groupedChatTransactions = useMemo(() => {
    if (!activeContact?.transactions) return [];
    const groups = [];
    let currentGroup = null;

    activeContact.transactions.forEach((tx) => {
      const dateLabel = formatOkCreditDate(tx.date || tx.createdAt);
      if (!currentGroup || currentGroup.dateLabel !== dateLabel) {
        currentGroup = { dateLabel, items: [] };
        groups.push(currentGroup);
      }
      currentGroup.items.push(tx);
    });

    return groups;
  }, [activeContact]);

  // Send WhatsApp Payment Reminder (exact amount, paise included).
  const exactMoney = (amt) => formatMoney(amt);
  const handleWhatsAppRemind = () => {
    if (!activeContact) return;
    const balance = activeContact.netBalance;
    let message = '';
    if (balance > 0) {
      message = `Hi ${activeContact.name}, your total due balance on Hisabify is ${exactMoney(
        balance,
      )}. Please settle it at your earliest convenience. Thank you!`;
    } else if (balance < 0) {
      message = `Hi ${activeContact.name}, I owe you a balance of ${exactMoney(
        Math.abs(balance),
      )}. I will settle it soon. Thank you!`;
    } else {
      message = `Hi ${activeContact.name}, our account balance is completely settled (₹0). Thank you!`;
    }
    // To the saved number when there is one; otherwise WhatsApp asks whom to send to.
    window.open(whatsappUrl(activeContact.phone, message), '_blank', 'noopener');
  };

  return (
    <div className="max-w-7xl mx-auto w-full">
      {/* 1. OVERALL TOTALS BANNER (ONLY SHOWN ON MAIN CONTACTS OVERVIEW SCREEN) */}
      {!selectedPersonKey && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          {/* Total Receivable Card */}
          <div className="tactile-card rounded-2xl p-5 bg-[var(--surface-1)] border border-[var(--border)] relative overflow-hidden shadow-[var(--shadow-3d)] transition-all hover:shadow-[var(--shadow-3d-hover)] group">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400" />
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[var(--positive)] animate-pulse" />
                  <span className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                    Total Receivable
                  </span>
                </div>
                <div className="text-3xl sm:text-4xl font-black text-[var(--positive)] tabular-nums tracking-tight">
                  {formatMoney(totalYouWillGet)}
                </div>
                <p className="text-xs text-[var(--text-muted)] font-medium pt-0.5">
                  You will collect from{' '}
                  <strong className="text-[var(--text-primary)] font-semibold">
                    {contactsList.filter((c) => c.netBalance > 0).length}
                  </strong>{' '}
                  contact{contactsList.filter((c) => c.netBalance > 0).length !== 1 ? 's' : ''}
                </p>
              </div>

              <div className="w-12 h-12 rounded-2xl bg-[var(--positive-bg)] text-[var(--positive)] flex items-center justify-center font-bold shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                <FaArrowDown className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Total Payable Card */}
          <div className="tactile-card rounded-2xl p-5 bg-[var(--surface-1)] border border-[var(--border)] relative overflow-hidden shadow-[var(--shadow-3d)] transition-all hover:shadow-[var(--shadow-3d-hover)] group">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 to-red-400" />
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[var(--negative)] animate-pulse" />
                  <span className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                    Total Payable
                  </span>
                </div>
                <div className="text-3xl sm:text-4xl font-black text-[var(--negative)] tabular-nums tracking-tight">
                  {formatMoney(totalYouWillGive)}
                </div>
                <p className="text-xs text-[var(--text-muted)] font-medium pt-0.5">
                  You have to give to{' '}
                  <strong className="text-[var(--text-primary)] font-semibold">
                    {contactsList.filter((c) => c.netBalance < 0).length}
                  </strong>{' '}
                  contact{contactsList.filter((c) => c.netBalance < 0).length !== 1 ? 's' : ''}
                </p>
              </div>

              <div className="w-12 h-12 rounded-2xl bg-[var(--negative-bg)] text-[var(--negative)] flex items-center justify-center font-bold shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                <FaArrowUp className="w-5 h-5" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 1: CUSTOMER NAME TILES OVERVIEW (Shown when no contact is selected) */}
      {!selectedPersonKey ? (
        <div className="space-y-4 pb-6">
          {/* Header Controls & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-[var(--surface-1)] p-4 rounded-2xl border border-[var(--border)] shadow-[var(--shadow-3d)]">
            <div className="w-full sm:w-72">
              <Input
                placeholder="Search contact name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                leftIcon={FaSearch}
                className="w-full text-xs"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto text-xs">
              {[
                { id: 'all', label: 'All Contacts' },
                { id: 'get', label: 'You Get' },
                { id: 'give', label: 'You Give' },
                { id: 'settled', label: 'Settled' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-[var(--brand)] text-white shadow-xs'
                      : 'bg-[var(--surface-2)] text-[var(--text-secondary)] hover:bg-[var(--border)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <Button
              variant="primary"
              onClick={() => openNewTransaction('lent', null)}
              icon={FaPlus}
              className="font-bold text-xs h-10 w-full sm:w-auto"
            >
              Add New Contact
            </Button>
          </div>

          {/* Customer Name Tiles Grid */}
          {contactsList.length === 0 ? (
            <Card className="p-8 text-center bg-[var(--surface-1)] shadow-[var(--shadow-3d)]">
              <EmptyState
                title="No Contact Tiles Found"
                description="Start by adding your first customer or friend transaction."
                actionLabel="Add Customer Record"
                onAction={() => openNewTransaction('lent')}
                icon={FaUser}
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {contactsList.map((contact) => {
                const isGet = contact.netBalance > 0;
                const isGive = contact.netBalance < 0;

                return (
                  <div
                    key={contact.key}
                    onClick={() => setSelectedPersonKey(contact.key)}
                    className="tactile-card rounded-2xl p-4.5 bg-[var(--surface-1)] border border-[var(--border)] shadow-[var(--shadow-3d)] hover:shadow-[var(--shadow-3d-hover)] hover:border-[var(--brand)]/40 transition-all cursor-pointer space-y-3.5 group flex flex-col justify-between"
                  >
                    {/* Top Row: Avatar + Name on Left, Prominent Net Balance on Right */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-11 h-11 rounded-2xl bg-[var(--brand-light)] text-[var(--brand)] font-black text-base flex items-center justify-center shrink-0 border border-[var(--brand)]/20 shadow-xs group-hover:scale-105 transition-transform">
                          {contact.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-bold text-base text-[var(--text-primary)] group-hover:text-[var(--brand)] transition-colors truncate flex items-center gap-1.5">
                            <span className="truncate">{contact.name}</span>
                            {contact.hasAccount && (
                              <span
                                className="shrink-0 text-[9px] font-black uppercase tracking-wider text-[var(--positive)] bg-[var(--positive-bg)] border border-[var(--positive)]/30 px-1.5 py-0.5 rounded inline-flex items-center gap-1"
                                title="On Hisabify: you both see these records"
                              >
                                <FaUserCheck className="w-2.5 h-2.5" /> Shared
                              </span>
                            )}
                          </h3>
                          <span className="text-[11px] text-[var(--text-muted)] font-medium block truncate">
                            {contact.transactions.length} entry • {formatOkCreditDate(contact.lastDate)}
                          </span>
                        </div>
                      </div>

                      {/* Prominent Net Result on the Top Right */}
                      <div className="text-right shrink-0">
                        <span
                          className={`text-lg sm:text-xl font-black tabular-nums block leading-tight ${
                            isGet
                              ? 'text-[var(--positive)]'
                              : isGive
                                ? 'text-[var(--negative)]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {isGet
                            ? `+${formatMoney(contact.netBalance)}`
                            : isGive
                              ? `-${formatMoney(Math.abs(contact.netBalance))}`
                              : '₹0'}
                        </span>
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider block ${
                            isGet
                              ? 'text-[var(--positive)]'
                              : isGive
                                ? 'text-[var(--negative)]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {isGet ? 'You get' : isGive ? 'You give' : 'Settled'}
                        </span>
                      </div>
                    </div>

                    {/* Bottom Strip: Sleek Gave vs Took breakdown with hover arrow */}
                    <div className="pt-2.5 border-t border-[var(--border)]/60 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <div className="flex items-center gap-3 font-medium text-[11px]">
                        <span>
                          Gave:{' '}
                          <strong className="text-[var(--negative)] font-bold">{formatMoney(contact.lentTotal)}</strong>
                        </span>
                        <span className="text-[var(--border-strong)]">•</span>
                        <span>
                          Took:{' '}
                          <strong className="text-[var(--positive)] font-bold">
                            {formatMoney(contact.borrowedTotal)}
                          </strong>
                        </span>
                      </div>

                      <span className="text-[11px] font-bold text-[var(--brand)] group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
                        View <span className="text-sm">→</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* VIEW 2: CUSTOMER DETAIL TRANSACTION SCREEN (STRICT 3-COMPONENT FIXED LAYOUT) */
        <div className="tactile-card rounded-2xl overflow-hidden shadow-[var(--shadow-3d)] bg-[var(--surface-1)] border border-[var(--border)] flex flex-col h-[calc(100dvh-10.5rem)] md:h-[calc(100dvh-7.5rem)] relative">
          {/* COMPONENT 1: FIXED HEADER (EXACTLY 5 ITEMS: BACK ARROW, AVATAR, NAME, FILE ICON, REMIND BUTTON) */}
          <div className="p-3.5 px-4 border-b border-[var(--border)] bg-[var(--surface-1)] shrink-0 z-10 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {/* 1. Back Arrow Button */}
              <button
                onClick={handleBackToContacts}
                className="p-2 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] transition-colors border border-[var(--border)] flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Back to contacts list"
                title="Back to All Contacts"
              >
                <FaChevronLeft className="w-4 h-4" />
              </button>

              {/* 2. Avatar Circle */}
              <div className="w-10 h-10 rounded-full bg-[var(--brand)] text-white font-black text-base flex items-center justify-center shrink-0 shadow-sm">
                {(activeContact?.name || 'C').charAt(0).toUpperCase()}
              </div>

              {/* 3. Contact Name */}
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-base sm:text-lg text-[var(--text-primary)] leading-snug truncate">
                  {activeContact?.name || 'Customer Account'}
                </h3>
                {activeContact?.hasAccount && (
                  <span className="text-[11px] text-[var(--positive)] font-semibold flex items-center gap-1">
                    <FaUserCheck className="w-3 h-3" /> On Hisabify · you both see these records
                  </span>
                )}
              </div>
            </div>

            {/* Items 4 & 5: File Icon & Remind Button */}
            <div className="flex items-center gap-2 shrink-0">
              {/* 4. Statement Report File Icon */}
              <button
                onClick={() => setIsStatementOpen(true)}
                className="p-2.5 rounded-xl border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] transition-colors flex items-center justify-center cursor-pointer"
                title="Account Statement Report"
              >
                <FaFileAlt className="w-4 h-4 text-[var(--brand)]" />
              </button>

              {/* 5. Remind Button */}
              <button
                onClick={handleWhatsAppRemind}
                className="px-4 py-2 rounded-xl bg-[var(--positive)] text-white font-bold text-xs hover:opacity-90 transition-opacity flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <FaShareAlt className="w-3 h-3" />
                <span>Remind</span>
              </button>
            </div>
          </div>

          {/* COMPONENT 2: TRANSACTIONS TIMELINE (THE ONLY SCROLLABLE ELEMENT ON THE SCREEN) */}
          <div
            ref={transactionsContainerRef}
            className="flex-1 overflow-y-auto p-4 space-y-6 bg-[var(--bg-page)]/40 min-h-0 overscroll-contain"
          >
            {groupedChatTransactions.map((group, gIdx) => (
              <div key={gIdx} className="space-y-4">
                {/* Date Divider Badge */}
                <div className="flex justify-center">
                  <span className="text-xs font-bold bg-[var(--surface-2)] text-[var(--text-secondary)] px-4 py-1 rounded-full border border-[var(--border)] shadow-xs">
                    {group.dateLabel}
                  </span>
                </div>

                {/* Transaction Cards: LEFT = TAKE / GOT, RIGHT = GIVE / GAVE */}
                {group.items.map((tx) => {
                  const isLent = tx.isLent; // true = GIVE (Right), false = TAKE (Left)

                  return (
                    <div
                      key={tx.id}
                      className={`flex flex-col ${isLent ? 'items-end' : 'items-start'} space-y-1 animate-fadeIn`}
                    >
                      {/* Modern Clean Bubble Card - Tap / Click to Edit on Mobile & Desktop */}
                      <div
                        onClick={() => openEditTransaction(tx)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openEditTransaction(tx);
                          }
                        }}
                        className={`p-3 px-4 rounded-2xl shadow-xs border max-w-[85%] sm:max-w-[65%] min-w-[160px] relative group transition-all cursor-pointer active:scale-[0.99] select-none hover:shadow-md ${
                          isLent
                            ? 'bg-[var(--surface-1)] border-rose-200 dark:border-rose-900/40 text-[var(--text-primary)] rounded-tr-xs hover:border-rose-400/60'
                            : 'bg-[var(--surface-1)] border-emerald-200 dark:border-emerald-900/40 text-[var(--text-primary)] rounded-tl-xs hover:border-emerald-400/60'
                        }`}
                        title="Click to view details or edit"
                      >
                        {/* Main Content Row: Arrow + Amount, Time + Status */}
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            {isLent ? (
                              <FaArrowUp className="w-3.5 h-3.5 text-[var(--negative)] shrink-0" />
                            ) : (
                              <FaArrowDown className="w-3.5 h-3.5 text-[var(--positive)] shrink-0" />
                            )}
                            <span
                              className={`text-lg sm:text-xl font-black tabular-nums tracking-tight ${
                                isLent ? 'text-[var(--negative)]' : 'text-[var(--positive)]'
                              }`}
                            >
                              {formatMoney(tx.amount)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] shrink-0">
                            <span>{formatTimeOnly(tx.createdAt || tx.date)}</span>
                            <FaCheck className="w-2.5 h-2.5 text-[var(--positive)] opacity-80" />
                          </div>
                        </div>

                        {/* Note / Remarks Description */}
                        {tx.note && (
                          <p className="text-xs text-[var(--text-secondary)] font-medium pt-1.5 mt-1 border-t border-[var(--border)]/40 leading-relaxed">
                            {tx.note}
                          </p>
                        )}

                        {/* Where it came from */}
                        {(tx.linked || !tx.createdByMe) && (
                          <div className="flex flex-wrap gap-1 pt-1.5">
                            {tx.linked && (
                              <span className="text-[10px] font-bold text-[var(--brand)] bg-[var(--brand-light)] px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                                <FaExchangeAlt className="w-2.5 h-2.5" /> From settlement · {tx.linked.groupName}
                              </span>
                            )}
                            {!tx.createdByMe && tx.createdByName && (
                              <span className="text-[10px] font-semibold text-[var(--text-muted)] bg-[var(--surface-2)] px-1.5 py-0.5 rounded">
                                added by {tx.createdByName}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Floating Action Controls on Hover (Desktop Quick Access) */}
                        {tx.canEdit !== false && (
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-3 right-2 flex items-center gap-1 bg-[var(--surface-1)] border border-[var(--border)] shadow-md rounded-lg p-0.5 z-10">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditTransaction(tx);
                              }}
                              className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)] rounded transition-colors cursor-pointer"
                              title="Edit Entry"
                            >
                              <FaEdit className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteRecord(tx);
                              }}
                              className="p-1 text-[var(--text-secondary)] hover:text-[var(--negative)] hover:bg-[var(--surface-2)] rounded transition-colors cursor-pointer"
                              title="Delete Entry"
                            >
                              <FaTrashAlt className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Cumulative Running Balance Subtext */}
                      <span className="text-[11px] font-bold text-[var(--text-primary)] px-1 tracking-wide">
                        {tx.runningBalanceText}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {/* COMPONENT 3: SINGLE FLOATING ACTION BUTTON (STATIONARY AT BOTTOM RIGHT) */}
          <button
            onClick={() => openNewTransaction('lent', activeContact)}
            className="absolute bottom-5 right-5 sm:bottom-6 sm:right-6 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white shadow-[var(--shadow-floating)] rounded-full px-5 py-3.5 flex items-center gap-2 font-bold text-xs sm:text-sm z-30 transition-all hover:scale-105 active:scale-95 border border-white/20 cursor-pointer"
            title="Add Transaction"
          >
            <FaPlus className="w-4 h-4" />
            <span>Add Transaction</span>
          </button>
        </div>
      )}

      {/* Account Statement Drawer Modal */}
      {isStatementOpen && activeContact && (
        <Modal open onClose={() => setIsStatementOpen(false)} panel={false} labelledBy="statement-title">
          <div className="bg-[var(--surface-1)] rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-[var(--border)]">
            <div className="p-4 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-2)]/50">
              <div>
                <h3 id="statement-title" className="font-bold text-lg text-[var(--text-primary)]">
                  Account Statement - {activeContact.name}
                </h3>
                <span className="text-xs text-[var(--text-muted)]">
                  Total Entries: {activeContact.transactions.length}
                </span>
              </div>
              <button
                onClick={() => setIsStatementOpen(false)}
                aria-label="Close statement"
                className="p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <FaTimes />
              </button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-3 font-mono text-xs">
              <div className="grid grid-cols-4 font-bold border-b border-[var(--border)] pb-2 text-[var(--text-secondary)]">
                <span>Date</span>
                <span>Type</span>
                <span>Amount</span>
                <span className="text-right">Running Balance</span>
              </div>

              {activeContact.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="grid grid-cols-4 py-1.5 border-b border-[var(--border)]/30 text-[var(--text-primary)]"
                >
                  <span>{formatOkCreditDate(tx.date || tx.createdAt)}</span>
                  <span className={tx.isLent ? 'text-[var(--negative)] font-bold' : 'text-[var(--positive)] font-bold'}>
                    {tx.isLent ? 'GIVE' : 'TAKE'}
                  </span>
                  <span>{formatMoney(tx.amount)}</span>
                  <span className="text-right font-bold">{tx.runningBalanceText}</span>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-[var(--border)] flex justify-end gap-2 bg-[var(--surface-2)]/50">
              <Button size="sm" variant="secondary" onClick={() => setIsStatementOpen(false)}>
                Close
              </Button>
              <Button size="sm" variant="primary" onClick={() => window.print()}>
                Print / Save PDF
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Global Add / Edit Lend & Borrow Modal */}
      <AddLendBorrowModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setRecordToEdit(null);
        }}
        initialType={modalType}
        initialContact={modalContact}
        recordToEdit={recordToEdit}
        onDelete={handleDeleteRecord}
      />
    </div>
  );
};

export default LendBorrowContainer;
