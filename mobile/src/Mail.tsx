import { useEffect, useRef, useState } from "react";
import { PenLine, Send, X, Paperclip, ArrowUpRight } from "lucide-react";
import { bridge, native, official, type Recipient } from "./bridge";
import type { Label } from "./i18n";
import type { Message } from "./model";
import "./mail.css";

type Translate = (key: Label) => string;

export function Composer({ owner, t }: { owner: string; t: Translate }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<Recipient[]>([]);
  const [group, setGroup] = useState("");
  const [people, setPeople] = useState<Recipient[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Recipient[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [delivery, setDelivery] = useState<
    "idle" | "sending" | "sent" | "unknown"
  >("idle");
  const sending = delivery === "sending";

  useEffect(() => {
    if (!open) return;
    let current = true;
    setFailed(false);
    setLoading(true);
    setPeople([]);
    bridge
      .directory({ owner, group })
      .then(({ options }) => {
        if (!current) return;
        if (!group) {
          setGroups(options);
          setGroup(
            (options.find((g) => g.id === "teachers") ?? options[0])?.id ?? "",
          );
        } else setPeople(options);
      })
      .catch(() => {
        if (current) setFailed(true);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [open, owner, group, retry]);

  const valid = selected.length > 0 && !!subject.trim() && !!body.trim();
  async function send() {
    if (!valid || sending) return;
    setDelivery("sending");
    try {
      await bridge.sendMessage({
        owner,
        ids: selected.map((p) => p.id),
        subject: subject.trim(),
        body,
      });
      setDelivery("sent");
      setSelected([]);
      setSubject("");
      setBody("");
      setQuery("");
      dialog.current?.close();
    } catch {
      setDelivery("unknown");
    }
  }
  const matches = people.filter((p) =>
    p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  const remove = (id: string) =>
    setSelected(selected.filter((p) => p.id !== id));
  return (
    <>
      <button
        className="primary compose-button"
        onClick={() => {
          if (delivery === "sent") setDelivery("idle");
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <PenLine size={18} />
        {t("compose")}
      </button>
      {delivery === "sent" && <p role="status">{t("mailSent")}</p>}
      <dialog
        ref={dialog}
        className="card composer"
        aria-label={t("compose")}
        onClose={() => setOpen(false)}
        onCancel={(e) => {
          if (sending) e.preventDefault();
        }}
      >
        <div className="compose-title">
          <h2>{t("compose")}</h2>
          <button
            disabled={sending}
            aria-label={t("close")}
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        <fieldset disabled={sending}>
          <label>
            {t("recipientGroup")}
            <select
              value={group}
              onChange={(e) => {
                setGroup(e.target.value);
                setQuery("");
                setPeople([]);
              }}
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <input
            type="search"
            aria-label={t("findRecipient")}
            placeholder={t("findRecipient")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="staff-list">
            {loading ? (
              <p role="status">{t("loading")}</p>
            ) : failed ? (
              <p role="alert">
                {t("directoryFailed")}{" "}
                <button
                  className="text-button"
                  onClick={() => setRetry(retry + 1)}
                >
                  {t("retry")}
                </button>
              </p>
            ) : !matches.length ? (
              <p>{t("noRecipients")}</p>
            ) : (
              matches.map((p) => {
                const checked = selected.some((s) => s.id === p.id);
                return (
                  <label key={p.id}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={
                        !checked && (p.unavailable || selected.length >= 50)
                      }
                      onChange={() =>
                        checked ? remove(p.id) : setSelected([...selected, p])
                      }
                    />
                    {p.name}
                    {p.unavailable && " · " + t("unavailable")}
                  </label>
                );
              })
            )}
          </div>
          {selected.length > 0 && (
            <div className="mail-chips">
              {selected.map((p) => (
                <button key={p.id} onClick={() => remove(p.id)}>
                  {p.name}
                  <X size={15} />
                </button>
              ))}
            </div>
          )}
          <label>
            {t("mailSubject")}
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
          <label>
            {t("mailBody")}
            <textarea
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          {delivery === "unknown" && <p role="alert">{t("sendFailed")}</p>}
          <button
            className="primary"
            disabled={!valid || sending}
            onClick={send}
          >
            <Send size={18} />
            {t(sending ? "sendingMail" : "sendMail")}
          </button>
        </fieldset>
      </dialog>
    </>
  );
}

export function MessageContent({
  message,
  owner,
  t,
}: {
  message: Message;
  owner?: string;
  t: Translate;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function launch(action: () => Promise<void>) {
    if (busy) return;
    setFailed(false);
    setBusy(true);
    try {
      await action();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const fallback =
    failed ||
    (message.has_files && !message.attachments.length) ||
    message.attachments.some((_, i) => !owner || !message.attachmentIds?.[i]);
  return (
    <>
      <div className="message-body">
        {message.content.split(/(https?:\/\/[^\s<>"']+)/gi).map((part, i) => {
          if (i % 2 === 0) return part;
          const href = part
            .replace(/[.,;:!?]+$/, "")
            .replace(/\)$/, (m) => (part.includes("(") ? m : ""));
          let url;
          try {
            url = new URL(href);
          } catch {
            return part;
          }
          if (url.username || url.password) return part;
          return (
            <span key={i}>
              <a
                href={url.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (native) {
                    e.preventDefault();
                    void launch(() => bridge.openLink({ url: url.href }));
                  }
                }}
              >
                {href}
              </a>
              {part.slice(href.length)}
            </span>
          );
        })}
      </div>
      <div className="attachment-box">
        <h3>
          <Paperclip size={18} />
          {t("attachments")}
        </h3>
        {message.attachments.length ? (
          message.attachments.map((name, i) => {
            const file = message.attachmentIds?.[i];
            return file && owner ? (
              <button
                className="text-button mail-file"
                disabled={busy}
                key={i}
                onClick={() =>
                  launch(() =>
                    bridge.openAttachment({ owner, id: message.id, file }),
                  )
                }
              >
                {name}
                <ArrowUpRight size={16} />
              </button>
            ) : (
              <p key={i}>{name}</p>
            );
          })
        ) : (
          <p>{t(message.has_files ? "attachmentUnknown" : "noAttachments")}</p>
        )}
        {busy && <p role="status">{t("loading")}</p>}
        {failed && <p role="alert">{t("openFailed")}</p>}
        {fallback && (
          <button className="text-button" onClick={() => void official()}>
            {t("official")}
            <ArrowUpRight size={16} />
          </button>
        )}
      </div>
    </>
  );
}
