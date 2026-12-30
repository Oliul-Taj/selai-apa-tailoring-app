import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Ruler, Shirt, UserRound } from "lucide-react";
import { api, ApiError } from "../kit/api";
import { Button, Choice, Field, Loading, Modal, Note, Section, useAction, useKit, useLoad, when } from "../kit/ui";
import { go, LoginForm, useRoute, useUser } from "../kit/shell";
import { setSession } from "../kit/api";
import { GarmentArt, taka, useCat } from "../lib/shared";
import { ProfileEditor } from "./Measure";

export function AuthPanel() {
  const { t } = useKit();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [route] = useRoute();
  const { busy, run } = useAction();
  return (
    <div className="space-y-5">
      <Choice
        hideLabel
        label={t("Account", "অ্যাকাউন্ট")}
        value={mode}
        onChange={setMode}
        columns="grid-cols-2"
        options={[
          { value: "in", label: t("I have an account", "অ্যাকাউন্ট আছে") },
          { value: "up", label: t("I am new", "আমি নতুন") },
        ]}
      />
      {mode === "in" ? (
        <LoginForm stay={route === "new"} />
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            run("up", async () => setSession(await api("/signup", "POST", f)));
          }}
        >
          <Field label={t("Your name", "আপনার নাম")}>
            <input name="full_name" autoComplete="name" required minLength={2} />
          </Field>
          <Field label={t("Email", "ইমেইল")}>
            <input name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label={t("Password", "পাসওয়ার্ড")} hint={t("At least 8 characters", "অন্তত ৮ অক্ষর")}>
            <input name="password" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
          <Button type="submit" size="lg" className="w-full" busy={!!busy}>
            {t("Create account", "অ্যাকাউন্ট খুলুন")}
          </Button>
        </form>
      )}
    </div>
  );
}

const DRAFT = "selaiapa.draft";
const blank = {
  step: 0,
  garment: "",
  options: [] as string[],
  express: false,
  fit_method: "sample",
  profile_id: "",
  zone: "uttara",
  instructions: "",
  fabric_note: "",
  fabric_value: "",
  address: "",
  phone: "",
  pickup_on: "",
  pickup_slot: "morning",
  pay_method: "bkash",
};
type Draft = typeof blank;
let heldPhoto: File | null = null; // survives the layout change when a shopper signs in mid-order
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

