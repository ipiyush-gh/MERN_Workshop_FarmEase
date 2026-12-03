import { useFarmEase } from '../store/FarmEaseContext';

interface HelpViewProps {
  onBack: () => void;
}

export function HelpView({ onBack }: HelpViewProps) {
  const { centres, currentUser } = useFarmEase();

  return (
    <div className="flex flex-col gap-gutter-xl">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg font-semibold text-on-surface text-balance">
            Centre support &amp; escalation
          </h1>
          <p className="font-body text-body-lg text-on-surface-variant max-w-prose">
            Approved Nashik FPO desk contacts and operational policy guidance for{' '}
            {currentUser?.name ?? 'FarmEase users'}.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-primary font-label text-label-lg font-semibold hover:bg-surface-container-low cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          <span>Back to workspace</span>
        </button>
      </section>

      <section aria-label="Procurement centre desks" className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        {centres.map((centre) => (
          <article
            key={centre.id}
            className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-md font-semibold text-on-surface">{centre.name}</h2>
              <p className="font-body text-body-md text-on-surface-variant">{centre.location}</p>
              <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                Hours: {centre.operatingHours}
              </p>
            </div>
            <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm font-semibold text-on-surface-variant">
                Approved Help Desk
              </span>
              <span className="font-mono text-mono-sm font-bold text-primary tabular-nums">
                {centre.deskPhone}
              </span>
            </div>
          </article>
        ))}
      </section>

      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <h2 className="font-headline text-headline-md font-bold text-on-surface">
          Operational rules &amp; recovery guidance
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <div className="bg-surface-container-low border border-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs">
            <h3 className="font-title text-title-md font-semibold text-on-surface">
              Bookings &amp; Postponement
            </h3>
            <p className="font-body text-body-md text-on-surface-variant">
              One active booking is allowed per farmer per centre and date. Self-service cancellation is not
              enabled in MVP; use Postpone visit while your token is in Waiting state, or contact the centre
              desk if your visit was already Called or Skipped.
            </p>
          </div>
          <div className="bg-surface-container-low border border-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs">
            <h3 className="font-title text-title-md font-semibold text-on-surface">
              Payment Status Tracking
            </h3>
            <p className="font-body text-body-md text-on-surface-variant">
              FarmEase does not execute bank transfers. Once an officer completes procurement, a Pending
              payment record is created automatically. After external disbursement, the Tenant Admin records
              verified UTR evidence to mark the record Paid.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
