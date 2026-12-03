import { useMemo, useState } from 'react';
import { DATE_OPTIONS, TODAY_DATE_KEY } from '../data/seedData';
import { FARMER_I18N } from '../i18n/translations';
import { useFarmEase } from '../store/FarmEaseContext';
import { BookingQueueEntry, SlotInventory } from '../types/famease';
import { HelpView } from './HelpView';
import { PortalHeader } from './PortalHeader';
import { StatusBadge } from './StatusBadge';

type FarmerTab = 'book' | 'bookings' | 'help';
type BookingFilter = 'all' | 'active' | 'completed' | 'archive';

export function FarmerPortal() {
  const {
    currentUser,
    language,
    centres,
    slots,
    bookings,
    procurements,
    payments,
    lastRefreshedAt,
    bookSlot,
    postponeBooking,
    refreshData,
    notify,
  } = useFarmEase();

  const t = FARMER_I18N[language];
  const [activeTab, setActiveTab] = useState<FarmerTab>('book');
  const [selectedCentreId, setSelectedCentreId] = useState<string>(centres[0]?.id ?? 'centre-lasalgaon');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(TODAY_DATE_KEY);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Booking review modal
  const [reviewSlot, setReviewSlot] = useState<SlotInventory | null>(null);
  const [attemptKey, setAttemptKey] = useState<string>('');
  const [bookingError, setBookingError] = useState<string | null>(null);

  // Postpone modal
  const [postponeTargetBooking, setPostponeTargetBooking] = useState<BookingQueueEntry | null>(null);
  const [selectedReplacementSlotId, setSelectedReplacementSlotId] = useState<string>('');
  const [postponeError, setPostponeError] = useState<string | null>(null);

  // My Bookings filter
  const [historyFilter, setHistoryFilter] = useState<BookingFilter>('all');

  const myBookings = useMemo(() => {
    if (!currentUser) return [];
    return bookings.filter((b) => b.farmerId === currentUser.id);
  }, [bookings, currentUser]);

  const activeUpcomingBooking = useMemo(() => {
    return (
      myBookings.find(
        (b) => b.state === 'Waiting' || b.state === 'Called' || b.state === 'In Progress'
      ) ?? myBookings[0] ?? null
    );
  }, [myBookings]);

  const selectedCentre = useMemo(
    () => centres.find((c) => c.id === selectedCentreId) ?? centres[0],
    [centres, selectedCentreId]
  );

  const visibleSlots = useMemo(
    () =>
      slots.filter(
        (s) => s.centreId === selectedCentreId && s.dateKey === selectedDateKey
      ),
    [slots, selectedCentreId, selectedDateKey]
  );

  const getOpenSlotsTodayCount = (centreId: string) => {
    return slots
      .filter((s) => s.centreId === centreId && s.dateKey === TODAY_DATE_KEY)
      .reduce((acc, s) => acc + Math.max(0, s.capacity - s.bookedCount), 0);
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    window.setTimeout(() => {
      const ts = refreshData();
      setIsRefreshing(false);
      notify(`Status refreshed at ${ts}`, 'info');
    }, 180);
  };

  const openBookingReview = (slot: SlotInventory) => {
    setBookingError(null);
    setAttemptKey(`att-${Date.now()}-${slot.id}`);
    setReviewSlot(slot);
  };

  const handleConfirmBooking = () => {
    if (!reviewSlot || !selectedCentre) return;
    const res = bookSlot({
      centreId: selectedCentre.id,
      slotId: reviewSlot.id,
      idempotencyKey: attemptKey,
    });
    if (!res.ok) {
      setBookingError(res.error ?? 'Unable to complete booking.');
      return;
    }
    setReviewSlot(null);
    setBookingError(null);
  };

  const openPostponeModal = (booking: BookingQueueEntry) => {
    setPostponeError(null);
    setPostponeTargetBooking(booking);
    const firstAvailable = slots.find(
      (s) =>
        s.centreId === booking.centreId &&
        s.id !== booking.slotId &&
        s.status === 'open' &&
        s.bookedCount < s.capacity
    );
    setSelectedReplacementSlotId(firstAvailable?.id ?? '');
  };

  const handleConfirmPostpone = () => {
    if (!postponeTargetBooking || !selectedReplacementSlotId) {
      setPostponeError('Select a replacement slot.');
      return;
    }
    const res = postponeBooking({
      bookingId: postponeTargetBooking.id,
      targetSlotId: selectedReplacementSlotId,
    });
    if (!res.ok) {
      setPostponeError(res.error ?? 'Unable to postpone booking.');
      return;
    }
    setPostponeTargetBooking(null);
    setPostponeError(null);
  };

  const replacementCandidates = useMemo(() => {
    if (!postponeTargetBooking) return [];
    return slots.filter(
      (s) =>
        s.centreId === postponeTargetBooking.centreId &&
        s.id !== postponeTargetBooking.slotId &&
        s.status === 'open' &&
        s.bookedCount < s.capacity
    );
  }, [postponeTargetBooking, slots]);

  const filteredMyBookings = useMemo(() => {
    return myBookings.filter((b) => {
      if (historyFilter === 'active') {
        return b.state === 'Waiting' || b.state === 'Called' || b.state === 'In Progress';
      }
      if (historyFilter === 'completed') {
        return b.state === 'Completed';
      }
      if (historyFilter === 'archive') {
        return b.state === 'Superseded' || b.state === 'Skipped';
      }
      return true;
    });
  }, [myBookings, historyFilter]);

  const getCentreDisplayName = (centreId: string, fallback: string) => {
    const c = centres.find((item) => item.id === centreId);
    if (!c) return fallback;
    return language === 'mr' ? c.nameMr : c.name;
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <PortalHeader
        portalLabel={t.portalTag}
        navItems={[
          { id: 'book', label: t.navBookVisit },
          { id: 'bookings', label: t.navMyBookings },
          { id: 'help', label: t.navHelp },
        ]}
        activeTab={activeTab}
        onSelectTab={(id) => setActiveTab(id as FarmerTab)}
        showLanguageToggle
        languageLabel={language === 'en' ? 'EN / मराठी' : 'मराठी / EN'}
        signOutLabel={t.signOut}
      />

      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-gutter-xl">
        {activeTab === 'help' && <HelpView onBack={() => setActiveTab('book')} />}

        {activeTab === 'book' && (
          <>
            {/* Page Header */}
            <section className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-display-lg-mobile md:text-display-lg font-semibold text-on-surface text-balance">
                {t.pageTitle}
              </h1>
              <p className="font-body text-body-lg text-on-surface-variant max-w-prose">
                {t.pageSubtitlePrefix} {currentUser?.name}. {t.pageSubtitleSuffix}
              </p>
            </section>

            {/* Active Confirmed Token Card (FR-BKG-06 / FR-TRK-02 / FR-TRK-04) */}
            <section aria-labelledby="active-token-heading">
              {activeUpcomingBooking ? (
                <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center gap-gutter-sm flex-wrap">
                        <h2 id="active-token-heading" className="font-title text-title-md font-semibold text-on-surface">
                          {t.upcomingTokenTitle}
                        </h2>
                        <StatusBadge
                          status={activeUpcomingBooking.state}
                          labelOverride={t.statusLabels[activeUpcomingBooking.state]}
                        />
                      </div>
                      <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                        {getCentreDisplayName(
                          activeUpcomingBooking.centreId,
                          activeUpcomingBooking.centreName
                        )}{' '}
                        • {activeUpcomingBooking.dateLabel}, {activeUpcomingBooking.slotWindow} IST •{' '}
                        {activeUpcomingBooking.gate}
                      </p>
                    </div>

                    <div className="flex items-center gap-gutter-md bg-surface-container-low border border-outline-variant rounded px-gutter-md py-gutter-sm shrink-0">
                      <div className="flex flex-col">
                        <span className="font-label text-label-sm font-semibold text-on-surface-variant">
                          {t.queueTokenLabel}
                        </span>
                        <span className="font-mono text-mono-lg font-bold text-primary tabular-nums">
                          {activeUpcomingBooking.token}
                        </span>
                      </div>
                    </div>
                  </div>

                  <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pt-gutter-md border-t border-outline-variant">
                    <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                      {t.lastRefreshed} {lastRefreshedAt} • {t.paymentStartsAfter}
                    </p>
                    <div className="flex items-center gap-gutter-sm flex-wrap">
                      <button
                        type="button"
                        onClick={handleRefresh}
                        disabled={isRefreshing}
                        className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-primary font-label text-label-lg font-semibold hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          refresh
                        </span>
                        <span>{isRefreshing ? t.refreshing : t.refreshStatus}</span>
                      </button>

                      {activeUpcomingBooking.state === 'Waiting' && (
                        <button
                          type="button"
                          onClick={() => openPostponeModal(activeUpcomingBooking)}
                          className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-lg font-semibold hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            event_repeat
                          </span>
                          <span>{t.postponeVisit}</span>
                        </button>
                      )}
                    </div>
                  </footer>
                </article>
              ) : (
                <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
                  <h2 id="active-token-heading" className="font-title text-title-md font-semibold text-on-surface">
                    {t.noActiveTokenTitle}
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant">{t.noActiveTokenBody}</p>
                </article>
              )}
            </section>

            {/* Step 1: Select Procurement Centre (FR-BKG-01) */}
            <section aria-labelledby="select-centre-heading" className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-md">
                <h2 id="select-centre-heading" className="font-headline text-headline-md font-bold text-on-surface">
                  {t.step1Title}
                </h2>
                <span className="font-label text-label-sm font-semibold text-on-surface-variant tabular-nums">
                  {centres.length} {t.centresCountSuffix}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
                {centres.map((centre) => {
                  const isSelected = centre.id === selectedCentreId;
                  const openToday = getOpenSlotsTodayCount(centre.id);
                  return (
                    <button
                      key={centre.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedCentreId(centre.id)}
                      className={`text-left rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors h-full ${
                        isSelected
                          ? 'bg-surface-container-low border-2 border-primary'
                          : 'bg-surface-container-lowest border border-outline-variant hover:border-primary hover:bg-surface-container-low'
                      }`}
                    >
                      <header className="flex items-start justify-between gap-gutter-sm w-full">
                        <h3
                          className={`font-title text-title-md font-semibold ${
                            isSelected ? 'text-primary' : 'text-on-surface'
                          }`}
                        >
                          {language === 'mr' ? centre.nameMr : centre.name}
                        </h3>
                        <span
                          className={`material-symbols-outlined shrink-0 ${
                            isSelected
                              ? 'text-primary text-[22px]'
                              : 'text-on-surface-variant text-[20px]'
                          }`}
                          aria-hidden="true"
                        >
                          {isSelected ? 'check_circle' : 'arrow_forward'}
                        </span>
                      </header>

                      <div className="flex flex-col gap-gutter-xs">
                        <p className="font-body text-body-md text-on-surface-variant">
                          {language === 'mr' ? centre.locationMr : centre.location}
                        </p>
                        <p
                          className={`font-label text-label-sm font-semibold tabular-nums ${
                            openToday >= 10 ? 'text-success' : 'text-on-surface-variant'
                          }`}
                        >
                          {openToday} {t.openSlotsToday}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 2: Choose Date & Available Slots (FR-BKG-02 / FR-BKG-03) */}
            <section aria-labelledby="select-slot-heading" className="flex flex-col gap-gutter-md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                <h2 id="select-slot-heading" className="font-headline text-headline-md font-bold text-on-surface">
                  {t.step2Title}
                </h2>

                <div role="tablist" aria-label="Available dates" className="flex items-center gap-gutter-sm flex-wrap">
                  {DATE_OPTIONS.map((d) => {
                    const active = d.key === selectedDateKey;
                    return (
                      <button
                        key={d.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedDateKey(d.key)}
                        className={`min-h-[44px] px-gutter-md py-gutter-xs rounded font-label text-label-lg font-semibold tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low'
                        }`}
                      >
                        <span>{language === 'mr' ? d.shortMr : d.shortEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
                {visibleSlots.map((slot) => {
                  const remaining = Math.max(0, slot.capacity - slot.bookedCount);
                  const isFull = slot.status !== 'open' || remaining === 0;
                  return (
                    <article
                      key={slot.id}
                      className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md h-full"
                    >
                      <div className="flex flex-col gap-gutter-xs">
                        <header className="flex items-center justify-between gap-gutter-sm">
                          <h3 className="font-title text-title-md font-semibold text-on-surface tabular-nums">
                            {slot.windowLabel}
                          </h3>
                          {isFull ? (
                            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-surface-container-high text-on-surface-variant font-label text-label-sm font-semibold whitespace-nowrap shrink-0">
                              {t.fullLabel}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm font-semibold tabular-nums whitespace-nowrap shrink-0">
                              {remaining} {t.openSuffix}
                            </span>
                          )}
                        </header>
                        <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                          {language === 'mr' ? slot.weighbridgeMr : slot.weighbridge} • {slot.bookedCount} /{' '}
                          {slot.capacity} {t.visitsBooked}
                        </p>
                      </div>

                      <footer className="pt-gutter-sm border-t border-outline-variant">
                        <button
                          type="button"
                          disabled={isFull}
                          onClick={() => openBookingReview(slot)}
                          className={`w-full inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded font-label text-label-lg font-semibold transition-colors ${
                            isFull
                              ? 'bg-surface-container-high text-on-surface-variant cursor-not-allowed'
                              : 'bg-primary text-on-primary hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 cursor-pointer'
                          }`}
                        >
                          <span>{isFull ? t.slotFullBtn : t.reserveSlotBtn}</span>
                        </button>
                      </footer>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {activeTab === 'bookings' && (
          <>
            <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-display-lg-mobile md:text-display-lg font-semibold text-on-surface text-balance">
                  {t.myBookingsTitle}
                </h1>
                <p className="font-body text-body-lg text-on-surface-variant max-w-prose">
                  {t.myBookingsSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-primary font-label text-label-lg font-semibold hover:bg-surface-container-low cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  refresh
                </span>
                <span>{isRefreshing ? t.refreshing : t.refreshStatus}</span>
              </button>
            </section>

            {/* Filter tabs */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-sm flex-wrap">
                {(
                  [
                    { id: 'all', label: t.filterAll },
                    { id: 'active', label: t.filterActive },
                    { id: 'completed', label: t.filterCompleted },
                    { id: 'archive', label: t.filterArchive },
                  ] as const
                ).map((tab) => {
                  const active = historyFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setHistoryFilter(tab.id)}
                      className={`min-h-[40px] px-gutter-md rounded font-label text-label-sm font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <span className="font-body text-body-md text-on-surface-variant tabular-nums">
                {t.lastRefreshed} {lastRefreshedAt}
              </span>
            </div>

            {filteredMyBookings.length === 0 ? (
              <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl flex flex-col items-start gap-gutter-md">
                <h2 className="font-title text-title-md font-semibold text-on-surface">{t.noBookingsTitle}</h2>
                <p className="font-body text-body-md text-on-surface-variant">{t.noBookingsBody}</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('book')}
                  className="min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg font-semibold hover:bg-primary-container cursor-pointer"
                >
                  {t.bookFirstVisit}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-md">
                {filteredMyBookings.map((booking) => {
                  const procurement = booking.procurementId
                    ? procurements.find((p) => p.id === booking.procurementId)
                    : undefined;
                  const payment = booking.paymentId
                    ? payments.find((p) => p.id === booking.paymentId)
                    : undefined;

                  return (
                    <article
                      key={booking.id}
                      className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
                        <div className="flex flex-col gap-gutter-xs">
                          <div className="flex items-center gap-gutter-sm flex-wrap">
                            <span className="font-mono text-mono-lg font-bold text-primary tabular-nums">
                              {booking.token}
                            </span>
                            <StatusBadge
                              status={booking.state}
                              labelOverride={t.statusLabels[booking.state]}
                            />
                          </div>
                          <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                            {getCentreDisplayName(booking.centreId, booking.centreName)} •{' '}
                            {booking.dateLabel}, {booking.slotWindow} IST • {booking.gate}
                          </p>
                          {booking.supersededByToken && (
                            <p className="font-label text-label-sm font-semibold text-on-surface-variant tabular-nums">
                              {t.replacedBy}: <span className="font-mono text-primary">{booking.supersededByToken}</span>
                            </p>
                          )}
                          {booking.supersedesToken && (
                            <p className="font-label text-label-sm text-on-surface-variant tabular-nums">
                              {t.replaces}: <span className="font-mono">{booking.supersedesToken}</span>
                            </p>
                          )}
                          {booking.state === 'Skipped' && booking.skipReason && (
                            <p className="font-body text-body-md text-error">
                              Reason: {booking.skipReason}
                            </p>
                          )}
                        </div>

                        {booking.state === 'Waiting' && (
                          <button
                            type="button"
                            onClick={() => openPostponeModal(booking)}
                            className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-lg font-semibold hover:bg-surface-container-low cursor-pointer shrink-0"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              event_repeat
                            </span>
                            <span>{t.postponeVisit}</span>
                          </button>
                        )}
                      </div>

                      {booking.state === 'Completed' && (
                        <div className="pt-gutter-md border-t border-outline-variant grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                          <div className="bg-surface-container-low border border-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs">
                            <span className="font-label text-label-sm font-semibold text-on-surface-variant">
                              {t.procurementRecorded}
                            </span>
                            {procurement ? (
                              <>
                                <span className="font-title text-title-md font-semibold text-on-surface tabular-nums">
                                  {procurement.quantityQtl.toFixed(1)} qtl {procurement.commodity} (
                                  {procurement.qualityGrade})
                                </span>
                                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                  {procurement.recordNumber} • {procurement.completedAt}
                                </span>
                              </>
                            ) : (
                              <span className="font-body text-body-md text-error">
                                Operational reconciliation pending — contact centre desk.
                              </span>
                            )}
                          </div>

                          <div className="bg-surface-container-low border border-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs">
                            <div className="flex items-center justify-between gap-gutter-sm">
                              <span className="font-label text-label-sm font-semibold text-on-surface-variant">
                                {t.paymentStatusLabel}
                              </span>
                              {payment && <StatusBadge status={payment.status} />}
                            </div>
                            {payment ? (
                              <>
                                {payment.evidenceRef ? (
                                  <span className="font-mono text-mono-sm font-semibold text-success tabular-nums">
                                    {t.evidenceRefLabel}: {payment.evidenceRef}
                                  </span>
                                ) : (
                                  <span className="font-body text-body-md text-on-surface-variant">
                                    {t.trackingOnlyNote}
                                  </span>
                                )}
                                <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                                  Updated: {payment.updatedAt}
                                </span>
                              </>
                            ) : (
                              <span className="font-body text-body-md text-error">
                                Payment link missing — contact centre desk with {booking.token}.
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      {/* Support Footer (FR-SYS-05) */}
      <footer className="bg-surface-container-low border-t border-outline-variant mt-auto">
        <div className="max-w-5xl mx-auto px-gutter-lg py-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <p className="font-body text-body-md text-on-surface-variant">
            {t.footerRule}{' '}
            <span className="font-mono text-mono-sm font-semibold text-on-surface tabular-nums">
              {selectedCentre?.deskPhone ?? '+91 2550 266 104'}
            </span>
          </p>
          <span className="font-label text-label-sm font-semibold text-on-surface-variant">
            {t.tzLabel}
          </span>
        </div>
      </footer>

      {/* Booking Review Modal (Flow F2) */}
      {reviewSlot && selectedCentre && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
          className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-gutter-md"
        >
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md shadow-xl">
            <div className="flex flex-col gap-gutter-xs">
              <h2 id="review-modal-title" className="font-headline text-headline-md font-bold text-on-surface">
                {t.reviewModalTitle}
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">{t.reviewModalSubtitle}</p>
            </div>

            <dl className="bg-surface-container-low border border-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex justify-between gap-2">
                <dt className="font-label text-label-sm text-on-surface-variant">Centre</dt>
                <dd className="font-body text-body-md font-semibold text-on-surface">
                  {language === 'mr' ? selectedCentre.nameMr : selectedCentre.name}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-label text-label-sm text-on-surface-variant">Date</dt>
                <dd className="font-body text-body-md text-on-surface tabular-nums">{reviewSlot.dateLabel}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-label text-label-sm text-on-surface-variant">Slot</dt>
                <dd className="font-body text-body-md text-on-surface tabular-nums">
                  {reviewSlot.windowLabel} IST
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-label text-label-sm text-on-surface-variant">Weighbridge</dt>
                <dd className="font-body text-body-md text-on-surface">{reviewSlot.weighbridge}</dd>
              </div>
            </dl>

            <p className="font-label text-label-sm text-on-surface-variant">{t.duplicateRuleNote}</p>

            {bookingError && (
              <div
                role="alert"
                className="bg-error-container text-on-error-container border border-error rounded px-gutter-md py-gutter-sm font-body text-body-md"
              >
                {bookingError}
              </div>
            )}

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setReviewSlot(null);
                  setBookingError(null);
                }}
                className="min-h-[44px] px-gutter-md rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg font-semibold hover:bg-surface-container-low cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmBooking}
                className="min-h-[44px] px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg font-semibold hover:bg-primary-container cursor-pointer"
              >
                {t.confirmBooking}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Postpone Visit Modal (FR-PST-01..03 / Flow F3) */}
      {postponeTargetBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="postpone-modal-title"
          className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-gutter-md"
        >
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md max-w-lg w-full p-gutter-lg flex flex-col gap-gutter-md shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex flex-col gap-gutter-xs">
              <h2 id="postpone-modal-title" className="font-headline text-headline-md font-bold text-on-surface">
                {t.postponeModalTitle}
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">{t.postponeModalSubtitle}</p>
            </div>

            <div className="bg-surface-container-low border border-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm font-semibold text-on-surface-variant">
                {t.currentBookingLabel}
              </span>
              <span className="font-mono text-mono-sm font-bold text-primary tabular-nums">
                {postponeTargetBooking.token}
              </span>
              <span className="font-body text-body-md text-on-surface tabular-nums">
                {postponeTargetBooking.centreName} • {postponeTargetBooking.dateLabel},{' '}
                {postponeTargetBooking.slotWindow} IST
              </span>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm font-semibold text-on-surface">
                {t.chooseReplacementSlot}
              </span>
              <div className="flex flex-col gap-gutter-xs max-h-60 overflow-y-auto pr-1">
                {replacementCandidates.map((cand) => {
                  const remaining = cand.capacity - cand.bookedCount;
                  const checked = cand.id === selectedReplacementSlotId;
                  return (
                    <label
                      key={cand.id}
                      className={`flex items-center justify-between gap-gutter-sm p-3 rounded border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-surface-container-low border-2 border-primary'
                          : 'bg-surface-container-lowest border-outline-variant hover:border-primary'
                      }`}
                    >
                      <div className="flex items-center gap-gutter-sm">
                        <input
                          type="radio"
                          name="replacement-slot"
                          checked={checked}
                          onChange={() => setSelectedReplacementSlotId(cand.id)}
                          className="text-primary focus:ring-primary"
                        />
                        <div className="flex flex-col">
                          <span className="font-body text-body-md font-semibold text-on-surface tabular-nums">
                            {cand.dateLabel} • {cand.windowLabel}
                          </span>
                          <span className="font-label text-label-sm text-on-surface-variant">
                            {cand.weighbridge}
                          </span>
                        </div>
                      </div>
                      <span className="font-label text-label-sm font-semibold text-success tabular-nums shrink-0">
                        {remaining} {t.openSuffix}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {postponeError && (
              <div
                role="alert"
                className="bg-error-container text-on-error-container border border-error rounded px-gutter-md py-gutter-sm font-body text-body-md"
              >
                {postponeError}
              </div>
            )}

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setPostponeTargetBooking(null);
                  setPostponeError(null);
                }}
                className="min-h-[44px] px-gutter-md rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg font-semibold hover:bg-surface-container-low cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={!selectedReplacementSlotId}
                onClick={handleConfirmPostpone}
                className="min-h-[44px] px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg font-semibold hover:bg-primary-container disabled:opacity-50 cursor-pointer"
              >
                {t.confirmPostpone}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
