import { Modal } from './Modal.jsx';
import { Button } from './Button.jsx';

const SHORTCUTS = [
  { keys: ['/'], description: 'Focus event search input' },
  { keys: ['j'], description: 'Select next webhook event' },
  { keys: ['k'], description: 'Select previous webhook event' },
  { keys: ['R'], description: 'Replay selected event' },
  { keys: ['?'], description: 'Toggle keyboard shortcuts dialog' },
  { keys: ['Esc'], description: 'Close active modal or dialog' },
];

export function KeyboardShortcutsModal({ open, onClose }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Keyboard shortcuts"
      description="Navigate the HookLab workbench without leaving the keyboard."
      maxWidth="max-w-md"
      footer={
        <Button variant="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
      }
    >
      <ul className="divide-y divide-[#22252B]">
        {SHORTCUTS.map((item) => (
          <li key={item.description} className="flex items-center justify-between gap-4 py-2.5 text-xs">
            <span className="text-slate-300">{item.description}</span>
            <div className="flex items-center gap-1 shrink-0">
              {item.keys.map((k) => (
                <kbd key={k} className="kbd">
                  {k}
                </kbd>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
