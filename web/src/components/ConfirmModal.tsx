import type {ReactNode} from 'react';
import {AlertTriangle} from 'lucide-react';
import {useT} from '../i18n';
import {Button,Status} from './UI';
import {Dialog} from './Dialog';

export function ConfirmModal({title,message,confirmLabel,loading=false,error,onConfirm,onCancel}:{
  title:string;message:ReactNode;confirmLabel:string;loading?:boolean;error?:string;
  onConfirm:()=>void|Promise<void>;onCancel:()=>void;
}){
  const t=useT();
  return (
    <Dialog className="confirm-scrim" labelledBy="confirm-title" onClose={onCancel} busy={loading}>
      <div className="confirm-box">
        <div className="confirm-head">
          <span aria-hidden="true"><AlertTriangle size={22}/></span>
          <h2 id="confirm-title">{title}</h2>
        </div>
        <div className="confirm-text">{message}</div>
        {error&&<Status type="error">{error}</Status>}
        <div className="confirm-actions">
          {/* First in the box, so focus starts on the safe choice. */}
          <Button kind="outline" onClick={onCancel} disabled={loading}>{t('cancel')}</Button>
          <Button kind="danger" onClick={onConfirm} disabled={loading}>{loading?t('Deleting…'):confirmLabel}</Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Asks before a farm is deleted. The same words wherever a farm can be deleted. */
export function DeleteFarmDialog({name,busy,error,onConfirm,onCancel}:{name:string;busy:boolean;error:string;onConfirm:()=>void|Promise<void>;onCancel:()=>void}){
  const t=useT();
  return (
    <ConfirmModal
      title={t('Delete {{name}}?',{name})}
      message={t('Its boundary, your answers and its planting plans will be removed from this device and from our server. This cannot be undone.')}
      confirmLabel={t('deleteFarm')}
      loading={busy}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
export function ResetDialog({busy,error,onConfirm,onCancel}:{busy:boolean;error:string;onConfirm:()=>void|Promise<void>;onCancel:()=>void}){
  const t=useT();
  return (
    <ConfirmModal
      title={t('Delete all my farm data?')}
      message={t('Every farm, answer and plan you saved will be removed from this device and from our server, and Agronex will start again. This cannot be undone.')}
      confirmLabel={t('Delete all my data')}
      loading={busy}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
