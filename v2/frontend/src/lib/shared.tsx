import { createContext, useContext } from "react";
import { Tone, useKit } from "../kit/ui";

export interface Garment {
  id: string;
  en: string;
  bn: string;
  price: number;
  days: number;
  options: string[];
  fields: string[];
}
export interface Measure {
  en: string;
  bn: string;
  min: number;
  max: number;
  how_en: string;
  how_bn: string;
}
type Pair = { en: string; bn: string };
export interface Catalogue {
  garments: Garment[];
  options: Record<string, Pair & { price: number }>;
  measures: Record<string, Measure>;
  zones: Record<string, Pair>;
  slots: Record<string, Pair>;
  fees: { delivery: number; free_over: number; visit: number; express: number; fit_hours: number; fabric_cap: number };
  sandbox: boolean;
}
export const Cat = createContext<Catalogue>(null!);
export function useCat() {
  const c = useContext(Cat);
  const { t } = useKit();
  const garment = (id: string) => c.garments.find((g) => g.id === id)!;
  return {
    c,
    garment,
    g: (id: string) => t(garment(id).en, garment(id).bn),
    o: (id: string) => t(c.options[id].en, c.options[id].bn),
    m: (id: string) => t(c.measures[id].en, c.measures[id].bn),
    z: (id: string) => t(c.zones[id].en, c.zones[id].bn),
    s: (id: string) => t(c.slots[id].en, c.slots[id].bn),
  };
}
export const STAGES: Record<string, [string, string, Tone]> = {
  placed: ["Placed", "অর্ডার হয়েছে", "plain"],
  awaiting_payment: ["Waiting for payment", "পেমেন্ট বাকি", "warn"],
  confirmed: ["Confirmed", "নিশ্চিত", "brand"],
  offered: ["Sent to tailor", "দর্জিকে পাঠানো", "brand"],
  accepted: ["Tailor accepted", "দর্জি নিয়েছেন", "brand"],
  received: ["Fabric with tailor", "কাপড় পৌঁছেছে", "brand"],
  cutting: ["Cutting", "কাটা চলছে", "brand"],
  stitching: ["Stitching", "সেলাই চলছে", "brand"],
  qc: ["Quality check", "মান যাচাই", "warn"],
  ready: ["On the way", "পথে আছে", "brand"],
  delivered: ["Delivered, check the fit", "পৌঁছেছে, পরে দেখুন", "ok"],
  fit_issue: ["Fixing the fit", "ফিটিং ঠিক হচ্ছে", "warn"],
  completed: ["Complete", "সম্পন্ন", "ok"],
  cancelled: ["Cancelled", "বাতিল", "plain"],
  refunded: ["Refunded", "টাকা ফেরত", "plain"],
};
export function useStage() {
  const { t } = useKit();
  return (s: string) => ({ text: t(STAGES[s][0], STAGES[s][1]), tone: STAGES[s][2] });
}
export const taka = (n: (v: number) => string, v: number) => `৳${n(v)}`;

