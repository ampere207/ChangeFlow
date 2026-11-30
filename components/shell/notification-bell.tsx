"use client";

import Link from "next/link";
import { useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RelativeTime } from "@/components/common/relative-time";
import { markNotificationsRead } from "@/lib/actions/notifications";
import { cn } from "@/lib/utils";
import { useShell } from "./app-shell";

export function NotificationBell() {
  const { notifications, unreadCount } = useShell();
  const [pending, start] = useTransition();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}>
          <Bell className="size-4" />
          <AnimatePresence>
            {unreadCount > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[9px] leading-4 font-semibold text-primary-foreground tabular"
              >
                {unreadCount > 9 ? "9+" : unreadCount}
              </motion.span>
            )}
          </AnimatePresence>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="font-medium">Notifications</span>
          <Button variant="ghost" size="xs" disabled={!unreadCount || pending} onClick={() => start(() => void markNotificationsRead())}>
            <CheckCheck className="size-3" /> Mark all read
          </Button>
        </div>
        {notifications.length === 0 ? (
          <p className="px-3 py-8 text-center text-muted-foreground">You&apos;re all caught up.</p>
        ) : (
          <ul className="max-h-96 overflow-y-auto py-1">
            {notifications.map((n) => (
              <li key={n.id}>
                <Link
                  href={n.link}
                  onClick={() => !n.read && start(() => void markNotificationsRead([n.id]))}
                  className="flex gap-2.5 px-3 py-2 hover:bg-surface-2"
                >
                  <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-primary")} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block", n.read && "text-muted-foreground")}>{n.title}</span>
                    <RelativeTime date={n.createdAt} className="text-small text-muted-foreground" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
