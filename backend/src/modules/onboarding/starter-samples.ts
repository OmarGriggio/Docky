import { Language } from "../users/user.types";

// What a company signing up on its own finds besides its starter catalog
// (catalog/starter-catalog.ts): two clients, a quote waiting for an answer,
// a chantier planned in the coming days (from a quote it accepted), an
// invoice sent and one already paid - just enough to see what each page
// looks like with something in it. Every date counts from the signup day,
// so the dashboard and the calendar show them where they'd be in real use.
// Lines use the starter catalog's resources, by their index in it.

export interface StarterClient {
  type: "INDIVIDUAL" | "PROFESSIONAL";
  company_name: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string;
  address: { street: string; postal_code: string; city: string; country: string };
}

export interface StarterLine {
  // Index in starterCatalog(language).resources.
  resource: number;
  quantity: number;
}

export interface StarterSection {
  title: string;
  lines: StarterLine[];
}

export interface StarterDocument {
  // Index in the clients above.
  client: number;
  reference_client: string | null;
  date: string;
  due_date: string;
  sections: StarterSection[];
}

export interface StarterSamples {
  clients: [StarterClient, StarterClient];
  // Accepted into a chantier, its two sections planned on the next two
  // working days (the first at least 3 days away), one each.
  chantierQuote: StarterDocument;
  chantierDays: [{ start: string; end: string }, { start: string; end: string }];
  // Sent, waiting for the client's answer.
  openQuote: StarterDocument;
  // Sent today, due in 30 days.
  sentInvoice: StarterDocument;
  // Sent a month ago, paid five days ago.
  paidInvoice: StarterDocument & { paid_date: string };
}

// A day as YYYY-MM-DD, `days` after `day` (a YYYY-MM-DD too) - calendar
// arithmetic in UTC, no time zone or summer time shift in between.
export const addDays = (day: string, days: number): string => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

