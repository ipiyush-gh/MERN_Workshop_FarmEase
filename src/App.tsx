import { AdminPortal } from './components/AdminPortal';
import { FarmerPortal } from './components/FarmerPortal';
import { OfficerPortal } from './components/OfficerPortal';
import { SignInView } from './components/SignInView';
import { FarmEaseProvider, useFarmEase } from './store/FarmEaseContext';

function FarmEaseShell() {
  const { currentUser, toastMessage, clearToast } = useFarmEase();

  return (
    <>
      {!currentUser ? (
        <SignInView />
      ) : currentUser.role === 'farmer' ? (
        <FarmerPortal />
      ) : currentUser.role === 'officer' ? (
        <OfficerPortal />
      ) : (
        <AdminPortal />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-md border px-gutter-md py-gutter-sm shadow-lg flex items-center gap-gutter-sm ${
            toastMessage.tone === 'success'
              ? 'bg-success-container text-on-success-container border-success'
              : toastMessage.tone === 'error'
                ? 'bg-error-container text-on-error-container border-error'
                : 'bg-inverse-surface text-inverse-on-surface border-outline-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
            {toastMessage.tone === 'success'
              ? 'check_circle'
              : toastMessage.tone === 'error'
                ? 'error'
                : 'info'}
          </span>
          <p className="font-body text-body-md flex-1">{toastMessage.text}</p>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Dismiss notification"
            className="p-1 rounded hover:opacity-75 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <FarmEaseProvider>
      <FarmEaseShell />
    </FarmEaseProvider>
  );
}
