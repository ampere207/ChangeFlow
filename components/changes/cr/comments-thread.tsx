"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { runAction } from "@/components/common/run-action";
import { commentOnChangeRequest } from "@/lib/actions/changes";

export function CommentsThread({
  projectId,
  crId,
  comments,
  currentUserId,
}: {
  projectId: string;
  crId: string;
  comments: { id: string; body: string; createdAt: string; author: { id: string; name: string; avatarColor: string } }[];
  currentUserId: string;
}) {
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();
  const post = () =>
    start(async () => {
      if (await runAction(commentOnChangeRequest({ projectId, crId, body }))) setBody("");
    });
  return (
    <section className="cf-card" aria-label="Comments">
      <h2 className="flex items-center gap-2 border-b border-border px-5 py-3 text-h3">
        <MessageSquare className="size-4 text-muted-foreground" aria-hidden="true" /> Discussion
        <span className="font-mono text-small text-muted-foreground">{comments.length}</span>
      </h2>
      <ol className="divide-y divide-border">
        <AnimatePresence initial={false}>
          {comments.map((c) => (
            <motion.li key={c.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3 px-5 py-3">
              <UserAvatar name={c.author.name} color={c.author.avatarColor} size={28} />
              <div className="min-w-0 flex-1">
                <p className="text-small text-muted-foreground">
                  <span className="font-medium text-foreground">{c.author.name}</span>
                  {c.author.id === currentUserId && " (you)"} · <RelativeTime date={c.createdAt} />
                </p>
                <p className="whitespace-pre-wrap">{c.body}</p>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
        {comments.length === 0 && <li className="px-5 py-4 text-muted-foreground">No comments yet.</li>}
      </ol>
      <div className="space-y-2 border-t border-border p-4">
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} placeholder="Add a comment…" aria-label="Comment" maxLength={5000} />
        <div className="flex justify-end">
          <Button onClick={post} disabled={pending || !body.trim()}>
            {pending && <Loader2 className="animate-spin" />} Comment
          </Button>
        </div>
      </div>
    </section>
  );
}
