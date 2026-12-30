import { useEffect, useState } from "react";
import { BadgeCheck, ClipboardList, LayoutDashboard, PlusCircle, Ruler, Scissors, Shirt, Store, UserCog, Wallet } from "lucide-react";
import { api } from "./kit/api";
import { DisplayButton, go, LangButton, NavItem, Shell, useRoute, useUser } from "./kit/shell";
import { Team } from "./kit/team";
import { Button, Loading, Modal, useKit, useLoad } from "./kit/ui";
import { Cat, Catalogue, GarmentArt, taka } from "./lib/shared";
import { AuthPanel, NewOrder } from "./pages/Order";
import { Profiles } from "./pages/Measure";
import { MyOrders, OrderPage } from "./pages/Track";
import { Jobs, MyShop, Ops, OpsOrders, Workshops } from "./pages/Work";

const Logo = () => {
  const { t } = useKit();
  return (
    <a href="#/" className="flex items-center gap-2 font-display text-2xl font-extrabold text-brand">
      <img src="/selai-apa-icon.png" alt="" className="h-10 w-auto" />
      {t("Selai Apa", "সেলাই আপা")}
    </a>
  );
};

function Front({ c }: { c: Catalogue }) {
  const { t, n } = useKit();
  const [r, sub] = useRoute();
  const [auth, setAuth] = useState(false);
  useEffect(() => {
    document.title = t("Selai Apa: tailoring from home", "সেলাই আপা: ঘরে বসে সেলাই");
  }, [t]);
  return (
    <div className="min-h-screen">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
        className="skip"
      >
        {t("Skip to content", "মূল অংশে যান")}
      </a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-1 px-4 py-2">
          <div className="flex-1">
            <Logo />
          </div>
          <LangButton />
          <DisplayButton />
          <Button variant="quiet" onClick={() => setAuth(true)}>
            {t("Sign in", "সাইন ইন")}
          </Button>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 pb-16 outline-none">
        {r === "new" ? (
          <div className="pt-6">
            <NewOrder start={sub} />
          </div>
        ) : (
          <>
            <section className="grid items-center gap-8 py-10 md:grid-cols-[1.1fr_1fr] md:py-16">
              <div>
                <h1 className="text-4xl font-extrabold leading-[1.15] sm:text-5xl">
                  {t("Your fabric, stitched to fit, without leaving home.", "আপনার কাপড়, আপনার মাপে, ঘরে বসেই।")}
                </h1>
                <p className="mt-4 max-w-lg text-lg text-muted">
                  {t(
                    "We collect the fabric, a checked tailor stitches it, and we bring it back. If it does not fit, we fix it free.",
                    "আমরা কাপড় নিয়ে আসি, যাচাই করা দর্জি সেলাই করেন, আবার পৌঁছে দিই। ঠিক না হলে বিনা খরচে ঠিক করে দিই।",
                  )}
                </p>
                <Button size="lg" className="mt-6" icon={<Scissors className="h-5 w-5" />} onClick={() => go("new")}>
                  {t("Choose a garment", "পোশাক বাছুন")}
                </Button>
              </div>
              <div className="rounded-[28px] bg-white p-6">
                <img
                  src="/selai-apa-icon.png"
                  alt={t("Selai Apa at her sewing machine", "সেলাই মেশিনে সেলাই আপা")}
                  className="mx-auto w-full max-w-xs"
                />
              </div>
            </section>
            <div className="tape h-9 rounded border-2 border-ink" aria-hidden />
            <section className="py-10">
              <h2 className="mb-1 text-3xl font-bold">{t("Prices", "দাম")}</h2>
              <p className="mb-5 text-muted">
                {t(
                  `Same price everywhere. Pickup and delivery ${c.fees.delivery} taka, free above ${c.fees.free_over}.`,
                  `সব জায়গায় একই দাম। আনা-নেওয়া ${n(c.fees.delivery)} টাকা, ${n(c.fees.free_over)} টাকার বেশি হলে ফ্রি।`,
                )}
              </p>
              <ul className="grid grid-cols-2 gap-4 md:grid-cols-3">
                {c.garments.map((g) => (
                  <li key={g.id}>
                    <a href={`#/new/${g.id}`} className="card flex h-full flex-col items-center p-5 text-center hover:border-brand">
                      <GarmentArt id={g.id} className="h-36" />
                      <span className="mt-2 font-display text-xl font-bold">{t(g.en, g.bn)}</span>
                      <span>
                        {t("from", "শুরু")} <strong>{taka(n, g.price)}</strong>
                      </span>
                      <span className="text-sm text-muted">{t(`about ${g.days} days`, `প্রায় ${n(g.days)} দিন`)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
            <section className="grid gap-6 border-t border-line py-10 md:grid-cols-3">
              {[
                [
                  <Shirt />,
                  t("Send a dress that fits", "ঠিক মাপের জামা দিন"),
                  t("No tape needed. We copy its size and return it.", "ফিতা লাগবে না। সেই মাপে বানিয়ে জামাটা ফেরত দিই।"),
                ],
                [
                  <BadgeCheck />,
                  t("Checked before it leaves", "পাঠানোর আগে যাচাই"),
                  t("You see a photo of the finished garment.", "তৈরি পোশাকের ছবি আপনি দেখতে পান।"),
                ],
                [
                  <Wallet />,
                  t("Pay with peace of mind", "নিশ্চিন্তে পেমেন্ট"),
                  t(
                    `The tailor is paid after you try it on, within ${c.fees.fit_hours} hours.`,
                    `আপনি পরে দেখার পর দর্জি টাকা পান। সময় ${n(c.fees.fit_hours)} ঘণ্টা।`,
                  ),
                ],
              ].map(([i, h, p], k) => (
                <div key={k}>
                  <span className="text-brand [&>svg]:h-8 [&>svg]:w-8">{i}</span>
                  <h3 className="mt-2 text-xl font-bold">{h}</h3>
                  <p className="text-muted">{p}</p>
                </div>
              ))}
            </section>
          </>
        )}
      </main>
      <Modal title={t("Sign in", "সাইন ইন")} open={auth} onClose={() => setAuth(false)}>
        <AuthPanel />
      </Modal>
    </div>
  );
}

export default function App() {
  const user = useUser();
  const { t } = useKit();
  const [a, b, c] = useRoute();
  const cat = useLoad<Catalogue>(() => api("/catalogue"));
  if (!cat.data)
    return (
      <div className="mx-auto max-w-lg p-10">
        <Loading of={cat} />
      </div>
    );
  const I = "h-5 w-5";
  const all: Record<string, NavItem> = {
    orders: {
      path: "orders",
      label: user?.role === "ops" ? t("Orders", "অর্ডার") : t("My orders", "আমার অর্ডার"),
      icon: <ClipboardList className={I} />,
    },
    new: { path: "new", label: t("New order", "নতুন অর্ডার"), icon: <PlusCircle className={I} /> },
    sizes: { path: "sizes", label: t("My measurements", "আমার মাপ"), icon: <Ruler className={I} /> },
    jobs: { path: "jobs", label: t("Jobs", "কাজ"), icon: <Scissors className={I} /> },
    shop: { path: "shop", label: t("My workshop", "আমার দোকান"), icon: <Store className={I} /> },
    today: { path: "today", label: t("Today", "আজ"), icon: <LayoutDashboard className={I} /> },
    team: { path: "team", label: t("Team", "কর্মী"), icon: <UserCog className={I} /> },
    workshops: { path: "workshops", label: t("Workshops", "দর্জি"), icon: <Store className={I} /> },
  };
  const nav = user
    ? (
        { customer: ["orders", "new", "sizes"], tailor: ["jobs", "shop"], ops: ["today", "orders", "workshops", "team"] } as Record<
          string,
          string[]
        >
      )[user.role].map((k) => all[k])
    : [];
  const page = nav.some((x) => x.path === a) ? a : nav[0]?.path;
  return (
    <Cat.Provider value={cat.data}>
      {!user ? (
        <Front c={cat.data} />
      ) : (
        <Shell user={user} nav={nav} logo={<Logo />}>
          {page === "orders" ? (
            user.role === "ops" ? (
              <OpsOrders key={c} initial={b === "all" ? c : ""} />
            ) : b ? (
              <OrderPage code={b} />
            ) : (
              <MyOrders />
            )
          ) : page === "new" ? (
            <NewOrder start={b} />
          ) : page === "sizes" ? (
            <Profiles />
          ) : page === "jobs" ? (
            <Jobs />
          ) : page === "shop" ? (
            <MyShop />
          ) : page === "team" ? (
            <Team />
          ) : page === "today" ? (
            <Ops />
          ) : (
            <Workshops />
          )}
        </Shell>
      )}
    </Cat.Provider>
  );
}
