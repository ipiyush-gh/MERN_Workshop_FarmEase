import { PaymentStatus, QueueState } from '../types/famease';

interface StatusBadgeProps {
  status: QueueState | PaymentStatus;
  labelOverride?: string;
}

export function StatusBadge({ status, labelOverride }: StatusBadgeProps) {
  const label = labelOverride ?? status;

  switch (status) {
    case 'Waiting':
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            schedule
          </span>
          <span>{label}</span>
        </span>
      );
    case 'Called':
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            campaign
          </span>
          <span>{label}</span>
        </span>
      );
    case 'In Progress':
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-tertiary-container text-on-tertiary-container font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            scale
          </span>
          <span>{label}</span>
        </span>
      );
    case 'Completed':
    case 'Paid':
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            check_circle
          </span>
          <span>{label}</span>
        </span>
      );
    case 'Pending':
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            hourglass_top
          </span>
          <span>{label}</span>
        </span>
      );
    case 'Skipped':
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            block
          </span>
          <span>{label}</span>
        </span>
      );
    case 'Superseded':
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-surface-container-high text-on-surface-variant border border-outline-variant font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            event_repeat
          </span>
          <span>{label}</span>
        </span>
      );
  }
}
