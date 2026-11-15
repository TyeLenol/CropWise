import { useEffect, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './UI';

type Props = {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  danger?: boolean;
};

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  loading = false,
  onConfirm,
  onCancel,
  danger = true
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="cw-modal-scrim"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(16, 36, 25, 0.65)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 1000,
        padding: 16
      }}
      onClick={() => !loading && onCancel()}
    >
      <div
        className="cw-modal-dialog"
        style={{
          width: 'min(100%, 420px)',
          backgroundColor: '#fff',
          borderRadius: 20,
          padding: '24px',
          boxShadow: '0 20px 45px rgba(0, 0, 0, 0.22)',
          border: '1px solid var(--line)',
          display: 'grid',
          gap: 16
        }}
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              backgroundColor: danger ? '#fee2e2' : 'var(--lime-soft)',
              color: danger ? '#dc2626' : 'var(--forest)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0
            }}
          >
            <AlertTriangle size={22} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--ink)' }}>{title}</h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-soft)' }}>
              {danger ? 'This action cannot be undone.' : 'Please confirm.'}
            </span>
          </div>
        </div>

        <div style={{ color: 'var(--ink)', fontSize: '0.94rem', lineHeight: 1.5 }}>
          {message}
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
          <Button
            kind="outline"
            onClick={onCancel}
            disabled={loading}
          >
            {cancelLabel}
          </Button>
          <Button
            kind={danger ? 'danger' : 'primary'}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? 'Deleting…' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
