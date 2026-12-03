import React, { useMemo, useState } from 'react';
import { TODAY_DATE_KEY, TODAY_DATE_LABEL } from '../data/seedData';
import { useFarmEase } from '../store/FarmEaseContext';
import { HelpView } from './HelpView';
import { PortalHeader } from './PortalHeader';
import { StatusBadge } from './StatusBadge';

type AdminTab = 'records' | 'audit' | 'help';

export function AdminPortal() {
  const {
    currentUser,
    centres,
    payments,
    auditLog,
    lastRefreshedAt,
    markPaymentPaid,
  } = useFarmEase();

  const [activeTab, setActiveTab] = useState<AdminTab>('records');
  const [filterCentre, setFilterCentre] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Pending' | 'Paid'>('ALL');
  const [filterDate, setFilterDate] = useState<string>(TODAY_DATE_LABEL);
  const [showAllRows, setShowAllRows] = useState(false);

  const [selectedPaymentId, setSelectedPaymentId] = useState<string>(
    payments[0]?.id ?? ''
  );
  const [evidenceInput, setEvidenceInput] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Audit filter
  const [auditCategory, setAuditCategory] = useState<string>('ALL');

  // KPI metrics across tenant scope
  const pendingCount = useMemo(
    () => payments.filter((p) => p.status === 'Pending').length,
    [payments]
  );

  const verifiedPaidTodayCount = useMemo(
    () => payments.filter((p) => p.dateKey === TODAY_DATE_KEY && p.status === 'Paid').length,
    [payments]
  );

  const recordedVolumeToday = useMemo(
    () =>
      payments
        .filter((p) => p.dateKey === TODAY_DATE_KEY)
        .reduce((acc, p) => acc + p.quantityQtl, 0),
    [payments]
  );

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (filterCentre !== 'ALL' && p.centreId !== filterCentre) return false;
      if (filterStatus !== 'ALL' && p.status !== filterStatus) return false;
      const dateQuery = filterDate.trim().toLowerCase();
      if (dateQuery && dateQuery !== 'all' && !p.dateLabel.toLowerCase().includes(dateQuery)) {
        return false;
      }
      return true;
    });
  }, [payments, filterCentre, filterStatus, filterDate]);

  const visiblePayments = showAllRows ? filteredPayments : filteredPayments.slice(0, 6);

  const selectedPayment = useMemo(
    () =>
      payments.find((p) => p.id === selectedPaymentId) ??
      filteredPayments[0] ??
      null,
    [payments, selectedPaymentId, filteredPayments]
  );

  const handleSelectRow = (paymentId: string) => {
    setSelectedPaymentId(paymentId);
    setEvidenceInput('');
    setVerifyError(null);
  };

  const handleMarkPaid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPayment) return;
    setVerifyError(null);
    const res = markPaymentPaid({
      paymentId: selectedPayment.id,
      expectedVersion: selectedPayment.version,
      evidenceRef: evidenceInput,
    });
    if (!res.ok) {
      setVerifyError(res.error ?? 'Unable to verify payment.');
      return;
    }
    setEvidenceInput('');
  };

  const filteredAudit = useMemo(() => {
    if (auditCategory === 'ALL') return auditLog;
    return auditLog.filter((a) => a.category === auditCategory);
  }, [auditLog, auditCategory]);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <PortalHeader
        portalLabel={currentUser?.tenantLabel ?? 'Tenant Admin • Nashik FPO'}
        navItems={[
          { id: 'records', label: 'Payment Records' },
          { id: 'audit', label: 'Audit Trail' },
          { id: 'help', label: 'Help' },
        ]}
        activeTab={activeTab}
        onSelectTab={(id) => setActiveTab(id as AdminTab)}
      />

      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-gutter-xl">
        {activeTab === 'help' && <HelpView onBack={() => setActiveTab('records')} />}

        {activeTab === 'records' && (
          <>
            {/* Page Header & Tracking-Only Notice */}
            <section className="flex flex-col gap-gutter-md">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <h1 className="font-headline text-display-lg-mobile md:text-display-lg font-semibold text-on-surface text-balance">
                    Procurement &amp; payment records
                  </h1>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Administrator: {currentUser?.name} • Tenant Scope: Nashik District Centres
                  </p>
                </div>
              </div>

              <div
                role="note"
                className="bg-surface-container-low border border-outline-variant rounded-md px-gutter-md py-gutter-sm flex items-center gap-gutter-sm"
              >
                <span className="material-symbols-outlined text-secondary text-[20px] shrink-0" aria-hidden="true">
                  info
                </span>
                <p className="font-body text-body-md text-on-surface">
                  Tracking only: FarmEase records verified external payment status (Pending → Paid). No funds are transferred here.
                </p>
              </div>
            </section>

            {/* Summary Metrics */}
            <section aria-label="Payment summary" className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm font-semibold text-on-surface-variant">
                  Pending Verification
                </span>
                <span className="font-headline text-headline-lg font-semibold text-warning tabular-nums">
                  {pendingCount}
                </span>
              </article>
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm font-semibold text-on-surface-variant">
                  Verified Paid Today
                </span>
                <span className="font-headline text-headline-lg font-semibold text-success tabular-nums">
                  {verifiedPaidTodayCount}
                </span>
              </article>
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm font-semibold text-on-surface-variant">
                  Recorded Volume (03 Dec)
                </span>
                <span className="font-headline text-headline-lg font-semibold text-on-surface tabular-nums">
                  {recordedVolumeToday.toFixed(1)} qtl
                </span>
              </article>
            </section>

            {/* Filters + Records + Verification Panel */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-start">
              {/* Left 2 Columns: Filter Bar & Records Table (FR-ADM-01) */}
              <div className="lg:col-span-2 flex flex-col gap-gutter-md">
                <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="filter-centre" className="font-label text-label-sm font-semibold text-on-surface-variant">
                      Centre
                    </label>
                    <select
                      id="filter-centre"
                      value={filterCentre}
                      onChange={(e) => setFilterCentre(e.target.value)}
                      className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
                    >
                      <option value="ALL">All Nashik Centres</option>
                      {centres.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="filter-status" className="font-label text-label-sm font-semibold text-on-surface-variant">
                      Payment Status
                    </label>
                    <select
                      id="filter-status"
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value as 'ALL' | 'Pending' | 'Paid')}
                      className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="Pending">Pending</option>
                      <option value="Paid">Paid</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="filter-date" className="font-label text-label-sm font-semibold text-on-surface-variant">
                      Date
                    </label>
                    <input
                      id="filter-date"
                      type="text"
                      value={filterDate}
                      onChange={(e) => setFilterDate(e.target.value)}
                      placeholder="03 Dec 2026 or all"
                      className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md tabular-nums focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                {filteredPayments.length === 0 ? (
                  <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl flex flex-col items-start gap-gutter-sm">
                    <h2 className="font-title text-title-md font-semibold text-on-surface">
                      No matching procurement records
                    </h2>
                    <p className="font-body text-body-md text-on-surface-variant">
                      No records matched your current Centre, Status, and Date filters.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterCentre('ALL');
                        setFilterStatus('ALL');
                        setFilterDate('');
                      }}
                      className="min-h-[40px] px-gutter-md rounded border border-outline-variant bg-surface-container-lowest text-primary font-label text-label-sm font-semibold hover:bg-surface-container-low cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-surface-container-low border-b border-outline-variant">
                          <tr>
                            <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                              Record
                            </th>
                            <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                              Farmer &amp; Qty
                            </th>
                            <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {visiblePayments.map((rec) => {
                            const isSelected = selectedPayment?.id === rec.id;
                            const shortCentre = rec.centreName.split(' ')[0];
                            return (
                              <tr
                                key={rec.id}
                                aria-selected={isSelected}
                                onClick={() => handleSelectRow(rec.id)}
                                className={`cursor-pointer transition-colors ${
                                  isSelected ? 'bg-surface-container-low' : 'hover:bg-surface-container-low'
                                }`}
                              >
                                <td className="px-gutter-md py-gutter-md">
                                  <div className="flex flex-col">
                                    <span
                                      className={`font-mono text-mono-sm font-medium tabular-nums ${
                                        isSelected ? 'text-primary font-bold' : 'text-on-surface'
                                      }`}
                                    >
                                      {rec.recordNumber}
                                    </span>
                                    <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                                      {rec.token}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-gutter-md py-gutter-md">
                                  <div className="flex flex-col">
                                    <span className="font-body text-body-md text-on-surface">
                                      {rec.farmerName}
                                    </span>
                                    <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                                      {rec.quantityQtl.toFixed(1)} qtl • {shortCentre}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-gutter-md py-gutter-md">
                                  <StatusBadge status={rec.status} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {filteredPayments.length > 6 && (
                      <div className="flex items-center justify-between px-1">
                        <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                          Showing {visiblePayments.length} of {filteredPayments.length} matching records
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAllRows((s) => !s)}
                          className="font-label text-label-sm font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {showAllRows ? 'Show fewer' : `Show all ${filteredPayments.length} records`}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Selected Payment Verification Panel (FR-ADM-02 / FR-ADM-04) */}
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                {selectedPayment ? (
                  <>
                    <header className="flex flex-col gap-gutter-xs pb-gutter-sm border-b border-outline-variant">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-mono text-mono-sm font-bold text-primary tabular-nums">
                          {selectedPayment.recordNumber}
                        </span>
                        <StatusBadge status={selectedPayment.status} />
                      </div>
                      <h2 className="font-title text-title-md font-semibold text-on-surface">
                        {selectedPayment.status === 'Pending'
                          ? 'Verify external payment'
                          : 'Verified payment record'}
                      </h2>
                    </header>

                    <dl className="flex flex-col gap-gutter-sm">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <dt className="font-label text-label-sm text-on-surface-variant">Farmer</dt>
                        <dd className="font-body text-body-md text-on-surface">
                          {selectedPayment.farmerName}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <dt className="font-label text-label-sm text-on-surface-variant">Recorded Qty</dt>
                        <dd className="font-body text-body-md text-on-surface tabular-nums">
                          {selectedPayment.quantityQtl.toFixed(1)} qtl {selectedPayment.commodity}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <dt className="font-label text-label-sm text-on-surface-variant">Completed By</dt>
                        <dd className="font-body text-body-md text-on-surface">
                          {selectedPayment.completedBy}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <dt className="font-label text-label-sm text-on-surface-variant">Centre</dt>
                        <dd className="font-body text-body-md text-on-surface">
                          {selectedPayment.centreName}
                        </dd>
                      </div>
                    </dl>

                    {selectedPayment.status === 'Pending' ? (
                      <form onSubmit={handleMarkPaid} className="flex flex-col gap-gutter-md">
                        <div className="flex flex-col gap-gutter-xs">
                          <label htmlFor="evidence-ref" className="font-label text-label-sm font-semibold text-on-surface">
                            External evidence reference *
                          </label>
                          <input
                            id="evidence-ref"
                            type="text"
                            value={evidenceInput}
                            onChange={(e) => setEvidenceInput(e.target.value)}
                            placeholder="e.g. UTR-HDFC202612039941"
                            className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-mono text-mono-sm focus:border-primary focus:outline-none"
                          />
                          <p className="font-label text-label-sm text-on-surface-variant">
                            Paid status is terminal in MVP and writes an immutable audit log.
                          </p>
                        </div>

                        {verifyError && (
                          <div
                            role="alert"
                            className="bg-error-container text-on-error-container border border-error rounded px-gutter-md py-gutter-sm font-body text-body-md"
                          >
                            {verifyError}
                          </div>
                        )}

                        <footer className="pt-gutter-sm border-t border-outline-variant">
                          <button
                            type="submit"
                            className="w-full inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg font-semibold hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              verified
                            </span>
                            <span>Mark as Paid</span>
                          </button>
                        </footer>
                      </form>
                    ) : (
                      <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-sm">
                        <div className="bg-success-container text-on-success-container rounded p-gutter-md flex flex-col gap-gutter-xs">
                          <span className="font-label text-label-sm font-semibold">
                            Verified Evidence Reference
                          </span>
                          <span className="font-mono text-mono-sm font-bold tabular-nums">
                            {selectedPayment.evidenceRef}
                          </span>
                          <span className="font-label text-label-sm tabular-nums">
                            Verified by {selectedPayment.verifiedBy} • {selectedPayment.verifiedAt}
                          </span>
                        </div>
                        <p className="font-label text-label-sm text-on-surface-variant">
                          Paid status is terminal in MVP. Reversals or disputes require an approved correction procedure.
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="font-body text-body-md text-on-surface-variant">
                    Select a procurement record from the table to inspect or verify payment.
                  </p>
                )}
              </article>
            </section>
          </>
        )}

        {activeTab === 'audit' && (
          <>
            <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-display-lg-mobile md:text-display-lg font-semibold text-on-surface text-balance">
                  Immutable audit trail
                </h1>
                <p className="font-body text-body-md text-on-surface-variant">
                  Restricted review log of bookings, queue transitions, procurement completions, and payment status updates.
                </p>
              </div>
              <div className="flex items-center gap-gutter-sm flex-wrap">
                {(['ALL', 'Payment', 'Procurement', 'Queue', 'Booking', 'Auth'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAuditCategory(cat)}
                    className={`min-h-[40px] px-3 rounded font-label text-label-sm font-semibold cursor-pointer ${
                      auditCategory === cat
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low'
                    }`}
                  >
                    {cat === 'ALL' ? 'All Events' : cat}
                  </button>
                ))}
              </div>
            </section>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                      Timestamp
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                      Actor &amp; Role
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                      Action &amp; Target
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                      Transition / Reference
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm font-semibold text-on-surface-variant">
                      Request ID
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filteredAudit.map((evt) => (
                    <tr key={evt.id} className="hover:bg-surface-container-low">
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-on-surface-variant tabular-nums whitespace-nowrap">
                        {evt.timestamp}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-on-surface">{evt.actorName}</span>
                          <span className="font-label text-label-sm text-on-surface-variant capitalize">
                            {evt.actorRole}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md font-semibold text-on-surface">{evt.action}</span>
                          <span className="font-mono text-mono-sm text-primary tabular-nums">{evt.targetId}</span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-on-surface-variant">
                        {evt.previousState && evt.newState ? (
                          <span>
                            {evt.previousState} → <strong className="text-on-surface">{evt.newState}</strong>
                          </span>
                        ) : (
                          evt.newState ?? '—'
                        )}
                        {evt.reasonOrRef && (
                          <div className="font-mono text-mono-sm text-on-surface tabular-nums">
                            {evt.reasonOrRef}
                          </div>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                        {evt.requestId}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>

      {/* Audit Footer */}
      <footer className="bg-surface-container-low border-t border-outline-variant mt-auto">
        <div className="max-w-5xl mx-auto px-gutter-lg py-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <p className="font-body text-body-md text-on-surface-variant">
            All payment status updates capture actor ID, timestamp, and evidence reference in the audit trail.
          </p>
          <span className="font-label text-label-sm font-semibold text-on-surface-variant tabular-nums shrink-0">
            Last synced: {lastRefreshedAt}
          </span>
        </div>
      </footer>
    </div>
  );
}