export function NewOrder({ start }: { start?: string }) {
  const { t, n, prefs, toast } = useKit();
  const cat = useCat();
  const { c } = cat;
  const user = useUser();
  const { busy, run } = useAction();
  const [d, setD] = useState<Draft>(() => {
    let s: Partial<Draft> = {};
    try {
      s = JSON.parse(sessionStorage.getItem(DRAFT) || "{}");
    } catch {
      /* ignore */
    }
    return start && s.garment !== start ? { ...blank, garment: start, step: 1 } : { ...blank, ...s };
  });
  const [photo, keep] = useState<File | null>(heldPhoto),
    [auth, setAuth] = useState(false),
    [tried, setTried] = useState(false),
    [adding, setAdding] = useState(false);
  const setPhoto = (f: File | null) => {
    heldPhoto = f;
    keep(f);
  };
  const rid = useRef(uid());
  const set = (p: Partial<Draft>) => {
    setTried(false);
    setD((x) => ({ ...x, ...p }));
  };
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify(d));
    } catch {
      /* ignore */
    }
  }, [d]);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [d.step]);
  const g = d.garment ? cat.garment(d.garment) : null;
  const quote = useLoad<any>(
    () =>
      d.garment
        ? api("/quote", "POST", { garment: d.garment, options: d.options, express: d.express, fit_method: d.fit_method, zone: d.zone })
        : Promise.resolve(null),
    [d.garment, d.options.join(), d.express, d.fit_method, d.zone],
  );
  const profiles = useLoad<any[]>(() => (user?.role === "customer" ? api("/profiles") : Promise.resolve([])), [user?.id]);
  const q = quote.data;
  useEffect(() => {
    if (q?.first_pickup && (!d.pickup_on || d.pickup_on < q.first_pickup))
      set({ pickup_on: q.first_pickup }); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [q?.first_pickup]);
  const steps = [t("Garment", "পোশাক"), t("Extras", "বাড়তি কাজ"), t("Fit", "মাপ"), t("Pickup", "কাপড় নেওয়া"), t("Pay", "পেমেন্ট")];
  const phoneOk = /^(88)?01[3-9]\d{8}$/.test(d.phone.replace(/[০-৯]/g, (x) => String("০১২৩৪৫৬৭৮৯".indexOf(x))).replace(/\D/g, ""));
  const problem = [
    !d.garment && t("Choose a garment", "একটি পোশাক বাছুন"),
    false,
    d.fit_method === "profile" && !d.profile_id && t("Choose or add a measurement set", "একটি মাপ বাছুন বা যোগ করুন"),
    d.address.trim().length < 8
      ? t("Write your full address", "পুরো ঠিকানা লিখুন")
      : !phoneOk && t("Write an 11-digit mobile number", "১১ সংখ্যার মোবাইল নম্বর লিখুন"),
    false,
  ][d.step];
  const next = () => {
    if (problem) {
      setTried(true);
      return;
    }
    if (d.step >= 1 && !user) {
      try {
        sessionStorage.setItem(DRAFT, JSON.stringify({ ...d, step: d.step + 1 }));
      } catch {
        /* ignore */
      }
      setAuth(true);
      return;
    }
    set({ step: d.step + 1 });
  };
  const place = () =>
    run("place", async () => {
      try {
        const { step: _s, ...body } = d;
        const o = await api("/orders", "POST", {
          ...body,
          profile_id: d.profile_id || null,
          fabric_value: Number(d.fabric_value) || 0,
          request_id: rid.current,
          expected_total: q.total,
        });
        if (photo) {
          const fd = new FormData();
          fd.append("photo", photo);
          await api(`/orders/${o.code}/design-photo`, "POST", fd).catch((e) => toast(e.message, "error"));
        }
        sessionStorage.removeItem(DRAFT);
        setPhoto(null);
        go(`orders/${o.code}`);
      } catch (e) {
        if ((e as ApiError).status === 409) {
          rid.current = uid();
          quote.reload();
        }
        throw e;
      }
    });
  const maxDay = useMemo(() => new Date(Date.now() + 59 * 864e5).toISOString().slice(0, 10), []);
  return (
    <div className="mx-auto max-w-5xl">
      <ol aria-label={t("Steps", "ধাপ")} className="tape mb-6 flex overflow-hidden rounded-lg border-2 border-ink pt-4">
        {steps.map((s, i) => (
          <li
            key={s}
            aria-current={i === d.step ? "step" : undefined}
            className={`flex-1 border-r-2 border-ink px-1 py-1.5 text-center text-sm font-bold last:border-0 sm:text-base ${i === d.step ? "bg-brand text-on-brand" : i < d.step ? "" : "opacity-60"}`}
          >
            {i < d.step ? (
              <button onClick={() => set({ step: i })} className="min-h-[28px] w-full underline underline-offset-2">
                {s}
              </button>
            ) : (
              s
            )}
          </li>
        ))}
      </ol>
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <h1 ref={head} tabIndex={-1} className="text-3xl font-bold outline-none">
            {
              [
                t("What should we stitch?", "কী সেলাই করব?"),
                t("Any extra work?", "বাড়তি কোনো কাজ?"),
                t("How should we get your size?", "আপনার মাপ কীভাবে নেব?"),
                t("Where do we pick up the fabric?", "কাপড় কোথা থেকে নেব?"),
                t("Check and pay", "দেখে পেমেন্ট করুন"),
              ][d.step]
            }
          </h1>
          {d.step === 0 && (
            <Choice
              hideLabel
              label={t("Garment", "পোশাক")}
              value={d.garment}
              onChange={(x) => {
                set({ garment: x, options: [], express: false });
              }}
              options={c.garments.map((x) => ({
                value: x.id,
                label: (
                  <span className="flex flex-col items-center gap-1 py-2 text-center">
                    <GarmentArt id={x.id} className="h-28" />
                    {t(x.en, x.bn)}
                  </span>
                ),
                note: (
                  <span className="block text-center">
                    {t("from", "শুরু")} {taka(n, x.price)}
                  </span>
                ),
              }))}
            />
          )}
          {d.step === 1 && g && (
            <>
              {g.options.length > 0 && (
                <fieldset>
                  <legend className="sr-only">{t("Extras", "বাড়তি কাজ")}</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {g.options.map((o) => {
                      const on = d.options.includes(o);
                      return (
                        <label
                          key={o}
                          className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border px-4 ${on ? "border-brand bg-tint ring-1 ring-brand" : "border-muted/60 bg-surface"}`}
                        >
                          <input
                            type="checkbox"
                            className="h-6 w-6 accent-[rgb(var(--brand))]"
                            checked={on}
                            onChange={() => set({ options: on ? d.options.filter((x) => x !== o) : [...d.options, o] })}
                          />
                          <span className="flex-1 font-semibold">{cat.o(o)}</span>
                          <span>+{taka(n, c.options[o].price)}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
              {["kameez", "blouse", "alteration"].includes(g.id) && (
                <Choice
                  label={t("When", "কবে")}
                  value={d.express ? "x" : "n"}
                  onChange={(v) => set({ express: v === "x" })}
                  columns="grid-cols-2"
                  options={[
                    { value: "n", label: t(`${g.days} days`, `${n(g.days)} দিন`), note: t("Included", "মূল দামে") },
                    { value: "x", label: t("48 hours", "৪৮ ঘণ্টা"), note: `+${taka(n, c.fees.express)}` },
                  ]}
                />
              )}
              <Field
                label={t("Tell the tailor", "দর্জিকে বলুন")}
                optional
                hint={t("Neck shape, sleeve, anything special", "গলার নকশা, হাতা, বিশেষ কিছু")}
              >
                <textarea rows={3} maxLength={1000} value={d.instructions} onChange={(e) => set({ instructions: e.target.value })} />
              </Field>
              <Field label={t("Photo of a design you like", "পছন্দের নকশার ছবি")} optional>
                <input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
              </Field>
              {photo && <p className="text-ok">{photo.name}</p>}
            </>
          )}
          {d.step === 2 && g && (
            <>
              <Choice
                hideLabel
                label={t("Measuring", "মাপ")}
                value={d.fit_method}
                onChange={(v) => set({ fit_method: v })}
                columns="grid-cols-1"
                options={[
                  {
                    value: "sample",
                    label: (
                      <span className="flex items-center gap-3 text-lg">
                        <Shirt className="h-6 w-6" />
                        {t("Send a dress that fits me", "আমার ঠিক মাপের একটি জামা দেব")}
                      </span>
                    ),
                    note: t(
                      "Easiest and most reliable. It comes back with your order.",
                      "সবচেয়ে সহজ ও নির্ভরযোগ্য। অর্ডারের সঙ্গে ফেরত পাবেন।",
                    ),
                  },
                  ...(g.fields.length
                    ? [
                        {
                          value: "profile",
                          label: (
                            <span className="flex items-center gap-3 text-lg">
                              <Ruler className="h-6 w-6" />
                              {t("Use my measurements", "আমার মাপ ব্যবহার করুন")}
                            </span>
                          ),
                          note: t("Saved once, ready every time.", "একবার রাখলে বারবার কাজে লাগে।"),
                        },
                      ]
                    : []),
                  {
                    value: "visit",
                    label: (
                      <span className="flex items-center gap-3 text-lg">
                        <UserRound className="h-6 w-6" />
                        {t("A woman tailor visits me", "নারী দর্জি বাসায় আসবেন")}
                      </span>
                    ),
                    note: `+${taka(n, c.fees.visit)}. ${t("Best for bridal.", "বিয়ের পোশাকের জন্য সেরা।")}`,
                  },
                ]}
              />
              {d.fit_method === "profile" && (
                <Section
                  title={t("Whose measurements?", "কার মাপ?")}
                  actions={
                    <Button variant="quiet" onClick={() => setAdding(true)}>
                      {t("Add new", "নতুন যোগ")}
                    </Button>
                  }
                >
                  <Loading of={profiles}>
                    {profiles.data?.length ? (
                      <Choice
                        hideLabel
                        label={t("Measurement set", "মাপ")}
                        value={d.profile_id}
                        onChange={(v) => set({ profile_id: v })}
                        options={profiles.data.map((p) => ({ value: p.id, label: p.label, note: when(p.updated_at, prefs.lang, false) }))}
                      />
                    ) : (
                      <p className="text-muted">{t("No measurements saved yet.", "এখনো মাপ রাখা নেই।")}</p>
                    )}
                  </Loading>
                </Section>
              )}
            </>
          )}
          {d.step === 3 && (
            <>
              <Choice
                label={t("Area", "এলাকা")}
                value={d.zone}
                onChange={(v) => set({ zone: v })}
                columns="grid-cols-2 sm:grid-cols-4"
                options={Object.keys(c.zones).map((z) => ({ value: z, label: cat.z(z) }))}
              />
              <Field label={t("Full address", "পুরো ঠিকানা")} error={tried && d.address.trim().length < 8 ? (problem as string) : null}>
                <textarea rows={2} autoComplete="street-address" value={d.address} onChange={(e) => set({ address: e.target.value })} />
              </Field>
              <Field
                label={t("Mobile number", "মোবাইল নম্বর")}
                error={tried && !phoneOk && d.address.trim().length >= 8 ? (problem as string) : null}
              >
                <input type="tel" autoComplete="tel" value={d.phone} onChange={(e) => set({ phone: e.target.value })} />
              </Field>
              <Field
                label={t("Pickup day", "নেওয়ার দিন")}
                hint={
                  q?.first_pickup
                    ? t(
                        `First day with a free tailor: ${when(q.first_pickup, "en", false)}`,
                        `দর্জি খালি আছেন ${when(q.first_pickup, "bn", false)} থেকে`,
                      )
                    : undefined
                }
              >
                <input
                  type="date"
                  min={q?.first_pickup}
                  max={maxDay}
                  value={d.pickup_on}
                  onChange={(e) => set({ pickup_on: e.target.value })}
                />
              </Field>
              <Choice
                label={t("Time", "সময়")}
                value={d.pickup_slot}
                onChange={(v) => set({ pickup_slot: v })}
                columns="grid-cols-1 sm:grid-cols-3"
                options={Object.keys(c.slots).map((s) => ({ value: s, label: cat.s(s) }))}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("About the fabric", "কাপড়ের বিবরণ")} optional>
                  <input value={d.fabric_note} onChange={(e) => set({ fabric_note: e.target.value })} />
                </Field>
                <Field
                  label={t("Fabric value, taka", "কাপড়ের দাম, টাকা")}
                  optional
                  hint={t(
                    `We cover loss or damage up to ${c.fees.fabric_cap}`,
                    `ক্ষতি হলে সর্বোচ্চ ${n(c.fees.fabric_cap)} টাকা পর্যন্ত দায় আমাদের`,
                  )}
                >
                  <input
                    inputMode="numeric"
                    value={d.fabric_value}
                    onChange={(e) => set({ fabric_value: e.target.value.replace(/\D/g, "") })}
                  />
                </Field>
              </div>
            </>
          )}
          {d.step === 4 && (
            <>
              <dl className="card grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 p-5">
                {[
                  [t("Pickup", "নেওয়া"), `${when(d.pickup_on, prefs.lang, false)}, ${cat.s(d.pickup_slot)}`],
                  [t("From", "ঠিকানা"), `${d.address}, ${cat.z(d.zone)}`],
                  [t("Mobile", "মোবাইল"), d.phone],
                  [
                    t("Size", "মাপ"),
                    d.fit_method === "sample"
                      ? t("Sample dress", "নমুনা জামা")
                      : d.fit_method === "visit"
                        ? t("Home visit", "বাসায় এসে")
                        : profiles.data?.find((p) => p.id === d.profile_id)?.label,
                  ],
                ].map(([k, v]) => (
                  <React.Fragment key={k as string}>
                    <dt className="text-muted">{k}</dt>
                    <dd>{v}</dd>
                  </React.Fragment>
                ))}
              </dl>
              <Choice
                label={t("Pay with", "পেমেন্ট")}
                value={d.pay_method}
                onChange={(v) => set({ pay_method: v })}
                columns="grid-cols-2 sm:grid-cols-4"
                options={[
                  { value: "bkash", label: t("bKash", "বিকাশ") },
                  { value: "nagad", label: t("Nagad", "নগদ") },
                  { value: "card", label: t("Card", "কার্ড") },
                  { value: "cod", label: t("Cash on delivery", "হাতে পেয়ে") },
                ]}
              />
              <Note tone="ok">
                {t(
                  `The tailor is paid only after you check the fit. You have ${c.fees.fit_hours} hours after delivery to ask for a free alteration.`,
                  `আপনি পরে দেখার পরই দর্জি টাকা পান। পৌঁছানোর ${n(c.fees.fit_hours)} ঘণ্টার মধ্যে বিনা খরচে ঠিক করাতে পারবেন।`,
                )}
              </Note>
            </>
          )}
          {tried && problem && d.step !== 3 && (
            <p role="alert" className="font-semibold text-danger">
              {problem}
            </p>
          )}
          <div className="flex gap-3">
            {d.step > 0 && (
              <Button variant="quiet" size="lg" icon={<ArrowLeft className="h-5 w-5" />} onClick={() => set({ step: d.step - 1 })}>
                {t("Back", "পেছনে")}
              </Button>
            )}
            {d.step < 4 ? (
              <Button size="lg" className="flex-1 sm:flex-none" onClick={next}>
                {t("Continue", "এগিয়ে যান")}
                <ArrowRight className="h-5 w-5" />
              </Button>
            ) : (
              <Button
                size="lg"
                className="flex-1 sm:flex-none"
                busy={!!busy}
                disabled={!q}
                onClick={place}
                icon={<Check className="h-5 w-5" />}
              >
                {t("Place order", "অর্ডার করুন")} {q && taka(n, q.total)}
              </Button>
            )}
          </div>
        </div>
        {q && g && (
          <aside aria-label={t("Price", "দাম")} className="card h-fit p-5 lg:sticky lg:top-20">
            <div className="mb-3 flex items-center gap-3">
              <GarmentArt id={g.id} className="h-16" />
              <span className="font-display text-xl font-bold">{t(g.en, g.bn)}</span>
            </div>
            <dl className="space-y-1.5" aria-live="polite">
              {q.lines.map((l: any) => (
                <div key={l.id} className="flex justify-between gap-3">
                  <dt>{t(l.en, l.bn)}</dt>
                  <dd>{l.amount ? taka(n, l.amount) : t("Free", "ফ্রি")}</dd>
                </div>
              ))}
              <div className="mt-3 flex justify-between border-t-2 border-ink pt-2 font-display text-2xl font-bold">
                <dt>{t("Total", "মোট")}</dt>
                <dd>{taka(n, q.total)}</dd>
              </div>
            </dl>
            {q.ready_by ? (
              <p className="mt-3 text-muted">
                {t("Ready by about", "পাবেন আনুমানিক")}{" "}
                <strong className="text-ink">
                  {when(
                    new Date(
                      new Date(d.pickup_on || q.first_pickup).getTime() + (+new Date(q.ready_by) - +new Date(q.first_pickup)),
                    ).toISOString(),
                    prefs.lang,
                    false,
                  )}
                </strong>
              </p>
            ) : (
              <Note tone="warn">{t("All tailors are booked for the next weeks.", "আগামী কয়েক সপ্তাহ সব দর্জি ব্যস্ত।")}</Note>
            )}
          </aside>
        )}
      </div>
      <Modal title={t("Sign in to continue", "এগোতে সাইন ইন করুন")} open={auth} onClose={() => setAuth(false)}>
        <AuthPanel />
      </Modal>
      <Modal wide title={t("New measurements", "নতুন মাপ")} open={adding} onClose={() => setAdding(false)}>
        <ProfileEditor
          fields={g?.fields}
          onSaved={(p) => {
            setAdding(false);
            profiles.reload();
            set({ profile_id: p.id });
          }}
        />
      </Modal>
    </div>
  );
}