// A time of day in Switzerland, as the calendar stores it: UTC, without a
// zone (it saves a section's hours with toISOString). 08:00 in Zurich is
// 07:00 UTC in winter, 06:00 in summer - written as Zurich's own 08:00, the
// planning would show an hour or two late.
export const zurichTimeAsUtc = (day: string, time: string): string => {
  const guess = new Date(`${day}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(guess);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  const zurichWall = Date.UTC(Number(part("year")), Number(part("month")) - 1, Number(part("day")), Number(part("hour")), Number(part("minute")));
  const utc = new Date(guess.getTime() - (zurichWall - guess.getTime()));
  return utc.toISOString().slice(0, 19);
};

// The first Monday-to-Friday day at least `days` after `day`.
export const workingDayAfter = (day: string, days: number): string => {
  let result = addDays(day, days);
  while ([0, 6].includes(new Date(`${result}T00:00:00Z`).getUTCDay())) {
    result = addDays(result, 1);
  }
  return result;
};

const TEXTS: Record<Language, {
  clients: [StarterClient, StarterClient];
  chantier: [string, string]; chantierReference: string;
  openQuote: string; openQuoteReference: string;
  sentInvoice: string; paidInvoice: string;
}> = {
  FR: {
    clients: [
      { type: "INDIVIDUAL", company_name: null, first_name: "Sophie", last_name: "Martin", phone: "079 123 45 67",
        address: { street: "Chemin des Vignes 12", postal_code: "1009", city: "Pully", country: "Suisse" } },
      { type: "PROFESSIONAL", company_name: "Gérance Horizon SA", first_name: null, last_name: null, phone: "021 987 65 43",
        address: { street: "Avenue de la Gare 8", postal_code: "1003", city: "Lausanne", country: "Suisse" } },
    ],
    chantier: ["Préparation et protection", "Peinture du séjour"], chantierReference: "Appartement Martin",
    openQuote: "Rénovation de la cage d'escalier", openQuoteReference: "Immeuble Les Tilleuls",
    sentInvoice: "Réparations après dégât d'eau", paidInvoice: "Remise en état d'un studio",
  },
  EN: {
    clients: [
      { type: "INDIVIDUAL", company_name: null, first_name: "Emma", last_name: "Wilson", phone: "079 123 45 67",
        address: { street: "Chemin des Vignes 12", postal_code: "1009", city: "Pully", country: "Switzerland" } },
      { type: "PROFESSIONAL", company_name: "Horizon Property Management Ltd", first_name: null, last_name: null, phone: "021 987 65 43",
        address: { street: "Avenue de la Gare 8", postal_code: "1003", city: "Lausanne", country: "Switzerland" } },
    ],
    chantier: ["Preparation and protection", "Living room painting"], chantierReference: "Wilson flat",
    openQuote: "Stairwell renovation", openQuoteReference: "Linden Court building",
    sentInvoice: "Repairs after water damage", paidInvoice: "Studio flat refurbishment",
  },
  DE: {
    clients: [
      { type: "INDIVIDUAL", company_name: null, first_name: "Anna", last_name: "Keller", phone: "079 123 45 67",
        address: { street: "Seestrasse 12", postal_code: "8002", city: "Zürich", country: "Schweiz" } },
      { type: "PROFESSIONAL", company_name: "Horizon Immobilien AG", first_name: null, last_name: null, phone: "044 987 65 43",
        address: { street: "Bahnhofstrasse 8", postal_code: "8001", city: "Zürich", country: "Schweiz" } },
    ],
    chantier: ["Vorbereitung und Abdeckung", "Malerarbeiten Wohnzimmer"], chantierReference: "Wohnung Keller",
    openQuote: "Renovation Treppenhaus", openQuoteReference: "Liegenschaft Lindenhof",
    sentInvoice: "Reparaturen nach Wasserschaden", paidInvoice: "Instandstellung Studio",
  },
};

// Starter catalog indexes: 0 skilled labour (hour), 1 apprentice (hour),
// 2 travel, 3 waste disposal, 4 small materials (flat rates).
export const starterSamples = (language: Language, today: string): StarterSamples => {
  const t = TEXTS[language] ?? TEXTS.FR;
  const firstDay = workingDayAfter(today, 3);
  const secondDay = workingDayAfter(firstDay, 1);
  return {
    clients: t.clients,
    chantierQuote: {
      client: 0, reference_client: t.chantierReference, date: addDays(today, -10), due_date: addDays(today, 20),
      sections: [
        { title: t.chantier[0], lines: [{ resource: 1, quantity: 8 }, { resource: 4, quantity: 1 }, { resource: 2, quantity: 1 }] },
        { title: t.chantier[1], lines: [{ resource: 0, quantity: 16 }, { resource: 1, quantity: 8 }, { resource: 4, quantity: 1 }, { resource: 2, quantity: 1 }] },
      ],
    },
    chantierDays: [
      { start: zurichTimeAsUtc(firstDay, "08:00"), end: zurichTimeAsUtc(firstDay, "12:00") },
      { start: zurichTimeAsUtc(secondDay, "08:00"), end: zurichTimeAsUtc(secondDay, "17:00") },
    ],
    openQuote: {
      client: 1, reference_client: t.openQuoteReference, date: addDays(today, -2), due_date: addDays(today, 28),
      sections: [{ title: t.openQuote, lines: [{ resource: 0, quantity: 24 }, { resource: 1, quantity: 24 }, { resource: 4, quantity: 3 }, { resource: 3, quantity: 1 }, { resource: 2, quantity: 3 }] }],
    },
    sentInvoice: {
      client: 1, reference_client: t.openQuoteReference, date: today, due_date: addDays(today, 30),
      sections: [{ title: t.sentInvoice, lines: [{ resource: 0, quantity: 6 }, { resource: 4, quantity: 1 }, { resource: 2, quantity: 1 }] }],
    },
    paidInvoice: {
      client: 0, reference_client: null, date: addDays(today, -30), due_date: today,
      paid_date: addDays(today, -5),
      sections: [{ title: t.paidInvoice, lines: [{ resource: 0, quantity: 8 }, { resource: 1, quantity: 8 }, { resource: 4, quantity: 1 }, { resource: 3, quantity: 1 }, { resource: 2, quantity: 1 }] }],
    },
  };
};
