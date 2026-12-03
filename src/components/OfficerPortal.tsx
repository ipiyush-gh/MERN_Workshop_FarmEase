import React, { useMemo, useState } from 'react';
import { APPROVED_SKIP_REASONS, TODAY_DATE_KEY, TODAY_DATE_LABEL } from '../data/seedData';
import { useFarmEase } from '../store/FarmEaseContext';
import { BookingQueueEntry } from '../types/famease';
import { HelpView } from './HelpView';
import { PortalHeader } from './PortalHeader';
import { StatusBadge } from './StatusBadge';

type OfficerTab = 'queue' | 'history' | 'help';

export function OfficerPortal() {
  const {
    currentUser,
    centres,
    bookings,
    procurements,
    lastRefreshedAt,
    callQueueEntry,
    startProcurement,
    skipQueueEntry,
    completeProcurement,
    refreshData,
    notify,
  } = useFarmEase();

  const [activeTab, setActiveTab] = useState<OfficerTab>('queue');
  const [showAllWaiting, setShowAllWaiting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Skip modal state (FR-QUE-04)
  const [skipTarget, setSkipTarget] = useState<BookingQueueEntry | null>(null);
  const [skipReason, setSkipReason] = useState<string>(APPROVED_SKIP_REASONS[0]);
  const [skipError, setSkipError] = useState<string | null>(null);

  // Record procurement modal state (FR-QUE-05)
  const [completeTarget, setCompleteTarget] = useState<BookingQueueEntry | null>(null);
  const [commodity, setCommodity] = useState('Onion');
  const [quantityInput, setQuantityInput] = useState('18.5');
  const [qualityGrade, setQualityGrade] = useState<'FAQ' | 'Grade A' | 'Grade B'>('Grade A');
  const [moistureInput, setMoistureInput] = useState('11.5');
  const [notesInput, setNotesInput] = useState('');
  const [completeError, setCompleteError] = useState<string | null>(null);

  const assignedCentreId = currentUser?.assignedCentreId ?? 'centre-lasalgaon';
  const assignedCentre = useMemo(
    () => centres.find((c) => c.id === assignedCentreId) ?? centres[0],
    [centres, assignedCentreId]
  );

  // Strictly scope queue entries to Officer's assigned centre & today (FR-AUTH-05, FR-QUE-01)
  const centreTodayEntries = useMemo(
    () =>
      bookings.filter(
        (b) => b.centreId === assignedCentreId && b.dateKey === TODAY_DATE_KEY
      ),
    [bookings, assignedCentreId]
  );

  const waitingEntries = useMemo(
    () =>
      centreTodayEntries
        .filter((b) => b.state === 'Waiting')
        .sort((a, b) => a.token.localeCompare(b.token)),
    [centreTodayEntries]
  );

  const calledEntries = useMemo(
    () => centreTodayEntries.filter((b) => b.state === 'Called'),
    [centreTodayEntries]
  );

  const inProgressEntries = useMemo(
    () => centreTodayEntries.filter((b) => b.state === 'In Progress'),
    [centreTodayEntries]
  );

  const completedEntries = useMemo(
    () => centreTodayEntries.filter((b) => b.state === 'Completed'),
    [centreTodayEntries]
  );

  const terminalHistoryEntries = useMemo(
    () =>
      centreTodayEntries.filter(
        (b) => b.state === 'Completed' || b.state === 'Skipped'
      ),
    [centreTodayEntries]
  );

  const visibleWaiting = showAllWaiting ? waitingEntries : waitingEntries.slice(0, 3);
  const activeInProgress = inProgressEntries[0] ?? null;
  const activeCalled = calledEntries[0] ?? null;

  const handleRefresh = () => {
    setIsRefreshing(true);
    window.setTimeout(() => {
      const ts = refreshData();
      setIsRefreshing(false);
      notify(`Queue synced at ${ts}`, 'info');
    }, 180);
  };

  const handleCallFarmer = (entry: BookingQueueEntry) => {
    const res = callQueueEntry(entry.id, entry.version);
    if (!res.ok) {
      notify(res.error ?? 'Unable to call farmer.', 'error');
    }
  };

  const handleStartProcurement = (entry: BookingQueueEntry) => {
    const res = startProcurement(entry.id, entry.version);
    if (!res.ok) {
      notify(res.error ?? 'Unable to start procurement.', 'error');
    }
  };

  const openSkipModal = (entry: BookingQueueEntry) => {
    setSkipTarget(entry);
    setSkipReason(APPROVED_SKIP_REASONS[0]);
    setSkipError(null);
  };

  const handleConfirmSkip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!skipTarget) return;
    const res = skipQueueEntry(skipTarget.id, skipTarget.version, skipReason);
    if (!res.ok) {
      setSkipError(res.error ?? 'Unable to skip entry.');
      return;
    }
    setSkipTarget(null);
    setSkipError(null);
  };

  const openCompleteModal = (entry: BookingQueueEntry) => {
    setCompleteTarget(entry);
    setCommodity('Onion');
    setQuantityInput('');
    setQualityGrade('Grade A');
    setMoistureInput('11.5');
    setNotesInput('');
    setCompleteError(null);
  };

  const handleConfirmComplete = (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    const qty = Number(quantityInput);
    if (!Number.isFinite(qty) || qty <= 0) {
      setCompleteError('Enter a valid positive net weight in quintals (qtl).');
      return;
    }
    const moisture = moistureInput.trim() ? Number(moistureInput) : undefined;
    const res = completeProcurement({
      bookingId: completeTarget.id,
      expectedVersion: completeTarget.version,
      commodity,
      quantityQtl: qty,
      qualityGrade,
      moisturePct: Number.isFinite(moisture) ? moisture : undefined,
      notes: notesInput,
    });
    if (!res.ok) {
      setCompleteError(res.error ?? 'Failed to record procurement.');
      return;
    }
    setCompleteTarget(null);
    setCompleteError(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <PortalHeader
        portalLabel={currentUser?.assignedCentreLabel ?? 'Officer • Lasalgaon Main'}
        navItems={[
          { id: 'queue', label: 'Daily Queue' },
          { id: 'history', label: 'Daily History' },
          { id: 'help', label: 'Help' },
        ]}
        activeTab={activeTab}
        onSelectTab={(id) => setActiveTab(id as OfficerTab)}
      />

      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-gutter-xl">
        {activeTab === 'help' && <HelpView onBack={() => setActiveTab('queue')} />}

        {activeTab === 'queue' && (
          <>
            {/* Page Header & Refresh */}
            <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-display-lg-mobile md:text-display-lg font-semibold text-on-surface text-balance">
                  Daily queue operations
                </h1>
                <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                  {assignedCentre?.name} • {TODAY_DATE_LABEL} • Officer: {currentUser?.name}
                </p>
              </div>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-primary font-label text-label-lg font-semibold hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  refresh
                </span>
                <span>{isRefreshing ? 'Refreshing...' : 'Refresh queue'}</span>
              </button>
            </section>

            {/* Summary Counts */}
            <section aria-label="Queue summary" className="grid grid-cols-2 md:grid-cols-4 gap-gutter-md">
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm font-semibold text-on-surface-variant">Waiting</span>
                <span className="font-headline text-headline-lg font-semibold text-on-surface tabular-nums">
                  {waitingEntries.length}
                </span>
              </article>
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm font-semibold text-on-surface-variant">Called</span>
                <span className="font-headline text-headline-lg font-semibold text-warning tabular-nums">
                  {calledEntries.length}
                </span>
              </article>
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm font-semibold text-on-surface-variant">In Progress</span>
                <span className="font-headline text-headline-lg font-semibold text-tertiary tabular-nums">
                  {inProgressEntries.length}
                </span>
              </article>
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm font-semibold text-on-surface-variant">
                  Completed Today
                </span>
                <span className="font-headline text-headline-lg font-semibold text-success tabular-nums">
                  {completedEntries.length}
                </span>
              </article>
            </section>

            {/* Active Service Spotlight (FR-QUE-03 / FR-QUE-05) */}
            <section aria-labelledby="active-service-heading" className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
              {/* Currently In Progress */}
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md h-full">
                {activeInProgress ? (
                  <>
                    <div className="flex flex-col gap-gutter-xs">
                      <header className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-mono text-mono-sm font-medium text-tertiary tabular-nums">
                          {activeInProgress.token}
                        </span>
                        <StatusBadge status="In Progress" />
                      </header>
                      <h2 id="active-service-heading" className="font-title text-title-md font-semibold text-on-surface">
                        {activeInProgress.farmerName}
                      </h2>
                      <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                        {activeInProgress.slotWindow} IST • Started at{' '}
                        {activeInProgress.startedAt ?? '10:08 AM IST'}
                      </p>
                      {inProgressEntries.length > 1 && (
                        <p className="font-label text-label-sm text-on-surface-variant">
                          +{inProgressEntries.length - 1} more in progress
                        </p>
                      )}
                    </div>
                    <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => openCompleteModal(activeInProgress)}
                        className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg font-semibold hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          assignment_turned_in
                        </span>
                        <span>Record procurement</span>
                      </button>
                    </footer>
                  </>
                ) : (
                  <div className="flex flex-col justify-center gap-gutter-xs py-gutter-md">
                    <h2 id="active-service-heading" className="font-title text-title-md font-semibold text-on-surface">
                      No entry currently in progress
                    </h2>
                    <p className="font-body text-body-md text-on-surface-variant">
                      Start procurement on a Called entry to weigh produce and record completion.
                    </p>
                  </div>
                )}
              </article>

              {/* Currently Called */}
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md h-full">
                {activeCalled ? (
                  <>
                    <div className="flex flex-col gap-gutter-xs">
                      <header className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-mono text-mono-sm font-medium text-warning tabular-nums">
                          {activeCalled.token}
                        </span>
                        <StatusBadge status="Called" />
                      </header>
                      <h3 className="font-title text-title-md font-semibold text-on-surface">
                        {activeCalled.farmerName}
                      </h3>
                      <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                        {activeCalled.slotWindow} IST • Called at {activeCalled.calledAt ?? '10:12 AM IST'}
                      </p>
                      {calledEntries.length > 1 && (
                        <p className="font-label text-label-sm text-on-surface-variant">
                          +{calledEntries.length - 1} more called
                        </p>
                      )}
                    </div>
                    <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-end gap-gutter-sm flex-wrap">
                      <button
                        type="button"
                        onClick={() => openSkipModal(activeCalled)}
                        className="inline-flex items-center justify-center min-h-[44px] px-gutter-md py-gutter-sm rounded bg-error-container text-on-error-container border border-error font-label text-label-lg font-semibold hover:bg-error hover:text-on-error transition-colors cursor-pointer"
                      >
                        <span>Skip entry</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartProcurement(activeCalled)}
                        className="inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg font-semibold hover:bg-primary-container transition-colors cursor-pointer"
                      >
                        <span>Start procurement</span>
                      </button>
                    </footer>
                  </>
                ) : (
                  <div className="flex flex-col justify-center gap-gutter-xs py-gutter-md">
                    <h3 className="font-title text-title-md font-semibold text-on-surface">
                      No farmer currently called
                    </h3>
                    <p className="font-body text-body-md text-on-surface-variant">
                      Select a Waiting entry below and click Call farmer to bring them to the weighbridge.
                    </p>
                  </div>
                )}
              </article>
            </section>

            {/* Waiting Queue Table (FR-QUE-01 / FR-QUE-02 / FR-QUE-04) */}
            <section aria-labelledby="waiting-queue-heading" className="flex flex-col gap-gutter-md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                <h2 id="waiting-queue-heading" className="font-headline text-headline-md font-bold text-on-surface">
                  Waiting queue entries
                </h2>
                <div className="flex items-center gap-gutter-md flex-wrap">
                  <span className="font-body text-body-md text-on-surface-variant tabular-nums">
                    Showing {visibleWaiting.length} of {waitingEntries.length} waiting entries • Version-guarded transitions
                  </span>
                  {waitingEntries.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setShowAllWaiting((s) => !s)}
                      className="font-label text-label-sm font-semibold text-primary hover:underline cursor-pointer"
                    >
                      {showAllWaiting ? 'Show top 3' : `Show all ${waitingEntries.length}`}
                    </button>
                  )}
                </div>
              </div>

              {waitingEntries.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl text-center">
                  <p className="font-title text-title-md font-semibold text-on-surface">
                    No waiting entries in queue
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant mt-1">
                    New farmer bookings for {assignedCentre?.name} today will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-surface-container-low border-b border-outline-variant">
                      <tr>
                        <th scope="col" aria-sort="ascending" className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                          Token
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                          Farmer
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                          Slot Window
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                          State
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {visibleWaiting.map((entry) => (
                        <tr
                          key={entry.id}
                          className="hover:bg-surface-container-low transition-colors"
                        >
                          <td className="px-gutter-md py-gutter-md font-mono text-mono-sm font-medium text-on-surface tabular-nums whitespace-nowrap">
                            {entry.token}
                          </td>
                          <td className="px-gutter-md py-gutter-md font-body text-body-md text-on-surface">
                            {entry.farmerName}
                          </td>
                          <td className="px-gutter-md py-gutter-md font-body text-body-md text-on-surface-variant tabular-nums whitespace-nowrap">
                            {entry.slotWindow} IST
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <StatusBadge status={entry.state} />
                          </td>
                          <td className="px-gutter-md py-gutter-md text-right">
                            <div className="inline-flex items-center gap-gutter-sm">
                              <button
                                type="button"
                                onClick={() => openSkipModal(entry)}
                                className="inline-flex items-center justify-center min-h-[40px] px-gutter-md py-gutter-xs rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-sm font-semibold hover:bg-surface-container-low cursor-pointer"
                              >
                                Skip
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCallFarmer(entry)}
                                className="inline-flex items-center justify-center gap-gutter-xs min-h-[40px] px-gutter-md py-gutter-xs rounded bg-primary text-on-primary font-label text-label-sm font-semibold hover:bg-primary-container cursor-pointer whitespace-nowrap"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  campaign
                                </span>
                                <span>Call farmer</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'history' && (
          <>
            <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-display-lg-mobile md:text-display-lg font-semibold text-on-surface text-balance">
                  Daily queue history
                </h1>
                <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                  Terminal Completed &amp; Skipped entries for {assignedCentre?.name} • {TODAY_DATE_LABEL}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-primary font-label text-label-lg font-semibold hover:bg-surface-container-low cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back to daily queue</span>
              </button>
            </section>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                      Token
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                      Farmer
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                      State
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                      Outcome / Reason
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                      Updated
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {terminalHistoryEntries.map((entry) => {
                    const proc = entry.procurementId
                      ? procurements.find((p) => p.id === entry.procurementId)
                      : undefined;
                    return (
                      <tr key={entry.id} className="hover:bg-surface-container-low">
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-on-surface tabular-nums whitespace-nowrap">
                          {entry.token}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md text-on-surface">
                          {entry.farmerName}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <StatusBadge status={entry.state} />
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md text-on-surface-variant tabular-nums">
                          {proc
                            ? `${proc.recordNumber} • ${proc.quantityQtl.toFixed(1)} qtl ${proc.commodity}`
                            : entry.skipReason ?? '—'}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md text-on-surface-variant tabular-nums whitespace-nowrap">
                          {entry.updatedAt}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>

      {/* Operational Footer */}
      <footer className="bg-surface-container-low border-t border-outline-variant mt-auto">
        <div className="max-w-5xl mx-auto px-gutter-lg py-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <p className="font-body text-body-md text-on-surface-variant">
            Skip actions require an approved reason. Completed entries automatically create a Pending payment record.
          </p>
          <span className="font-label text-label-sm font-semibold text-on-surface-variant tabular-nums shrink-0">
            Last synced: {lastRefreshedAt}
          </span>
        </div>
      </footer>

      {/* Skip Entry Modal (FR-QUE-04) */}
      {skipTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="skip-modal-title"
          className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-gutter-md"
        >
          <form
            onSubmit={handleConfirmSkip}
            className="bg-surface-container-lowest border border-outline-variant rounded-md max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <div className="flex flex-col gap-gutter-xs">
              <h2 id="skip-modal-title" className="font-headline text-headline-md font-bold text-on-surface">
                Skip queue entry
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Select an approved reason to mark{' '}
                <strong className="font-mono text-on-surface">{skipTarget.token}</strong> ({skipTarget.farmerName}) as Skipped.
              </p>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="skip-reason" className="font-label text-label-sm font-semibold text-on-surface">
                Approved skip reason *
              </label>
              <select
                id="skip-reason"
                value={skipReason}
                onChange={(e) => setSkipReason(e.target.value)}
                className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
              >
                {APPROVED_SKIP_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {skipError && (
              <div
                role="alert"
                className="bg-error-container text-on-error-container border border-error rounded px-gutter-md py-gutter-sm font-body text-body-md"
              >
                {skipError}
              </div>
            )}

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <button
                type="button"
                onClick={() => setSkipTarget(null)}
                className="min-h-[44px] px-gutter-md rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg font-semibold hover:bg-surface-container-low cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-gutter-lg rounded bg-error text-on-error font-label text-label-lg font-semibold hover:opacity-90 cursor-pointer"
              >
                Confirm skip
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Procurement Modal (FR-QUE-05 / FR-PRC-01 / FR-PRC-02) */}
      {completeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="complete-modal-title"
          className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-gutter-md"
        >
          <form
            onSubmit={handleConfirmComplete}
            className="bg-surface-container-lowest border border-outline-variant rounded-md max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <div className="flex flex-col gap-gutter-xs">
              <h2 id="complete-modal-title" className="font-headline text-headline-md font-bold text-on-surface">
                Record procurement completion
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Completing <strong className="font-mono text-on-surface">{completeTarget.token}</strong> ({completeTarget.farmerName}) automatically creates a linked Pending payment record.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="proc-commodity" className="font-label text-label-sm font-semibold text-on-surface">
                  Commodity *
                </label>
                <select
                  id="proc-commodity"
                  value={commodity}
                  onChange={(e) => setCommodity(e.target.value)}
                  className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
                >
                  <option value="Onion">Onion</option>
                  <option value="Maize">Maize</option>
                  <option value="Tomato">Tomato</option>
                  <option value="Soybean">Soybean</option>
                </select>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="proc-grade" className="font-label text-label-sm font-semibold text-on-surface">
                  Quality Grade *
                </label>
                <select
                  id="proc-grade"
                  value={qualityGrade}
                  onChange={(e) => setQualityGrade(e.target.value as 'FAQ' | 'Grade A' | 'Grade B')}
                  className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
                >
                  <option value="Grade A">Grade A</option>
                  <option value="FAQ">FAQ</option>
                  <option value="Grade B">Grade B</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="proc-qty" className="font-label text-label-sm font-semibold text-on-surface">
                  Net Weight (qtl) *
                </label>
                <input
                  id="proc-qty"
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={quantityInput}
                  onChange={(e) => setQuantityInput(e.target.value)}
                  placeholder="e.g. 19.5"
                  className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-mono text-mono-sm tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="proc-moisture" className="font-label text-label-sm font-semibold text-on-surface">
                  Moisture (%)
                </label>
                <input
                  id="proc-moisture"
                  type="number"
                  step="0.1"
                  min="1"
                  max="40"
                  value={moistureInput}
                  onChange={(e) => setMoistureInput(e.target.value)}
                  className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-mono text-mono-sm tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="proc-notes" className="font-label text-label-sm font-semibold text-on-surface">
                Weighbridge remarks
              </label>
              <input
                id="proc-notes"
                type="text"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="Optional slip or lot note"
                className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
              />
            </div>

            {completeError && (
              <div
                role="alert"
                className="bg-error-container text-on-error-container border border-error rounded px-gutter-md py-gutter-sm font-body text-body-md"
              >
                {completeError}
              </div>
            )}

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <button
                type="button"
                onClick={() => setCompleteTarget(null)}
                className="min-h-[44px] px-gutter-md rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg font-semibold hover:bg-surface-container-low cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg font-semibold hover:bg-primary-container cursor-pointer"
              >
                Complete &amp; save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
