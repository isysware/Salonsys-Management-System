import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, X, CheckCircle2, FileSearch, Calendar, Trash2 } from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { PrimaryButton } from '../ui/PrimaryButton';
import { SecondaryButton } from '../ui/SecondaryButton';

export interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  time: string;
  type: 'proof' | 'renewal' | 'info';
  isRead: boolean;
  actionPath?: string;
  actionLabel?: string;
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n-1',
    title: 'Bank Transfer Slips Pending Review',
    message: '3 salon deposits submitted via HBL & Meezan Bank await manual verification.',
    time: '12m ago',
    type: 'proof',
    isRead: false,
    actionPath: '/billing/proofs',
    actionLabel: 'Open Verification Desk',
  },
  {
    id: 'n-2',
    title: 'Subscription Grace Period Warning',
    message: 'Glow Unisex Salon is entering 3-day grace period on 04 Nov 2026.',
    time: '2h ago',
    type: 'renewal',
    isRead: false,
    actionPath: '/subscriptions/renewals',
    actionLabel: 'Review Subscription',
  },
  {
    id: 'n-3',
    title: 'Platform Maintenance Notice',
    message: 'Batch 1 UI Foundation baseline active. Deterministic mock state engine scheduled for Batch 2.',
    time: '1d ago',
    type: 'info',
    isRead: true,
  },
];

export const NotificationsModal: React.FC<NotificationsModalProps> = ({ isOpen, onClose }) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const navigate = useNavigate();

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const clearAll = () => {
    setNotifications([]);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Platform Notifications"
      className="fixed inset-0 z-50 flex items-start justify-end pt-16 pr-4 sm:pr-8 bg-black/20 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white/95 backdrop-blur-2xl rounded-2xl sm:rounded-3xl border border-white shadow-[0_20px_50px_rgba(35,21,29,0.12)] overflow-hidden animate-in fade-in slide-in-from-top-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FDF2F5] text-[#B82E69] flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#18191B]">Platform Notifications</h3>
              <p className="text-[11px] text-[#78616C]">
                {unreadCount > 0 ? `${unreadCount} unread platform alert${unreadCount > 1 ? 's' : ''}` : 'All alerts caught up'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            aria-label="Close notifications"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notifications List */}
        <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-[#18191B]">No Pending Alerts</h4>
              <p className="text-xs text-[#78616C] mt-1 max-w-xs mx-auto leading-relaxed">
                All tenant subscriptions, proof reviews, and system activities are currently up to date.
              </p>
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                className={`p-4 transition-colors ${
                  item.isRead ? 'bg-white/60' : 'bg-[#FDF2F5]/60 hover:bg-[#FDF2F5]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">
                    {item.type === 'proof' && (
                      <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                        <FileSearch className="w-3.5 h-3.5" />
                      </div>
                    )}
                    {item.type === 'renewal' && (
                      <div className="w-7 h-7 rounded-lg bg-rose-100 text-[#B82E69] flex items-center justify-center">
                        <Calendar className="w-3.5 h-3.5" />
                      </div>
                    )}
                    {item.type === 'info' && (
                      <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                        <Bell className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#18191B] truncate">{item.title}</span>
                      <span className="text-[10px] text-[#A38D98] shrink-0">{item.time}</span>
                    </div>
                    <p className="text-xs text-[#55424E] mt-0.5 leading-relaxed">{item.message}</p>

                    {item.actionPath && (
                      <button
                        onClick={() => {
                          navigate(item.actionPath!);
                          onClose();
                        }}
                        className="mt-2 text-xs font-semibold text-[#B82E69] hover:text-[#851C47] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {item.actionLabel || 'View Details'} →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {notifications.length > 0 && (
          <div className="p-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between">
            <button
              onClick={markAllAsRead}
              className="text-xs font-medium text-[#78616C] hover:text-[#18191B] transition-colors cursor-pointer"
            >
              Mark all as read
            </button>
            <button
              onClick={clearAll}
              className="text-xs font-medium text-rose-600 hover:text-rose-800 transition-colors inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Clear all
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
