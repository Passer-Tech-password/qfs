"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, X } from "lucide-react";

type Activity = {
  name: string;
  country: string;
  amount: string;
};

// Explicitly fictional demo profiles, grouped in the requested display order.
const clientGroups = [
  {
    country: "USA",
    count: 70,
    firstNames: ["James", "Olivia", "Liam", "Emma", "Noah", "Ava", "Ethan", "Mia", "Mason", "Sophia", "Lucas", "Isabella", "Logan", "Amelia", "Elijah", "Harper", "Henry", "Evelyn", "Jack", "Grace"],
    lastNames: ["Smith", "Johnson", "Williams", "Brown", "Jones", "Miller", "Davis", "Wilson", "Anderson", "Taylor"],
  },
  {
    country: "Australia",
    count: 30,
    firstNames: ["Oliver", "Charlotte", "Jack", "Amelia", "Noah", "Mia", "Leo", "Isla", "Henry", "Matilda", "Thomas", "Ruby", "William", "Chloe", "Liam", "Ella", "James", "Sophie", "Ethan", "Evie"],
    lastNames: ["Smith", "Jones", "Williams", "Brown", "Wilson", "Taylor", "Anderson", "Thomas", "Walker", "Thompson"],
  },
  {
    country: "Canada",
    count: 20,
    firstNames: ["Liam", "Olivia", "Noah", "Emma", "William", "Charlotte", "Benjamin", "Amelia", "Lucas", "Sofia", "Logan", "Mila", "Ethan", "Chloe", "Jacob", "Leah", "Nathan", "Alice", "Gabriel", "Camille"],
    lastNames: ["Smith", "Tremblay", "Martin", "Roy", "Wilson", "Gagnon", "Lee", "Brown", "MacDonald", "Bouchard"],
  },
  {
    country: "Mexico",
    count: 20,
    firstNames: ["Santiago", "Mateo", "Sebastian", "Leonardo", "Matias", "Sofia", "Valentina", "Regina", "Camila", "Isabella", "Diego", "Daniel", "Maria", "Ximena", "Emiliano", "Alejandro", "Lucia", "Victoria", "Gabriel", "Natalia"],
    lastNames: ["Hernandez", "Garcia", "Martinez", "Lopez", "Gonzalez", "Rodriguez", "Perez", "Sanchez", "Ramirez", "Torres"],
  },
  {
    country: "New Zealand",
    count: 20,
    firstNames: ["Oliver", "Isla", "Jack", "Charlotte", "Noah", "Amelia", "Leo", "Mila", "Luca", "Ava", "Aria", "Maia", "Tane", "Wiremu", "Aroha", "Mere", "Ethan", "Ruby", "Finn", "Ella"],
    lastNames: ["Wilson", "Thompson", "Taylor", "Brown", "Rangi", "Williams", "Martin", "Clarke", "Walker", "Ngata"],
  },
  {
    country: "Puerto Rico",
    count: 30,
    firstNames: ["Mateo", "Sofia", "Adrian", "Valeria", "Sebastian", "Camila", "Gabriel", "Isabella", "Daniel", "Lucia", "Diego", "Elena", "Alejandro", "Mariana", "Nicolas", "Andrea", "Samuel", "Victoria", "Luis", "Gabriela"],
    lastNames: ["Rivera", "Santiago", "Rodriguez", "Martinez", "Hernandez", "Garcia", "Torres", "Diaz", "Ortiz", "Lopez"],
  },
  {
    country: "Cuba",
    count: 39,
    firstNames: ["Alejandro", "Camila", "Daniel", "Valentina", "Gabriel", "Sofia", "Mateo", "Isabella", "Adrian", "Lucia", "Leonardo", "Maria", "Javier", "Elena", "Rafael", "Carolina", "Luis", "Daniela", "Carlos", "Paula"],
    lastNames: ["Rodriguez", "Gonzalez", "Perez", "Hernandez", "Garcia", "Martinez", "Fernandez", "Lopez", "Diaz", "Cruz"],
  },
  {
    country: "South Africa",
    count: 10,
    firstNames: ["Sipho", "Thandiwe", "Lethabo", "Naledi", "Kabelo", "Amahle", "Themba", "Nomsa", "Lungelo", "Zanele"],
    lastNames: ["Dlamini", "Nkosi", "Mokoena", "Ndlovu", "Khumalo", "van der Merwe", "Botha", "Naidoo", "Mahlangu", "Molefe"],
  },
  {
    country: "Italy",
    count: 40,
    firstNames: ["Lorenzo", "Giulia", "Francesco", "Sofia", "Alessandro", "Aurora", "Leonardo", "Ginevra", "Matteo", "Alice", "Andrea", "Emma", "Tommaso", "Vittoria", "Luca", "Beatrice", "Gabriele", "Martina", "Riccardo", "Chiara"],
    lastNames: ["Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Colombo", "Ricci", "Marino", "Greco"],
  },
];

// ---- Helpers -------------------------------------------------------------

function randInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function buildPool(): Activity[] {
  const profilesByCountry = clientGroups.map((group) => {
    const firstCount = group.firstNames.length;
    const lastCount = group.lastNames.length;

    return Array.from({ length: group.count }, (_, index) => {
      // Offset the surname by the first-name position so both parts change on
      // every entry; this keeps all names distinct within a country.
      const first = group.firstNames[index % firstCount];
      const last =
        group.lastNames[
          (Math.floor(index / firstCount) + index * 3) % lastCount
        ];

      return {
        name: `${first} ${last}`,
        country: group.country,
        amount: "",
      };
    });
  });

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

function randomAmount(): string {
  // Demo-only example amount; never presented as a real withdrawal.
  const value = randInt(50, 30000) * 10;
  return `$${value.toLocaleString("en-US")} USD`;
}

// ---- Component -----------------------------------------------------------

const DISPLAY_MS = 5000; // how long a popup stays visible before popping out
const GAP_MS = 15000; // delay between pop-out and next pop-in

export function ActivityToast() {
  const pool = useMemo(buildPool, []);
  const [activity, setActivity] = useState<Activity>(() => ({
    ...pool[0],
    amount: randomAmount(),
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
          setActivity({ ...pool[currentIndex], amount: randomAmount() });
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
      className={`pointer-events-auto fixed bottom-5 left-5 z-30 w-[300px] max-w-[calc(100vw-2.5rem)] rounded-2xl border border-emerald-100 bg-white p-3.5 shadow-xl transition-all duration-300 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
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