/* Ink drawings in the spirit of the original logo */
const P = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const C = "rgb(var(--brand))";
export function GarmentArt({ id, className }: { id: string; className?: string }) {
  const art: Record<string, JSX.Element> = {
    kameez: (
      <>
        <path d="M36 18 24 24 12 44l10 7 8-9-6 58h52l-6-58 8 9 10-7-12-20-12-6c-3 8-25 8-28 0Z" fill={C} />
        <path
          {...P}
          d="M36 18 24 24 12 44l10 7 8-9-6 58h52l-6-58 8 9 10-7-12-20-12-6c-3 8-25 8-28 0ZM50 24v26M47 32h6M47 40h6M27 78l-3 22M73 78l3 22"
        />
        <path {...P} stroke="#fff" d="M28 92h44" strokeDasharray="4 4" />
      </>
    ),
    blouse: (
      <>
        <path d="M36 26 24 30 12 52l14 8 6-9-2 26h40l-2-26 6 9 14-8-12-22-12-4c-2 16-26 16-28 0Z" fill={C} />
        <path
          {...P}
          d="M36 26 24 30 12 52l14 8 6-9-2 26h40l-2-26 6 9 14-8-12-22-12-4c-2 16-26 16-28 0ZM50 40v37M38 62c4 4 8 4 12 0 4 4 8 4 12 0"
        />
        <path {...P} stroke="#fff" d="M46 48h.1M46 56h.1M46 70h.1" />
      </>
    ),
    gown: (
      <>
        <path d="M38 14 30 18l4 26L14 102h72L66 44l4-26-8-4c-3 10-21 10-24 0Z" fill={C} />
        <path {...P} d="M38 14 30 18l4 26L14 102h72L66 44l4-26-8-4c-3 10-21 10-24 0ZM34 44h32M42 52 32 98M50 52v46M58 52l10 46" />
      </>
    ),
    lehenga: (
      <>
        <path d="M34 46 10 100h80L66 46Z" fill={C} />
        <path
          {...P}
          d="M36 12 26 16l-8 14 9 5 5-6v10h36V29l5 6 9-5-8-14-10-4c-3 9-25 9-28 0ZM34 46h32l24 54H10ZM40 48 30 98M50 48v50M60 48l10 50"
        />
        <path {...P} stroke="#fff" d="M16 92c5-4 9 4 14 0s9 4 14 0 9 4 14 0 9 4 14 0 7 3 12 0" />
      </>
    ),
    bridal: (
      <>
        <path d="M36 40 12 102h76L64 40Z" fill={C} />
        <path
          {...P}
          d="M40 16c0-14 20-14 20 0M36 18c-10 6-14 40-20 62M64 18c10 6 14 40 20 62M40 18l-4 22h28l-4-22c-4 6-16 6-20 0ZM36 40 12 102h76L64 40"
        />
        <path {...P} stroke="#fff" d="M50 60l3 5 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1ZM18 94h64" strokeDasharray="0" />
      </>
    ),
    alteration: (
      <>
        <circle cx="50" cy="58" r="30" fill={C} />
        <circle {...P} cx="50" cy="58" r="30" />
        <circle {...P} stroke="#fff" cx="50" cy="58" r="21" />
        <circle cx="43" cy="51" r="3.500" fill="#fff" />
        <circle cx="57" cy="51" r="3.500" fill="#fff" />
        <circle cx="43" cy="65" r="3.500" fill="#fff" />
        <circle cx="57" cy="65" r="3.500" fill="#fff" />
        <path {...P} d="M78 14 57 51 43 65 24 100" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 100 110" aria-hidden className={className}>
      {art[id]}
    </svg>
  );
}
/** Where each tape goes. The active one is drawn in crimson. */
const LINES: Record<string, string> = {
  bust: "M66 96h68",
  underbust: "M69 110h62",
  waist: "M72 128h56",
  hip: "M62 164h76",
  shoulder: "M66 58h68",
  sleeve: "M63 60 44 122",
  armhole: "M66 60q-10 14 4 30",
  length: "M116 56v176",
  neck_front: "M100 56v22",
  neck_back: "M92 56v14",
  salwar_length: "M84 128v196",
  ankle: "M76 318h20",
  skirt_length: "M124 128v206",
};
export function BodyMap({ active, done, onPick }: { active: string | null; done: string[]; onPick?: (k: string) => void }) {
  const fields = Object.keys(LINES);
  return (
    <svg viewBox="20 0 160 345" aria-hidden className="mx-auto h-[420px] w-full">
      <g fill="rgb(var(--tint))" stroke="rgb(var(--ink))" strokeWidth="1.800" strokeLinejoin="round">
        <circle cx="100" cy="28" r="17" />
        <path d="M86 18q14-16 28 0q8-14-4-15-8-6-18-1-12 2-6 16Z" fill="rgb(var(--ink))" />
        <path d="M93 44v9L68 58q-8 3-10 14L38 140l9 3 21-56 4 40-11 38 12 160h18l7-140 7 140h18l12-160-11-38 4-40 21 56 9-3-20-68q-2-11-10-14l-25-5v-9Z" />
      </g>
      {fields.map((f) => {
        const on = f === active;
        if (!on && !done.includes(f)) return null;
        return (
          <path
            key={f}
            d={LINES[f]}
            onClick={() => onPick?.(f)}
            fill="none"
            stroke={on ? "rgb(var(--brand))" : "rgb(var(--muted))"}
            strokeWidth={on ? 5 : 1.6}
            strokeDasharray={on ? undefined : "3 3"}
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}
