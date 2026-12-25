"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, X } from "lucide-react";

type Activity = {
  name: string;
  country: string;
  amount: string;
};

// Demo client names, grouped in the requested display order.
const clientGroups = [
  {
    country: "USA",
    names: [
      "William Hulbert",
      "Miles McClain",
      "Darlene Schiller",
      "Christopher Gorrell",
      "Larry Townley",
      "Charlotte Johnson",
      "Robert Young",
      "Irene Perez",
      "Rhonda Smith",
      "Edwin Rock",
      "James Drapeau",
      "Daniel Scanlan",
      "Guadalupe Champagne",
      "Thomas Giles",
      "Daphne Fricks",
    ],
  },
  {
    country: "Australia",
    names: [
      "Thomas Nicolay",
      "Anthony Fennescey",
      "Charles Greenway",
      "Ella Gallienne",
      "Amy Badger",
      "Abigail Storkey",
      "Rose Bourchier",
      "Amber Pedley",
      "Alex Winder",
      "Nate Ashburn",
    ],
  },
  {
    country: "Canada",
    names: [
      "Fred Clements",
      "Donald Wilkinson",
      "Irma Smiley",
      "Pamela Davis",
      "Malik Phillips",
      "Allen Clark",
      "Richard Navarro",
      "Leah Meyer",
      "Dorothy Lindstrom",
      "Christopher Rodriguez",
      "Harold Reed",
      "Ernestine Flores",
    ],
  },
  {
    country: "Mexico",
    names: [
      "Bonifacio Martínez",
      "Luis Pacheco",
      "Edgardo Guerra",
      "Gisela Arteaga",
      "María Dorantes",
      "José Fernando",
      "Leonardo González",
      "Carlos Montiel",
      "Antonio Silva",
    ],
  },
  {
    country: "New Zealand",
    names: [
      "Taj Morrice",
      "Sebastian Mealmaker",
      "Alexander Phelan",
      "Lucinda Macandie",
      "Grace Zadow",
      "Tristan Tuckson",
      "Xavier Holroyd",
      "Hugo Stone-Wigg",
      "Archie McNamara",
      "Eliza Beazley",
      "Ella Morisset",
      "Luca Langwell",
    ],
  },
  {
    country: "Puerto Rico",
    names: [
      "Braulio Bournigal",
      "Mauro Ávila",
      "Brandon Pareja",
      "Rubén Campo",
      "Marina Flórez",
      "Angélica Padilla",
      "Roger Segura",
    ],
  },
  {
    country: "Cuba",
    names: [
      "Elías Salazar",
      "Antoni Verdú",
      "Casimiro Álvarez",
      "Neus Velázquez",
      "Arantza Blanco",
      "José Cordero",
    ],
  },
  {
    country: "South Africa",
    names: [
      "Avinash Kemp",
      "Sarat Trengove",
      "Hugh Kalyan",
      "Alistair Baker",
      "Demi Pather",
      "Joyce Nirghin",
      "Trisha Chohan",
      "Paul Turok",
    ],
  },
  {
    country: "Italy",
    names: [
      "Sirio Poggi",
      "Remo Cecchi",
      "Silvano Meloni",
      "Magda Pace",
      "Giuliana Fiorentini",
      "Valerio Festa",
      "Ferdinando Lenzi",
      "Romeo Ruggeri",
      "Luna Bellucci",
    ],
  },
];

// ---- Helpers -------------------------------------------------------------

function randInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function buildPool(): Activity[] {
  const profilesByCountry = clientGroups.map((group) =>
    group.names.map((name) => ({
      name,
      country: group.country,
      amount: "",
    })),
  );

  const pool: Activity[] = [];

  // Show two profiles from each country before advancing to the next country.
  for (
    let offset = 0;
    profilesByCountry.some((profiles) => offset < profiles.length);
    offset += 2
  ) {
    for (const profiles of profilesByCountry) {
      pool.push(...profiles.slice(offset, offset + 2));
    }
  }

  return pool;
}

// Large markets show multi-million payouts; every other country shows a
// big figure that still stays below one million.
const MILLIONS_COUNTRIES = new Set([
  "USA",
  "Canada",
  "Australia",
  "New Zealand",
  "Mexico",
]);

function randomAmount(country: string): string {
  // Demo-only example amount; never presented as a real withdrawal.
  if (MILLIONS_COUNTRIES.has(country)) {
    // Selective five-to-fifty-million range.
    const value = randInt(5, 50) * 1_000_000;
    return `$${value.toLocaleString("en-US")} USD`;
  }

  // Huge money, but never reaching a million.
  const value = randInt(100000, 999999);
  return `$${value.toLocaleString("en-US")} USD`;
}

// ---- Component -----------------------------------------------------------

const DISPLAY_MS = 5000; // how long a popup stays visible before popping out
const GAP_MS = 15000; // delay between pop-out and next pop-in

export function ActivityToast() {
  const pool = useMemo(buildPool, []);
  const [activity, setActivity] = useState<Activity>(() => ({
    ...pool[0],
    amount: randomAmount(pool[0].country),
  }));
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout>;
    let showTimer: ReturnType<typeof setTimeout>;
    let currentIndex = 0;

    function cycle() {
      // Show current activity, then pop out after DISPLAY_MS.
      setVisible(true);
      hideTimer = setTimeout(() => {
        setVisible(false);
        // Advance through the country groups in their configured order.
        showTimer = setTimeout(() => {
          currentIndex = (currentIndex + 1) % pool.length;
          setActivity({
            ...pool[currentIndex],
            amount: randomAmount(pool[currentIndex].country),
          });
          cycle();
        }, GAP_MS);
      }, DISPLAY_MS);
    }

    cycle();

    return () => {
      clearTimeout(hideTimer);
      clearTimeout(showTimer);
    };
  }, [pool]);

  return (
    <div
      aria-hidden={!visible}
      className={`fixed bottom-5 left-5 z-30 w-[300px] max-w-[calc(100vw-2.5rem)] rounded-2xl border border-emerald-100 bg-white p-3.5 shadow-xl transition-all duration-300 ${
        visible
          ? "pointer-events-auto translate-y-0 opacity-100"
          : "pointer-events-none translate-y-2 opacity-0"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100">
          <CheckCircle2 size={18} className="text-emerald-600" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
              Verified Withdrawal
            </span>
            <span className="ml-auto text-[10px] text-slate-400">1 min ago</span>
          </div>
          <p className="mt-0.5 truncate text-[12px] font-semibold text-slate-800">
            {activity.name} from {activity.country}
          </p>
          <p className="mt-0.5 text-[12px] font-bold text-emerald-600">
            Withdrew his payouts {activity.amount}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setVisible(false)}
          aria-label="Dismiss notification"
          className="shrink-0 text-slate-300 transition hover:text-slate-500"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
