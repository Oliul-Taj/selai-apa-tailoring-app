import { useMemo, useState } from "react";
import { Plus, Trash2, Volume2 } from "lucide-react";
import { api } from "../kit/api";
import { Button, Choice, Field, Loading, Modal, Note, Page, Section, speak, useAction, useKit, useLoad, when } from "../kit/ui";
import { BodyMap, useCat } from "../lib/shared";

const latin = (s: string) => s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
export function ProfileEditor({ fields, initial, onSaved }: { fields?: string[]; initial?: any; onSaved: (p: any) => void }) {
  const { t, n, prefs } = useKit();
  const { c, m } = useCat();
  const { busy, run } = useAction();
  const keys = fields?.length ? fields : Object.keys(c.measures);
  const [unit, setUnit] = useState<"in" | "cm">("in"),
    [label, setLabel] = useState(initial?.label ?? "");
  const [v, setV] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(initial?.values ?? {}).map(([k, x]) => [k, String(x)])),
  );
  const [active, setActive] = useState<string>(keys[0]);
  const inches = useMemo(
    () =>
      Object.fromEntries(
        keys.filter((k) => v[k]?.trim()).map((k) => [k, Math.round((Number(latin(v[k])) / (unit === "cm" ? 2.54 : 1)) * 100) / 100]),
      ),
    [v, unit, keys],
  );
  const swap = (u: "in" | "cm") => {
    if (u === unit) return;
    setV(
      Object.fromEntries(
        Object.entries(v).map(([k, x]) => [
          k,
          x.trim() ? String(Math.round(Number(latin(x)) * (u === "cm" ? 2.54 : 1 / 2.54) * 10) / 10) : x,
        ]),
      ),
    );
    setUnit(u);
  };
  const issue = (k: string) => {
    if (!(k in inches)) return null;
    const x = inches[k],
      s = c.measures[k];
    if (Number.isNaN(x)) return t("Numbers only", "শুধু সংখ্যা");
    if (x < s.min || x > s.max)
      return unit === "in" && x / 2.54 >= s.min && x / 2.54 <= s.max
        ? t("Looks like centimetres. Switch the unit above.", "সেন্টিমিটার মনে হচ্ছে। ওপরে একক বদলান।")
        : t(`Usually ${s.min} to ${s.max} inches. Measure again.`, `সাধারণত ${n(s.min, 1)} থেকে ${n(s.max, 1)} ইঞ্চি। আবার মাপুন।`);
    if (k === "underbust" && inches.bust && x >= inches.bust) return t("Should be smaller than the bust", "বুকের মাপের চেয়ে কম হওয়ার কথা");
    return null;
  };
  const bad = keys.some(issue),
    missing = keys.filter((k) => !(k in inches)),
    a = c.measures[active],
    how = t(a.how_en, a.how_bn);
  const save = () =>
    run("s", async () =>
      onSaved(
        await api(initial?.id ? `/profiles/${initial.id}` : "/profiles", initial?.id ? "PUT" : "POST", {
          label: label.trim(),
          values: { ...initial?.values, ...inches },
        }),
      ),
    );
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="grid gap-6 md:grid-cols-[240px_1fr]"
    >
      <div className="md:sticky md:top-4 md:h-fit">
        <div className="hidden md:block">
          <BodyMap active={active} done={keys.filter((k) => k in inches)} onPick={setActive} />
        </div>
        <div aria-live="polite" className="flex items-start gap-2 rounded-xl bg-tint p-3">
          <div className="flex-1">
            <strong>{m(active)}</strong>
            <br />
            {how}
          </div>
          <button
            type="button"
            aria-label={t("Read aloud", "পড়ে শোনান")}
            onClick={() => speak(`${m(active)}. ${how}`, prefs.lang)}
            className="grid h-11 w-11 place-items-center rounded-lg hover:bg-surface"
          >
            <Volume2 className="h-5 w-5" />
          </button>
        </div>
      </div>
      <div className="space-y-4">
        <Field label={t("Name this set", "এই মাপের নাম")} hint={t("For example: Me, Mother", "যেমন: আমি, আম্মু")}>
          <input maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        <Choice
          label={t("Unit", "একক")}
          value={unit}
          onChange={swap}
          columns="grid-cols-2"
          options={[
            { value: "in", label: t("Inches", "ইঞ্চি") },
            { value: "cm", label: t("Centimetres", "সেন্টিমিটার") },
          ]}
        />
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          {keys.map((k) => (
            <Field key={k} label={m(k)} error={issue(k)}>
              <input
                inputMode="decimal"
                value={v[k] ?? ""}
                onFocus={() => setActive(k)}
                onChange={(e) => setV({ ...v, [k]: e.target.value })}
              />
            </Field>
          ))}
        </div>
        {fields && missing.length > 0 && (
          <p className="text-muted">{t(`${missing.length} left to fill`, `আরও ${n(missing.length)}টি বাকি`)}</p>
        )}
        <Button
          type="submit"
          size="lg"
          busy={!!busy}
          disabled={!label.trim() || bad || (fields ? missing.length > 0 : !Object.keys(inches).length)}
        >
          {t("Save measurements", "মাপ রাখুন")}
        </Button>
      </div>
    </form>
  );
}
export function Profiles() {
  const { t, n, prefs } = useKit();
  const { m } = useCat();
  const { run } = useAction();
  const d = useLoad<any[]>(() => api("/profiles"));
  const [edit, setEdit] = useState<any>(null);
  return (
    <Page
      title={t("My measurements", "আমার মাপ")}
      lead={t("Only you and the tailor working on your order can see them.", "শুধু আপনি ও আপনার অর্ডারের দর্জি এগুলো দেখতে পান।")}
      actions={
        <Button icon={<Plus className="h-5 w-5" />} onClick={() => setEdit({})}>
          {t("Add measurements", "মাপ যোগ করুন")}
        </Button>
      }
    >
      <Loading of={d}>
        <div className="space-y-4">
          {d.data?.length ? (
            d.data.map((p) => (
              <Section
                key={p.id}
                title={p.label}
                actions={
                  <>
                    <Button variant="quiet" onClick={() => setEdit(p)}>
                      {t("Edit", "বদলান")}
                    </Button>
                    <Button
                      variant="danger"
                      aria-label={`${t("Delete", "মুছুন")} ${p.label}`}
                      icon={<Trash2 className="h-5 w-5" />}
                      onClick={() =>
                        confirm(t(`Delete "${p.label}"? This cannot be undone.`, `"${p.label}" মুছবেন? আর ফেরানো যাবে না।`)) &&
                        run("d", async () => {
                          await api(`/profiles/${p.id}`, "DELETE");
                          d.reload();
                        })
                      }
                    />
                  </>
                }
              >
                <dl className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
                  {Object.entries(p.values).map(([k, x]) => (
                    <div key={k} className="flex justify-between border-b border-line py-1">
                      <dt className="text-muted">{m(k)}</dt>
                      <dd className="font-semibold">{n(x as number, 2)}″</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2 text-sm text-muted">
                  {t("Updated", "হালনাগাদ")} {when(p.updated_at, prefs.lang, false)}
                </p>
              </Section>
            ))
          ) : (
            <Note>{t("Save a set once and reuse it for every order.", "একবার মাপ রাখলে প্রতি অর্ডারে ব্যবহার করতে পারবেন।")}</Note>
          )}
        </div>
      </Loading>
      <Modal wide title={edit?.id ? edit.label : t("New measurements", "নতুন মাপ")} open={!!edit} onClose={() => setEdit(null)}>
        {edit && (
          <ProfileEditor
            initial={edit}
            onSaved={() => {
              setEdit(null);
              d.reload();
            }}
          />
        )}
      </Modal>
    </Page>
  );
}
