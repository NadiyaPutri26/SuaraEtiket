import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Trash2, X } from 'lucide-react';
import type { NotifikasiItem, NotifikasiKategori } from '../types';

interface NotificationCenterProps {
  items: NotifikasiItem[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

const KATEGORI_LABEL: Record<NotifikasiKategori, string> = {
  obat: 'Obat',
  aturan: 'Aturan Pakai',
  etiket: 'Etiket QR',
  profil: 'Profil',
  pengaturan: 'Pengaturan',
  sistem: 'Sistem',
};

function formatTimeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationCenter({
  items,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
}: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const unreadCount = items.filter((item) => !item.dibaca).length;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="notif-bell-btn"
        aria-label={
          unreadCount > 0
            ? `Notifikasi (${unreadCount} belum dibaca)`
            : 'Notifikasi aktivitas'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
      >
        <Bell size={19} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="notif-badge" aria-hidden="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="notif-popover"
          role="dialog"
          aria-label="Riwayat notifikasi aktivitas"
        >
          <div className="notif-popover-head">
            <div>
              <strong>Notifikasi</strong>
              <span className="muted-xs">
                {unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua sudah dibaca'}
              </span>
            </div>
            <button
              type="button"
              className="notif-icon-btn"
              aria-label="Tutup panel notifikasi"
              onClick={() => setOpen(false)}
            >
              <X size={16} />
            </button>
          </div>

          {items.length > 0 && (
            <div className="notif-popover-actions">
              <button
                type="button"
                className="btn-link-inline"
                onClick={onMarkAllRead}
                disabled={unreadCount === 0}
              >
                <CheckCheck size={14} aria-hidden="true" />
                <span>Tandai semua dibaca</span>
              </button>
              <button
                type="button"
                className="btn-link-inline btn-link-danger"
                onClick={onClearAll}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Hapus riwayat</span>
              </button>
            </div>
          )}

          <div className="notif-list">
            {items.length === 0 ? (
              <div className="notif-empty">
                <p>Belum ada aktivitas tercatat.</p>
                <span className="muted-xs">
                  Setiap penambahan obat, aturan pakai, QR, dan perubahan profil akan muncul di sini.
                </span>
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`notif-item ${item.dibaca ? '' : 'is-unread'}`}
                  onClick={() => {
                    if (!item.dibaca) onMarkRead(item.id);
                  }}
                >
                  <div className="notif-item-meta">
                    <span className="notif-item-cat">{KATEGORI_LABEL[item.kategori]}</span>
                    <span className="muted-xs">{formatTimeLabel(item.created_at)}</span>
                  </div>
                  <strong className="notif-item-title">{item.judul}</strong>
                  <p className="notif-item-desc">{item.pesan}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
