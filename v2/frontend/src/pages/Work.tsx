import { useState } from "react";
import { Camera, Check, MessageCircle, Printer, Volume2, X } from "lucide-react";
import { api } from "../kit/api";
import {
  Badge,
  Button,
  Choice,
  Facts,
  Field,
  Loading,
  Meter,
  Modal,
  Note,
  Page,
  SecureImg,
  Section,
  speak,
  Table,
  useAction,
  useKit,
  useLoad,
  when,
} from "../kit/ui";
import { BodyMap, GarmentArt, taka, useCat, useStage } from "../lib/shared";

/* ---------- Workshop ---------- */
const NEXT: Record<string, [string, string, string]> = {
  offered: ["accepted", "Take this job", "কাজটি নেব"],
  accepted: ["received", "Fabric arrived", "কাপড় পেয়েছি"],
  received: ["cutting", "Start cutting", "কাটা শুরু"],
  cutting: ["stitching", "Start stitching", "সেলাই শুরু"],
  stitching: ["qc", "Finished", "কাজ শেষ"],
};
function Job({ o, reload }: { o: any; reload: () => void }) {
  const { t, n, prefs } = useKit();
  const cat = useCat(),
    stage = useStage();
  const { busy, run } = useAction();
  const [open, setOpen] = useState(false),
    [bag, setBag] = useState(""),
    [active, setActive] = useState<string | null>(null);
  const next = NEXT[o.stage],
    s = stage(o.stage);
  const move = (extra = {}) =>
    run("go", async () => {
      await api(`/orders/${o.code}/step`, "POST", { stage: next[0], ...extra });
      setBag("");
      reload();
    });
  const upload = (f?: File) =>
    f &&
    run("ph", async () => {
      const fd = new FormData();
      fd.append("photo", f);
      await api(`/orders/${o.code}/qc-photo`, "POST", fd);
      reload();
    });
  const spoken = [
    cat.g(o.garment),
    ...o.options.map(cat.o),
    o.instructions,
    ...(o.measurements
      ? o.fields.map((f: string) => `${cat.m(f)} ${n(o.measurements[f], 2)}`)
      : [t("Copy the sample dress", "নমুনা জামা দেখে মাপ নিন")]),
  ]
    .filter(Boolean)
    .join("। ");
  return (
    <article className={`card overflow-hidden ${o.late ? "!border-danger" : ""}`}>
      <div className="flex items-center gap-4 p-4">
        <GarmentArt id={o.garment} className="h-24 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{cat.g(o.garment)}</h2>
          <p className="font-mono text-lg">{o.code}</p>
          <div className="flex flex-wrap gap-2">
            <Badge tone={s.tone}>{s.text}</Badge>
            {o.late && <Badge tone="danger">{t("Late", "দেরি হচ্ছে")}</Badge>}
            {o.express && <Badge tone="warn">{t("Express", "জরুরি")}</Badge>}
            {o.ticket?.status === "altering" && <Badge tone="warn">{t("Alteration", "ঠিক করতে হবে")}</Badge>}
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm text-muted">{t("Due", "শেষ দিন")}</div>
          <div className="text-lg font-bold">{when(o.due_on, prefs.lang, false).replace(/,? \S*$/, "")}</div>
          <div className="font-bold text-ok">{taka(n, o.earning)}</div>
        </div>
      </div>
      <div className="grid grid-cols-2 border-t border-line">
        <button onClick={() => setOpen(true)} className="min-h-[52px] font-semibold hover:bg-sunken">
          {t("Job card", "কাজের বিবরণ")}
        </button>
        <button
          onClick={() => speak(spoken, prefs.lang)}
          className="flex min-h-[52px] items-center justify-center gap-2 border-l border-line font-semibold hover:bg-sunken"
        >
          <Volume2 className="h-5 w-5" />
          {t("Listen", "শুনুন")}
        </button>
      </div>
      {next && (
        <div className="space-y-3 border-t border-line p-4">
          {o.stage === "accepted" && (
            <Field label={t("Code on the bag tag", "ব্যাগের ট্যাগের কোড")}>
              <input
                autoCapitalize="characters"
                className="font-mono !text-xl uppercase"
                placeholder="SA-"
                value={bag}
                onChange={(e) => setBag(e.target.value)}
              />
            </Field>
          )}
          {o.stage === "stitching" && (
            <label className="flex min-h-[56px] cursor-pointer items-center justify-center gap-3 rounded-lg border-2 border-dashed border-ink font-semibold focus-within:border-brand">
              {o.has_qc ? <Check className="h-6 w-6 text-ok" /> : <Camera className="h-6 w-6" />}
              {o.has_qc
                ? t("Photo added. Tap to retake", "ছবি দেওয়া হয়েছে। বদলাতে চাপুন")
                : t("Photo of the finished garment", "তৈরি পোশাকের ছবি তুলুন")}
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
            </label>
          )}
          <div className="flex gap-3">
            {o.stage === "offered" && (
              <Button
                size="lg"
                variant="quiet"
                icon={<X className="h-5 w-5" />}
                onClick={() =>
                  run("no", async () => {
                    await api(`/orders/${o.code}/decline`, "POST");
                    reload();
                  })
                }
              >
                {t("Cannot do", "পারব না")}
              </Button>
            )}
            <Button
              size="lg"
              className="flex-1"
              busy={!!busy}
              disabled={(o.stage === "accepted" && bag.trim().length < 6) || (o.stage === "stitching" && !o.has_qc)}
              onClick={() => move(o.stage === "accepted" ? { bag } : {})}
            >
              {t(next[1], next[2])}
            </Button>
          </div>
        </div>
      )}
      <Modal wide title={`${cat.g(o.garment)} · ${o.code}`} open={open} onClose={() => setOpen(false)}>
        <div className="space-y-4">
          {o.options.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {o.options.map((x: string) => (
                <li key={x}>
                  <Badge tone="brand">{cat.o(x)}</Badge>
                </li>
              ))}
            </ul>
          )}
          {o.instructions && (
            <Note tone="warn">
              <span className="text-lg">{o.instructions}</span>
            </Note>
          )}
          {o.ticket && (
            <Note tone="danger">
              <strong>
                {t("Fix here", "এখানে ঠিক করুন")}: {o.ticket.areas.map(cat.m).join(", ")}
              </strong>
              {o.ticket.note && <p>{o.ticket.note}</p>}
            </Note>
          )}
          {o.measurements ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <BodyMap active={active} done={o.fields} />
              <dl>
                {o.fields.map((f: string) => (
                  <div
                    key={f}
                    onMouseEnter={() => setActive(f)}
                    className={`flex justify-between border-b border-line px-2 py-1.5 text-lg ${active === f ? "bg-tint" : ""}`}
                  >
                    <dt>{cat.m(f)}</dt>
                    <dd className="font-bold">{n(o.measurements[f], 2)}″</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            <Note>
              {o.fit_method === "sample"
                ? t(
                    "Measure from the sample dress in the bag. Return it with the order.",
                    "ব্যাগের নমুনা জামা থেকে মাপ নিন। অর্ডারের সঙ্গে ফেরত দিন।",
                  )
                : t("Measurements come from the home visit.", "বাসায় গিয়ে নেওয়া মাপ আসবে।")}
            </Note>
          )}
          {o.has_design && (
            <SecureImg path={`/orders/${o.code}/photo/design`} alt={t("Design photo", "নকশার ছবি")} className="max-h-96 rounded-xl" />
          )}
        </div>
      </Modal>
    </article>
  );
}
export function Jobs() {
  const { t, n } = useKit();
  const [tab, setTab] = useState("now");
  const d = useLoad<any[]>(() => api("/orders"));
  const groups: Record<string, string[]> = {
    new: ["offered"],
    now: ["accepted", "received", "cutting", "stitching"],
    sent: ["qc", "ready", "delivered", "fit_issue", "completed", "refunded"],
  };
  const count = (k: string) => d.data?.filter((o) => groups[k].includes(o.stage)).length ?? 0;
  const rows = d.data?.filter((o) => groups[tab].includes(o.stage)) ?? [];
  return (
    <Page title={t("Jobs", "কাজ")}>
      <Choice
        hideLabel
        label={t("Show", "দেখান")}
        value={tab}
        onChange={setTab}
        columns="grid-cols-3"
        options={[
          { value: "new", label: `${t("New", "নতুন")} (${n(count("new"))})` },
          { value: "now", label: `${t("Working", "চলছে")} (${n(count("now"))})` },
          { value: "sent", label: `${t("Done", "শেষ")} (${n(count("sent"))})` },
        ]}
      />
      <Loading of={d}>
        {rows.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {rows.map((o) => (
              <Job key={o.code} o={o} reload={d.reload} />
            ))}
          </div>
        ) : (
          <p className="card p-6 text-muted">{t("Nothing here now.", "এখন এখানে কিছু নেই।")}</p>
        )}
      </Loading>
    </Page>
  );
}
export function MyShop() {
  const { t, n, prefs } = useKit();
  const { busy, run } = useAction();
  const d = useLoad<any>(() => api("/workshop"));
  const [day, setDay] = useState("");
  const w = d.data,
    save = (weekly_cap: number, closed_dates: string[]) =>
      run("c", async () => {
        await api("/workshop/capacity", "PUT", { weekly_cap, closed_dates });
        d.reload();
      });
  return (
    <Page title={w?.name ?? t("My workshop", "আমার দোকান")}>
      <Loading of={d}>
        {w && (
          <>
            <Facts
              items={[
                { label: t("To be paid", "পাওনা"), value: taka(n, w.balance), tone: "ok" },
                { label: t("On hold until customers check", "ক্রেতা দেখার অপেক্ষায়"), value: taka(n, w.held) },
                {
                  label: t("Rating", "রেটিং"),
                  value: w.rating.stitching ? `${n(w.rating.stitching, 1)} / ${n(5)}` : "–",
                  note: t(`${w.rating.reviews} reviews`, `${n(w.rating.reviews)}টি মতামত`),
                },
              ]}
            />
            <Section title={t("How much work per week?", "সপ্তাহে কত কাজ নেবেন?")}>
              <div className="mb-5 flex items-center gap-4">
                <Button
                  variant="quiet"
                  size="lg"
                  aria-label={t("Less", "কম")}
                  disabled={!w.weekly_cap || !!busy}
                  onClick={() => save(w.weekly_cap - 1, w.closed_dates)}
                >
                  −
                </Button>
                <output className="w-20 text-center font-display text-4xl font-bold">{n(w.weekly_cap)}</output>
                <Button
                  variant="quiet"
                  size="lg"
                  aria-label={t("More", "বেশি")}
                  disabled={!!busy}
                  onClick={() => save(w.weekly_cap + 1, w.closed_dates)}
                >
                  +
                </Button>
                <p className="text-muted">
                  {t("A gown uses 2 places, a lehenga 3, bridal 4.", "গাউন ২, লেহেঙ্গা ৩, বিয়ের পোশাক ৪টি জায়গা নেয়।")}
                </p>
              </div>
              <div className="space-y-3">
                {w.weeks.map((x: any) => (
                  <Meter
                    key={x.start}
                    label={`${t("Week from", "সপ্তাহ শুরু")} ${when(x.start, prefs.lang, false)}`}
                    value={x.used}
                    max={w.weekly_cap}
                    text={`${n(x.used)} / ${n(w.weekly_cap)}`}
                    tone={x.used >= w.weekly_cap ? "danger" : "brand"}
                  />
                ))}
              </div>
            </Section>
            <Section title={t("Closed days", "বন্ধের দিন")}>
              <form
                className="flex items-end gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  save(w.weekly_cap, [...w.closed_dates, day]);
                  setDay("");
                }}
              >
                <Field label={t("Day", "দিন")} className="flex-1 sm:max-w-xs">
                  <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
                </Field>
                <Button type="submit" disabled={!day}>
                  {t("Close", "বন্ধ রাখুন")}
                </Button>
              </form>
              <ul className="mt-3 flex flex-wrap gap-2">
                {w.closed_dates.map((x: string) => (
                  <li key={x}>
                    <Button
                      variant="quiet"
                      onClick={() =>
                        save(
                          w.weekly_cap,
                          w.closed_dates.filter((y: string) => y !== x),
                        )
                      }
                      aria-label={`${t("Reopen", "খুলুন")} ${x}`}
                    >
                      {when(x, prefs.lang, false)}
                      <X className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </Section>
            <Section title={t("Money", "টাকা")}>
              <Table
                caption={t("Money", "টাকা")}
                rows={w.entries as any[]}
                rowKey={(e) => e.at + e.amount}
                empty={t("Nothing yet.", "এখনো কিছু নেই।")}
                cols={[
                  { head: t("Date", "তারিখ"), cell: (e) => when(e.at, prefs.lang, false) },
                  {
                    head: t("For", "বাবদ"),
                    cell: (e) => (e.order ? <span className="font-mono">{e.order}</span> : t("Paid to you", "আপনাকে দেওয়া")),
                  },
                  {
                    head: t("Amount", "পরিমাণ"),
                    right: true,
                    cell: (e) => (
                      <span className={e.amount > 0 ? "font-semibold text-ok" : ""}>
                        {e.amount > 0 ? "+" : "−"}
                        {taka(n, Math.abs(e.amount))}
                      </span>
                    ),
                  },
                ]}
              />
            </Section>
          </>
        )}
      </Loading>
    </Page>
  );
}

/* ---------- Operations ---------- */
export function Ops() {
  const { t, n } = useKit();
  const { busy, run } = useAction();
  const d = useLoad<any>(() => api("/ops/board"));
  const b = d.data,
    pct = (v: number | null) => (v === null ? "–" : `${n(v, 1)}%`);
  return (
    <Page title={t("Today", "আজ")}>
      <Loading of={d}>
        {b && (
          <>
            <Facts
              items={[
                {
                  label: t("Gross margin", "মোট মার্জিন"),
                  value: pct(b.margin_pct),
                  note: t("Goal: 22% or more", "লক্ষ্য: ২২% বা বেশি"),
                  tone: b.margin_pct >= 22 ? "ok" : "warn",
                },
                {
                  label: t("Orders needing a fix", "ঠিক করতে হয়েছে"),
                  value: pct(b.alteration_pct),
                  note: t("Goal: under 10%", "লক্ষ্য: ১০% এর কম"),
                  tone: b.alteration_pct < 10 ? "ok" : "warn",
                },
                {
                  label: t("On time", "সময়মতো"),
                  value: pct(b.on_time_pct),
                  note: t("Goal: 92% or more", "লক্ষ্য: ৯২% বা বেশি"),
                  tone: b.on_time_pct >= 92 ? "ok" : "warn",
                },
                {
                  label: t("Delivered value", "ডেলিভারির মূল্য"),
                  value: taka(n, b.gmv),
                  note: t(`${b.orders_done} orders`, `${n(b.orders_done)}টি অর্ডার`),
                },
              ]}
            />
            {b.late.length > 0 && (
              <Note tone="danger">
                <strong>{t("Late:", "দেরি:")}</strong>{" "}
                {b.late.map((c: string) => (
                  <span key={c} className="mr-3 font-mono">
                    {c}
                  </span>
                ))}
              </Note>
            )}
            <div className="grid gap-5 md:grid-cols-2">
              <Section title={t("Needs you", "আপনার করণীয়")}>
                <ul className="divide-y divide-line">
                  {[
                    ["confirmed", t("Send to a tailor", "দর্জিকে পাঠান")],
                    ["qc", t("Check photo and approve", "ছবি দেখে অনুমোদন")],
                    ["ready", t("Deliver", "পৌঁছে দিন")],
                    ["fit_issue", t("Fit problems", "ফিটিং সমস্যা")],
                  ].map(([k, l]) => (
                    <li key={k}>
                      <a
                        href={`#/orders/all/${k}`}
                        className="flex min-h-[52px] items-center justify-between font-semibold hover:text-brand"
                      >
                        <span className="underline underline-offset-4">{l}</span>
                        <span className="font-display text-2xl">{n(b.stages[k] ?? 0)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Section>
              <Section title={t("Money held", "জমা টাকা")}>
                <dl className="space-y-2">
                  <div className="flex justify-between">
                    <dt>{t("Customers' money in escrow", "ক্রেতার জমা টাকা")}</dt>
                    <dd className="font-bold">{taka(n, b.escrow)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>{t("Owed to workshops", "দর্জিদের পাওনা")}</dt>
                    <dd className="font-bold">{taka(n, b.payable)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>{t("Ledger", "হিসাব")}</dt>
                    <dd>
                      <Badge tone={b.ledger_ok ? "ok" : "danger"}>
                        {b.ledger_ok ? t("Balanced", "মিলেছে") : t("Does not balance", "মেলেনি")}
                      </Badge>
                    </dd>
                  </div>
                </dl>
                <Button
                  variant="quiet"
                  className="mt-4"
                  busy={!!busy}
                  disabled={!b.due_release}
                  onClick={() =>
                    run("r", async () => {
                      await api("/ops/release-due", "POST");
                      d.reload();
                    })
                  }
                >
                  {t(`Release ${b.due_release} finished fit checks`, `সময় শেষ ${n(b.due_release)}টি অর্ডারের টাকা ছাড়ুন`)}
                </Button>
              </Section>
            </div>
          </>
        )}
      </Loading>
    </Page>
  );
}
export function OpsOrders({ initial }: { initial?: string }) {
  const { t, n, prefs } = useKit();
  const cat = useCat(),
    stage = useStage();
  const { busy, run } = useAction();
  const [f, setF] = useState(initial ?? "");
  const d = useLoad<any[]>(() => api(`/orders?stage=${f}`), [f]),
    ws = useLoad<any[]>(() => api("/ops/workshops"));
  const [open, setOpen] = useState<any>(null),
    [tag, setTag] = useState<any>(null),
    [note, setNote] = useState("");
  const act = (path: string, body?: unknown) =>
    run(path, async () => {
      const r = await api(path, "POST", body);
      setOpen(r);
      setNote("");
      d.reload();
    });
  const o = open;
  return (
    <Page title={t("Orders", "অর্ডার")}>
      <Choice
        hideLabel
        label={t("Stage", "ধাপ")}
        value={f}
        onChange={setF}
        columns="grid-cols-2 sm:grid-cols-5"
        options={[
          { value: "", label: t("All", "সব") },
          ...["confirmed", "qc", "ready", "fit_issue"].map((k) => ({ value: k, label: stage(k).text })),
        ]}
      />
      <Loading of={d}>
        <div className="card p-4 sm:p-5">
          <Table
            caption={t("Orders", "অর্ডার")}
            rows={d.data ?? []}
            rowKey={(x) => x.code}
            empty={t("No orders at this stage.", "এই ধাপে কোনো অর্ডার নেই।")}
            cols={[
              {
                head: t("Order", "অর্ডার"),
                cell: (x) => (
                  <button
                    onClick={() => setOpen(x)}
                    className="min-h-[36px] font-mono font-semibold text-brand underline underline-offset-4"
                  >
                    {x.code}
                  </button>
                ),
              },
              { head: t("Garment", "পোশাক"), cell: (x) => cat.g(x.garment) },
              { head: t("Workshop", "দর্জি"), cell: (x) => x.workshop },
              { head: t("Stage", "ধাপ"), cell: (x) => <Badge tone={stage(x.stage).tone}>{stage(x.stage).text}</Badge> },
              {
                head: t("Due", "শেষ দিন"),
                cell: (x) => <span className={x.late ? "font-bold text-danger" : ""}>{when(x.due_on, prefs.lang, false)}</span>,
              },
              { head: t("Total", "মোট"), right: true, cell: (x) => taka(n, x.total) },
            ]}
          />
        </div>
      </Loading>
      <Modal wide title={o ? `${o.code} · ${cat.g(o.garment)}` : ""} open={!!o} onClose={() => setOpen(null)}>
        {o && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={stage(o.stage).tone}>{stage(o.stage).text}</Badge>
              <span>{o.customer}</span>
              <a className="font-semibold text-brand underline" href={`tel:${o.phone}`}>
                {o.phone}
              </a>
              {o.whatsapp && (
                <a
                  href={o.whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-ok px-3 font-semibold text-ok"
                >
                  <MessageCircle className="h-5 w-5" />
                  {t("Write on WhatsApp", "হোয়াটসঅ্যাপে লিখুন")}
                </a>
              )}
              <Button
                variant="quiet"
                icon={<Printer className="h-5 w-5" />}
                onClick={() =>
                  run("tag", async () => {
                    const x = await api(`/orders/${o.code}/bag-tag`);
                    setOpen(null);
                    setTag(x);
                  })
                }
              >
                {t("Bag tag", "ব্যাগ ট্যাগ")}
              </Button>
            </div>
            {o.stage === "confirmed" && (
              <Choice
                label={t("Choose a workshop", "দর্জি বাছুন")}
                value={null as string | null}
                onChange={(w) => w && act(`/orders/${o.code}/assign`, { workshop_id: w })}
                columns="grid-cols-1 sm:grid-cols-2"
                options={(ws.data ?? [])
                  .filter((w) => w.skills.includes(o.garment) && w.active)
                  .map((w) => ({
                    value: w.id,
                    label: `${w.name}${w.id === o.workshop_id ? ` (${t("suggested", "প্রস্তাবিত")})` : ""}`,
                    note: `${cat.z(w.zone)} · ${n(w.weeks[0])}/${n(w.weekly_cap)} · ${w.rating.stitching ? n(w.rating.stitching, 1) + "★" : "–"}`,
                  }))}
              />
            )}
            {o.has_qc && (
              <SecureImg path={`/orders/${o.code}/photo/qc`} alt={t("Finished garment", "তৈরি পোশাক")} className="max-h-80 rounded-xl" />
            )}
            {o.stage === "qc" && (
              <div className="space-y-3">
                <Field label={t("Note if sending back", "ফেরত দিলে কারণ")} optional>
                  <input value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <div className="flex gap-3">
                  <Button busy={!!busy} onClick={() => act(`/orders/${o.code}/step`, { stage: "ready" })}>
                    {t("Quality is good", "মান ঠিক আছে")}
                  </Button>
                  <Button
                    variant="danger"
                    disabled={note.trim().length < 3}
                    onClick={() => act(`/orders/${o.code}/step`, { stage: "stitching", note })}
                  >
                    {t("Send back", "ফেরত দিন")}
                  </Button>
                </div>
              </div>
            )}
            {o.stage === "ready" && (
              <Button busy={!!busy} onClick={() => act(`/orders/${o.code}/step`, { stage: "delivered" })}>
                {o.pay_method === "cod" && !o.paid
                  ? t(`Delivered, ${o.total} taka collected`, `পৌঁছেছে, ${n(o.total)} টাকা পেয়েছি`)
                  : t("Delivered", "পৌঁছেছে")}
              </Button>
            )}
            {o.stage === "fit_issue" && o.ticket && (
              <div className="space-y-3">
                <Note tone="warn">
                  <strong>{o.ticket.areas.map(cat.m).join(", ")}</strong>
                  <p>{o.ticket.note}</p>
                </Note>
                <Field label={t("What we decided", "সিদ্ধান্ত")}>
                  <input value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <div className="flex flex-wrap gap-3">
                  {(["alter", "refund", "reject"] as const).map((x) => (
                    <Button
                      key={x}
                      variant={x === "alter" ? "primary" : "quiet"}
                      disabled={note.trim().length < 3}
                      busy={!!busy}
                      onClick={() => act(`/tickets/${o.ticket.id}/resolve`, { outcome: x, note })}
                    >
                      {
                        {
                          alter: t("Alter for free", "বিনা খরচে ঠিক করুন"),
                          refund: t("Refund customer", "টাকা ফেরত"),
                          reject: t("Close, pay tailor", "বন্ধ, দর্জিকে টাকা"),
                        }[x]
                      }
                    </Button>
                  ))}
                </div>
              </div>
            )}
            <dl className="grid grid-cols-3 gap-3 rounded-xl bg-sunken p-4">
              {[
                [t("Customer pays", "ক্রেতা দেন"), o.total],
                [t("Workshop earns", "দর্জি পান"), o.wholesale],
                [t("Left for us", "আমাদের থাকে"), o.margin],
              ].map(([k, v]) => (
                <div key={k as string}>
                  <dt className="text-sm text-muted">{k}</dt>
                  <dd className="text-lg font-bold">{taka(n, v as number)}</dd>
                </div>
              ))}
            </dl>
            <p>{o.address}</p>
          </div>
        )}
      </Modal>
      <Modal title={t("Bag tag", "ব্যাগ ট্যাগ")} open={!!tag} onClose={() => setTag(null)}>
        {tag && (
          <>
            <div className="rounded-xl border-2 border-dashed border-ink p-4 text-center">
              <div className="mx-auto w-52" dangerouslySetInnerHTML={{ __html: tag.qr_svg }} />
              <div className="font-mono text-3xl font-bold">{tag.code}</div>
              <div className="text-lg font-semibold">
                {cat.g(tag.garment)} · {when(tag.due_on, prefs.lang, false)}
              </div>
              {tag.sample && (
                <div className="mt-2 rounded bg-ink py-1 font-bold text-surface">{t("SAMPLE DRESS INSIDE", "ভেতরে নমুনা জামা আছে")}</div>
              )}
            </div>
            <Button className="no-print mt-4 w-full" icon={<Printer className="h-5 w-5" />} onClick={() => print()}>
              {t("Print", "প্রিন্ট")}
            </Button>
          </>
        )}
      </Modal>
    </Page>
  );
}
export function Workshops() {
  const { t, n } = useKit();
  const cat = useCat();
  const { busy, run } = useAction();
  const d = useLoad<any[]>(() => api("/ops/workshops"));
  const [pay, setPay] = useState<any>(null),
    [edit, setEdit] = useState<any>(null);
  return (
    <Page title={t("Workshops", "দর্জি")} lead={t("Places used this week and the next three.", "এই সপ্তাহ ও পরের তিন সপ্তাহের কাজ।")}>
      <Loading of={d}>
        <div className="grid gap-4 md:grid-cols-2">
          {d.data?.map((w) => (
            <Section
              key={w.id}
              title={w.name}
              actions={
                <>
                  {!w.active && <Badge>{t("Paused", "স্থগিত")}</Badge>}
                  <Button variant="quiet" onClick={() => setEdit({ ...w })}>
                    {t("Edit", "বদলান")}
                  </Button>
                </>
              }
            >
              <p className="mb-3 text-muted">
                {cat.z(w.zone)} ·{" "}
                {w.rating.stitching ? `${n(w.rating.stitching, 1)}★ (${n(w.rating.reviews)})` : t("No ratings", "রেটিং নেই")}
              </p>
              <p className="mb-3 text-sm">{w.skills.map(cat.g).join(", ")}</p>
              <div className="mb-4 grid grid-cols-4 gap-2">
                {w.weeks.map((x: number, i: number) => (
                  <Meter
                    key={i}
                    label={i ? `+${n(i)}` : t("Now", "এখন")}
                    value={x}
                    max={w.weekly_cap}
                    text={`${n(x)}/${n(w.weekly_cap)}`}
                    tone={x >= w.weekly_cap ? "danger" : "brand"}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between">
                <span>
                  {t("Owed", "পাওনা")} <strong>{taka(n, w.balance)}</strong>
                </span>
                <Button variant="quiet" disabled={w.balance <= 0} onClick={() => setPay(w)}>
                  {t("Record payout", "পেমেন্ট লিখুন")}
                </Button>
              </div>
            </Section>
          ))}
        </div>
      </Loading>
      <Modal title={edit?.name ?? ""} open={!!edit} onClose={() => setEdit(null)}>
        {edit && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                "e",
                async () => {
                  await api(`/ops/workshops/${edit.id}`, "PUT", { skills: edit.skills, active: edit.active });
                  setEdit(null);
                  d.reload();
                },
                t("Saved", "রাখা হয়েছে"),
              );
            }}
          >
            <fieldset>
              <legend className="mb-2 font-semibold">{t("Garments they can make", "যেসব পোশাক বানাতে পারেন")}</legend>
              <div className="grid grid-cols-2 gap-2">
                {cat.c.garments.map((g) => (
                  <label key={g.id} className="flex min-h-[48px] items-center gap-3 rounded-lg border border-muted/60 px-3">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-[rgb(var(--brand))]"
                      checked={edit.skills.includes(g.id)}
                      onChange={() =>
                        setEdit({
                          ...edit,
                          skills: edit.skills.includes(g.id) ? edit.skills.filter((x: string) => x !== g.id) : [...edit.skills, g.id],
                        })
                      }
                    />
                    {t(g.en, g.bn)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex min-h-[48px] items-center gap-3">
              <input
                type="checkbox"
                className="h-6 w-6 accent-[rgb(var(--brand))]"
                checked={edit.active}
                onChange={() => setEdit({ ...edit, active: !edit.active })}
              />
              {t("Receives new orders", "নতুন অর্ডার পাবেন")}
            </label>
            <Button type="submit" busy={busy === "e"}>
              {t("Save", "রাখুন")}
            </Button>
          </form>
        )}
      </Modal>
      <Modal title={t("Record payout", "পেমেন্ট লিখুন")} open={!!pay} onClose={() => setPay(null)}>
        {pay && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget)) as any;
              run(
                "p",
                async () => {
                  await api(`/ops/workshops/${pay.id}/payout`, "POST", { amount: Number(f.amount), reference: f.reference });
                  setPay(null);
                  d.reload();
                },
                t("Recorded", "লেখা হয়েছে"),
              );
            }}
          >
            <Note>
              {t("Send the money by bKash or bank first. This only records it.", "আগে বিকাশ বা ব্যাংকে টাকা পাঠান। এখানে শুধু হিসাব থাকবে।")}
            </Note>
            <Field label={t("Amount, taka", "পরিমাণ, টাকা")}>
              <input name="amount" type="number" min={1} max={pay.balance} defaultValue={pay.balance} required />
            </Field>
            <Field label={t("Transfer reference", "লেনদেন নম্বর")}>
              <input name="reference" required minLength={3} />
            </Field>
            <Button type="submit" busy={!!busy}>
              {t("Record payout", "পেমেন্ট লিখুন")}
            </Button>
          </form>
        )}
      </Modal>
    </Page>
  );
}
