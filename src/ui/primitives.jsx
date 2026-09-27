import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

export function IconButton({ icon: Icon, label, className = '', children, ...props }) {
  return <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} {...props}>
    <Icon size={19} strokeWidth={2} aria-hidden="true" />{children}
  </button>;
}

export function PanelDialog({ open, onOpenChange, title, description, children, className = '' }) {
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="dialog-overlay" />
      <Dialog.Content className={`dialog-content ${className}`} onOpenAutoFocus={event => {
        const first = event.currentTarget?.querySelector?.('input');
        if (first) { event.preventDefault(); first.focus(); }
      }}>
        <div className="dialog-heading">
          <div><Dialog.Title>{title}</Dialog.Title><Dialog.Description>{description}</Dialog.Description></div>
          <Dialog.Close asChild><IconButton icon={X} label="关闭面板" /></Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function Avatar({ rider = 'pelican', name = '', className = '' }) {
  return <img className={`rider-avatar ${className}`} src={`/assets/riders/rider-${rider}.png`} alt={name} draggable="false" />;
}

export function Key({ children }) { return <kbd>{children}</kbd>; }
