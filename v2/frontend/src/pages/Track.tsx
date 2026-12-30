import { useState } from "react";
import { Plus, Star } from "lucide-react";
import { api } from "../kit/api";
import { Badge, Button, Choice, Field, Loading, Modal, Note, Page, SecureImg, Section, useAction, useKit, useLoad, when } from "../kit/ui";
import { go } from "../kit/shell";
import { GarmentArt, STAGES, taka, useCat, useStage } from "../lib/shared";

export const JOURNEY = ["confirmed", "received", "cutting", "stitching", "qc", "ready", "delivered"];
const RANK: Record<string, number> = {
  placed: -1,
  awaiting_payment: -1,
  confirmed: 0,
  offered: 0,
  accepted: 0,
  received: 1,
  cutting: 2,
  stitching: 3,
  fit_issue: 3,
  qc: 4,
  ready: 5,
  delivered: 6,
  completed: 7,
};

export function MyOrders() {
  const { t, n, prefs } = useKit();
  const cat = useCat(),
    stage = useStage();
  const d = useLoad<any[]>(() => api("/orders"));
  return (
    <Page
      title={t("My orders", "আমার অর্ডার")}
      actions={
        <Button icon={<Plus className="h-5 w-5" />} onClick={() => go("new")}>
          {t("New order", "নতুন অর্ডার")}
        </Button>
      }
    >
      <Loading of={d}>
        {d.data?.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {d.data.map((o) => {
              const s = stage(o.stage);
              return (
                <li key={o.code}>
                  <a href={`#/orders/${o.code}`} className="card flex items-center gap-4 p-4 hover:border-ink">
                    <GarmentArt id={o.garment} className="h-20 shrink-0" />
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="block font-display text-lg font-bold">{cat.g(o.garment)}</span>
                      <Badge tone={s.tone}>{s.text}</Badge>
                      <span className="block text-sm text-muted">
                        {["completed", "cancelled", "refunded"].includes(o.stage)
                          ? when(o.created_at, prefs.lang, false)
                          : `${t("Due", "পাবেন")} ${when(o.due_on, prefs.lang, false)}`}{" "}
                        · {taka(n, o.total)}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="card p-8 text-center">
            <GarmentArt id="kameez" className="mx-auto h-28" />
            <p className="mb-4 mt-2">{t("You have no orders yet.", "এখনো কোনো অর্ডার নেই।")}</p>
            <Button onClick={() => go("new")}>{t("See garments and prices", "পোশাক ও দাম দেখুন")}</Button>
          </div>
        )}
      </Loading>
    </Page>
  );
}
const Stars = ({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) => (
  <Choice
    label={label}
    value={value}
    onChange={onChange}
    columns="grid-cols-5"
    options={[1, 2, 3, 4, 5].map((v) => ({
      value: v,
      label: (
        <span className="flex items-center justify-center gap-1">
          {v}
          <Star className={`h-5 w-5 ${v <= value ? "fill-current text-brand" : ""}`} />
        </span>
      ),
    }))}
  />
);

export function OrderPage({ code }: { code: string }) {
  const { t, n, prefs } = useKit();
  const cat = useCat(),
    stage = useStage();
  const { busy, run } = useAction();
  const d = useLoad<any>(() => api(`/orders/${code}`), [code]);
  const [fit, setFit] = useState(false),
    [areas, setAreas] = useState<string[]>([]),
    [note, setNote] = useState(""),
    [rv, setRv] = useState({ stitching: 0, delivery: 0, comment: "" });
  const o = d.data,
    act = (k: string, path: string, body?: unknown, done?: string) =>
      run(
        k,
        async () => {
          await api(`/orders/${code}/${path}`, "POST", body);
          d.reload();
        },
        done,
      );
  const at = o ? (RANK[o.stage] ?? -1) : -1;
  const time = (s: string) => o.events.filter((e: any) => e.stage === s).at(-1)?.at;
  return (
    <Page
      title={o ? cat.g(o.garment) : t("Order", "অর্ডার")}
      lead={<span className="font-mono">{code}</span>}
      actions={o && <Badge tone={stage(o.stage).tone}>{stage(o.stage).text}</Badge>}
    >
      <Loading of={d}>
        {o && (
          <>
            {o.stage === "awaiting_payment" && (
              <Section title={t("Pay to confirm", "নিশ্চিত করতে পেমেন্ট করুন")}>
                <p className="mb-3">{t("Your tailor's time is held for 30 minutes.", "দর্জির সময় ৩০ মিনিট ধরে রাখা আছে।")}</p>
                {cat.c.sandbox ? (
                  <Button
                    size="lg"
                    busy={busy === "pay"}
                    onClick={() => act("pay", "sandbox-pay", undefined, t("Payment received", "পেমেন্ট পেয়েছি"))}
                  >
                    {t("Pay (demo, no real money)", "পেমেন্ট (ডেমো, আসল টাকা নয়)")} {taka(n, o.total)}
                  </Button>
                ) : (
                  <Note tone="warn">
                    {t("Online payment is not connected yet. We will contact you.", "অনলাইন পেমেন্ট এখনো চালু হয়নি। আমরা যোগাযোগ করব।")}
                  </Note>
                )}
              </Section>
            )}
            {o.stage === "delivered" && (
              <Section title={t("Does it fit?", "ঠিকমতো হয়েছে?")} className="!border-brand">
                <p className="mb-4">
                  {t("Try it on. Free alteration until", "পরে দেখুন। বিনা খরচে ঠিক করা যাবে")}{" "}
                  <strong>{when(o.fit_until, prefs.lang)}</strong>
                  {prefs.lang === "bn" && " পর্যন্ত"}
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    size="lg"
                    busy={busy === "ok"}
                    onClick={() => act("ok", "accept-fit", undefined, t("Lovely! The tailor will be paid.", "দারুণ! দর্জি টাকা পাবেন।"))}
                  >
                    {t("Yes, it fits", "হ্যাঁ, ঠিক আছে")}
                  </Button>
                  <Button size="lg" variant="quiet" onClick={() => setFit(true)}>
                    {t("Something is off", "সমস্যা আছে")}
                  </Button>
                </div>
              </Section>
            )}
            {o.stage === "fit_issue" && (
              <Note tone="warn">
                {t(
                  "We have your fitting note and will arrange pickup. The tailor is not paid until this is solved.",
                  "আপনার ফিটিংয়ের কথা জেনেছি, শিগগির নিতে আসব। সমাধান না হওয়া পর্যন্ত দর্জি টাকা পাবেন না।",
                )}
              </Note>
            )}
            {o.stage === "completed" && !o.review && (
              <Section title={t("Rate this order", "রেটিং দিন")}>
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act("rv", "review", rv, t("Thank you", "ধন্যবাদ"));
                  }}
                >
                  <Stars label={t("Stitching", "সেলাই")} value={rv.stitching} onChange={(stitching) => setRv({ ...rv, stitching })} />
                  <Stars label={t("Delivery", "ডেলিভারি")} value={rv.delivery} onChange={(delivery) => setRv({ ...rv, delivery })} />
                  <Field label={t("Comment", "মন্তব্য")} optional>
                    <textarea rows={2} value={rv.comment} onChange={(e) => setRv({ ...rv, comment: e.target.value })} />
                  </Field>
                  <Button type="submit" disabled={!rv.stitching || !rv.delivery} busy={busy === "rv"}>
                    {t("Send rating", "রেটিং পাঠান")}
                  </Button>
                </form>
              </Section>
            )}
            {at >= 0 && (
              <Section title={t("Progress", "অগ্রগতি")}>
                <ol className="space-y-0">
                  {JOURNEY.map((s, i) => {
                    const done = i < at || at === 7,
                      now = i === at;
                    return (
                      <li key={s} aria-current={now ? "step" : undefined} className="flex gap-4">
                        <span
                          aria-hidden
                          className={`relative w-10 shrink-0 border-x-2 border-ink ${i === 0 ? "rounded-t-md border-t-2" : ""} ${i === JOURNEY.length - 1 ? "rounded-b-md border-b-2" : ""} ${done || now ? "bg-accent" : "bg-surface"}`}
                          style={{
                            backgroundImage: "repeating-linear-gradient(0deg, rgb(var(--ink)) 0 1.5px, transparent 1.5px 9px)",
                            backgroundSize: "9px 100%",
                            backgroundRepeat: "no-repeat",
                          }}
                        >
                          {now && <span className="absolute inset-x-[-6px] top-1/2 h-1.5 -translate-y-1/2 rounded bg-brand" />}
                        </span>
                        <span
                          className={`flex min-h-[52px] flex-1 items-center justify-between gap-3 ${now ? "font-bold" : done ? "" : "text-muted"}`}
                        >
                          <span>{t(STAGES[s][0], STAGES[s][1])}</span>
                          {(done || now) && time(s) && <span className="text-sm font-normal text-muted">{when(time(s), prefs.lang)}</span>}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </Section>
            )}
            {o.has_qc && at >= 4 && (
              <Section title={t("Photo before dispatch", "পাঠানোর আগের ছবি")}>
                <SecureImg path={`/orders/${code}/photo/qc`} alt={t("Finished garment", "তৈরি পোশাক")} className="max-h-96 rounded-xl" />
              </Section>
            )}
            <div className="grid gap-5 md:grid-cols-2">
              <Section title={t("Price", "দাম")}>
                <dl className="space-y-1">
                  {o.lines.map((l: any) => (
                    <div key={l.id} className="flex justify-between">
                      <dt>{t(l.en, l.bn)}</dt>
                      <dd>{l.amount ? taka(n, l.amount) : t("Free", "ফ্রি")}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-ink pt-1 font-bold">
                    <dt>{t("Total", "মোট")}</dt>
                    <dd>{taka(n, o.total)}</dd>
                  </div>
                </dl>
                <p className="mt-2 text-muted">
                  {o.paid
                    ? t("Paid. Held safely until you approve the fit.", "পেমেন্ট হয়েছে। আপনি ঠিক বললে তবেই দর্জি পাবেন।")
                    : o.pay_method === "cod"
                      ? t("Pay when it arrives.", "হাতে পেয়ে দাম দিন।")
                      : ""}
                </p>
              </Section>
              <Section title={t("Pickup and delivery", "আনা ও পৌঁছানো")}>
                <p>{o.address}</p>
                <p>
                  {when(o.pickup_on, prefs.lang, false)}, {cat.s(o.pickup_slot)}
                </p>
                <p className="mt-2 text-muted">
                  {t("Expected by", "পৌঁছাবে")} {when(o.due_on, prefs.lang, false)}
                </p>
                {["awaiting_payment", "confirmed", "offered", "accepted"].includes(o.stage) && (
                  <Button
                    variant="danger"
                    className="mt-4"
                    busy={busy === "x"}
                    onClick={() =>
                      confirm(t("Cancel this order?", "অর্ডারটি বাতিল করবেন?")) &&
                      act("x", "cancel", undefined, t("Order cancelled", "অর্ডার বাতিল হয়েছে"))
                    }
                  >
                    {t("Cancel order", "অর্ডার বাতিল")}
                  </Button>
                )}
              </Section>
            </div>
            <Modal title={t("What is off?", "কোথায় সমস্যা?")} open={fit} onClose={() => setFit(false)}>
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    "fit",
                    async () => {
                      await api(`/orders/${code}/fit-problem`, "POST", { areas, note });
                      setFit(false);
                      d.reload();
                    },
                    t("Got it. We will fix it for free.", "বুঝেছি। বিনা খরচে ঠিক করে দেব।"),
                  );
                }}
              >
                <fieldset>
                  <legend className="mb-2 font-semibold">{t("Tick the places", "জায়গাগুলোতে টিক দিন")}</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(o.fields.length ? o.fields : ["waist", "sleeve", "length", "hip"]).map((f: string) => (
                      <label key={f} className="flex min-h-[48px] items-center gap-3 rounded-lg border border-muted/60 px-3">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-[rgb(var(--brand))]"
                          checked={areas.includes(f)}
                          onChange={() => setAreas(areas.includes(f) ? areas.filter((x) => x !== f) : [...areas, f])}
                        />
                        {cat.m(f)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field label={t("Tell us more", "আরও বলুন")} optional>
                  <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <Button type="submit" disabled={!areas.length} busy={busy === "fit"}>
                  {t("Ask for free alteration", "বিনা খরচে ঠিক করাতে চাই")}
                </Button>
              </form>
            </Modal>
          </>
        )}
      </Loading>
    </Page>
  );
}
